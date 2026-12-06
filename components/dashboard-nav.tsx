'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {Activity,Bot,CreditCard,LayoutDashboard,LifeBuoy,Server,Wallet,Headset} from 'lucide-react';

const links=[{href:'/dashboard',label:'Overview',icon:LayoutDashboard},{href:'/dashboard/bots',label:'My Bots',icon:Bot},{href:'/dashboard/instances',label:'Instances',icon:Server},{href:'/dashboard/wallet',label:'Wallet',icon:Wallet},{href:'/dashboard/billing',label:'Billing',icon:CreditCard},{href:'/dashboard/support',label:'Support',icon:LifeBuoy}];

export function DashboardNav({staff=false,mobile=false}:{staff?:boolean;mobile?:boolean}){
 const pathname=usePathname();
 const active=(href:string)=>href==='/dashboard'?pathname==='/dashboard':pathname===href||pathname.startsWith(href+'/');
 return <nav aria-label="Workspace navigation" className={mobile?'flex gap-1 overflow-x-auto px-3 pb-3':'space-y-1'}>
  {links.map(({href,label,icon:Icon})=>{const selected=active(href);return <Link key={href} href={href} aria-current={selected?'page':undefined} className={mobile?'inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-[10px] transition '+(selected?'border-lime/25 bg-lime/[.08] text-lime':'border-white/[.06] bg-white/[.025] text-slate-400 hover:text-white'):'group flex items-center gap-3 rounded-lg border px-3 py-2.5 text-xs transition '+(selected?'border-lime/15 bg-lime/[.07] text-lime':'border-transparent text-slate-400 hover:border-white/[.06] hover:bg-white/[.035] hover:text-white')}><Icon size={mobile?13:16} className={selected?'text-lime':'text-slate-500 group-hover:text-lime'}/>{label}{!mobile&&selected&&<span className="ml-auto h-1.5 w-1.5 rounded-full bg-lime"/>}</Link>})}
  {staff&&<Link href="/dashboard/staff" className={mobile?'inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/[.06] px-3 py-2 text-[10px] text-slate-300':'flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs text-slate-300 hover:bg-white/[.04]'}><Headset size={mobile?13:16} className="text-lime"/>Supervisor desk</Link>}
 </nav>
}
