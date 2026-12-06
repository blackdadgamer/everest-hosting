import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {Brand} from '@/components/brand';
import {Activity,Bot,CreditCard,LayoutDashboard,LifeBuoy,LogOut,Server,ShieldCheck,Wallet,UserRound,Headset} from 'lucide-react';

const links=[{href:'/dashboard',label:'Overview',icon:LayoutDashboard},{href:'/dashboard/bots',label:'Bots running',icon:Bot},{href:'/dashboard/instances',label:'Instances',icon:Server},{href:'/dashboard/wallet',label:'Wallet',icon:Wallet},{href:'/dashboard/billing',label:'Billing',icon:CreditCard},{href:'/dashboard/support',label:'Support',icon:LifeBuoy}];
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
 const roles=access?.roles||[];
 const isAdmin=roles.includes('admin');
 const isSupervisor=roles.includes('supervisor');
 const displayName=profile?.display_name||user?.user?.email?.split('@')[0]||'Account';
 return <div className='min-h-screen bg-ink lg:pl-64'>
  <aside className='fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/[.07] bg-[#0a0f0c] px-5 py-6 lg:flex'>
   <Brand/>
   <div className='mt-12'>
    <p className='mb-3 px-3 text-[9px] font-bold tracking-[.2em] text-slate-600'>WORKSPACE</p>
    <nav className='space-y-1'>{links.map(({href,label,icon:Icon})=><Link key={href} href={href} className='group flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs text-slate-400 transition-colors hover:bg-white/[.04] hover:text-white'><Icon size={16} className='text-slate-500 group-hover:text-lime'/>{label}</Link>)}</nav>
    {(isAdmin||isSupervisor)&&<><p className='mb-3 mt-9 px-3 text-[9px] font-bold tracking-[.2em] text-slate-600'>STAFF WORKSPACE</p>{isSupervisor&&<Link href='/dashboard/staff' className='flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs text-slate-300 hover:bg-white/[.04]'><Headset size={16} className='text-lime'/>Supervisor desk</Link>}{isAdmin&&<Link href='/dashboard/admin' className='flex items-center gap-3 rounded-lg border border-lime/15 bg-lime/[.045] px-3 py-2.5 text-xs text-lime'><ShieldCheck size={16}/>Admin console</Link>}</>}
   </div>
   <div className='mt-auto border-t border-white/[.07] pt-4'>
    <Link href='/dashboard/account' className='flex items-center gap-3 rounded-xl border border-white/[.07] bg-white/[.025] p-3 transition-colors hover:border-lime/20 hover:bg-lime/[.035]'>
     <span className='grid h-9 w-9 shrink-0 place-items-center rounded-full border border-lime/20 bg-lime/[.08] text-lime'><UserRound size={16}/></span>
     <span className='min-w-0 flex-1'><b className='block truncate text-xs font-semibold text-slate-200'>{displayName}</b><small className='mt-1 block truncate text-[9px] text-slate-500'>{user?.user?.email}</small></span>
     <span className='text-[9px] text-lime'>Account</span>
    </Link>
    <form action='/auth/signout' method='post'><button className='mt-3 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs text-slate-400 hover:bg-white/[.04] hover:text-white'><LogOut size={15}/>Sign out</button></form>
   </div>
  </aside>
  <header className='sticky top-0 z-30 border-b border-white/[.07] bg-[#080c09]/90 backdrop-blur-xl lg:hidden'>
   <div className='flex items-center justify-between px-4 py-3'><Brand/><Link href='/dashboard/account' aria-label='Account' className='grid h-9 w-9 place-items-center rounded-full border border-lime/20 bg-lime/[.08] text-lime'><UserRound size={16}/></Link></div>
   <nav aria-label='Workspace navigation' className='flex gap-1 overflow-x-auto px-3 pb-3'>{links.map(({href,label,icon:Icon})=><Link key={href} href={href} className='inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/[.06] bg-white/[.025] px-3 py-2 text-[10px] text-slate-300'><Icon size={13}/>{label}</Link>)}{isSupervisor&&<Link href='/dashboard/staff' className='inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/[.06] px-3 py-2 text-[10px] text-slate-300'><Headset size={13}/>Staff</Link>}{isAdmin&&<Link href='/dashboard/admin' className='inline-flex shrink-0 items-center gap-2 rounded-lg border border-lime/15 bg-lime/[.05] px-3 py-2 text-[10px] text-lime'><ShieldCheck size={13}/>Admin</Link>}</nav>
  </header>
  <div className='min-h-screen'>{children}</div>
  <div className='pointer-events-none fixed bottom-5 right-5 z-20 hidden items-center gap-2 rounded-full border border-white/[.07] bg-[#0d130f]/90 px-3 py-2 text-[9px] text-slate-500 shadow-xl xl:flex'><Activity size={12} className='text-lime'/>EVEREST HOSTING CONSOLE</div>
 </div>;
}
