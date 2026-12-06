"use server";
import {randomBytes,createHash} from 'node:crypto';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';

export type EnrollmentState={error?:string;token?:string;nodeName?:string};
export async function enrollComputeNode(_previous:EnrollmentState,formData:FormData):Promise<EnrollmentState>{
 const s=await createClient();const {data:claims}=await s.auth.getClaims();if(!claims?.claims?.sub)return {error:'Sign in required.'};
 const {data:access}=await s.rpc('current_user_access');if(!(access as {roles?:string[]}|null)?.roles?.includes('admin'))return {error:'Administrator permission required.'};
 const name=String(formData.get('name')||'').trim(),region=String(formData.get('region')||'NP').trim().toUpperCase();
 if(!/^[a-zA-Z0-9][a-zA-Z0-9-]{2,39}$/.test(name)||!/^[A-Z]{2}$/.test(region))return {error:'Enter a host name (3–40 letters, numbers or hyphens) and a two-letter region.'};
 const token='evh_'+randomBytes(36).toString('base64url');
 const hash=createHash('sha256').update(token).digest('hex');
 const admin=createAdminClient();
 const {error}=await admin.from('compute_nodes').insert({name,region,status:'offline',agent_token_hash:hash,agent_token_last4:token.slice(-4)});
 if(error)return {error:'Could not enroll host. The name may already be in use.'};
 return {token,nodeName:name};
}
