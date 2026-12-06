"use server";
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';

export async function createSupportTicket(formData:FormData){
 const s=await createClient();
 const {data:claimsData}=await s.auth.getClaims();
 const userId=claimsData?.claims?.sub;
 if(!userId)redirect('/login');
 const subject=String(formData.get('subject')??'').trim().slice(0,140);
 const category=String(formData.get('category')??'general');
 const body=String(formData.get('message')??'').trim().slice(0,12000);
 if(subject.length<5||body.length<1||!['general','deployment','billing','account','security'].includes(category)){
  redirect('/dashboard/support?error=invalid');
 }
 const {data:ticket,error}=await s.from('support_tickets').insert({
  user_id:userId,subject,category,status:'open',priority:'normal',assigned_to:null
 }).select('id').single();
 if(error||!ticket)redirect('/dashboard/support?error=create');
 const {error:messageError}=await s.from('support_ticket_messages').insert({
  ticket_id:ticket.id,author_id:userId,body,staff_only:false
 });
 if(messageError)redirect('/dashboard/support?error=message');
 revalidatePath('/dashboard/support');
 revalidatePath('/dashboard/staff');
 redirect('/dashboard/support/'+ticket.id);
}
