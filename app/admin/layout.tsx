import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {Brand} from '@/components/brand';
import {LogOut,ShieldCheck} from 'lucide-react';
export default async function AdminLayout({children}:{children:React.ReactNode}){
 const s=await createClient();const {data:c}=await s.auth.getClaims();if(!c?.claims?.sub)redirect('/login');
 const {data}=await s.rpc('current_user_access');const access=data as {roles?:string[]}|null;
 if(!access?.roles?.includes('admin'))redirect('/dashboard');
 return <div className="min-h-screen bg-ink"><header className="border-b border-white/[.07] bg-[#0a0f0c]"><div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4"><Brand/><div className="flex items-center gap-4"><span className="inline-flex items-center gap-2 rounded-full border border-lime/20 bg-lime/5 px-3 py-2 text-[10px] font-semibold tracking-wider text-lime"><ShieldCheck size={13}/>ADMIN CONTROL PLANE</span><Link href="/dashboard" className="text-xs text-slate-400 hover:text-white">Customer console</Link><form action="/auth/signout" method="post"><button className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white"><LogOut size={14}/>Sign out</button></form></div></div></header><main className="mx-auto max-w-7xl">{children}</main></div>;
}
