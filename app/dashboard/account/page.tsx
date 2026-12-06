import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {ArrowLeft,ShieldCheck,Wallet,Mail,CalendarDays,LockKeyhole,Settings2} from 'lucide-react';
export const metadata={title:'Account'};
export default async function AccountPage(){
 const s=await createClient();
 const{data:claimsData}=await s.auth.getClaims();
 const claims=claimsData?.claims;
 if(!claims?.sub)redirect('/login');
 const [{data:user},{data:profile},{data:wallets},{data:accessData}]=await Promise.all([
  s.auth.getUser(),
  s.from('profiles').select('display_name,email,created_at').eq('id',claims.sub).maybeSingle(),
  s.from('wallets').select('currency,balance').eq('user_id',claims.sub),
  s.rpc('current_user_access')
 ]);
 const access=accessData as {roles?:string[]}|null;
 const roles=access?.roles||['customer'];
 const joined=profile?.created_at?new Date(profile.created_at).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'}):'—';
 return <main className='mx-auto max-w-5xl px-5 py-8 sm:px-7 lg:px-9 lg:py-10'>
  <Link href='/dashboard' className='inline-flex items-center gap-2 text-xs text-slate-400 hover:text-lime'><ArrowLeft size={14}/>Back to workspace</Link>
  <div className='mt-7 flex flex-wrap items-end justify-between gap-4'><div><p className='text-[9px] font-bold tracking-[.22em] text-lime'>PERSONAL SPACE</p><h1 className='mt-3 text-3xl font-semibold tracking-tight sm:text-4xl'>Your account</h1><p className='mt-2 text-sm text-slate-400'>Identity, access and billing at a glance.</p></div><span className='inline-flex items-center gap-2 rounded-full border border-lime/20 bg-lime/[.06] px-3 py-2 text-[10px] text-lime'><ShieldCheck size={13}/>Verified session</span></div>
  <section className='mt-8 overflow-hidden rounded-2xl border border-white/[.08] bg-gradient-to-br from-[#17231a] via-[#101712] to-[#0d130f] p-6 sm:p-8'>
   <div className='flex flex-wrap items-center gap-4'><span className='grid h-16 w-16 place-items-center rounded-2xl border border-lime/25 bg-lime/[.08] text-2xl font-semibold text-lime'>{(profile?.display_name||user?.user?.email||'E').slice(0,1).toUpperCase()}</span><div className='min-w-0'><p className='text-xl font-semibold'>{profile?.display_name||user?.user?.email?.split('@')[0]||'Everest member'}</p><p className='mt-1 truncate text-xs text-slate-400'>{user?.user?.email}</p><div className='mt-3 flex flex-wrap gap-2'>{roles.map(role=><span key={role} className='rounded-full border border-lime/20 bg-lime/[.06] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider text-lime'>{role}</span>)}</div></div></div>
   <div className='mt-7 grid gap-3 border-t border-white/[.08] pt-5 sm:grid-cols-2'><div className='flex items-center gap-3'><Mail size={16} className='text-lime'/><div><small className='block text-[9px] uppercase tracking-wider text-slate-500'>Email address</small><span className='mt-1 block text-xs text-slate-200'>{profile?.email||user?.user?.email}</span></div></div><div className='flex items-center gap-3'><CalendarDays size={16} className='text-lime'/><div><small className='block text-[9px] uppercase tracking-wider text-slate-500'>Member since</small><span className='mt-1 block text-xs text-slate-200'>{joined}</span></div></div></div>
  </section>
  <div className='mt-5 grid gap-4 md:grid-cols-2'>
   <section className='rounded-2xl border border-white/[.08] bg-[#0e1410] p-5'><div className='flex items-center gap-2'><Wallet size={17} className='text-lime'/><h2 className='text-sm font-semibold'>Wallet balances</h2></div><div className='mt-5 space-y-3'>{['NPR','USD','INR'].map(currency=>{const w=wallets?.find(x=>x.currency===currency);return <div key={currency} className='flex items-center justify-between border-b border-white/[.06] pb-3 last:border-0 last:pb-0'><span className='text-xs text-slate-400'>{currency}</span><b className='text-sm'>{w?Number(w.balance).toFixed(2):'—'}</b></div>})}</div><Link href='/dashboard/wallet' className='mt-5 inline-flex text-xs text-lime hover:text-white'>View wallet →</Link></section>
   <section className='rounded-2xl border border-white/[.08] bg-[#0e1410] p-5'><div className='flex items-center gap-2'><LockKeyhole size={17} className='text-lime'/><h2 className='text-sm font-semibold'>Security & preferences</h2></div><p className='mt-3 text-xs leading-6 text-slate-400'>Your account access is protected by Supabase Auth and database policies. Staff permissions are assigned separately by platform administrators.</p><div className='mt-5 flex items-center gap-2 rounded-lg border border-white/[.06] bg-white/[.02] p-3 text-[10px] text-slate-400'><Settings2 size={14} className='text-lime'/>Profile editing and session management are being added.</div></section>
  </div>
 </main>;
}
