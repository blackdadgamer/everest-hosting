-- Fix service-role detection for Supabase projects that expose JWT claims
-- through request.jwt.claims rather than request.jwt.claim.role.
-- Keep the privileged functions restricted to service_role.
create or replace function private.claim_agent_commands(p_node_id uuid,p_limit integer default 10)
returns setof public.agent_commands
language plpgsql
security definer
set search_path=''
as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then
    raise exception 'Service role required';
  end if;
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

create or replace function private.complete_agent_command(
 p_node_id uuid,p_command_id uuid,p_success boolean,p_error text default null
) returns void
language plpgsql
security definer
set search_path=''
as $$
declare v_command public.agent_commands%rowtype;
begin
  if coalesce(auth.role(),'')<>'service_role' then
    raise exception 'Service role required';
  end if;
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

revoke all on function private.claim_agent_commands(uuid,integer) from public,anon,authenticated;
grant execute on function private.claim_agent_commands(uuid,integer) to service_role;
revoke all on function private.complete_agent_command(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function private.complete_agent_command(uuid,uuid,boolean,text) to service_role;
