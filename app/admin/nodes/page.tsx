import {redirect} from 'next/navigation';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {Server,ArrowLeft,Activity} from 'lucide-react';
import {NodeEnrollmentForm} from './NodeEnrollmentForm';
export const metadata={title:'Compute nodes'};
export default async function ComputeNodes(){
 const s=await createClient();const {data:claims}=await s.auth.getClaims();if(!claims?.claims?.sub)redirect('/login');
 const {data:access}=await s.rpc('current_user_access');if(!(access as {roles?:string[]}|null)?.roles?.includes('admin'))redirect('/dashboard');
 const {data:nodes}=await s.from('compute_nodes').select('id,name,region,status,agent_version,total_memory_mb,available_memory_mb,cpu_percent,temperature_c,last_heartbeat_at,agent_token_last4').order('created_at',{ascending:false});
 return <main className="min-h-screen bg-ink p-6"><div className="mx-auto max-w-5xl"><Link href="/admin" className="inline-flex items-center gap-2 text-xs text-muted"><ArrowLeft size={14}/> Administration</Link><div className="mt-7 flex items-center gap-3"><Server className="text-lime"/><div><p className="text-xs font-bold tracking-widest text-lime">INFRASTRUCTURE</p><h1 className="text-3xl font-semibold">Compute nodes</h1></div></div>
 <section className="glass mt-7 rounded-2xl p-5"><h2 className="font-semibold">Enroll a new host</h2><p className="mt-2 text-xs leading-5 text-muted">Create a unique host credential. The token is displayed once; store it securely on the host device. A node remains unavailable for scheduling until it sends valid heartbeats.</p><NodeEnrollmentForm/></section>
 <section className="glass mt-6 overflow-hidden rounded-2xl"><div className="border-b border-white/5 p-5"><div className="flex items-center gap-2"><Activity size={16} className="text-lime"/><h2 className="font-semibold">Registered hosts</h2></div></div>{nodes?.length?nodes.map(n=><article key={n.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-white/5 p-5 last:border-0"><div><b className="text-sm">{n.name}</b><p className="mt-1 text-xs text-muted">{n.region} · {n.agent_version||'Agent not connected'} · Token ending {n.agent_token_last4||'—'}</p><p className="mt-1 text-[10px] text-muted">RAM {n.available_memory_mb??'—'} / {n.total_memory_mb??'—'} MB free · CPU {n.cpu_percent??'—'}% · {n.temperature_c??'—'}°C</p><p className="mt-1 text-[10px] text-muted">Last heartbeat: {n.last_heartbeat_at?new Date(n.last_heartbeat_at).toLocaleString():'Never'}</p></div><span className="rounded-full bg-white/5 px-3 py-1 text-xs capitalize">{n.status}</span></article>):<p className="p-8 text-center text-sm text-muted">No hosts enrolled yet.</p>}</section></div></main>;
}
