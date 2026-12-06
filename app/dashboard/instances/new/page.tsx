import {redirect} from 'next/navigation';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {ShieldCheck,Clock3,CalendarDays,ArrowUpRight} from 'lucide-react';
import PlanCatalogue from './PlanCatalogue';
export const metadata={title:'Choose a compute plan'};
type Props={searchParams?:Promise<{booking?:string}>};
export default async function NewInstance({searchParams}:Props){
 const s=await createClient();
 const{data:claimsData}=await s.auth.getClaims();
 const claims=claimsData?.claims;
 if(!claims?.sub)redirect('/login');
 const [{data:plans},{data:bookings},params]=await Promise.all([
  s.from('compute_plans').select('id,name,slug,description,memory_mb,cpu_millicores,hourly_rate_npr,monthly_rate_npr,hourly_rate_usd,monthly_rate_usd,hourly_rate_inr,monthly_rate_inr').eq('is_active',true).order('memory_mb'),
  s.from('plan_bookings').select('id,instance_name,billing_mode,currency,status,created_at,compute_plans(name)').eq('user_id',claims.sub).order('created_at',{ascending:false}).limit(10),
  searchParams
 ]);
 const message=params?.booking;
 return <main className='min-h-screen bg-ink p-6'><div className='mx-auto max-w-5xl'>
  <Link href='/dashboard/instances' className='text-xs text-muted'>← Instances</Link>
  <p className='mt-7 text-xs font-bold tracking-widest text-lime'>COMPUTE</p><h1 className='mt-2 text-3xl font-semibold'>Choose your plan</h1><p className='mt-2 max-w-2xl text-sm leading-6 text-muted'>Compare resources, choose pay-as-you-go or monthly billing, and submit a plan booking request.</p>
  {message&&<p role='status' className={'mt-5 rounded-xl border p-4 text-sm '+(message==='submitted'?'border-lime/20 bg-lime/5 text-lime': 'border-amber-300/20 bg-amber-300/5 text-amber-100')}>{message==='submitted'?'Your plan request was submitted. It is pending review; no instance was created and no payment was taken.':message==='unavailable'?'That plan is no longer available. Refresh and choose another plan.':message==='invalid'?'Check the workload name and selected options, then try again.':'We could not submit the request. Please try again.'}</p>}
  <div className='glass mt-7 rounded-2xl p-5'><div className='flex gap-3'><ShieldCheck className='shrink-0 text-lime'/><div><h2 className='font-semibold'>Booking requests are open · deployments are not</h2><p className='mt-2 text-sm leading-6 text-muted'>You can submit and track a plan request now. Actual workload provisioning, usage metering and billing remain disabled until host-agent enrollment, isolation, resource enforcement and health checks are verified. No charges will start from this request.</p><span className='mt-3 inline-flex items-center gap-2 rounded-full border border-amber-300/15 bg-amber-300/[.05] px-3 py-1.5 text-[10px] text-amber-200'><Clock3 size={12}/>Launch gate · no compute charges</span></div></div></div>
  <div className='mt-8 flex items-end justify-between gap-3'><div><h2 className='font-semibold'>Compute plans</h2><p className='mt-1 text-xs text-muted'>Select any card to expand its specifications and booking options.</p></div><span className='text-[10px] text-muted'>{plans?.length||0} plans</span></div>
  {plans?.length?<div className='mt-4'><PlanCatalogue plans={plans}/></div>:<div className='glass mt-4 rounded-xl p-7 text-sm text-muted'>No active compute plans are published yet.</div>}
  <section className='glass mt-8 overflow-hidden rounded-2xl'><div className='border-b border-white/5 p-5'><div className='flex items-center gap-2'><CalendarDays size={17} className='text-lime'/><h2 className='font-semibold'>Your plan requests</h2></div><p className='mt-1 text-xs text-muted'>Requests you have submitted from this page.</p></div>
   {bookings?.length?bookings.map(b=><div key={b.id} className='flex flex-wrap items-center justify-between gap-3 border-b border-white/5 p-5 last:border-0'><div><b className='block text-sm'>{b.instance_name}</b><small className='text-muted'>{(b.compute_plans as any)?.name||'Compute plan'} · {b.billing_mode==='hourly'?'Pay as you go':'Monthly'} · {b.currency} · {new Date(b.created_at).toLocaleString()}</small></div><span className='rounded-full bg-white/5 px-3 py-1 text-[10px] capitalize text-slate-300'>{b.status}</span></div>):<p className='p-7 text-center text-sm text-muted'>No plan requests yet. Expand a plan above to get started.</p>}
  </section>
  <div className='mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/5 p-5'><p className='text-xs text-muted'>Need help with an existing service? <Link href='/dashboard/support' className='text-lime hover:underline'>Visit support</Link>.</p><Link href='/dashboard/instances' className='inline-flex items-center gap-1 text-xs text-lime'>My instances <ArrowUpRight size={13}/></Link></div>
 </div></main>;
}
