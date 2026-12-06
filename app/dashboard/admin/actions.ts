"use server";

import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';

export async function reviewPaymentRequest(formData: FormData) {
  const supabase = await createClient();
  const {data: claimsData} = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) redirect('/login');

  const requestId = String(formData.get('request_id') ?? '');
  const decision = String(formData.get('decision') ?? '');
  const note = String(formData.get('review_note') ?? '').trim().slice(0, 1000);

  if (!/^[0-9a-f-]{36}$/i.test(requestId) || !['approve', 'reject'].includes(decision)) {
    redirect('/admin?error=invalid');
  }

  const {error} = await supabase.rpc('review_payment_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_review_note: note || null,
  });

  if (error) redirect('/admin?error=review');
  revalidatePath('/admin');
  revalidatePath('/dashboard/wallet');
  redirect('/admin?reviewed=1');
}
