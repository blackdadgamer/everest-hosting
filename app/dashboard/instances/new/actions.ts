"use server";
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';

export async function requestPlanBooking(formData:FormData){
 const s=await createClient();
 const {data:claimsData}=await s.auth.getClaims();
 const userId=claimsData?.claims?.sub;
 if(!userId)redirect('/login');

 const planId=String(formData.get('plan_id')??'');
 const instanceName=String(formData.get('instance_name')??'').trim().slice(0,48);
 const runtime=String(formData.get('runtime')??'nodejs');
 const billingMode=String(formData.get('billing_mode')??'hourly');
 const currency=String(formData.get('currency')??'NPR');
 if(!/^[0-9a-f-]{36}$/i.test(planId)||instanceName.length<2||
   !['nodejs','python'].includes(runtime)||
   !['hourly','monthly'].includes(billingMode)||
   !['NPR','USD','INR'].includes(currency)){
  redirect('/dashboard/instances/new?booking=invalid');
 }

 const {data:plan,error:planError}=await s.from('compute_plans')
  .select('id').eq('id',planId).eq('is_active',true).maybeSingle();
 if(planError||!plan)redirect('/dashboard/instances/new?booking=unavailable');

 const {error}=await s.from('plan_bookings').insert({
  user_id:userId,plan_id:planId,instance_name:instanceName,
  runtime,billing_mode:billingMode,currency,status:'pending'
 });
 if(error)redirect('/dashboard/instances/new?booking=failed');
 revalidatePath('/dashboard/instances/new');
 revalidatePath('/dashboard/instances');
 redirect('/dashboard/instances/new?booking=submitted');
}
