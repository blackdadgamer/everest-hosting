-- Everest Hosting hardening: relational ownership, indexes, timestamps, and function ACLs.
-- Keep platform-managed event trigger, but prevent API roles from invoking it as an RPC.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- Cover foreign keys used for joins and parent-row deletes.
create index if not exists instances_node_id_idx on public.instances(node_id);
create index if not exists instances_plan_id_idx on public.instances(plan_id);
create index if not exists deployments_instance_id_idx on public.instance_deployments(instance_id);
create index if not exists deployments_user_created_idx on public.instance_deployments(user_id, created_at desc);
create index if not exists wallet_transactions_wallet_id_idx on public.wallet_transactions(wallet_id);
create index if not exists usage_sessions_instance_id_idx on public.usage_sessions(instance_id);
create index if not exists usage_sessions_node_id_idx on public.usage_sessions(node_id);
create index if not exists usage_sessions_user_started_idx on public.usage_sessions(user_id, started_at desc);
create index if not exists payment_requests_user_created_idx on public.payment_requests(user_id, created_at desc);
create index if not exists payment_requests_reviewer_id_idx on public.payment_requests(reviewer_id);
create index if not exists billing_tickets_user_created_idx on public.billing_tickets(user_id, created_at desc);
create index if not exists billing_tickets_payment_request_id_idx on public.billing_tickets(payment_request_id);
create index if not exists audit_logs_actor_created_idx on public.audit_logs(actor_id, created_at desc);
create index if not exists agent_heartbeats_node_reported_idx on public.agent_heartbeats(node_id, reported_at desc);
create index if not exists agent_commands_node_status_created_idx on public.agent_commands(node_id, status, created_at);
create index if not exists agent_commands_instance_id_idx on public.agent_commands(instance_id);

-- Prevent a deployment/usage row from claiming another customer's instance.
alter table public.instances add constraint instances_id_user_unique unique(id,user_id);
alter table public.instance_deployments
  add constraint deployments_instance_owner_fkey
  foreign key(instance_id,user_id) references public.instances(id,user_id) on delete cascade;
alter table public.usage_sessions
  add constraint usage_instance_owner_fkey
  foreign key(instance_id,user_id) references public.instances(id,user_id) on delete cascade;

-- Ensure ledger rows cannot point at a different user's wallet or a different currency.
alter table public.wallets add constraint wallets_id_user_currency_unique unique(id,user_id,currency);
alter table public.wallet_transactions
  add constraint wallet_transaction_owner_currency_fkey
  foreign key(wallet_id,user_id,currency) references public.wallets(id,user_id,currency);

-- Consistent updated_at behavior.
create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path=''
as $$ begin new.updated_at=now(); return new; end; $$;
revoke all on function private.set_updated_at() from public, anon, authenticated;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function private.set_updated_at();
drop trigger if exists wallets_set_updated_at on public.wallets;
create trigger wallets_set_updated_at before update on public.wallets
for each row execute function private.set_updated_at();
drop trigger if exists instances_set_updated_at on public.instances;
create trigger instances_set_updated_at before update on public.instances
for each row execute function private.set_updated_at();
drop trigger if exists billing_tickets_set_updated_at on public.billing_tickets;
create trigger billing_tickets_set_updated_at before update on public.billing_tickets
for each row execute function private.set_updated_at();

-- Keep profile contact/display fields synchronized with Supabase Auth changes.
create or replace function private.sync_profile_from_auth()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  update public.profiles
     set email=coalesce(new.email,''),
         display_name=coalesce(new.raw_user_meta_data->>'display_name',display_name)
   where id=new.id;
  return new;
end;
$$;
revoke all on function private.sync_profile_from_auth() from public, anon, authenticated;
drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated after update of email, raw_user_meta_data on auth.users
for each row execute function private.sync_profile_from_auth();
