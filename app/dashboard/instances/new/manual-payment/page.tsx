import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {ArrowUpRight,ClipboardCheck,Ticket} from 'lucide-react';
const DISCORD='https://discord.gg/vSwJ6dKgws';
export const metadata={title:'Manual payment instructions'};
export default async function ManualPaymentPage({searchParams}:{searchParams:Promise<{request?:string;booking?:string}>}){
 const params=await searchParams;const s=await createClient();const {data:c}=await s.auth.getClaims();const uid=c?.claims?.sub;if(!uid)redirect('/login');
 if(!params.request||!params.booking)redirect('/dashboard/instances/new');
 const [{data:request},{data:booking}]=await Promise.all([
  s.from('payment_requests').select('id,amount,currency,status,provider_reference,created_at').eq('id',params.request).eq('user_id',uid).maybeSingle(),
  s.from('plan_bookings').select('id,instance_name,status').eq('id',params.booking).eq('user_id',uid).maybeSingle()
 ]);
 if(!request||!booking)redirect('/dashboard/instances/new');
 return <main className="min-h-screen bg-ink p-6"><div className="mx-auto max-w-2xl"><Link href="/dashboard/instances/new" className="text-xs text-muted">← Compute plans</Link>
 <div className="glass mt-8 rounded-2xl p-7"><div className="flex items-center gap-3"><span className="rounded-xl bg-lime/10 p-3 text-lime"><Ticket/></span><div><p className="text-xs font-bold tracking-widest text-lime">MANUAL PAYMENT</p><h1 className="mt-1 text-2xl font-semibold">Open a payment ticket</h1></div></div>
 <p className="mt-5 text-sm leading-6 text-muted">Your order has been saved. To complete manual payment, join the Everest Discord server and open a ticket with the billing team. Staff will verify the payment and update your order.</p>
 <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-4"><p className="text-xs text-muted">Payment reference</p><p className="mt-1 break-all font-mono text-sm">{request.id}</p><p className="mt-4 text-xs text-muted">Order</p><p className="mt-1 text-sm font-semibold">{booking.instance_name}</p><p className="mt-4 text-xs text-muted">Amount requested</p><p className="mt-1 text-2xl font-semibold">{request.currency} {Number(request.amount).toFixed(2)}</p><p className="mt-3 text-xs text-muted">Status: <span className="capitalize text-amber-200">{request.status}</span></p></div>
 <ol className="mt-6 list-decimal space-y-2 pl-5 text-sm text-slate-300"><li>Join the Discord server.</li><li>Open a new support ticket and choose the billing/payment category.</li><li>Send the payment reference above and your order name.</li><li>Follow staff instructions and wait for verification.</li></ol>
 <a href={DISCORD} target="_blank" rel="noreferrer" className="mt-7 flex items-center justify-center gap-2 rounded-lg bg-lime px-4 py-3 text-sm font-semibold text-black">Open Everest Discord <ArrowUpRight size={15}/></a>
 <p className="mt-4 text-[11px] leading-5 text-muted"><ClipboardCheck size={13} className="mr-1 inline"/>Do not share passwords, OTPs, full card details or account recovery codes. Your order stays pending until staff verify payment.</p>
 </div></div></main>;
}
