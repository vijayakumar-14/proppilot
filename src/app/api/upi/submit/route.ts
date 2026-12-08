import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseConfig } from '@/lib/supabase/env';
import { PAYEE_UPI_ID, PLAN_DEFINITIONS } from '@/lib/subscriptions';
import { upiSubmissionSchema } from '@/lib/validation/schemas';

export async function POST(request: Request) {
  if (!getSupabaseConfig().isConfigured) {
    return NextResponse.json(
      { error: 'Supabase environment variables are not configured.' },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = upiSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid UTR submission' },
      { status: 400 }
    );
  }

  const { plan, utr_number } = parsed.data;
  const amountInr = PLAN_DEFINITIONS[plan].priceInr;

  const { data: payment, error: insertError } = await supabase
    .from('upi_payments')
    .insert({
      user_id: user.id,
      user_email: user.email ?? '',
      plan,
      amount_inr: amountInr,
      payee_upi_id: PAYEE_UPI_ID,
      utr_number,
      status: 'pending',
    })
    .select()
    .single();

  if (insertError) {
    const isDuplicate = insertError.code === '23505';
    return NextResponse.json(
      {
        error: isDuplicate
          ? 'This 12-digit UTR number has already been submitted.'
          : insertError.message,
      },
      { status: 400 }
    );
  }

  await supabase
    .from('subscriptions')
    .update({
      status: 'pending_verification',
      upi_utr: utr_number,
      amount_inr: amountInr,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', user.id);

  return NextResponse.json({ payment }, { status: 201 });
}
