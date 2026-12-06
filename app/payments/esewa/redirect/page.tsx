import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {EsewaAutoSubmit} from './submit';
import {createHmac} from 'node:crypto';
export const metadata={title:'Redirecting to eSewa'};
export default async function EsewaRedirect({searchParams}:{searchParams:Promise<{intent?:string}>}){
 const {intent}=await searchParams;const s=await createClient();const {data:c}=await s.auth.getClaims();const uid=c?.claims?.sub;if(!uid)redirect('/login');
 if(!intent)redirect('/dashboard/instances/new');
 const {data:p}=await s.from('payment_intents').select('id,amount,currency,provider,status').eq('id',intent).eq('user_id',uid).eq('provider','esewa').maybeSingle();
 if(!p||p.status!=='pending'||p.currency!=='NPR')redirect('/dashboard/instances/new?checkout=unavailable');
 const productCode=process.env.ESEWA_PRODUCT_CODE,secret=process.env.ESEWA_SECRET_KEY;
 if(!productCode||!secret)redirect('/dashboard/instances/new?checkout=provider_unconfigured');
 const total=Number(p.amount).toFixed(2),transactionUuid=p.id;
 const signedFieldNames='total_amount,transaction_uuid,product_code';
 const message='total_amount='+total+',transaction_uuid='+transactionUuid+',product_code='+productCode;
 const signature=createHmac('sha256',secret).update(message).digest('base64');
 const production=process.env.ESEWA_ENVIRONMENT==='production';
 const action=production?'https://epay.esewa.com.np/api/epay/main/v2/form':'https://rc-epay.esewa.com.np/api/epay/main/v2/form';
 const site=(process.env.NEXT_PUBLIC_SITE_URL||'https://hosting.everestai.cloud').replace(/\/$/,'');
 return <main className="grid min-h-screen place-items-center bg-ink p-6"><div className="glass w-full max-w-md rounded-2xl p-7 text-center"><h1 className="text-xl font-semibold">Connecting to eSewa…</h1><p className="mt-2 text-sm text-muted">You are being redirected to the secure payment provider.</p><EsewaAutoSubmit action={action} fields={{amount:Number(p.amount).toFixed(2),tax_amount:'0',total_amount:total,transaction_uuid:transactionUuid,product_code:productCode,product_service_charge:'0',product_delivery_charge:'0',success_url:site+'/api/payments/esewa/success',failure_url:site+'/dashboard/instances/new?checkout=cancelled',signed_field_names:signedFieldNames,signature}}/></div></main>;
}
