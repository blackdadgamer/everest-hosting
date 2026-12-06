-- Atomic manual plan checkout and manual booking review.
create or replace function public.create_manual_plan_checkout(
 p_plan_id uuid,p_instance_name text,p_runtime public.instance_runtime,p_billing_mode public.billing_mode,p_currency char(3)
) returns table(booking_id uuid,payment_request_id uuid,amount numeric,currency char(3))
language plpgsql security definer set search_path=''
as $$
declare v_plan public.compute_plans%rowtype; v_booking uuid; v_request uuid; v_rate numeric(14,4); v_amount numeric(14,2);
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if char_length(trim(p_instance_name)) not between 2 and 48 then raise exception 'Invalid workload name'; end if;
 if p_currency not in ('NPR','USD','INR') then raise exception 'Unsupported currency'; end if;
 select * into v_plan from public.compute_plans where id=p_plan_id and is_active=true;
 if not found then raise exception 'Plan unavailable'; end if;
 if p_currency='NPR' then v_rate:=case when p_billing_mode='hourly' then v_plan.hourly_rate_npr else v_plan.monthly_rate_npr end;
 elsif p_currency='USD' then v_rate:=case when p_billing_mode='hourly' then v_plan.hourly_rate_usd else v_plan.monthly_rate_usd end;
 else v_rate:=case when p_billing_mode='hourly' then v_plan.hourly_rate_inr else v_plan.monthly_rate_inr end; end if;
 if v_rate<=0 then raise exception 'Plan price not configured'; end if;
 v_amount:=case when p_billing_mode='hourly' then greatest(case when p_currency='USD' then 0.01 else 1 end,ceil(v_rate*24*100)/100) else v_rate end;
 insert into public.plan_bookings(user_id,plan_id,instance_name,runtime,billing_mode,currency,status,customer_note)
 values(auth.uid(),p_plan_id,trim(p_instance_name),p_runtime,p_billing_mode,p_currency,'pending',
 case when p_billing_mode='hourly' then 'Initial manual checkout is a 24-hour reservation estimate; live hourly metering is not enabled.' else null end)
 returning id into v_booking;
 insert into public.payment_requests(user_id,amount,currency,method,provider_reference,status)
 values(auth.uid(),v_amount,p_currency,'manual','plan-booking:'||v_booking::text,'pending') returning id into v_request;
 insert into public.billing_tickets(user_id,payment_request_id,external_ticket_url,subject,status)
 values(auth.uid(),v_request,'https://discord.gg/vSwJ6dKgws','Manual payment verification · '||trim(p_instance_name),'open');
 return query select v_booking,v_request,v_amount,p_currency;
end;
$$;
revoke all on function public.create_manual_plan_checkout(uuid,text,public.instance_runtime,public.billing_mode,char) from public,anon;
grant execute on function public.create_manual_plan_checkout(uuid,text,public.instance_runtime,public.billing_mode,char) to authenticated;

-- Payment review distinguishes a manual plan order from an ordinary wallet top-up.
create or replace function private.review_payment_request(p_request_id uuid,p_decision text,p_review_note text default null)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_request public.payment_requests%rowtype; v_wallet_id uuid; v_transaction_id uuid; v_booking_id uuid;
begin
 if v_actor is null then raise exception 'Authentication required'; end if;
 if not private.has_permission('payments.review') then raise exception 'Permission denied'; end if;
 if p_decision not in ('approve','reject') then raise exception 'Invalid decision'; end if;
 if p_review_note is not null and length(p_review_note)>1000 then raise exception 'Review note too long'; end if;
 select * into v_request from public.payment_requests where id=p_request_id for update;
 if not found then raise exception 'Payment request not found'; end if;
 if v_request.status not in ('pending','under_review') then raise exception 'Already reviewed'; end if;
 if v_request.method='manual' and v_request.provider_reference like 'plan-booking:%' then
  v_booking_id:=substring(v_request.provider_reference from length('plan-booking:')+1)::uuid;
  perform 1 from public.plan_bookings where id=v_booking_id and user_id=v_request.user_id for update;
  if not found then raise exception 'Related booking not found'; end if;
  update public.plan_bookings set status=case when p_decision='approve' then 'approved'::public.plan_booking_status else 'rejected'::public.plan_booking_status end,updated_at=now() where id=v_booking_id;
  update public.payment_requests set status=case when p_decision='approve' then 'approved'::public.payment_status else 'rejected'::public.payment_status end,reviewer_id=v_actor,reviewed_at=now(),review_note=nullif(trim(coalesce(p_review_note,'')),'') where id=v_request.id;
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(v_actor,'manual_plan_payment.'||p_decision,'plan_booking',v_booking_id::text,jsonb_build_object('payment_request_id',v_request.id,'user_id',v_request.user_id,'amount',v_request.amount,'currency',v_request.currency,'note',p_review_note));
  return null;
 end if;
 if p_decision='approve' then
  insert into public.wallets(user_id,currency) values(v_request.user_id,v_request.currency) on conflict(user_id,currency) do nothing;
  select id into v_wallet_id from public.wallets where user_id=v_request.user_id and currency=v_request.currency for update;
  v_transaction_id:=public.post_wallet_transaction(v_wallet_id,v_request.amount,'topup'::public.transaction_kind,'Approved manual wallet top-up','payment-request:'||v_request.id::text,v_request.id::text);
  update public.payment_requests set status='approved',reviewer_id=v_actor,reviewed_at=now(),review_note=nullif(trim(coalesce(p_review_note,'')),'') where id=v_request.id;
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(v_actor,'payment_request.approved','payment_request',v_request.id::text,jsonb_build_object('user_id',v_request.user_id,'amount',v_request.amount,'currency',v_request.currency,'wallet_transaction_id',v_transaction_id));
  return v_transaction_id;
 end if;
 update public.payment_requests set status='rejected',reviewer_id=v_actor,reviewed_at=now(),review_note=nullif(trim(coalesce(p_review_note,'')),'') where id=v_request.id;
 insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(v_actor,'payment_request.rejected','payment_request',v_request.id::text,jsonb_build_object('user_id',v_request.user_id,'reason',p_review_note));
 return null;
end;
$$;
revoke all on function private.review_payment_request(uuid,text,text) from public,anon;
grant execute on function private.review_payment_request(uuid,text,text) to authenticated;

-- Keep the SECURITY DEFINER implementation private; expose only an invoker wrapper.
alter function public.create_manual_plan_checkout(uuid,text,public.instance_runtime,public.billing_mode,char) set schema private;
revoke all on function private.create_manual_plan_checkout(uuid,text,public.instance_runtime,public.billing_mode,char) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.create_manual_plan_checkout(uuid,text,public.instance_runtime,public.billing_mode,char) to authenticated;
create or replace function public.create_manual_plan_checkout(p_plan_id uuid,p_instance_name text,p_runtime public.instance_runtime,p_billing_mode public.billing_mode,p_currency char)
returns table(booking_id uuid,payment_request_id uuid,amount numeric,currency char(3))
language sql security invoker set search_path=''
as $$ select * from private.create_manual_plan_checkout(p_plan_id,p_instance_name,p_runtime,p_billing_mode,p_currency); $$;
revoke all on function public.create_manual_plan_checkout(uuid,text,public.instance_runtime,public.billing_mode,char) from public,anon;
grant execute on function public.create_manual_plan_checkout(uuid,text,public.instance_runtime,public.billing_mode,char) to authenticated;
