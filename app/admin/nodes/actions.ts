"use server";
import {randomBytes,createHash} from 'node:crypto';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
export type EnrollmentState={error?:string;token?:string;nodeName?:string};
export async function enrollComputeNode(_previous:EnrollmentState,formData:FormData):Promise<EnrollmentState>{
 const s=await createClient();const {data:claims}=await s.auth.getClaims();if(!claims?.claims?.sub)return {error:'Sign in required.'};
 const {data:access}=await s.rpc('current_user_access');if(!(access as {roles?:string[]}|null)?.roles?.includes('admin'))return {error:'Administrator permission required.'};
 const name=String(formData.get('name')||'').trim(),region=String(formData.get('region')||'NP').trim().toUpperCase();
 const cpuCapacity=Number(formData.get('cpu_capacity_millicores')||1000),reservedMemory=Number(formData.get('reserved_memory_mb')||512);
 if(!/^[a-zA-Z0-9][a-zA-Z0-9-]{2,39}$/.test(name)||!/^[A-Z]{2}$/.test(region)||!Number.isInteger(cpuCapacity)||cpuCapacity<100||cpuCapacity>64000||!Number.isInteger(reservedMemory)||reservedMemory<256||reservedMemory>32768)return {error:'Enter a valid host name, two-letter region, CPU capacity (100–64000 millicores), and memory reserve (256–32768 MB).'};
 const token='evh_'+randomBytes(36).toString('base64url');
 const hash=createHash('sha256').update(token).digest('hex');
 const admin=createAdminClient();
 const {error}=await admin.from('compute_nodes').insert({name,region,status:'offline',agent_token_hash:hash,agent_token_last4:token.slice(-4),cpu_capacity_millicores:cpuCapacity,reserved_memory_mb:reservedMemory});
 if(error)return {error:'Could not enroll host. The name may already be in use.'};
 return {token,nodeName:name};
}
