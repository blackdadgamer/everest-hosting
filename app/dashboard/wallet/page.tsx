import {redirect} from 'next/navigation';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {Wallet,ArrowDownToLine,ArrowUpRight,Clock3,ShieldCheck} from 'lucide-react';
import {submitTopupRequest} from './actions';

export const metadata={title:'Wallet'};

type WalletPageProps={searchParams?:Promise<{request?:string;error?:string}>};

export default async function WalletPage({searchParams}:WalletPageProps){
  const s=await createClient();
  const {data:claimsData}=await s.auth.getClaims();
  const claims=claimsData?.claims;
  if(!claims?.sub)redirect('/login');

  const [{data:wallets},{data:tx},{data:requests}]=await Promise.all([
    s.from('wallets').select('currency,balance').eq('user_id',claims.sub),
    s.from('wallet_transactions').select('id,kind,amount,currency,description,created_at').eq('user_id',claims.sub).order('created_at',{ascending:false}).limit(30),
    s.from('payment_requests').select('id,amount,currency,method,provider_reference,status,review_note,created_at').eq('user_id',claims.sub).order('created_at',{ascending:false}).limit(20),
  ]);
  const params=await searchParams;

  return <main className='min-h-screen bg-ink p-6'>
    <div className='mx-auto max-w-5xl'>
      <Link href='/dashboard' className='text-xs text-muted'>← Console</Link>
      <div className='mt-7 flex flex-wrap items-end justify-between gap-4'>
        <div><p className='text-xs font-bold tracking-widest text-lime'>ACCOUNT FUNDS</p><h1 className='mt-2 text-3xl font-semibold'>Wallet</h1><p className='mt-2 text-sm text-muted'>Balances, top-up requests and an immutable transaction history.</p></div>
        <span className='inline-flex items-center gap-2 rounded-full border border-lime/20 bg-lime/5 px-3 py-2 text-xs text-lime'><ShieldCheck size={14}/>Ledger protected</span>
      </div>

      {params?.request==='submitted'&&<p role='status' className='mt-6 rounded-xl border border-lime/20 bg-lime/5 p-4 text-sm text-lime'>Your top-up request was submitted. It will remain pending until a staff member verifies the payment.</p>}
      {params?.error&&<p role='alert' className='mt-6 rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm text-red-200'>{params.error==='amount'?'Enter a valid amount.':params.error==='currency'?'Choose a supported currency.':'The request could not be submitted. Please try again.'}</p>}

      <div className='mt-8 grid gap-3 sm:grid-cols-3'>
        {['NPR','USD','INR'].map(c=>{const w=wallets?.find(x=>x.currency===c);return <div key={c} className='glass rounded-xl p-5'><Wallet className='text-lime'/><p className='mt-4 text-xs text-muted'>{c} available</p><p className='mt-1 text-2xl font-semibold tabular-nums'>{w?Number(w.balance).toFixed(2):'0.00'}</p></div>})}
      </div>

      <div className='mt-8 grid gap-5 lg:grid-cols-[.9fr_1.1fr]'>
        <section className='glass rounded-2xl p-6'>
          <div className='flex items-center gap-2'><ArrowDownToLine className='text-lime' size={18}/><h2 className='font-semibold'>Request a top-up</h2></div>
          <p className='mt-2 text-xs leading-6 text-muted'>Submit a payment reference for manual verification. No payment is taken here and no balance is added until an administrator verifies the payment.</p>
          <form action={submitTopupRequest} className='mt-5 space-y-4'>
            <label className='block text-xs text-slate-300'>Amount<input name='amount' type='number' min='1' max='1000000' step='0.01' required placeholder='e.g. 500' className='mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-lime/50'/></label>
            <label className='block text-xs text-slate-300'>Currency<select name='currency' required defaultValue='NPR' className='mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-lime/50'><option value='NPR'>NPR — Nepalese rupee</option><option value='USD'>USD — US dollar</option><option value='INR'>INR — Indian rupee</option></select></label>
            <label className='block text-xs text-slate-300'>Payment reference<input name='provider_reference' maxLength={120} placeholder='Transaction ID / reference (if available)' className='mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-lime/50'/></label>
            <button type='submit' className='inline-flex w-full items-center justify-center gap-2 rounded-lg bg-lime px-4 py-3 text-sm font-semibold text-black hover:bg-lime/90'>Submit for verification <ArrowUpRight size={15}/></button>
          </form>
          <p className='mt-4 text-[10px] leading-5 text-muted'>Manual review is the only top-up path currently enabled. eSewa, Khalti, PayPal and card checkout are not connected yet. Never enter a password, OTP or card number here.</p>
        </section>

        <section className='glass overflow-hidden rounded-2xl'>
          <div className='border-b border-white/5 p-5'><h2 className='font-semibold'>Top-up requests</h2><p className='mt-1 text-xs text-muted'>Track verification and any staff review note.</p></div>
          {requests?.length?requests.map(x=><div key={x.id} className='border-b border-white/5 p-5 last:border-0'>
            <div className='flex flex-wrap items-center justify-between gap-3'><div><b className='text-sm'>{x.currency} {Number(x.amount).toFixed(2)}</b><small className='mt-1 block text-muted'>{new Date(x.created_at).toLocaleString()}</small></div><span className={'rounded-full px-3 py-1 text-[10px] '+(x.status==='approved'?'bg-lime/10 text-lime':x.status==='rejected'?'bg-red-400/10 text-red-200':'bg-amber-300/10 text-amber-200')}>{x.status.replace('_',' ')}</span></div>
            {x.provider_reference&&<p className='mt-2 text-xs text-muted'>Reference: {x.provider_reference}</p>}
            {x.review_note&&<p className='mt-2 text-xs text-slate-300'>Review note: {x.review_note}</p>}
          </div>):<p className='p-8 text-center text-sm text-muted'>No top-up requests yet.</p>}
        </section>
      </div>

      <section className='glass mt-8 overflow-hidden rounded-2xl'>
        <div className='flex items-center justify-between border-b border-white/5 p-5'><div><h2 className='font-semibold'>Transaction history</h2><p className='mt-1 text-xs text-muted'>Wallet credits, compute charges, refunds and adjustments.</p></div><Clock3 size={17} className='text-lime'/></div>
        {tx?.length?tx.map(x=><div key={x.id} className='flex flex-wrap items-center justify-between gap-3 border-b border-white/5 p-5 last:border-0'><span><b className='block text-sm'>{x.description||x.kind.replace('_',' ')}</b><small className='text-muted'>{new Date(x.created_at).toLocaleString()} · {x.kind.replace('_',' ')}</small></span><span className={'text-sm font-semibold tabular-nums '+(Number(x.amount)>0?'text-lime':'text-slate-100')}>{Number(x.amount)>0?'+':'−'}{x.currency} {Math.abs(Number(x.amount)).toFixed(2)}</span></div>):<p className='p-10 text-center text-sm text-muted'>No wallet transactions yet.</p>}
      </section>
      <Link href='/dashboard/billing' className='mt-5 inline-flex items-center gap-2 text-sm text-lime'>View compute billing <ArrowUpRight size={15}/></Link>
    </div>
  </main>;
}
