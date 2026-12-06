-- Everest Hosting schema v1. Apply only to the dedicated Hosting Supabase project.
create extension if not exists pgcrypto;
create schema if not exists private;

create type public.platform_role as enum ('customer','support','admin');
create type public.instance_runtime as enum ('nodejs','python');
create type public.instance_status as enum ('provisioning','running','stopped','restarting','failed','suspended','deleting');
create type public.billing_mode as enum ('hourly','monthly');
create type public.payment_status as enum ('pending','under_review','approved','rejected','cancelled');
create type public.transaction_kind as enum ('topup','compute_charge','refund','adjustment','subscription_charge');

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 email text not null, display_name text,
 role public.platform_role not null default 'customer',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.wallets (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 currency char(3) not null check(currency in ('NPR','USD','INR')),
 balance numeric(14,2) not null default 0 check(balance>=0),
 updated_at timestamptz not null default now(), unique(user_id,currency)
);
create table public.compute_plans (
 id uuid primary key default gen_random_uuid(), name text not null, slug text not null unique,
 description text, memory_mb integer not null check(memory_mb>=128),
 cpu_millicores integer not null check(cpu_millicores>=100),
 hourly_rate_npr numeric(12,4) not null default 0 check(hourly_rate_npr>=0),
 monthly_rate_npr numeric(12,2) not null default 0 check(monthly_rate_npr>=0),
 hourly_rate_usd numeric(12,4) not null default 0 check(hourly_rate_usd>=0),
 monthly_rate_usd numeric(12,2) not null default 0 check(monthly_rate_usd>=0),
 hourly_rate_inr numeric(12,4) not null default 0 check(hourly_rate_inr>=0),
 monthly_rate_inr numeric(12,2) not null default 0 check(monthly_rate_inr>=0),
 is_active boolean not null default false, created_at timestamptz not null default now()
);
create table public.compute_nodes (
 id uuid primary key default gen_random_uuid(), name text not null unique,
 region text not null default 'NP',
 status text not null default 'offline' check(status in ('online','degraded','offline','maintenance')),
 agent_version text, total_memory_mb integer, available_memory_mb integer,
 cpu_percent numeric(5,2), temperature_c numeric(5,2), last_heartbeat_at timestamptz,
 created_at timestamptz not null default now()
);
create table public.instances (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 node_id uuid references public.compute_nodes(id) on delete set null,
 plan_id uuid references public.compute_plans(id) on delete set null,
 name text not null check(char_length(name) between 2 and 48),
 runtime public.instance_runtime not null, status public.instance_status not null default 'provisioning',
 billing_mode public.billing_mode not null default 'hourly',
 currency char(3) not null check(currency in ('NPR','USD','INR')),
 entrypoint text, repository_url text, storage_bytes bigint not null default 0 check(storage_bytes>=0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index instances_user_created_idx on public.instances(user_id,created_at desc);
create index instances_status_idx on public.instances(status);
create table public.instance_deployments (
 id uuid primary key default gen_random_uuid(), instance_id uuid not null references public.instances(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 source_type text not null check(source_type in ('zip','github')), source_reference text,
 status text not null default 'queued' check(status in ('queued','building','succeeded','failed','cancelled')),
 build_log_ref text, created_at timestamptz not null default now(), finished_at timestamptz
);
create table public.wallet_transactions (
 id uuid primary key default gen_random_uuid(), wallet_id uuid not null references public.wallets(id),
 user_id uuid not null references public.profiles(id), kind public.transaction_kind not null,
 amount numeric(14,2) not null check(amount<>0), currency char(3) not null check(currency in ('NPR','USD','INR')),
 reference text, description text, idempotency_key text unique, created_at timestamptz not null default now()
);
create index wallet_transactions_user_created_idx on public.wallet_transactions(user_id,created_at desc);
create table public.usage_sessions (
 id uuid primary key default gen_random_uuid(), instance_id uuid not null references public.instances(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 node_id uuid references public.compute_nodes(id) on delete set null,
 started_at timestamptz not null, ended_at timestamptz,
 metered_seconds bigint not null default 0 check(metered_seconds>=0),
 rate_per_hour numeric(14,6) not null check(rate_per_hour>=0),
 currency char(3) not null check(currency in ('NPR','USD','INR')),
 amount numeric(14,4) not null default 0 check(amount>=0), reconciled_at timestamptz,
 created_at timestamptz not null default now(), check(ended_at is null or ended_at>=started_at)
);
create table public.payment_requests (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 amount numeric(14,2) not null check(amount>0), currency char(3) not null check(currency in ('NPR','USD','INR')),
 method text not null, provider_reference text, proof_object_path text,
 status public.payment_status not null default 'pending',
 reviewer_id uuid references public.profiles(id), review_note text, reviewed_at timestamptz,
 created_at timestamptz not null default now()
);
create table public.billing_tickets (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 payment_request_id uuid references public.payment_requests(id) on delete set null,
 external_ticket_url text, discord_ticket_id text, subject text not null,
 status text not null default 'open' check(status in ('open','waiting','resolved','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.audit_logs (
 id uuid primary key default gen_random_uuid(), actor_id uuid references public.profiles(id),
 action text not null, target_type text not null, target_id text,
 metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table public.agent_heartbeats (
 id bigint generated always as identity primary key, node_id uuid not null references public.compute_nodes(id) on delete cascade,
 agent_instance_id text not null, reported_at timestamptz not null default now(),
 cpu_percent numeric(5,2), memory_used_mb integer, memory_total_mb integer,
 temperature_c numeric(5,2), active_instances integer not null default 0
);
create table public.agent_commands (
 id uuid primary key default gen_random_uuid(), node_id uuid not null references public.compute_nodes(id) on delete cascade,
 instance_id uuid references public.instances(id) on delete cascade,
 command text not null check(command in ('deploy','start','stop','restart','delete','collect_logs')),
 payload jsonb not null default '{}'::jsonb,
 status text not null default 'queued' check(status in ('queued','claimed','succeeded','failed','expired')),
 created_at timestamptz not null default now(), claimed_at timestamptz, completed_at timestamptz
);

create or replace function private.is_platform_admin()
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'); $$;
revoke all on function private.is_platform_admin() from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.is_platform_admin() to authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into public.profiles(id,email,display_name)
 values(new.id,coalesce(new.email,''),coalesce(new.raw_user_meta_data->>'display_name',''));
 insert into public.wallets(user_id,currency,balance) values(new.id,'NPR',0),(new.id,'USD',0),(new.id,'INR',0);
 return new;
end;
$$;
revoke all on function public.handle_new_user() from public,anon,authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.compute_plans enable row level security;
alter table public.compute_nodes enable row level security;
alter table public.instances enable row level security;
alter table public.instance_deployments enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.usage_sessions enable row level security;
alter table public.payment_requests enable row level security;
alter table public.billing_tickets enable row level security;
alter table public.audit_logs enable row level security;
alter table public.agent_heartbeats enable row level security;
alter table public.agent_commands enable row level security;

create policy profiles_read_self_admin on public.profiles for select to authenticated using(id=(select auth.uid()) or (select private.is_platform_admin()));
create policy wallets_read_self_admin on public.wallets for select to authenticated using(user_id=(select auth.uid()) or (select private.is_platform_admin()));
create policy plans_read_active on public.compute_plans for select to authenticated using(is_active or (select private.is_platform_admin()));
create policy nodes_admin_read on public.compute_nodes for select to authenticated using((select private.is_platform_admin()));
create policy instances_read_owner_admin on public.instances for select to authenticated using(user_id=(select auth.uid()) or (select private.is_platform_admin()));
create policy deployments_read_owner on public.instance_deployments for select to authenticated using(user_id=(select auth.uid()) or (select private.is_platform_admin()));
create policy transactions_read_owner on public.wallet_transactions for select to authenticated using(user_id=(select auth.uid()) or (select private.is_platform_admin()));
create policy usage_read_owner on public.usage_sessions for select to authenticated using(user_id=(select auth.uid()) or (select private.is_platform_admin()));
create policy payments_read_owner on public.payment_requests for select to authenticated using(user_id=(select auth.uid()) or (select private.is_platform_admin()));
create policy payments_submit_pending on public.payment_requests for insert to authenticated with check(user_id=(select auth.uid()) and status='pending' and reviewer_id is null and reviewed_at is null);
create policy tickets_read_owner on public.billing_tickets for select to authenticated using(user_id=(select auth.uid()) or (select private.is_platform_admin()));
create policy tickets_create_owner on public.billing_tickets for insert to authenticated with check(user_id=(select auth.uid()) and status='open');
create policy audit_admin_read on public.audit_logs for select to authenticated using((select private.is_platform_admin()));
create policy heartbeats_admin_read on public.agent_heartbeats for select to authenticated using((select private.is_platform_admin()));
create policy commands_admin_read on public.agent_commands for select to authenticated using((select private.is_platform_admin()));

grant usage on schema public to authenticated;
grant select on public.profiles,public.wallets,public.compute_plans,public.compute_nodes,public.instances,public.instance_deployments,public.wallet_transactions,public.usage_sessions,public.payment_requests,public.billing_tickets,public.audit_logs,public.agent_heartbeats,public.agent_commands to authenticated;
grant insert on public.payment_requests,public.billing_tickets to authenticated;
-- No customer write access to balances, ledger, plans, node state, instance state, agent commands or audit records.
