"use client";
import {useEffect,useRef} from 'react';
export function EsewaAutoSubmit({action,fields}:{action:string;fields:Record<string,string>}){
 const ref=useRef<HTMLFormElement>(null);
 useEffect(()=>{ref.current?.submit()},[]);
 return <form ref={ref} action={action} method="POST" className="mt-5"><input type="hidden" name="amount" value={fields.amount}/>{Object.entries(fields).filter(([k])=>k!=='amount').map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}<noscript><button className="rounded-lg bg-lime px-4 py-3 text-black">Continue to eSewa</button></noscript></form>;
}
