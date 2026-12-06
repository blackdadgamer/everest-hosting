-- Checkout orders and provider settlement. Payment verification happens server-side only.
alter table public.payment_intents
  add column if not exists booking_id uuid references public.plan_bookings(id) on delete restrict;
create unique index if not exists payment_intents_booking_unique
  on public.payment_intents(booking_id) where booking_id is not null;

create or replace function public.create_plan_payment_intent(
  p_booking_id uuid,
  p_provider text
) returns table(intent_id uuid, amount numeric, currency char(3))
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.plan_bookings%rowtype;
  v_plan public.compute_plans%rowtype;
  v_amount numeric(14,2);
  v_intent uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_provider not in ('esewa','khalti') then raise exception 'Unsupported provider'; end if;

  select * into v_booking from public.plan_bookings
   where id=p_booking_id and user_id=auth.uid() and status='pending'
   for update;
  if not found then raise exception 'Booking unavailable'; end if;
  select * into v_plan from public.compute_plans
   where id=v_booking.plan_id and is_active=true;
  if not found then raise exception 'Plan unavailable'; end if;
  if v_booking.currency <> 'NPR' then raise exception 'Gateway checkout currently supports NPR only'; end if;

  if v_booking.billing_mode='hourly' then
    v_amount := greatest(1,ceil(v_plan.hourly_rate_npr::numeric * 24 * 100)::numeric / 100);
  else
    v_amount := v_plan.monthly_rate_npr;
  end if;
  if v_amount <= 0 then raise exception 'Plan price is not configured'; end if;

  insert into public.payment_intents(user_id,provider,amount,currency,status,idempotency_key,expires_at,booking_id)
  values(auth.uid(),p_provider,v_amount,'NPR','pending','plan:'||p_booking_id::text,now()+interval '30 minutes',p_booking_id)
  on conflict (idempotency_key) do update set provider=excluded.provider
  returning id into v_intent;

  return query select v_intent,v_amount,'NPR'::char(3);
end;
$$;
revoke all on function public.create_plan_payment_intent(uuid,text) from public,anon;
grant execute on function public.create_plan_payment_intent(uuid,text) to authenticated;

create or replace function public.attach_payment_provider_reference(
  p_intent_id uuid,
  p_provider_reference text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_provider_reference is null or length(p_provider_reference)>200 then raise exception 'Invalid provider reference'; end if;
  update public.payment_intents
     set provider_reference=p_provider_reference,status='processing'
   where id=p_intent_id and user_id=auth.uid() and status='pending'
     and expires_at>now();
  if not found then raise exception 'Payment intent unavailable'; end if;
end;
$$;
revoke all on function public.attach_payment_provider_reference(uuid,text) from public,anon;
grant execute on function public.attach_payment_provider_reference(uuid,text) to authenticated;

create or replace function public.settle_plan_payment_intent(
  p_intent_id uuid,
  p_provider text,
  p_provider_reference text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_intent public.payment_intents%rowtype;
  v_booking public.plan_bookings%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'Service role required'; end if;
  select * into v_intent from public.payment_intents
   where id=p_intent_id and provider=p_provider
   for update;
  if not found then raise exception 'Payment intent not found'; end if;
  if v_intent.status='succeeded' then return v_intent.id; end if;
  if v_intent.status not in ('pending','processing') then raise exception 'Payment intent is not payable'; end if;
  if v_intent.expires_at is not null and v_intent.expires_at<now() then
    update public.payment_intents set status='failed' where id=v_intent.id;
    raise exception 'Payment intent expired';
  end if;
  if v_intent.provider_reference is distinct from p_provider_reference then
    raise exception 'Provider reference mismatch';
  end if;
  select * into v_booking from public.plan_bookings where id=v_intent.booking_id for update;
  if not found or v_booking.status<>'pending' then raise exception 'Booking is no longer payable'; end if;
  update public.payment_intents set status='succeeded',verified_at=now() where id=v_intent.id;
  update public.plan_bookings set status='approved',updated_at=now() where id=v_booking.id;
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata)
  values(null,'payment.gateway_settled','plan_booking',v_booking.id::text,
    jsonb_build_object('intent_id',v_intent.id,'provider',p_provider,'amount',v_intent.amount,'currency',v_intent.currency));
  return v_intent.id;
end;
$$;
revoke all on function public.settle_plan_payment_intent(uuid,text,text) from public,anon,authenticated;
grant execute on function public.settle_plan_payment_intent(uuid,text,text) to service_role;

create index if not exists payment_intents_booking_status_idx
  on public.payment_intents(booking_id,status);
