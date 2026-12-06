create type public.plan_booking_status as enum ('pending','approved','rejected','cancelled');

create table public.plan_bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid not null references public.compute_plans(id) on delete restrict,
  instance_name text not null check (char_length(instance_name) between 2 and 48),
  runtime public.instance_runtime not null,
  billing_mode public.billing_mode not null,
  currency char(3) not null check (currency in ('NPR','USD','INR')),
  status public.plan_booking_status not null default 'pending',
  customer_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index plan_bookings_user_created_idx on public.plan_bookings(user_id, created_at desc);
alter table public.plan_bookings enable row level security;

create policy plan_bookings_read_owner on public.plan_bookings
for select to authenticated using (user_id = (select auth.uid()));

create policy plan_bookings_create_owner on public.plan_bookings
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and status = 'pending'
  and exists (
    select 1 from public.compute_plans p
    where p.id = plan_id and p.is_active = true
  )
);

grant select, insert on public.plan_bookings to authenticated;
