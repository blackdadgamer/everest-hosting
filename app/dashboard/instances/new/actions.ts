"use server";
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
const DISCORD_INVITE='https://discord.gg/vSwJ6dKgws';
export async function createPlanCheckout(formData:FormData){
 const supabase=await createClient();const {data:claimsData}=await supabase.auth.getClaims();const userId=claimsData?.claims?.sub;
 if(!userId)redirect('/login');
 const planId=String(formData.get('plan_id')??''),instanceName=String(formData.get('instance_name')??'').trim();
 const runtime=String(formData.get('runtime')??'nodejs'),billingMode=String(formData.get('billing_mode')??'monthly');
 const currency=String(formData.get('currency')??'NPR'),method=String(formData.get('payment_method')??'manual');
 if(!/^[0-9a-f-]{36}$/i.test(planId)||instanceName.length<2||instanceName.length>48||!['nodejs','python'].includes(runtime)||!['hourly','monthly'].includes(billingMode)||!['NPR','USD','INR'].includes(currency)||!['esewa','khalti','wallet','manual'].includes(method))redirect('/dashboard/instances/new?checkout=invalid');
 if((method==='esewa'||method==='khalti')&&currency!=='NPR')redirect('/dashboard/instances/new?checkout=npr_only');
 const {data:plan}=await supabase.from('compute_plans').select('*').eq('id',planId).eq('is_active',true).maybeSingle();
 if(!plan)redirect('/dashboard/instances/new?checkout=unavailable');
 const rate=Number(plan[billingMode+'_rate_'+currency.toLowerCase()]);
 if(!Number.isFinite(rate)||rate<=0)redirect('/dashboard/instances/new?checkout=unpriced');
 const amount=Number((billingMode==='hourly'?rate*24:rate).toFixed(2));
 const {data:booking,error:bookingError}=await supabase.from('plan_bookings').insert({user_id:userId,plan_id:planId,instance_name:instanceName,runtime,billing_mode:billingMode,currency,status:'pending',customer_note:billingMode==='hourly'?'Initial checkout covers a 24-hour reservation estimate; live hourly metering is not yet enabled.':null}).select('id').single();
 if(bookingError||!booking)redirect('/dashboard/instances/new?checkout=failed');
 if(method==='manual'){
  const {data:request,error}=await supabase.from('payment_requests').insert({user_id:userId,amount,currency,method:'manual',provider_reference:'plan-booking:'+booking.id,status:'pending'}).select('id').single();
  if(error||!request)redirect('/dashboard/instances/new?checkout=failed');
  const {error:ticketError}=await supabase.from('billing_tickets').insert({user_id:userId,payment_request_id:request.id,external_ticket_url:DISCORD_INVITE,subject:'Manual payment verification · '+instanceName,status:'open'});
  if(ticketError)redirect('/dashboard/instances/new?checkout=ticket_failed');
  revalidatePath('/dashboard/instances/new');redirect('/dashboard/instances/new/manual-payment?request='+request.id+'&booking='+booking.id);
 }
 if(method==='wallet'){
  const {data,error}=await supabase.rpc('pay_plan_with_wallet',{p_booking_id:booking.id});
  if(error||!data)redirect('/dashboard/instances/new?checkout=wallet_failed');
  revalidatePath('/dashboard/wallet');revalidatePath('/dashboard/instances/new');redirect('/dashboard/instances/new?checkout=wallet_paid');
 }
 const {data:intentRows,error:intentError}=await supabase.rpc('create_plan_payment_intent',{p_booking_id:booking.id,p_provider:method});
 const intent=Array.isArray(intentRows)?intentRows[0]:intentRows;
 if(intentError||!intent?.intent_id)redirect('/dashboard/instances/new?checkout=failed');
 if(method==='esewa')redirect('/payments/esewa/redirect?intent='+encodeURIComponent(intent.intent_id));
 const secret=process.env.KHALTI_SECRET_KEY;if(!secret)redirect('/dashboard/instances/new?checkout=provider_unconfigured');
 const base=process.env.KHALTI_ENVIRONMENT==='production'?'https://khalti.com':'https://dev.khalti.com';
 const site=(process.env.NEXT_PUBLIC_SITE_URL||'https://hosting.everestai.cloud').replace(/\/$/,'');
 const response=await fetch(base+'/api/v2/epayment/initiate/',{method:'POST',headers:{Authorization:'Key '+secret,'Content-Type':'application/json'},body:JSON.stringify({return_url:site+'/api/payments/khalti/return?intent='+intent.intent_id,website_url:site,amount:Math.round(Number(intent.amount)*100),purchase_order_id:intent.intent_id,purchase_order_name:instanceName}),cache:'no-store'});
 if(!response.ok)redirect('/dashboard/instances/new?checkout=provider_error');
 const payload=await response.json() as {pidx?:string;payment_url?:string};if(!payload.pidx||!payload.payment_url)redirect('/dashboard/instances/new?checkout=provider_error');
 const {error:refError}=await supabase.rpc('attach_payment_provider_reference',{p_intent_id:intent.intent_id,p_provider_reference:payload.pidx});
 if(refError)redirect('/dashboard/instances/new?checkout=provider_error');
 redirect(payload.payment_url);
}
