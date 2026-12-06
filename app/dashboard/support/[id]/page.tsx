import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {ArrowLeft,Send,MessageSquare,ShieldCheck} from 'lucide-react';
import {replyToTicket,staffReplyToTicket} from './actions';
export const metadata={title:'Support ticket'};
type Props={params:Promise<{id:string}>;searchParams?:Promise<{error?:string}>};
export default async function TicketDetail({params,searchParams}:Props){
 const {id}=await params;
 if(!/^[0-9a-f-]{36}$/i.test(id))notFound();
 const s=await createClient();
 const {data:claimsData}=await s.auth.getClaims();
 const userId=claimsData?.claims?.sub;
 if(!userId)redirect('/login');
 const [{data:accessData},{data:ticket},{data:messages},query]=await Promise.all([
  s.rpc('current_user_access'),
  s.from('support_tickets').select('id,user_id,subject,category,status,priority,created_at,updated_at').eq('id',id).maybeSingle(),
  s.from('support_ticket_messages').select('id,author_id,body,staff_only,created_at').eq('ticket_id',id).order('created_at'),
  searchParams
 ]);
 const access=accessData as {roles?:string[];permissions?:string[]}|null;
 const staff=!!access?.permissions?.includes('tickets.manage');
 if(!ticket||(!staff&&ticket.user_id!==userId))notFound();
 const {data:author}=await s.from('profiles').select('display_name').eq('id',ticket.user_id).maybeSingle();
 const isOwner=ticket.user_id===userId;
 const formAction=staff?staffReplyToTicket:replyToTicket;
 return <main className='min-h-screen bg-ink p-6'><div className='mx-auto max-w-4xl'>
  <Link href={staff?'/dashboard/staff':'/dashboard/support'} className='inline-flex items-center gap-2 text-xs text-muted'><ArrowLeft size={14}/>{staff?'Supervisor desk':'Support centre'}</Link>
  <div className='mt-7 flex flex-wrap items-start justify-between gap-3'><div><p className='text-xs font-bold tracking-widest text-lime'>SUPPORT TICKET · {ticket.category.toUpperCase()}</p><h1 className='mt-2 text-2xl font-semibold'>{ticket.subject}</h1><p className='mt-2 text-xs text-muted'>Opened {new Date(ticket.created_at).toLocaleString()} {staff?'· Customer: '+(author?.display_name||'Account holder'):''}</p></div><span className='rounded-full border border-lime/15 bg-lime/5 px-3 py-1.5 text-xs text-lime'>{ticket.status.replace('_',' ')}</span></div>
  {query?.error&&<p role='alert' className='mt-5 rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm text-red-200'>Your reply could not be sent. Check that the ticket is still open and try again.</p>}
  <section className='glass mt-8 overflow-hidden rounded-2xl'><div className='border-b border-white/5 p-5'><h2 className='font-semibold'>Conversation</h2><p className='mt-1 text-xs text-muted'>Messages are visible to the customer and authorized support staff.</p></div>
   {messages?.length?messages.map(m=><div key={m.id} className='border-b border-white/5 p-5 last:border-0'><div className='flex items-center justify-between gap-2'><span className='text-xs font-semibold'>{m.author_id===ticket.user_id?(author?.display_name||'Customer'):'Everest Hosting support'}</span><time className='text-[10px] text-muted'>{new Date(m.created_at).toLocaleString()}</time></div><p className='mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300'>{m.body}</p></div>):<p className='p-8 text-sm text-muted'>No messages yet.</p>}
  </section>
  {ticket.status!=='closed'&&ticket.status!=='resolved'?<section className='glass mt-5 rounded-2xl p-5'><div className='flex items-center gap-2'><MessageSquare size={16} className='text-lime'/><h2 className='font-semibold'>{staff?'Reply to customer':'Send a reply'}</h2></div><form action={formAction} className='mt-4 space-y-3'><input type='hidden' name='ticket_id' value={id}/><textarea name='body' required maxLength={12000} rows={5} placeholder='Write your message...' className='w-full rounded-lg border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-lime/50'/>{staff&&<label className='block text-xs text-slate-300'>Update ticket status<select name='status' defaultValue='in_progress' className='mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-3 text-sm text-white'><option value='open'>Open</option><option value='in_progress'>In progress</option><option value='waiting_customer'>Waiting for customer</option><option value='resolved'>Resolved</option><option value='closed'>Closed</option></select></label>}<button className='inline-flex items-center gap-2 rounded-lg bg-lime px-5 py-3 text-sm font-semibold text-black'><Send size={14}/>Send reply</button></form></section>:<p className='mt-5 rounded-xl border border-white/10 p-4 text-sm text-muted'>This ticket is {ticket.status}. {isOwner?'Create a new ticket if you need further help.':'The conversation is closed.'}</p>}
  <p className='mt-5 flex items-center gap-2 text-[10px] text-muted'><ShieldCheck size={13}/>Never send passwords, OTPs, secret keys or full payment card details in support messages.</p>
 </div></main>;
}
