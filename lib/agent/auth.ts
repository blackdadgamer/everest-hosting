import 'server-only';
import {createHash,timingSafeEqual} from 'node:crypto';
import {createAdminClient} from '@/lib/supabase/admin';

export async function authenticateHostAgent(request:Request){
 const authorization=request.headers.get('authorization')||'';
 const match=authorization.match(/^Bearer ([A-Za-z0-9_-]{40,160})$/);
 if(!match)return null;
 const token=match[1];
 const hash=createHash('sha256').update(token).digest('hex');
 const admin=createAdminClient();
 const {data,error}=await admin.from('compute_nodes').select('id,status,agent_token_hash').eq('agent_token_hash',hash).maybeSingle();
 if(error||!data?.agent_token_hash)return null;
 const a=Buffer.from(hash,'hex'),b=Buffer.from(data.agent_token_hash,'hex');
 if(a.length!==b.length||!timingSafeEqual(a,b))return null;
 return {nodeId:data.id,status:data.status};
}
