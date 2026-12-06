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
    redirect('/dashboard/admin?error=invalid');
  }

  const {error} = await supabase.rpc('review_payment_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_review_note: note || null,
  });

  if (error) redirect('/dashboard/admin?error=review');
  revalidatePath('/dashboard/admin');
  revalidatePath('/dashboard/wallet');
  redirect('/dashboard/admin?reviewed=1');
}
