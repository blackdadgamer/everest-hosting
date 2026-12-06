-- RBAC-aware payment request review and audited wallet crediting.
drop policy if exists payments_read_owner on public.payment_requests;
create policy payments_read_owner on public.payment_requests
for select to authenticated
using (
  user_id = (select auth.uid())
  or (select private.has_permission('payments.read_all'))
);

create or replace function private.review_payment_request(
  p_request_id uuid,
  p_decision text,
  p_review_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_request public.payment_requests%rowtype;
  v_wallet_id uuid;
  v_transaction_id uuid;
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  if not private.has_permission('payments.review') then raise exception 'Permission denied'; end if;
  if p_decision not in ('approve', 'reject') then raise exception 'Decision must be approve or reject'; end if;
  if p_review_note is not null and length(p_review_note) > 1000 then raise exception 'Review note is too long'; end if;

  select * into v_request
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found then raise exception 'Payment request not found'; end if;
  if v_request.status not in ('pending', 'under_review') then
    raise exception 'Payment request has already been reviewed';
  end if;

  if p_decision = 'approve' then
    insert into public.wallets(user_id, currency)
    values (v_request.user_id, v_request.currency)
    on conflict (user_id, currency) do nothing;

    select id into v_wallet_id
    from public.wallets
    where user_id = v_request.user_id and currency = v_request.currency
    for update;

    v_transaction_id := public.post_wallet_transaction(
      v_wallet_id,
      v_request.amount,
      'topup'::public.transaction_kind,
      'Approved manual wallet top-up',
      'payment-request:' || v_request.id::text,
      v_request.id::text
    );

    update public.payment_requests
    set status = 'approved', reviewer_id = v_actor, reviewed_at = now(),
        review_note = nullif(trim(coalesce(p_review_note, '')), '')
    where id = v_request.id;

    insert into public.audit_logs(actor_id, action, target_type, target_id, metadata)
    values (
      v_actor, 'payment_request.approved', 'payment_request', v_request.id::text,
      jsonb_build_object('user_id', v_request.user_id, 'amount', v_request.amount,
        'currency', v_request.currency, 'wallet_transaction_id', v_transaction_id)
    );
    return v_transaction_id;
  end if;

  update public.payment_requests
  set status = 'rejected', reviewer_id = v_actor, reviewed_at = now(),
      review_note = nullif(trim(coalesce(p_review_note, '')), '')
  where id = v_request.id;

  insert into public.audit_logs(actor_id, action, target_type, target_id, metadata)
  values (
    v_actor, 'payment_request.rejected', 'payment_request', v_request.id::text,
    jsonb_build_object('user_id', v_request.user_id, 'reason', p_review_note)
  );
  return null;
end;
$$;

revoke all on function private.review_payment_request(uuid, text, text) from public, anon;
grant execute on function private.review_payment_request(uuid, text, text) to authenticated;

create or replace function public.review_payment_request(
  p_request_id uuid,
  p_decision text,
  p_review_note text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.review_payment_request(p_request_id, p_decision, p_review_note);
$$;

revoke all on function public.review_payment_request(uuid, text, text) from public, anon;
grant execute on function public.review_payment_request(uuid, text, text) to authenticated;
