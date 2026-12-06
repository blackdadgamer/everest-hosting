import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {Brand} from '@/components/brand';
import {Activity,LogOut,UserRound} from 'lucide-react';
import {DashboardNav} from '@/components/dashboard-nav';

export default async function DashboardLayout({children}:{children:React.ReactNode}){
 const supabase=await createClient();
 const{data:claimsData}=await supabase.auth.getClaims();
 const claims=claimsData?.claims;
 if(!claims?.sub)redirect('/login');
 const [{data:user},{data:profile},{data:accessData}]=await Promise.all([
  supabase.auth.getUser(),
  supabase.from('profiles').select('display_name').eq('id',claims.sub).maybeSingle(),
  supabase.rpc('current_user_access')
 ]);
 const access=accessData as {roles?:string[]}|null;
 const isSupervisor=(access?.roles||[]).includes('supervisor');
 const displayName=profile?.display_name||user?.user?.email?.split('@')[0]||'Account';
 return <div className='min-h-screen bg-ink lg:pl-64'>
  <aside className='fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/[.07] bg-[#090e0b] px-5 py-6 lg:flex'>
   <Brand/>
   <div className='mt-12'><p className='mb-3 px-3 text-[9px] font-bold tracking-[.2em] text-slate-600'>YOUR WORKSPACE</p><DashboardNav staff={isSupervisor}/></div>
   <div className='mt-auto border-t border-white/[.07] pt-4'>
    <Link href='/dashboard/account' className='flex items-center gap-3 rounded-xl border border-white/[.07] bg-white/[.025] p-3 transition-colors hover:border-lime/20 hover:bg-lime/[.035]'>
     <span className='grid h-9 w-9 shrink-0 place-items-center rounded-full border border-lime/20 bg-lime/[.08] text-lime'><UserRound size={16}/></span>
     <span className='min-w-0 flex-1'><b className='block truncate text-xs font-semibold text-slate-200'>{displayName}</b><small className='mt-1 block truncate text-[9px] text-slate-500'>{user?.user?.email}</small></span>
     <span className='text-[9px] text-lime'>Account</span>
    </Link>
    <form action='/auth/signout' method='post'><button className='mt-3 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs text-slate-400 transition hover:bg-white/[.04] hover:text-white'><LogOut size={15}/>Sign out</button></form>
   </div>
  </aside>
  <header className='sticky top-0 z-30 border-b border-white/[.07] bg-[#080c09]/90 backdrop-blur-xl lg:hidden'>
   <div className='flex items-center justify-between px-4 py-3'><Brand/><Link href='/dashboard/account' aria-label='Account' className='grid h-9 w-9 place-items-center rounded-full border border-lime/20 bg-lime/[.08] text-lime'><UserRound size={16}/></Link></div>
   <DashboardNav staff={isSupervisor} mobile/>
  </header>
  <div className='hidden h-14 items-center justify-between border-b border-white/[.06] bg-[#090e0b]/75 px-8 lg:flex'><div className='flex items-center gap-2 text-[9px] font-semibold tracking-[.16em] text-slate-500'><Activity size={13} className='text-lime'/> EVEREST HOSTING <span className='text-slate-700'>/</span> CUSTOMER CONSOLE</div><div className='flex items-center gap-4'><Link href='/status' className='text-[10px] text-slate-500 transition hover:text-lime'>Platform status</Link><span className='h-1 w-1 rounded-full bg-slate-700'/><span className='text-[10px] text-slate-500'>Signed in as {displayName}</span></div></div>
  <div className='min-h-screen'>{children}</div>
  <div className='pointer-events-none fixed bottom-5 right-5 z-20 hidden items-center gap-2 rounded-full border border-white/[.07] bg-[#0d130f]/90 px-3 py-2 text-[9px] text-slate-500 shadow-xl xl:flex'><Activity size={12} className='text-lime'/>EVEREST HOSTING CONSOLE</div>
 </div>;
}
