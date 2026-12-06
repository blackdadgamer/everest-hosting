alter table public.instances
  add column if not exists started_at timestamptz,
  add column if not exists stopped_at timestamptz,
  add column if not exists last_health_check_at timestamptz;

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
                                     when 'deploy' then 'running'::public.instance_status
                                     else status end,
       started_at=case when v_command.command in ('start','restart','deploy') then now() else started_at end,
       stopped_at=case when v_command.command='stop' then now() else null end,
       last_health_check_at=now()
   where id=v_command.instance_id and node_id=p_node_id;
 end if;
end;
$$;
revoke all on function private.complete_agent_command(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function private.complete_agent_command(uuid,uuid,boolean,text) to service_role;

create or replace function private.report_agent_workload_status(p_node_id uuid,p_instance_id uuid,p_status text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role' then raise exception 'Service role required'; end if;
 if p_status not in ('running','stopped') then raise exception 'Invalid workload status'; end if;
 update public.instances
  set status=p_status::public.instance_status,
      started_at=case when p_status='running' and status<>'running' then now() else started_at end,
      stopped_at=case when p_status='stopped' and status<>'stopped' then now() else stopped_at end,
      last_health_check_at=now()
  where id=p_instance_id and node_id=p_node_id;
 if not found then raise exception 'Instance is not assigned to this node'; end if;
end;
$$;
revoke all on function private.report_agent_workload_status(uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.report_agent_workload_status(uuid,uuid,text) to service_role;
create or replace function public.report_agent_workload_status(p_node_id uuid,p_instance_id uuid,p_status text)
returns void language sql security invoker set search_path=''
as $$ select private.report_agent_workload_status(p_node_id,p_instance_id,p_status); $$;
revoke all on function public.report_agent_workload_status(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.report_agent_workload_status(uuid,uuid,text) to service_role;
grant usage on schema private to service_role;
