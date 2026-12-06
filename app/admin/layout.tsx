import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {Brand} from '@/components/brand';
import {LogOut,ShieldCheck,Server,Layers,LayoutDashboard} from 'lucide-react';

export default async function AdminLayout({children}:{children:React.ReactNode}){
 const s=await createClient();const {data:c}=await s.auth.getClaims();if(!c?.claims?.sub)redirect('/login');
 const {data}=await s.rpc('current_user_access');const access=data as {roles?:string[]}|null;
 if(!access?.roles?.includes('admin'))redirect('/dashboard');
 const nav=[{href:'/admin',label:'Overview',icon:LayoutDashboard},{href:'/admin/nodes',label:'Compute nodes',icon:Server},{href:'/admin/instances',label:'Instances',icon:Layers}];
 return <div className="min-h-screen bg-ink">
  <header className="sticky top-0 z-40 border-b border-white/[.07] bg-[#090e0b]/95 backdrop-blur-xl"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-7"><div className="flex items-center gap-6"><Brand/><span className="hidden h-8 w-px bg-white/[.09] sm:block"/><span className="hidden items-center gap-2 rounded-full border border-lime/20 bg-lime/[.05] px-3 py-2 text-[9px] font-bold tracking-[.14em] text-lime sm:inline-flex"><ShieldCheck size={13}/> ADMIN</span></div><div className="flex items-center gap-3"><Link href="/dashboard" className="text-[10px] text-slate-400 transition hover:text-white">Customer workspace</Link><form action="/auth/signout" method="post"><button className="inline-flex items-center gap-2 rounded-lg border border-white/[.08] px-3 py-2 text-[10px] text-slate-400 transition hover:border-white/20 hover:text-white"><LogOut size={13}/>Sign out</button></form></div></div><nav aria-label="Admin navigation" className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-5 pb-3 sm:px-7">{nav.map(({href,label,icon:Icon})=><Link key={href} href={href} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/[.06] bg-white/[.02] px-3 py-2 text-[10px] text-slate-400 transition hover:border-lime/20 hover:bg-lime/[.05] hover:text-lime"><Icon size={13}/>{label}</Link>)}</nav></header>
  <main className="mx-auto max-w-7xl">{children}</main>
 </div>;
}
