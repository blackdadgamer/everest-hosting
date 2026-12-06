-- Everest Hosting production foundation: normalized RBAC, support, wallet ledger, and subscriptions.
-- Roles are assigned only by trusted server/database operators; customers cannot edit these tables.

create table public.platform_roles (
  id smallint generated always as identity primary key,
  slug text not null unique check (slug in ('customer','supervisor','admin')),
  label text not null,
  created_at timestamptz not null default now()
);

create table public.platform_permissions (
  id smallint generated always as identity primary key,
  permission_key text not null unique,
  description text not null
);

create table public.role_permissions (
  role_id smallint not null references public.platform_roles(id) on delete cascade,
  permission_id smallint not null references public.platform_permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id smallint not null references public.platform_roles(id) on delete restrict,
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (user_id, role_id)
);
create index user_roles_role_user_idx on public.user_roles(role_id,user_id);

insert into public.platform_roles(slug,label) values
 ('customer','Customer'),('supervisor','Supervisor'),('admin','Administrator')
on conflict (slug) do nothing;

insert into public.platform_permissions(permission_key,description) values
 ('account.read','Read own account'),
 ('wallet.read','Read own wallet and ledger'),
 ('wallet.topup','Create own top-up requests'),
 ('billing.read_own','Read own billing and subscriptions'),
 ('tickets.create','Create support tickets'),
 ('tickets.read_own','Read own support tickets'),
 ('tickets.read_all','Read all support tickets'),
 ('tickets.manage','Assign, respond to, and resolve support tickets'),
 ('users.read_limited','Read limited customer identity for support'),
 ('users.read_all','Read all customer accounts'),
 ('instances.read_own','Read own instances'),
 ('instances.read_all','Read all instances'),
 ('instances.manage','Manage customer instances'),
 ('nodes.read_all','Read compute node health'),
 ('payments.read_all','Read payment operations'),
 ('payments.review','Review and reconcile payments'),
 ('wallet.adjust','Perform audited wallet adjustments'),
 ('subscriptions.manage_own','Manage own subscription preferences'),
 ('subscriptions.manage_all','Manage platform subscriptions'),
 ('roles.manage','Assign and revoke staff roles'),
 ('audit.read_all','Read platform audit events'),
 ('platform.admin','Full platform administration')
on conflict (permission_key) do nothing;

-- Customer defaults.
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.platform_roles r cross join public.platform_permissions p
where r.slug='customer' and p.permission_key in
 ('account.read','wallet.read','wallet.topup','billing.read_own','tickets.create',
  'tickets.read_own','instances.read_own','subscriptions.manage_own')
on conflict do nothing;

-- Supervisors handle support and operational triage, but not money or role assignment.
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.platform_roles r cross join public.platform_permissions p
where r.slug='supervisor' and p.permission_key in
 ('account.read','wallet.read','billing.read_own','tickets.create','tickets.read_own',
  'tickets.read_all','tickets.manage','users.read_limited','instances.read_all','nodes.read_all')
on conflict do nothing;

-- Admin receives the full permission catalogue.
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.platform_roles r cross join public.platform_permissions p
where r.slug='admin'
on conflict do nothing;

-- Existing users become customers; no existing account is silently promoted.
insert into public.user_roles(user_id,role_id)
select p.id,r.id from public.profiles p cross join public.platform_roles r
where r.slug='customer'
on conflict do nothing;

create or replace function private.has_permission(requested_permission text)
returns boolean
language sql stable security definer set search_path=''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id=ur.role_id
    join public.platform_permissions pp on pp.id=rp.permission_id
    where ur.user_id=(select auth.uid())
      and pp.permission_key=requested_permission
  );
$$;
revoke all on function private.has_permission(text) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.has_permission(text) to authenticated;

create or replace function private.is_platform_admin()
returns boolean language sql stable security definer set search_path=''
as $$ select private.has_permission('platform.admin'); $$;
revoke all on function private.is_platform_admin() from public,anon;
grant execute on function private.is_platform_admin() to authenticated;

create or replace function private.assign_default_customer_role()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  insert into public.user_roles(user_id,role_id)
  select new.id,r.id from public.platform_roles r where r.slug='customer'
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function private.assign_default_customer_role() from public,anon,authenticated;
drop trigger if exists on_profile_assign_customer_role on public.profiles;
create trigger on_profile_assign_customer_role after insert on public.profiles
for each row execute function private.assign_default_customer_role();

-- A narrow self-service identity function avoids exposing role catalogue tables.
create or replace function public.current_user_access()
returns jsonb
language sql stable security definer set search_path=''
as $$
  select jsonb_build_object(
    'roles', coalesce((
      select jsonb_agg(r.slug order by r.slug)
      from public.user_roles ur join public.platform_roles r on r.id=ur.role_id
      where ur.user_id=(select auth.uid())
    ), '[]'::jsonb),
    'permissions', coalesce((
      select jsonb_agg(distinct p.permission_key order by p.permission_key)
      from public.user_roles ur
      join public.role_permissions rp on rp.role_id=ur.role_id
      join public.platform_permissions p on p.id=rp.permission_id
      where ur.user_id=(select auth.uid())
    ), '[]'::jsonb)
  );
