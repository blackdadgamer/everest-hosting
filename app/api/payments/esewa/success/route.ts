import {createHmac,timingSafeEqual} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import {createAdminClient} from '@/lib/supabase/admin';
export const runtime='nodejs';
export async function GET(request:NextRequest){
 const encoded=request.nextUrl.searchParams.get('data');
 if(!encoded)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=invalid_callback',request.url));
 let payload:{transaction_code?:string;status?:string;total_amount?:string;transaction_uuid?:string;product_code?:string;signed_field_names?:string;signature?:string};
 try{payload=JSON.parse(Buffer.from(encoded,'base64').toString('utf8'))}catch{return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=invalid_callback',request.url))}
 const secret=process.env.ESEWA_SECRET_KEY;
 if(!secret||!payload.signature||!payload.signed_field_names||!payload.transaction_uuid)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=provider_unconfigured',request.url));
 const fields=payload.signed_field_names.split(',');
 if(!['total_amount','transaction_uuid','product_code'].every(k=>fields.includes(k))||payload.product_code!==process.env.ESEWA_PRODUCT_CODE)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=signature_failed',request.url));
 const message=fields.map(k=>k+'='+String((payload as Record<string,unknown>)[k]??'')).join(',');
 const expected=createHmac('sha256',secret).update(message).digest('base64');
 const a=Buffer.from(expected),b=Buffer.from(payload.signature);
 if(a.length!==b.length||!timingSafeEqual(a,b))return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=signature_failed',request.url));
 const admin=createAdminClient();
 const {data:intent}=await admin.from('payment_intents').select('id,amount,currency,provider,provider_reference').eq('id',payload.transaction_uuid).eq('provider','esewa').maybeSingle();
 if(!intent||intent.currency!=='NPR'||Number(intent.amount).toFixed(2)!==Number(payload.total_amount).toFixed(2))return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=amount_mismatch',request.url));
 const base=process.env.ESEWA_ENVIRONMENT==='production'?'https://epay.esewa.com.np':'https://rc.esewa.com.np';
 const statusUrl=new URL(base+'/api/epay/transaction/status/');
 statusUrl.searchParams.set('product_code',process.env.ESEWA_PRODUCT_CODE||'');
 statusUrl.searchParams.set('total_amount',Number(intent.amount).toFixed(2));
 statusUrl.searchParams.set('transaction_uuid',intent.id);
 const verify=await fetch(statusUrl,{method:'GET',cache:'no-store'});
 if(!verify.ok)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=verification_pending',request.url));
 const verified=await verify.json() as {status?:string;total_amount?:string;transaction_uuid?:string;ref_id?:string};
 if(verified.status!=='COMPLETE'||Number(verified.total_amount).toFixed(2)!==Number(intent.amount).toFixed(2)||verified.transaction_uuid!==intent.id)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=verification_pending',request.url));
 const ref=verified.ref_id||payload.transaction_code||intent.id;
 await admin.rpc('set_payment_provider_reference_service',{p_intent_id:intent.id,p_provider_reference:ref});
 const {error}=await admin.rpc('settle_plan_payment_intent',{p_intent_id:intent.id,p_provider:'esewa',p_provider_reference:ref});
 if(error)return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=settlement_pending',request.url));
 return NextResponse.redirect(new URL('/dashboard/instances/new?checkout=paid',request.url));
}
