-- Managed hosting control plane: approved bookings become instance records,
-- customers enqueue lifecycle actions, and enrolled agents claim/complete commands.
alter table public.plan_bookings
  add column if not exists instance_id uuid references public.instances(id) on delete set null;

alter table public.compute_nodes
  add column if not exists agent_token_hash text,
  add column if not exists agent_token_last4 text,
  add column if not exists last_seen_ip inet;

alter table public.agent_commands
  add column if not exists error_message text,
  add column if not exists expires_at timestamptz default (now() + interval '10 minutes');

create unique index if not exists compute_nodes_agent_token_hash_unique
  on public.compute_nodes(agent_token_hash) where agent_token_hash is not null;
create index if not exists agent_commands_claim_idx
  on public.agent_commands(node_id,status,created_at)
  where status='queued';

create or replace function private.materialize_approved_plan_booking()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare v_instance_id uuid;
begin
  if new.status='approved' and (tg_op='INSERT' or old.status is distinct from 'approved') then
    if new.instance_id is null then
      insert into public.instances(user_id,plan_id,name,runtime,status,billing_mode,currency)
      values(new.user_id,new.plan_id,new.instance_name,new.runtime,'provisioning',new.billing_mode,new.currency)
      returning id into v_instance_id;
      new.instance_id:=v_instance_id;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.materialize_approved_plan_booking() from public,anon,authenticated;
drop trigger if exists plan_booking_materialize_approved on public.plan_bookings;
create trigger plan_booking_materialize_approved
before insert or update of status on public.plan_bookings
for each row execute function private.materialize_approved_plan_booking();

-- Backfill approved orders created before this lifecycle trigger existed.
do $$
declare r record; v_instance uuid;
begin
  for r in select * from public.plan_bookings where status='approved' and instance_id is null loop
    insert into public.instances(user_id,plan_id,name,runtime,status,billing_mode,currency,created_at)
    values(r.user_id,r.plan_id,r.instance_name,r.runtime,'provisioning',r.billing_mode,r.currency,r.created_at)
    returning id into v_instance;
    update public.plan_bookings set instance_id=v_instance where id=r.id and instance_id is null;
  end loop;
end;
$$;

create or replace function private.request_instance_action(p_instance_id uuid,p_command text)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare v_instance public.instances%rowtype; v_command_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_command not in ('start','stop','restart','collect_logs') then raise exception 'Unsupported instance action'; end if;
  select * into v_instance from public.instances
   where id=p_instance_id and user_id=auth.uid()
   for update;
  if not found then raise exception 'Instance not found'; end if;
  if v_instance.node_id is null then raise exception 'Instance is awaiting host assignment'; end if;
  if v_instance.status in ('provisioning','failed','suspended','deleting') then
    raise exception 'Instance is not ready for this action';
  end if;
  if p_command='start' and v_instance.status not in ('stopped') then raise exception 'Only stopped instances can be started'; end if;
  if p_command='stop' and v_instance.status not in ('running') then raise exception 'Only running instances can be stopped'; end if;
  if p_command='restart' and v_instance.status not in ('running','stopped') then raise exception 'Instance cannot be restarted now'; end if;
  if exists(select 1 from public.agent_commands c where c.instance_id=p_instance_id and c.status in ('queued','claimed')) then
    raise exception 'An action is already in progress';
  end if;
  insert into public.agent_commands(node_id,instance_id,command,payload,status,expires_at)
  values(v_instance.node_id,p_instance_id,p_command,'{}'::jsonb,'queued',now()+interval '10 minutes')
  returning id into v_command_id;
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata)
  values(auth.uid(),'instance.action_requested','instance',p_instance_id::text,jsonb_build_object('command',p_command,'command_id',v_command_id));
  return v_command_id;
end;
$$;
revoke all on function private.request_instance_action(uuid,text) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.request_instance_action(uuid,text) to authenticated;
create or replace function public.request_instance_action(p_instance_id uuid,p_command text)
returns uuid language sql security invoker set search_path=''
as $$ select private.request_instance_action(p_instance_id,p_command); $$;
revoke all on function public.request_instance_action(uuid,text) from public,anon;
grant execute on function public.request_instance_action(uuid,text) to authenticated;

create or replace function private.claim_agent_commands(p_node_id uuid,p_limit integer default 10)
returns setof public.agent_commands
language plpgsql
security definer
set search_path=''
as $$
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role' then raise exception 'Service role required'; end if;
  return query
  with picked as (
    select id from public.agent_commands
    where node_id=p_node_id and status='queued'
      and (expires_at is null or expires_at>now())
    order by created_at
    for update skip locked
    limit greatest(1,least(coalesce(p_limit,10),25))
  )
  update public.agent_commands c
     set status='claimed',claimed_at=now()
    from picked
   where c.id=picked.id
  returning c.*;
end;
$$;
revoke all on function private.claim_agent_commands(uuid,integer) from public,anon,authenticated;
grant execute on function private.claim_agent_commands(uuid,integer) to service_role;

create or replace function private.complete_agent_command(
 p_node_id uuid,p_command_id uuid,p_success boolean,p_error text default null
) returns void
language plpgsql
security definer
set search_path=''
as $$
declare v_command public.agent_commands%rowtype;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role' then raise exception 'Service role required'; end if;
  select * into v_command from public.agent_commands
   where id=p_command_id and node_id=p_node_id and status='claimed'
   for update;
  if not found then raise exception 'Claimed command not found'; end if;
  update public.agent_commands
     set status=case when p_success then 'succeeded' else 'failed' end,
         error_message=case when p_success then null else left(coalesce(p_error,'Host agent reported failure'),1000) end,
         completed_at=now()
   where id=p_command_id;
  if p_success and v_command.instance_id is not null then
    update public.instances
       set status=case v_command.command when 'start' then 'running'::public.instance_status
                                         when 'stop' then 'stopped'::public.instance_status
                                         when 'restart' then 'running'::public.instance_status
                                         else status end
     where id=v_command.instance_id and node_id=p_node_id;
  end if;
end;
$$;
revoke all on function private.complete_agent_command(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function private.complete_agent_command(uuid,uuid,boolean,text) to service_role;

create or replace function public.claim_agent_commands(p_node_id uuid,p_limit integer default 10)
returns setof public.agent_commands language sql security invoker set search_path=''
as $$ select * from private.claim_agent_commands(p_node_id,p_limit); $$;
revoke all on function public.claim_agent_commands(uuid,integer) from public,anon,authenticated;
grant execute on function public.claim_agent_commands(uuid,integer) to service_role;

create or replace function public.complete_agent_command(p_node_id uuid,p_command_id uuid,p_success boolean,p_error text default null)
returns void language sql security invoker set search_path=''
as $$ select private.complete_agent_command(p_node_id,p_command_id,p_success,p_error); $$;
revoke all on function public.complete_agent_command(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.complete_agent_command(uuid,uuid,boolean,text) to service_role;

-- The outbound agent API invokes the public invoker wrappers using the service-role key.
grant usage on schema private to service_role;
grant execute on function public.claim_agent_commands(uuid,integer) to service_role;
grant execute on function public.complete_agent_command(uuid,uuid,boolean,text) to service_role;