$$;
revoke all on function public.current_user_access() from public,anon;
grant execute on function public.current_user_access() to authenticated;

-- Never allow a customer or browser session to alter role assignments or permission definitions.
alter table public.platform_roles enable row level security;
alter table public.platform_permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;
revoke all on public.platform_roles,public.platform_permissions,public.role_permissions,public.user_roles from public,anon,authenticated;

-- Extend staff read scopes while retaining customer ownership policies.
create policy profiles_read_staff on public.profiles for select to authenticated
using ((select private.has_permission('users.read_all')) or (select private.has_permission('users.read_limited')));
create policy instances_read_staff on public.instances for select to authenticated
using ((select private.has_permission('instances.read_all')));
create policy tickets_read_staff on public.billing_tickets for select to authenticated
using ((select private.has_permission('tickets.read_all')));

-- Dedicated support ticket threads. Customers can only create/read their own.
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null check (char_length(subject) between 5 and 140),
  category text not null default 'general' check (category in ('general','deployment','billing','account','security')),
  status text not null default 'open' check (status in ('open','in_progress','waiting_customer','resolved','closed')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_owner_created_idx on public.support_tickets(user_id,created_at desc);
create index support_tickets_staff_queue_idx on public.support_tickets(status,priority,created_at);

create table public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete restrict,
  body text not null check (char_length(body) between 1 and 12000),
  staff_only boolean not null default false,
  created_at timestamptz not null default now()
);
create index support_ticket_messages_thread_idx on public.support_ticket_messages(ticket_id,created_at);

alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;
create policy support_tickets_read_owner on public.support_tickets for select to authenticated
using (user_id=(select auth.uid()));
create policy support_tickets_read_staff on public.support_tickets for select to authenticated
using ((select private.has_permission('tickets.read_all')));
create policy support_tickets_create_owner on public.support_tickets for insert to authenticated
with check (user_id=(select auth.uid()) and status='open' and priority='normal' and assigned_to is null);
create policy support_tickets_update_staff on public.support_tickets for update to authenticated
using ((select private.has_permission('tickets.manage')))
with check ((select private.has_permission('tickets.manage')));
create policy support_messages_read_customer on public.support_ticket_messages for select to authenticated
using (
  staff_only=false and exists (
    select 1 from public.support_tickets t
    where t.id=ticket_id and t.user_id=(select auth.uid())
  )
);
create policy support_messages_read_staff on public.support_ticket_messages for select to authenticated
using ((select private.has_permission('tickets.read_all')));
create policy support_messages_insert_customer on public.support_ticket_messages for insert to authenticated
with check (
  author_id=(select auth.uid()) and staff_only=false and exists (
    select 1 from public.support_tickets t
    where t.id=ticket_id and t.user_id=(select auth.uid()) and t.status not in ('resolved','closed')
  )
);
create policy support_messages_insert_staff on public.support_ticket_messages for insert to authenticated
with check (author_id=(select auth.uid()) and (select private.has_permission('tickets.manage')));
grant select,insert on public.support_tickets,public.support_ticket_messages to authenticated;
grant update(status,priority,assigned_to) on public.support_tickets to authenticated;

create trigger support_tickets_set_updated_at before update on public.support_tickets
for each row execute function private.set_updated_at();

-- Payment intents are provider-neutral. Only trusted server code can create or settle them.
create table public.payment_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('esewa','khalti','paypal','card','manual')),
  amount numeric(14,2) not null check (amount>0),
  currency char(3) not null check (currency in ('NPR','USD','INR')),
  status text not null default 'pending' check (status in ('pending','processing','succeeded','failed','cancelled','refunded')),
  provider_reference text,
  idempotency_key text not null unique,
  wallet_id uuid references public.wallets(id),
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  expires_at timestamptz
);
create unique index payment_intents_provider_ref_idx on public.payment_intents(provider,provider_reference)
where provider_reference is not null;
create index payment_intents_user_created_idx on public.payment_intents(user_id,created_at desc);
alter table public.payment_intents enable row level security;
create policy payment_intents_read_owner on public.payment_intents for select to authenticated
using (user_id=(select auth.uid()));
create policy payment_intents_read_finance on public.payment_intents for select to authenticated
using ((select private.has_permission('payments.read_all')));
grant select on public.payment_intents to authenticated;

create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('esewa','khalti','paypal','card')),
  provider_event_id text not null,
  event_type text not null,
  payload_digest text not null,
  signature_verified boolean not null default false,
  processed_at timestamptz,
  processing_error text,
  received_at timestamptz not null default now(),
  unique(provider,provider_event_id)
);
alter table public.payment_webhook_events enable row level security;
revoke all on public.payment_webhook_events from public,anon,authenticated;

