import {NextRequest,NextResponse} from 'next/server';
import {createAdminClient} from '@/lib/supabase/admin';
export const runtime='nodejs';
export async function GET(request:NextRequest){
 const intentId=request.nextUrl.searchParams.get('intent');const pidx=request.nextUrl.searchParams.get('pidx');
 if(!intentId||!pidx)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=invalid_callback',request.url));
 const secret=process.env.KHALTI_SECRET_KEY;if(!secret)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=provider_unconfigured',request.url));
 const admin=createAdminClient();
 const {data:intent}=await admin.from('payment_intents').select('id,amount,currency,provider,provider_reference').eq('id',intentId).eq('provider','khalti').maybeSingle();
 if(!intent||intent.currency!=='NPR'||intent.provider_reference!==pidx)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=invalid_callback',request.url));
 const base=process.env.KHALTI_ENVIRONMENT==='production'?'https://khalti.com':'https://dev.khalti.com';
 const response=await fetch(base+'/api/v2/epayment/lookup/',{method:'POST',headers:{Authorization:'Key '+secret,'Content-Type':'application/json'},body:JSON.stringify({pidx}),cache:'no-store'});
 if(!response.ok)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=verification_pending',request.url));
 const result=await response.json() as {status?:string;total_amount?:number;transaction_id?:string;pidx?:string};
 if(result.status!=='Completed'||Number(result.total_amount)!==Math.round(Number(intent.amount)*100)||result.pidx!==pidx)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=verification_pending',request.url));
 const {error}=await admin.rpc('settle_plan_payment_intent',{p_intent_id:intent.id,p_provider:'khalti',p_provider_reference:pidx});
 if(error)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=settlement_pending',request.url));
 return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=paid',request.url));
}
