import {NextResponse} from 'next/server';
import {isIP} from 'node:net';
import {authenticateHostAgent} from '@/lib/agent/auth';
import {createAdminClient} from '@/lib/supabase/admin';

export const runtime='nodejs';
export async function POST(request:Request){
 const agent=await authenticateHostAgent(request);
 if(!agent)return NextResponse.json({error:'Unauthorized'},{status:401});
 let body:Record<string,unknown>;
 try{body=await request.json()}catch{return NextResponse.json({error:'Invalid JSON'},{status:400})}
 const number=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?v:null;
 const cpu=number(body.cpu_percent,0,100),memory=number(body.memory_total_mb,1,1048576),used=number(body.memory_used_mb,0,1048576),temperature=number(body.temperature_c,-20,150);
 if(cpu===null||memory===null||used===null||used>memory)return NextResponse.json({error:'Invalid telemetry'},{status:400});
 const admin=createAdminClient();
 const now=new Date().toISOString();
 const candidate=request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||request.headers.get('x-real-ip')||'';
 const forwarded=isIP(candidate)?candidate:null;
 const {error}=await admin.from('compute_nodes').update({
  status:'online',agent_version:typeof body.agent_version==='string'?body.agent_version.slice(0,40):null,
  total_memory_mb:Math.floor(memory),available_memory_mb:Math.max(0,Math.floor(memory-used)),
  cpu_percent:cpu,temperature_c:temperature,last_heartbeat_at:now,last_seen_ip:forwarded
 }).eq('id',agent.nodeId);
 if(error)return NextResponse.json({error:'Could not record heartbeat'},{status:500});
 const {error:historyError}=await admin.from('agent_heartbeats').insert({
  node_id:agent.nodeId,agent_instance_id:typeof body.agent_instance_id==='string'?body.agent_instance_id.slice(0,100):'unknown',
  reported_at:now,cpu_percent:cpu,memory_used_mb:Math.floor(used),memory_total_mb:Math.floor(memory),temperature_c:temperature,
  active_instances:number(body.active_instances,0,10000)??0
 });
 if(historyError)return NextResponse.json({error:'Heartbeat history write failed'},{status:500});
 const workloads=Array.isArray(body.workloads)?body.workloads.slice(0,500):[];
 for(const item of workloads){
  if(!item||typeof item!=='object')continue;
  const workload=item as {instance_id?:unknown;status?:unknown};
  if(typeof workload.instance_id!=='string'||!/^([0-9a-f-]{36})$/i.test(workload.instance_id)||!['running','stopped'].includes(String(workload.status)))continue;
  const running=workload.status==='running';
  const {error:workloadError}=await admin.from('instances').update({
   status:running?'running':'stopped',
   started_at:running?now:undefined,
   stopped_at:running?null:now,
   last_health_check_at:now
  }).eq('id',workload.instance_id).eq('node_id',agent.nodeId);
  if(workloadError)return NextResponse.json({error:'Workload telemetry update failed'},{status:500});
 }
 return NextResponse.json({ok:true,server_time:now});
}
