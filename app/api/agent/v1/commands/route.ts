import {NextResponse} from 'next/server';
import {authenticateHostAgent} from '@/lib/agent/auth';
import {createAdminClient} from '@/lib/supabase/admin';

export const runtime='nodejs';
export async function POST(request:Request){
 const agent=await authenticateHostAgent(request);
 if(!agent)return NextResponse.json({error:'Unauthorized'},{status:401});
 if(agent.status==='maintenance')return NextResponse.json({commands:[]});
 const admin=createAdminClient();
 const {data,error}=await admin.rpc('claim_agent_commands',{p_node_id:agent.nodeId,p_limit:10});
 if(error){
  // Keep credentials and request headers out of logs; record only the database error metadata.
  console.error('[host-agent] claim_agent_commands failed', {
   code:error.code,
   message:error.message,
   details:error.details,
   hint:error.hint
  });
  return NextResponse.json({error:'Command claim failed'},{status:500});
 }
 return NextResponse.json({commands:(data||[]).map((x:{id:string;instance_id:string|null;command:string;payload:unknown;expires_at:string|null})=>({id:x.id,instance_id:x.instance_id,command:x.command,payload:x.payload,expires_at:x.expires_at}))});
}
