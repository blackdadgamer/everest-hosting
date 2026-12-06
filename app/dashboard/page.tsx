import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {Activity,ArrowRight,ArrowUpRight,Bot,CircleHelp,Clock3,Plus,Server,Wallet,ShieldCheck} from 'lucide-react';

export const metadata={title:'Workspace overview'};

function Metric({label,value,detail,icon:Icon,href}:{label:string;value:string;detail:string;icon:React.ElementType;href:string}){return <Link href={href} className="group rounded-xl border border-white/[.08] bg-[#0d130f] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-lime/25 hover:bg-[#111a13]"><div className="flex items-center justify-between"><p className="text-[10px] font-medium text-slate-400">{label}</p><span className="grid h-8 w-8 place-items-center rounded-lg border border-white/[.07] bg-white/[.025] text-lime"><Icon size={15}/></span></div><p className="mt-5 text-2xl font-semibold tracking-tight tabular-nums">{value}</p><p className="mt-1 text-[10px] text-slate-500">{detail}</p><span className="mt-4 inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 transition group-hover:text-lime">View details <ArrowUpRight size={12}/></span></Link>}

export default async function Dashboard(){
 const supabase=await createClient();
 const {data:claimsData}=await supabase.auth.getClaims();
 const claims=claimsData?.claims;if(!claims?.sub)redirect('/login');
 const [{data:user},{data:profile},{data:instances},{data:wallets},{count:orders}]=await Promise.all([
  supabase.auth.getUser(),
  supabase.from('profiles').select('display_name').eq('id',claims.sub).maybeSingle(),
  supabase.from('instances').select('id,name,runtime,status,billing_mode,created_at').eq('user_id',claims.sub).order('created_at',{ascending:false}).limit(6),
  supabase.from('wallets').select('balance,currency').eq('user_id',claims.sub),
  supabase.from('plan_bookings').select('*',{count:'exact',head:true}).eq('user_id',claims.sub)
 ]);
 const name=profile?.display_name||user?.user?.email?.split('@')[0]||'there';
 const all=instances||[],running=all.filter(x=>x.status==='running').length,provisioning=all.filter(x=>x.status==='provisioning').length;
 const npr=wallets?.find(w=>w.currency==='NPR');
 return <main className="mx-auto max-w-7xl px-5 py-8 sm:px-7 lg:px-9 lg:py-10">
  <div className="flex flex-col justify-between gap-6 border-b border-white/[.08] pb-7 sm:flex-row sm:items-end"><div><div className="flex items-center gap-2 text-[9px] font-bold tracking-[.2em] text-lime"><span className="h-1.5 w-1.5 rounded-full bg-lime"/> CUSTOMER WORKSPACE</div><h1 className="mt-3 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">Good to have you here, {name}.</h1><p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">A clear view of your hosting orders, workloads and account balance.</p></div><Link href="/dashboard/instances/new" className="lime-button inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-xs"><Plus size={15}/> Explore hosting plans</Link></div>
  <section className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   <Metric label="Recent instances" value={String(all.length)} detail="Latest 6 workload records" icon={Server} href="/dashboard/instances"/>
   <Metric label="Running · recent" value={String(running)} detail="Reported by connected hosts" icon={Activity} href="/dashboard/instances"/>
   <Metric label="Hosting orders" value={String(orders||0)} detail="Orders on your account" icon={Clock3} href="/dashboard/instances/new"/>
   <Metric label="NPR wallet" value={'NPR '+Number(npr?.balance||0).toFixed(2)} detail="Available account balance" icon={Wallet} href="/dashboard/wallet"/>
  </section>
  <section className="mt-7 grid gap-4 lg:grid-cols-[1.45fr_.75fr]">
   <div className="overflow-hidden rounded-2xl border border-white/[.08] bg-[#0d130f]">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.07] px-5 py-5"><div><p className="text-[9px] font-bold tracking-[.18em] text-lime">WORKLOADS</p><h2 className="mt-1 text-base font-semibold">Your instances</h2><p className="mt-1 text-[10px] text-slate-500">The latest workload records associated with your account.</p></div><Link href="/dashboard/instances" className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-lime">View all <ArrowUpRight size={12}/></Link></div>
    {all.length?all.map(x=><div key={x.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.055] px-5 py-4 last:border-0"><div className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-lime/10 bg-lime/[.05]"><Bot size={16} className="text-lime"/></span><span className="min-w-0"><b className="block truncate text-xs font-medium">{x.name}</b><small className="mt-1 block text-[10px] text-slate-500">{x.runtime==='nodejs'?'Node.js':'Python'} · {x.billing_mode} billing</small></span></div><div className="flex items-center gap-3"><span className={'rounded-full px-2.5 py-1 text-[9px] font-medium capitalize '+(x.status==='running'?'bg-lime/10 text-lime':x.status==='provisioning'?'bg-amber-300/10 text-amber-200':'bg-white/[.06] text-slate-400')}>{x.status}</span><Link href={'/dashboard/instances/'+x.id} aria-label={'Open '+x.name} className="grid h-8 w-8 place-items-center rounded-lg border border-white/[.08] text-slate-400 transition hover:border-lime/25 hover:text-lime"><ArrowUpRight size={14}/></Link></div></div>):<div className="px-6 py-14 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-xl border border-white/[.08] bg-white/[.025] text-slate-500"><Bot size={21}/></span><h3 className="mt-4 text-sm font-semibold">Your workspace is ready.</h3><p className="mx-auto mt-2 max-w-sm text-xs leading-6 text-slate-500">There are no workload records yet. Browse the published plans to review available compute options.</p><Link href="/dashboard/instances/new" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-lime px-4 py-2.5 text-xs font-semibold text-black">Explore plans <ArrowRight size={13}/></Link></div>}
   </div>
   <aside className="space-y-4">
    <div className="rounded-2xl border border-white/[.08] bg-[#0d130f] p-5"><div className="flex items-center gap-2"><Wallet size={15} className="text-lime"/><h2 className="text-sm font-semibold">Wallet balances</h2></div><div className="mt-5 space-y-3">{['NPR','USD','INR'].map(currency=>{const item=wallets?.find(w=>w.currency===currency);return <div key={currency} className="flex items-center justify-between border-b border-white/[.055] pb-3 last:border-0 last:pb-0"><span className="text-[10px] text-slate-400">{currency}</span><span className="text-xs font-semibold tabular-nums">{item?Number(item.balance).toFixed(2):'0.00'}</span></div>})}</div><Link href="/dashboard/wallet" className="mt-5 inline-flex items-center gap-1 text-[10px] font-semibold text-lime">Open wallet <ArrowUpRight size={12}/></Link></div>
    <div className="rounded-2xl border border-amber-300/15 bg-amber-300/[.035] p-5"><div className="flex items-center gap-2"><ShieldCheck size={15} className="text-amber-200"/><h2 className="text-sm font-semibold">Deployment status</h2></div><p className="mt-3 text-xs leading-6 text-slate-400">Customer workload deployment is still in controlled testing. An approved order does not mean a bot is already running.</p><Link href="/status" className="mt-4 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-100">View platform status <ArrowUpRight size={12}/></Link></div>
    <div className="rounded-2xl border border-white/[.08] bg-[#0d130f] p-5"><div className="flex items-center gap-2"><CircleHelp size={15} className="text-lime"/><h2 className="text-sm font-semibold">Need a hand?</h2></div><p className="mt-3 text-xs leading-5 text-slate-400">Reach the support team for account, order or payment questions.</p><Link href="/dashboard/support" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-lime">Contact support <ArrowUpRight size={12}/></Link></div>
   </aside>
  </section>
 </main>;
}
