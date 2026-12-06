"use client";
import {useState} from 'react';
import {ChevronDown,ChevronUp,Server,Clock3,CalendarDays,ArrowRight,Info} from 'lucide-react';
import {requestPlanBooking} from './actions';

type Plan={
 id:string; name:string; slug:string; description:string|null;
 memory_mb:number; cpu_millicores:number;
 hourly_rate_npr:number|string; monthly_rate_npr:number|string;
 hourly_rate_usd:number|string; monthly_rate_usd:number|string;
 hourly_rate_inr:number|string; monthly_rate_inr:number|string;
};
const currencies=['NPR','USD','INR'] as const;
function money(value:number|string,currency:string,digits:number){
 const n=Number(value);
 if(!Number.isFinite(n)||n<=0)return 'Not set';
 return new Intl.NumberFormat('en',{style:'currency',currency,minimumFractionDigits:digits,maximumFractionDigits:digits}).format(n);
}
export default function PlanCatalogue({plans}:{plans:Plan[]}){
 const [expanded,setExpanded]=useState<string|null>(plans[0]?.id??null);
 const [billing,setBilling]=useState<Record<string,'hourly'|'monthly'>>({});
 const [currency,setCurrency]=useState<Record<string,string>>({});
 const [booking,setBooking]=useState<string|null>(null);
 const modeFor=(id:string)=>billing[id]??'hourly';
 const currencyFor=(id:string)=>currency[id]??'NPR';
 const priceFor=(p:Plan,c:string,m:'hourly'|'monthly')=>{
  const key=(m+'_rate_'+c.toLowerCase()) as keyof Plan;
  return p[key] as number|string;
 };
 return <div className='grid gap-3 sm:grid-cols-2'>
  {plans.map((p,index)=>{
   const open=expanded===p.id;
   const mode=modeFor(p.id);
   const curr=currencyFor(p.id);
   const price=priceFor(p,curr,mode);
   return <article key={p.id} className={'glass overflow-hidden rounded-2xl transition '+(open?'border border-lime/30':'border border-white/5')}>
    <button type='button' aria-expanded={open} onClick={()=>setExpanded(open?null:p.id)} className='w-full p-5 text-left hover:bg-white/[.025]'>
     <div className='flex items-start justify-between gap-3'>
      <div><span className='text-[10px] font-semibold uppercase tracking-[.18em] text-lime'>Tier {index+1}</span><h3 className='mt-2 text-xl font-semibold'>{p.name}</h3><p className='mt-1 text-xs leading-5 text-muted'>{p.description||'Compute resources for your workload.'}</p></div>
      <span className='rounded-full border border-white/10 p-2 text-muted'>{open?<ChevronUp size={17}/>:<ChevronDown size={17}/>}</span>
     </div>
     <div className='mt-5 grid grid-cols-2 gap-3'>
      <div className='rounded-xl bg-black/20 p-3'><span className='text-[10px] text-muted'>Memory</span><b className='mt-1 block text-lg'>{p.memory_mb>=1024?(p.memory_mb/1024)+' GB':p.memory_mb+' MB'}</b></div>
      <div className='rounded-xl bg-black/20 p-3'><span className='text-[10px] text-muted'>CPU limit</span><b className='mt-1 block text-lg'>{p.cpu_millicores} mCPU</b></div>
     </div>
     <div className='mt-4 flex items-center justify-between'><div><span className='text-[10px] text-muted'>From · hourly</span><b className='mt-1 block text-sm'>{money(p.hourly_rate_npr,'NPR',4)}/hr</b></div><span className='inline-flex items-center gap-1 text-xs text-lime'>{open?'Hide details':'View plan details'} <ArrowRight size={13}/></span></div>
    </button>
    {open&&<div className='border-t border-white/10 p-5'>
     <h4 className='text-sm font-semibold'>Plan details</h4>
     <p className='mt-2 text-xs leading-5 text-muted'>{p.description||'A compute tier for hosted workloads.'} This tier publishes the following resource allocation:</p>
     <div className='mt-4 grid grid-cols-2 gap-2 text-xs'>
      <div className='rounded-lg border border-white/5 p-3'><span className='text-muted'>RAM allocation</span><b className='mt-1 block'>{p.memory_mb>=1024?(p.memory_mb/1024)+' GB':p.memory_mb+' MB'}</b></div>
      <div className='rounded-lg border border-white/5 p-3'><span className='text-muted'>CPU allocation</span><b className='mt-1 block'>{p.cpu_millicores} millicores</b></div>
      <div className='rounded-lg border border-white/5 p-3'><span className='text-muted'>Runtime support</span><b className='mt-1 block'>Node.js / Python</b></div>
      <div className='rounded-lg border border-white/5 p-3'><span className='text-muted'>Billing</span><b className='mt-1 block'>Hourly or monthly</b></div>
     </div>
     <div className='mt-4 flex items-start gap-2 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3 text-[11px] leading-5 text-amber-100/80'><Info size={14} className='mt-0.5 shrink-0'/>Disk, bandwidth, backup and region allowances are not published yet. They will be confirmed before any booking is accepted.</div>
     <div className='mt-5 flex flex-wrap items-center justify-between gap-2'><h4 className='text-sm font-semibold'>Choose billing</h4><div className='flex rounded-lg border border-white/10 p-1'><button type='button' onClick={()=>setBilling(v=>({...v,[p.id]:'hourly'}))} className={'rounded-md px-3 py-2 text-xs '+(mode==='hourly'?'bg-lime text-black':'text-muted')}>Pay as you go</button><button type='button' onClick={()=>setBilling(v=>({...v,[p.id]:'monthly'}))} className={'rounded-md px-3 py-2 text-xs '+(mode==='monthly'?'bg-lime text-black':'text-muted')}>Monthly</button></div></div>
     <div className='mt-3 flex flex-wrap items-center justify-between gap-2'><label className='text-xs text-muted' htmlFor={'currency-'+p.id}>Currency</label><select id={'currency-'+p.id} value={curr} onChange={e=>setCurrency(v=>({...v,[p.id]:e.target.value}))} className='rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-white'>{currencies.map(c=><option key={c} value={c}>{c}</option>)}</select></div>
     <div className='mt-3 rounded-xl bg-black/25 p-4'><div className='flex items-center justify-between gap-3'><span className='text-xs text-muted'>{mode==='hourly'?'Pay-as-you-go rate':'Monthly rate'}</span><b className='text-lg'>{money(price,curr,mode==='hourly'?4:2)}<span className='ml-1 text-xs font-normal text-muted'>{mode==='hourly'?'/hour':'/month'}</span></b></div><p className='mt-2 text-[10px] leading-4 text-muted'>{mode==='hourly'?'Hourly usage is intended to be metered while the workload runs. No hourly billing is active yet.':'Monthly pricing is a fixed plan price. Subscription billing is not active yet.'}</p></div>
     <button type='button' onClick={()=>setBooking(booking===p.id?null:p.id)} className='mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-lime px-4 py-3 text-sm font-semibold text-black hover:bg-lime/90'>Request this plan <ArrowRight size={15}/></button>
     {booking===p.id&&<form action={requestPlanBooking} className='mt-4 space-y-3 rounded-xl border border-white/10 bg-black/20 p-4'>
      <input type='hidden' name='plan_id' value={p.id}/><input type='hidden' name='billing_mode' value={mode}/><input type='hidden' name='currency' value={curr}/>
      <p className='text-xs font-semibold'>Booking request · {p.name}</p>
      <label className='block text-xs text-muted'>Workload name<input name='instance_name' required minLength={2} maxLength={48} placeholder='e.g. My Discord bot' className='mt-2 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-lime/50'/></label>
      <label className='block text-xs text-muted'>Runtime<select name='runtime' defaultValue='nodejs' className='mt-2 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-3 text-sm text-white'><option value='nodejs'>Node.js</option><option value='python'>Python</option></select></label>
      <p className='text-[10px] leading-4 text-muted'>This submits a booking request only. It does not create an instance, start a workload or charge your wallet.</p>
      <button type='submit' className='w-full rounded-lg border border-lime/40 bg-lime/10 px-4 py-3 text-sm font-semibold text-lime hover:bg-lime/15'>Submit booking request</button>
     </form>}
    </div>}
   </article>
  })}
 </div>;
}
