-- Capacity-aware host assignment. Capacity values are operator-entered after host validation.
alter table public.compute_nodes
  add column if not exists cpu_capacity_millicores integer not null default 1000 check(cpu_capacity_millicores>=100),
  add column if not exists cpu_allocated_millicores integer not null default 0 check(cpu_allocated_millicores>=0),
  add column if not exists reserved_memory_mb integer not null default 512 check(reserved_memory_mb>=0),
  add column if not exists allocated_memory_mb integer not null default 0 check(allocated_memory_mb>=0);

create or replace function private.assign_instance_to_node(p_instance_id uuid,p_node_id uuid)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare
 v_instance public.instances%rowtype;
 v_plan public.compute_plans%rowtype;
 v_node public.compute_nodes%rowtype;
begin
 if auth.uid() is null or not private.is_platform_admin() then raise exception 'Administrator permission required'; end if;
 select * into v_instance from public.instances where id=p_instance_id for update;
 if not found then raise exception 'Instance not found'; end if;
 if v_instance.node_id is not null then raise exception 'Instance already has a host assignment'; end if;
 if v_instance.status<>'provisioning' then raise exception 'Only provisioning instances can be assigned'; end if;
 select * into v_plan from public.compute_plans where id=v_instance.plan_id;
 if not found then raise exception 'Compute plan not found'; end if;
 select * into v_node from public.compute_nodes where id=p_node_id for update;
 if not found or v_node.status<>'online' or v_node.last_heartbeat_at is null or v_node.last_heartbeat_at<now()-interval '90 seconds' then
   raise exception 'Host is not online or its heartbeat is stale';
 end if;
 if coalesce(v_node.available_memory_mb,0)-v_node.allocated_memory_mb < v_plan.memory_mb+v_node.reserved_memory_mb then
   raise exception 'Host does not have enough unreserved memory';
 end if;
 if v_node.cpu_allocated_millicores+v_plan.cpu_millicores>v_node.cpu_capacity_millicores then
   raise exception 'Host does not have enough unallocated CPU capacity';
 end if;
 update public.compute_nodes
    set allocated_memory_mb=allocated_memory_mb+v_plan.memory_mb,
        cpu_allocated_millicores=cpu_allocated_millicores+v_plan.cpu_millicores
  where id=p_node_id;
 update public.instances set node_id=p_node_id where id=p_instance_id;
 insert into public.agent_commands(node_id,instance_id,command,payload,status,expires_at)
 values(p_node_id,p_instance_id,'deploy',jsonb_build_object('plan_id',v_plan.id,'memory_mb',v_plan.memory_mb,'cpu_millicores',v_plan.cpu_millicores),'queued',now()+interval '15 minutes');
 insert into public.audit_logs(actor_id,action,target_type,target_id,metadata)
 values(auth.uid(),'instance.host_assigned','instance',p_instance_id::text,
   jsonb_build_object('node_id',p_node_id,'memory_mb',v_plan.memory_mb,'cpu_millicores',v_plan.cpu_millicores));
end;
$$;
revoke all on function private.assign_instance_to_node(uuid,uuid) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.assign_instance_to_node(uuid,uuid) to authenticated;
create or replace function public.assign_instance_to_node(p_instance_id uuid,p_node_id uuid)
returns void language sql security invoker set search_path=''
as $$ select private.assign_instance_to_node(p_instance_id,p_node_id); $$;
revoke all on function public.assign_instance_to_node(uuid,uuid) from public,anon;
grant execute on function public.assign_instance_to_node(uuid,uuid) to authenticated;

create or replace function private.request_instance_action(p_instance_id uuid,p_command text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_instance public.instances%rowtype; v_node public.compute_nodes%rowtype; v_command_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_command not in ('start','stop','restart','collect_logs') then raise exception 'Unsupported instance action'; end if;
 select * into v_instance from public.instances where id=p_instance_id and user_id=auth.uid() for update;
 if not found then raise exception 'Instance not found'; end if;
 if v_instance.node_id is null then raise exception 'Instance is awaiting host assignment'; end if;
 select * into v_node from public.compute_nodes where id=v_instance.node_id;
 if not found or v_node.status<>'online' or v_node.last_heartbeat_at is null or v_node.last_heartbeat_at<now()-interval '90 seconds' then raise exception 'The assigned host is currently offline'; end if;
 if v_instance.status in ('provisioning','failed','suspended','deleting') then raise exception 'Instance is not ready for this action'; end if;
 if p_command='start' and v_instance.status<>'stopped' then raise exception 'Only stopped instances can be started'; end if;
 if p_command='stop' and v_instance.status<>'running' then raise exception 'Only running instances can be stopped'; end if;
 if p_command='restart' and v_instance.status not in ('running','stopped') then raise exception 'Instance cannot be restarted now'; end if;
 if exists(select 1 from public.agent_commands c where c.instance_id=p_instance_id and c.status in ('queued','claimed')) then raise exception 'An action is already in progress'; end if;
 insert into public.agent_commands(node_id,instance_id,command,payload,status,expires_at)
 values(v_instance.node_id,p_instance_id,p_command,'{}'::jsonb,'queued',now()+interval '10 minutes') returning id into v_command_id;
 insert into public.audit_logs(actor_id,action,target_type,target_id,metadata)
 values(auth.uid(),'instance.action_requested','instance',p_instance_id::text,jsonb_build_object('command',p_command,'command_id',v_command_id));
 return v_command_id;
end;
$$;
revoke all on function private.request_instance_action(uuid,text) from public,anon;
grant execute on function private.request_instance_action(uuid,text) to authenticated;
