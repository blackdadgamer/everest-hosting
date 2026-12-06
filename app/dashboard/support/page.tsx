import {redirect} from 'next/navigation';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {LifeBuoy,Plus,MessageSquare,ArrowUpRight} from 'lucide-react';
import {createSupportTicket} from './actions';
export const metadata={title:'Support'};
type Props={searchParams?:Promise<{error?:string}>};
export default async function Support({searchParams}:Props){
 const s=await createClient();
 const {data:claimsData}=await s.auth.getClaims();
 const userId=claimsData?.claims?.sub;
 if(!userId)redirect('/login');
 const [{data:tickets},params]=await Promise.all([
  s.from('support_tickets').select('id,subject,category,status,priority,created_at,updated_at').eq('user_id',userId).order('updated_at',{ascending:false}).limit(50),
  searchParams
 ]);
 return <main className='min-h-screen bg-ink p-6'><div className='mx-auto max-w-5xl'>
  <Link href='/dashboard' className='text-xs text-muted'>← Console</Link>
  <p className='mt-7 text-xs font-bold tracking-widest text-lime'>CUSTOMER CARE</p><h1 className='mt-2 text-3xl font-semibold'>Support centre</h1>
  <p className='mt-2 max-w-2xl text-sm leading-6 text-muted'>Create a support ticket and communicate with the Everest Hosting team directly from your dashboard. Billing questions are supported too.</p>
  {params?.error&&<p role='alert' className='mt-5 rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm text-red-200'>{params.error==='invalid'?'Add a subject of at least 5 characters and a message.':params.error==='message'?'Your ticket was created, but its first message could not be saved. Open the ticket and send it again.':'We could not create the ticket. Please try again.'}</p>}
  <section className='glass mt-8 rounded-2xl p-6'>
   <div className='flex items-center gap-2'><Plus className='text-lime' size={18}/><h2 className='font-semibold'>Open a support ticket</h2></div>
   <form action={createSupportTicket} className='mt-5 grid gap-4 sm:grid-cols-2'>
    <label className='text-xs text-slate-300'>Subject<input name='subject' minLength={5} maxLength={140} required placeholder='Briefly describe the issue' className='mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-lime/50'/></label>
    <label className='text-xs text-slate-300'>Category<select name='category' defaultValue='general' className='mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-lime/50'><option value='general'>General</option><option value='deployment'>Deployment / bot hosting</option><option value='billing'>Billing / wallet / payments</option><option value='account'>Account</option><option value='security'>Security</option></select></label>
    <label className='text-xs text-slate-300 sm:col-span-2'>Message<textarea name='message' required maxLength={12000} rows={5} placeholder='Tell us what happened and include any relevant reference IDs. Never include passwords, OTPs or card details.' className='mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-lime/50'/></label>
    <div className='sm:col-span-2'><button type='submit' className='inline-flex items-center gap-2 rounded-lg bg-lime px-5 py-3 text-sm font-semibold text-black hover:bg-lime/90'>Create ticket <ArrowUpRight size={15}/></button></div>
   </form>
  </section>
  <section className='glass mt-8 overflow-hidden rounded-2xl'>
   <div className='border-b border-white/5 p-5'><h2 className='font-semibold'>Your support tickets</h2><p className='mt-1 text-xs text-muted'>Open a ticket to read replies or continue the conversation.</p></div>
   {tickets?.length?tickets.map(t=><Link key={t.id} href={'/dashboard/support/'+t.id} className='flex flex-wrap items-center justify-between gap-3 border-b border-white/5 p-5 last:border-0 hover:bg-white/[.025]'><span className='min-w-0'><b className='block truncate text-sm'>{t.subject}</b><small className='mt-1 block text-muted'>{t.category} · Updated {new Date(t.updated_at).toLocaleString()}</small></span><span className='flex items-center gap-2'><span className='rounded-full bg-white/5 px-3 py-1 text-[10px] text-slate-300'>{t.status.replace('_',' ')}</span><ArrowUpRight size={14} className='text-lime'/></span></Link>):<p className='p-8 text-center text-sm text-muted'>No tickets yet. Create one above and our team can reply here.</p>}
  </section>
 </div></main>;
}
