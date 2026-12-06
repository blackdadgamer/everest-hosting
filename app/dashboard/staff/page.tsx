import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {Headset,ArrowLeft,Clock3,LifeBuoy,ArrowUpRight} from 'lucide-react';
export const metadata={title:'Supervisor desk'};
export default async function StaffDesk(){
 const s=await createClient();
 const{data:claimsData}=await s.auth.getClaims();
 const claims=claimsData?.claims;
 if(!claims?.sub)redirect('/login');
 const{data:accessData}=await s.rpc('current_user_access');
 const access=accessData as {roles?:string[]}|null;
 if(!access?.roles?.some(role=>role==='supervisor'||role==='admin'))redirect('/dashboard');
 const{data:tickets}=await s.from('support_tickets').select('id,subject,category,status,priority,created_at,assigned_to').order('created_at',{ascending:true}).limit(50);
 return <main className='mx-auto max-w-6xl px-5 py-8 sm:px-7 lg:px-9 lg:py-10'>
  <Link href='/dashboard' className='inline-flex items-center gap-2 text-xs text-slate-400 hover:text-lime'><ArrowLeft size={14}/>Customer workspace</Link>
  <div className='mt-7 flex items-center gap-3'><span className='grid h-12 w-12 place-items-center rounded-xl border border-lime/20 bg-lime/[.06] text-lime'><Headset size={21}/></span><div><p className='text-[9px] font-bold tracking-[.2em] text-lime'>STAFF WORKSPACE</p><h1 className='mt-1 text-3xl font-semibold'>Supervisor desk</h1></div></div>
  <p className='mt-3 max-w-2xl text-sm leading-6 text-slate-400'>Respond to billing, deployment and account questions. Financial actions and role management remain restricted to the admin control plane.</p>
  <section className='mt-8 overflow-hidden rounded-2xl border border-white/[.08] bg-[#0e1410]'><div className='flex items-center justify-between border-b border-white/[.07] p-5'><div><h2 className='text-sm font-semibold'>Support queue</h2><p className='mt-1 text-[10px] text-slate-500'>Oldest requests first · customer identities are deliberately minimized</p></div><span className='inline-flex items-center gap-2 text-[10px] text-lime'><LifeBuoy size={13}/>{tickets?.length||0} tickets</span></div>
  {tickets?.length?tickets.map(ticket=><Link href={'/dashboard/support/'+ticket.id} key={ticket.id} className='flex flex-wrap items-center justify-between gap-3 border-b border-white/[.05] p-5 last:border-0 hover:bg-white/[.025]'><div className='min-w-0'><b className='block truncate text-xs font-medium'>{ticket.subject}</b><small className='mt-1 block text-[10px] text-slate-500'>{ticket.category} · {new Date(ticket.created_at).toLocaleString()}</small></div><div className='flex items-center gap-2'><span className='rounded-full border border-white/[.08] px-2.5 py-1 text-[9px] text-slate-400'>{ticket.priority}</span><span className='rounded-full border border-lime/15 bg-lime/[.05] px-2.5 py-1 text-[9px] text-lime'>{ticket.status}</span><ArrowUpRight size={13} className='text-lime'/></div></Link>):<div className='p-12 text-center'><Clock3 size={22} className='mx-auto text-slate-500'/><p className='mt-3 text-sm font-medium'>No support tickets yet</p><p className='mt-1 text-xs text-slate-500'>New customer requests will appear here.</p></div>}</section>
 </main>;
}
