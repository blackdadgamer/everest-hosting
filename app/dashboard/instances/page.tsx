import {redirect} from 'next/navigation';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {Bot,Server,ArrowUpRight,Clock3} from 'lucide-react';
export const metadata={title:'Instances'};
type InstanceRow={id:string;name:string;runtime:string;status:string;billing_mode:string;currency:string;created_at:string;plan_id:string|null};
type BookingRow={id:string;plan_id:string;instance_name:string;runtime:string;status:string;billing_mode:string;currency:string;created_at:string;compute_plans:{name?:string}|null};
export default async function Instances(){
 const s=await createClient();
 const{data:claimsData}=await s.auth.getClaims();
 const claims=claimsData?.claims;
 if(!claims?.sub)redirect('/login');
 const[{data:instances},{data:bookings}]=await Promise.all([
  s.from('instances').select('id,name,runtime,status,billing_mode,currency,created_at,plan_id').eq('user_id',claims.sub).order('created_at',{ascending:false}),
  s.from('plan_bookings').select('id,plan_id,instance_name,runtime,status,billing_mode,currency,created_at,compute_plans(name)').eq('user_id',claims.sub).eq('status','approved').order('created_at',{ascending:false}).limit(25)
 ]);
 const live=(instances||[]) as InstanceRow[];
 const approved=(bookings||[]) as unknown as BookingRow[];
 const awaiting=approved.filter(order=>!live.some(instance=>instance.plan_id===order.plan_id&&instance.name===order.instance_name&&new Date(instance.created_at).getTime()>=new Date(order.created_at).getTime()));
 return <main className="min-h-screen bg-ink p-6"><div className="mx-auto max-w-5xl"><Link href="/dashboard" className="text-xs text-muted">← Console</Link><div className="mt-7 flex items-end justify-between gap-4"><div><p className="text-xs font-bold tracking-widest text-lime">COMPUTE</p><h1 className="mt-2 text-3xl font-semibold">My Instances</h1><p className="mt-2 text-sm text-muted">Your paid orders and deployed workloads.</p></div><Link href="/dashboard/instances/new" className="inline-flex items-center gap-2 rounded-lg bg-lime px-4 py-2.5 text-sm font-semibold text-black hover:bg-lime/90">Buy an instance <ArrowUpRight size={15}/></Link></div>
 {awaiting.length>0&&<section className="glass mt-8 overflow-hidden rounded-2xl"><div className="border-b border-white/5 p-5"><div className="flex items-center gap-2"><Clock3 size={17} className="text-lime"/><h2 className="font-semibold">Approved orders · awaiting deployment</h2></div><p className="mt-1 text-xs leading-5 text-muted">Payment has been completed and the order is approved. These are not running servers yet; host assignment and deployment will update their status when provisioning is enabled.</p></div>{awaiting.map(order=><div key={order.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 p-5 last:border-0"><div><b className="block text-sm">{order.instance_name}</b><small className="text-muted">{order.compute_plans?.name||'Compute plan'} · {order.runtime==='nodejs'?'Node.js':'Python'} · {order.billing_mode} · {order.currency}</small><small className="mt-1 block text-[10px] text-muted">Order {order.id.slice(0,8).toUpperCase()} · {new Date(order.created_at).toLocaleString()}</small></div><span className="rounded-full bg-lime/10 px-3 py-1 text-xs text-lime">Paid · approved</span></div>)}</section>}
 <section className="glass mt-8 overflow-hidden rounded-2xl"><div className="border-b border-white/5 p-5"><h2 className="font-semibold">Deployed workloads</h2><p className="mt-1 text-xs text-muted">Instances that have an actual host record.</p></div>{live.length?live.map(x=><div key={x.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 p-5 last:border-0"><span className="flex items-center gap-3"><Server className="text-lime"/><span><b className="block text-sm">{x.name}</b><small className="text-muted">{x.runtime} · {x.billing_mode} · {x.currency}</small></span></span><span className="rounded-full bg-white/5 px-3 py-1 text-xs capitalize text-slate-300">{x.status}</span></div>):<div className="py-12 text-center"><Bot size={30} className="mx-auto text-muted"/><p className="mt-4 font-semibold">No deployed workloads yet</p><p className="mt-2 text-xs text-muted">Your paid orders appear above. A workload will appear here after a host has accepted and deployed it.</p></div>}</section></div></main>;
}