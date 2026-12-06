-- Correct node assignment capacity accounting.
-- available_memory_mb is live OS free memory, so allocated_memory_mb must
-- not be subtracted from it again. Enforce both live headroom (including
-- the operator reserve) and the durable allocation budget.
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
 if auth.uid() is null or not private.is_platform_admin() then
   raise exception 'Administrator permission required';
 end if;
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

 -- Live free RAM already reflects memory consumed by running processes.
 -- Do not subtract the allocation ledger from it a second time.
 if coalesce(v_node.available_memory_mb,0) < v_plan.memory_mb+coalesce(v_node.reserved_memory_mb,512) then
   raise exception 'Host does not have enough live free memory after its safety reserve';
 end if;
 -- Separately enforce the node's total allocatable budget.
 if coalesce(v_node.total_memory_mb,0)-coalesce(v_node.reserved_memory_mb,512)-coalesce(v_node.allocated_memory_mb,0) < v_plan.memory_mb then
   raise exception 'Host does not have enough unallocated memory capacity';
 end if;
 if coalesce(v_node.cpu_allocated_millicores,0)+v_plan.cpu_millicores>coalesce(v_node.cpu_capacity_millicores,1000) then
   raise exception 'Host does not have enough unallocated CPU capacity';
 end if;

 update public.compute_nodes
    set allocated_memory_mb=coalesce(allocated_memory_mb,0)+v_plan.memory_mb,
        cpu_allocated_millicores=coalesce(cpu_allocated_millicores,0)+v_plan.cpu_millicores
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