-- Subscription catalogue and lifecycle records; no gateway is enabled by this schema alone.
create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  interval text not null check (interval in ('month','year')),
  amount numeric(14,2) not null check (amount>0),
  currency char(3) not null check (currency in ('NPR','USD','INR')),
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid not null references public.subscription_plans(id),
  status text not null default 'pending' check (status in ('pending','active','past_due','cancelled','expired')),
  provider text check (provider in ('esewa','khalti','paypal','card','manual','wallet')),
  provider_subscription_ref text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_user_created_idx on public.subscriptions(user_id,created_at desc);
create index subscriptions_status_period_idx on public.subscriptions(status,current_period_end);
create table public.subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(14,2) not null check (amount>0),
  currency char(3) not null check (currency in ('NPR','USD','INR')),
  status text not null default 'draft' check (status in ('draft','open','paid','void','uncollectible')),
  period_start timestamptz,
  period_end timestamptz,
  payment_intent_id uuid references public.payment_intents(id),
  issued_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index subscription_invoices_user_created_idx on public.subscription_invoices(user_id,created_at desc);
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_invoices enable row level security;
create policy subscription_plans_read_active on public.subscription_plans for select to authenticated
using (is_active or (select private.is_platform_admin()));
create policy subscriptions_read_owner on public.subscriptions for select to authenticated
using (user_id=(select auth.uid()));
create policy subscriptions_read_finance on public.subscriptions for select to authenticated
using ((select private.has_permission('subscriptions.manage_all')));
create policy invoices_read_owner on public.subscription_invoices for select to authenticated
using (user_id=(select auth.uid()));
create policy invoices_read_finance on public.subscription_invoices for select to authenticated
using ((select private.has_permission('subscriptions.manage_all')));
grant select on public.subscription_plans,public.subscriptions,public.subscription_invoices to authenticated;

create trigger subscriptions_set_updated_at before update on public.subscriptions
for each row execute function private.set_updated_at();

-- Immutable append-only ledger. Corrections are new compensating entries, never edits/deletes.
create or replace function private.reject_wallet_ledger_mutation()
returns trigger language plpgsql set search_path=''
as $$ begin raise exception 'Wallet ledger rows are immutable; post a compensating transaction.'; end; $$;
revoke all on function private.reject_wallet_ledger_mutation() from public,anon,authenticated;
drop trigger if exists wallet_transactions_immutable on public.wallet_transactions;
create trigger wallet_transactions_immutable before update or delete on public.wallet_transactions
for each row execute function private.reject_wallet_ledger_mutation();

-- The only supported balance mutation primitive. Call from trusted server code with the service role.
create or replace function public.post_wallet_transaction(
  p_wallet_id uuid,
  p_amount numeric,
  p_kind public.transaction_kind,
  p_description text,
  p_idempotency_key text,
  p_reference text default null
)
returns uuid
language plpgsql
set search_path=''
as $$
declare
  v_wallet public.wallets%rowtype;
  v_existing uuid;
  v_transaction_id uuid;
begin
  if p_amount=0 or p_amount is null then raise exception 'Transaction amount must be non-zero'; end if;
  if p_idempotency_key is null or length(p_idempotency_key)<8 then raise exception 'A stable idempotency key is required'; end if;

  select * into v_wallet from public.wallets where id=p_wallet_id for update;
  if not found then raise exception 'Wallet not found'; end if;

  select id into v_existing from public.wallet_transactions where idempotency_key=p_idempotency_key;
  if v_existing is not null then return v_existing; end if;

  if v_wallet.balance+p_amount<0 then raise exception 'Insufficient wallet funds'; end if;

  insert into public.wallet_transactions(wallet_id,user_id,kind,amount,currency,reference,description,idempotency_key)
  values(v_wallet.id,v_wallet.user_id,p_kind,p_amount,v_wallet.currency,p_reference,p_description,p_idempotency_key)
  returning id into v_transaction_id;

  update public.wallets set balance=balance+p_amount where id=v_wallet.id;
  return v_transaction_id;
end;
$$;
revoke all on function public.post_wallet_transaction(uuid,numeric,public.transaction_kind,text,text,text) from public,anon,authenticated;
grant execute on function public.post_wallet_transaction(uuid,numeric,public.transaction_kind,text,text,text) to service_role;

-- Profile users may edit only their display name, never their email or authorization fields.
create policy profiles_update_self on public.profiles for update to authenticated
using (id=(select auth.uid()))
with check (id=(select auth.uid()));
grant update(display_name) on public.profiles to authenticated;

-- Service-only write surfaces: no browser inserts/updates/deletes for payments, subscriptions, or financial ledger.
grant select on public.payment_intents,public.subscriptions,public.subscription_invoices to authenticated;
