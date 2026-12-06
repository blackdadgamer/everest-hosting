'use client';
import {useActionState} from 'react';
import {enrollComputeNode,type EnrollmentState} from './actions';
const initial:EnrollmentState={};
export function NodeEnrollmentForm(){
 const [state,action,pending]=useActionState(enrollComputeNode,initial);
 return <form action={action} className="mt-5 space-y-3">
  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
   <label className="text-xs text-muted">Host name<input name="name" required minLength={3} maxLength={40} placeholder="everest-m11-01" className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white"/></label>
   <label className="text-xs text-muted">Region<input name="region" required defaultValue="NP" maxLength={2} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm uppercase text-white"/></label>
   <label className="text-xs text-muted">CPU capacity (millicores)<input name="cpu_capacity_millicores" type="number" min="100" max="64000" step="100" defaultValue="1000" required className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white"/></label>
   <label className="text-xs text-muted">Reserved RAM (MB)<input name="reserved_memory_mb" type="number" min="256" max="32768" step="128" defaultValue="512" required className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white"/></label>
  </div>
  <button disabled={pending} className="rounded-lg bg-lime px-4 py-2.5 text-xs font-bold text-black disabled:opacity-50">{pending?'Enrolling…':'Enroll host'}</button>
  {state.error&&<p role="alert" className="rounded-lg border border-red-400/20 bg-red-400/5 p-3 text-xs text-red-200">{state.error}</p>}
  {state.token&&<div className="rounded-xl border border-lime/20 bg-lime/5 p-4"><p className="text-xs font-semibold text-lime">Host enrolled: {state.nodeName}</p><p className="mt-2 text-xs text-muted">Copy this credential now. It is shown only once. Store it as EVEREST_AGENT_TOKEN on the host; never paste it into customer-facing pages or commit it to Git.</p><code className="mt-3 block break-all rounded-lg bg-black/30 p-3 text-xs text-white">{state.token}</code></div>}
 </form>;
}
