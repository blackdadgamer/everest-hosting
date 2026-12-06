"use server";
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';

export async function requestInstanceAction(formData:FormData){
 const supabase=await createClient();
 const {data:claims}=await supabase.auth.getClaims();
 if(!claims?.claims?.sub)redirect('/login');
 const instanceId=String(formData.get('instance_id')||'');
 const command=String(formData.get('command')||'');
 if(!/^[0-9a-f-]{36}$/i.test(instanceId)||!['start','stop','restart','collect_logs'].includes(command))redirect('/dashboard/instances');
 const {error}=await supabase.rpc('request_instance_action',{p_instance_id:instanceId,p_command:command});
 if(error)redirect('/dashboard/instances/'+instanceId+'?action_error='+encodeURIComponent(error.message.slice(0,120)));
 revalidatePath('/dashboard/instances');
 revalidatePath('/dashboard/instances/'+instanceId);
 redirect('/dashboard/instances/'+instanceId+'?action_queued='+command);
}
