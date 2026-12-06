"use server";

import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';

export async function submitTopupRequest(formData: FormData) {
  const supabase = await createClient();
  const {data: claimsData} = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) redirect('/login');

  const amount = Number(String(formData.get('amount') ?? '').trim());
  const currency = String(formData.get('currency') ?? '');
  const reference = String(formData.get('provider_reference') ?? '').trim().slice(0, 120);

  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
    redirect('/dashboard/wallet?error=amount');
  }
  if (!['NPR', 'USD', 'INR'].includes(currency)) {
    redirect('/dashboard/wallet?error=currency');
  }

  const {error} = await supabase.from('payment_requests').insert({
    user_id: userId,
    amount,
    currency,
    method: 'manual',
    provider_reference: reference || null,
    status: 'pending',
  });

  if (error) redirect('/dashboard/wallet?error=request');
  revalidatePath('/dashboard/wallet');
  revalidatePath('/dashboard/admin');
  redirect('/dashboard/wallet?request=submitted');
}
