import {redirect} from 'next/navigation';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {ShieldCheck,Users,Server,Bot,CreditCard,Activity,ArrowUpRight,CheckCircle2,Wallet} from 'lucide-react';
import {reviewPaymentRequest} from '../dashboard/admin/actions';
export const metadata={title:'Administration'};
type Props={searchParams?:Promise<{reviewed?:string;error?:string}>};
export default async function AdminDashboard({searchParams}:Props){
 const s=await createClient();const {data:claimsData}=await s.auth.getClaims();const claims=claimsData?.claims;if(!claims?.sub)redirect('/login');
 const {data:accessData}=await s.rpc('current_user_access');const access=accessData as {roles?:string[]}|null;
 if(!access?.roles?.includes('admin'))redirect('/dashboard');
 const [{count:customers},{count:instances},{count:pending},{count:nodes},{data:payments}]=await Promise.all([
  s.from('profiles').select('*',{count:'exact',head:true}).eq('role','customer'),
  s.from('instances').select('*',{count:'exact',head:true}),
  s.from('payment_requests').select('*',{count:'exact',head:true}).in('status',['pending','under_review']),
  s.from('compute_nodes').select('*',{count:'exact',head:true}),
  s.from('payment_requests').select('id,user_id,amount,currency,method,provider_reference,status,created_at').in('status',['pending','under_review']).order('created_at',{ascending:true}).limit(25)
 ]);
 const params=await searchParams;
 return <main className="min-h-screen bg-ink p-6"><div className="mx-auto max-w-6xl">
  <div className="mt-4 flex items-center gap-3"><ShieldCheck className="text-lime"/><div><p className="text-xs font-bold tracking-widest text-lime">CONTROL PLANE</p><h1 className="mt-1 text-3xl font-semibold">Administration</h1></div></div>
  <p className="mt-3 text-sm text-muted">Restricted operations workspace. Payment approvals are permission-checked and written to the immutable wallet ledger.</p><div className="mt-4 flex flex-wrap gap-2"><Link href="/admin/nodes" className="inline-flex items-center gap-2 rounded-lg border border-lime/20 px-4 py-2.5 text-xs text-lime hover:bg-lime/5"><Server size={14}/> Manage compute nodes <ArrowUpRight size={13}/></Link><Link href="/admin/instances" className="inline-flex items-center gap-2 rounded-lg border border-lime/20 px-4 py-2.5 text-xs text-lime hover:bg-lime/5"><Bot size={14}/> Assign instances <ArrowUpRight size={13}/></Link></div>
  {params?.reviewed&&<p role="status" className="mt-5 rounded-xl border border-lime/20 bg-lime/5 p-4 text-sm text-lime">Payment request reviewed successfully.</p>}
  {params?.error&&<p role="alert" className="mt-5 rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm text-red-200">The request could not be reviewed. It may already be processed or your account may lack permission.</p>}
  <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[{label:'Customers',value:customers??0,icon:Users},{label:'Instances',value:instances??0,icon:Bot},{label:'Pending payments',value:pending??0,icon:CreditCard},{label:'Compute nodes',value:nodes??0,icon:Server}].map(x=><div key={x.label} className="glass rounded-xl p-5"><x.icon className="text-lime"/><p className="mt-4 text-xs text-muted">{x.label}</p><p className="mt-1 text-2xl font-semibold">{x.value}</p></div>)}</div>
  <section className="glass mt-8 overflow-hidden rounded-2xl"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 p-5"><div><h2 className="font-semibold">Payment requests</h2><p className="mt-1 text-xs text-muted">Verify manual external payments before approving wallet credits or plan orders.</p></div><span className="text-xs text-muted">{payments?.length||0} awaiting review</span></div>
  {payments?.length?payments.map(p=><article key={p.id} className="border-b border-white/5 p-5 last:border-0"><div className="flex flex-wrap items-start justify-between gap-3"><div><b className="text-sm">{p.currency} {Number(p.amount).toFixed(2)} · {p.method}</b><small className="mt-1 block text-muted">Account {p.user_id} · {new Date(p.created_at).toLocaleString()}</small>{p.provider_reference&&<small className="mt-1 block text-slate-300">Reference: {p.provider_reference}</small>}</div><span className="rounded-full bg-amber-300/10 px-3 py-1 text-xs text-amber-200">{p.status.replace('_',' ')}</span></div>
  <form action={reviewPaymentRequest} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"><input type="hidden" name="request_id" value={p.id}/><label className="min-w-0 flex-1 text-xs text-muted">Review note (optional)<input name="review_note" maxLength={1000} placeholder="Verification details or rejection reason" className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none focus:border-lime/50"/></label><div className="flex gap-2"><button name="decision" value="reject" type="submit" className="rounded-lg border border-red-400/20 px-4 py-2.5 text-xs text-red-200 hover:bg-red-400/10">Reject</button><button name="decision" value="approve" type="submit" className="inline-flex items-center gap-2 rounded-lg bg-lime px-4 py-2.5 text-xs font-semibold text-black hover:bg-lime/90"><CheckCircle2 size={14}/>Approve</button></div></form></article>):<p className="p-10 text-center text-sm text-muted">No payment requests need review.</p>}
  </section>
  <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="glass rounded-xl p-5"><Activity className="text-lime"/><h3 className="mt-3 font-semibold">Infrastructure monitor</h3><p className="mt-2 text-xs leading-5 text-muted">Node heartbeat and capacity reporting appear after host agents are enrolled.</p><Link href="/status" className="mt-4 inline-flex items-center gap-2 text-xs text-lime">Public status page <ArrowUpRight size={13}/></Link></div><div className="glass rounded-xl p-5"><Wallet className="text-lime"/><h3 className="mt-3 font-semibold">Wallet ledger</h3><p className="mt-2 text-xs leading-5 text-muted">Approvals create idempotent ledger credits; manual plan approvals instead update the related order.</p></div></div>
 </div></main>;
}
