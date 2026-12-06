"use server";
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
export async function assignInstance(formData:FormData){
 const s=await createClient();const {data:claims}=await s.auth.getClaims();if(!claims?.claims?.sub)redirect('/login');
 const instanceId=String(formData.get('instance_id')||''),nodeId=String(formData.get('node_id')||'');
 if(!/^[0-9a-f-]{36}$/i.test(instanceId)||!/^[0-9a-f-]{36}$/i.test(nodeId))redirect('/admin/instances?error=invalid');
 const {error}=await s.rpc('assign_instance_to_node',{p_instance_id:instanceId,p_node_id:nodeId});
 if(error)redirect('/admin/instances?error='+encodeURIComponent(error.message.slice(0,120)));
 revalidatePath('/admin/instances');revalidatePath('/admin/nodes');revalidatePath('/dashboard/instances');revalidatePath('/dashboard');
 redirect('/admin/instances?assigned=1');
}
