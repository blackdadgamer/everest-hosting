import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const ACTIONS=new Set(['start','stop','restart']);

function sameOrigin(request:Request){
  const origin=request.headers.get('origin');
  if(!origin)return true;
  try{return new URL(origin).host===new URL(request.url).host;}catch{return false;}
}

export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:'Invalid instance ID'},{status:400});
  const supabase=await createClient();
  const {data:claims}=await supabase.auth.getClaims();
  const userId=claims?.claims?.sub;
  if(!userId)return NextResponse.json({error:'Authentication required'},{status:401});
  const {data,error}=await supabase.from('instances')
    .select('id,name,runtime,status,billing_mode,currency,created_at,updated_at,started_at,stopped_at,last_health_check_at,node_id,compute_nodes(name,status,last_heartbeat_at,cpu_percent)')
    .eq('id',id).eq('user_id',userId).maybeSingle();
  if(error)return NextResponse.json({error:'Could not retrieve instance'},{status:500});
  if(!data)return NextResponse.json({error:'Instance not found'},{status:404});
  // Supabase's generated relationship type exposes this join as an array.
  const nodeRows=data.compute_nodes as {name:string|null;status:string;last_heartbeat_at:string|null;cpu_percent:number|null}[]|null;
  const node=nodeRows?.[0]??null;
  const hostOnline=Boolean(node?.status==='online'&&node.last_heartbeat_at&&Date.now()-new Date(node.last_heartbeat_at).getTime()<90000);
  return NextResponse.json({
    instance:{id:data.id,name:data.name,runtime:data.runtime,status:data.status,billing_mode:data.billing_mode,currency:data.currency,created_at:data.created_at,updated_at:data.updated_at,started_at:data.started_at,stopped_at:data.stopped_at,last_health_check_at:data.last_health_check_at},
    host:{assigned:Boolean(data.node_id),online:hostOnline,name:node?.name??null,last_heartbeat_at:node?.last_heartbeat_at??null,cpu_percent:node?.cpu_percent??null},
    controls:{start:hostOnline&&data.status==='stopped',stop:hostOnline&&data.status==='running',restart:hostOnline&&['running','stopped'].includes(data.status)}
  });
}

export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:'Invalid instance ID'},{status:400});
  if(!sameOrigin(request))return NextResponse.json({error:'Cross-origin request rejected'},{status:403});
  let body:unknown;
  try{body=await request.json();}catch{return NextResponse.json({error:'Request body must be valid JSON'},{status:400});}
  const action=body&&typeof body==='object'&&!Array.isArray(body)?(body as {action?:unknown}).action:null;
  if(typeof action!=='string'||!ACTIONS.has(action))return NextResponse.json({error:'Action must be start, stop, or restart'},{status:400});
  const supabase=await createClient();
  const {data:claims}=await supabase.auth.getClaims();
  if(!claims?.claims?.sub)return NextResponse.json({error:'Authentication required'},{status:401});
  const {data:commandId,error}=await supabase.rpc('request_instance_action',{p_instance_id:id,p_command:action});
  if(error){
    const message=error.message||'Action request rejected';
    const status=/not found/i.test(message)?404:/already in progress|only running|only stopped|cannot be restarted|awaiting host|offline|not ready/i.test(message)?409:400;
    return NextResponse.json({error:message},{status});
  }
  return NextResponse.json({ok:true,command_id:commandId,action,status:'queued',message:'The command has been queued for the assigned Everest host.'},{status:202});
}
