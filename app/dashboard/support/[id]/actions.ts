"use server";
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';

export async function replyToTicket(formData:FormData){
 const s=await createClient();
 const {data:claimsData}=await s.auth.getClaims();
 const userId=claimsData?.claims?.sub;
 if(!userId)redirect('/login');
 const ticketId=String(formData.get('ticket_id')??'');
 const body=String(formData.get('body')??'').trim().slice(0,12000);
 if(!/^[0-9a-f-]{36}$/i.test(ticketId)||!body)redirect('/dashboard/support');
 const {error}=await s.from('support_ticket_messages').insert({ticket_id:ticketId,author_id:userId,body,staff_only:false});
 if(error)redirect('/dashboard/support/'+ticketId+'?error=reply');
 await s.from('support_tickets').update({status:'open',updated_at:new Date().toISOString()}).eq('id',ticketId).eq('user_id',userId);
 revalidatePath('/dashboard/support/'+ticketId);
 revalidatePath('/dashboard/support');
 revalidatePath('/dashboard/staff');
 redirect('/dashboard/support/'+ticketId);
}

export async function staffReplyToTicket(formData:FormData){
 const s=await createClient();
 const {data:claimsData}=await s.auth.getClaims();
 if(!claimsData?.claims?.sub)redirect('/login');
 const {data:accessData}=await s.rpc('current_user_access');
 const access=accessData as {permissions?:string[]}|null;
 if(!access?.permissions?.includes('tickets.manage'))redirect('/dashboard');
 const ticketId=String(formData.get('ticket_id')??'');
 const body=String(formData.get('body')??'').trim().slice(0,12000);
 const status=String(formData.get('status')??'in_progress');
 if(!/^[0-9a-f-]{36}$/i.test(ticketId)||!body||!['open','in_progress','waiting_customer','resolved','closed'].includes(status))redirect('/dashboard/staff');
 const {error}=await s.from('support_ticket_messages').insert({ticket_id:ticketId,author_id:claimsData.claims.sub,body,staff_only:false});
 if(error)redirect('/dashboard/support/'+ticketId+'?error=reply');
 await s.from('support_tickets').update({status,updated_at:new Date().toISOString()}).eq('id',ticketId);
 revalidatePath('/dashboard/support/'+ticketId);
 revalidatePath('/dashboard/support');
 revalidatePath('/dashboard/staff');
 redirect('/dashboard/support/'+ticketId);
}
