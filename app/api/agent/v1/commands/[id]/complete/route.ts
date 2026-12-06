import {NextResponse} from 'next/server';
import {authenticateHostAgent} from '@/lib/agent/auth';
import {createAdminClient} from '@/lib/supabase/admin';

export const runtime='nodejs';
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const agent=await authenticateHostAgent(request);
 if(!agent)return NextResponse.json({error:'Unauthorized'},{status:401});
 const {id}=await params;
 if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:'Invalid command ID'},{status:400});
 let body:Record<string,unknown>;
 try{body=await request.json()}catch{return NextResponse.json({error:'Invalid JSON'},{status:400})}
 if(typeof body.success!=='boolean')return NextResponse.json({error:'success must be boolean'},{status:400});
 const errorText=typeof body.error==='string'?body.error.slice(0,1000):null;
 const admin=createAdminClient();
 const {error}=await admin.rpc('complete_agent_command',{p_node_id:agent.nodeId,p_command_id:id,p_success:body.success,p_error:errorText});
 if(error)return NextResponse.json({error:'Command completion rejected'},{status:409});
 return NextResponse.json({ok:true});
}
