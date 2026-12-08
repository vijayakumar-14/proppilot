import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { getSupabaseConfig } from '@/lib/supabase/env';
import { adminUpiReviewSchema } from '@/lib/validation/schemas';

async function verifyAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Unauthorized', status: 401 as const, supabase, user: null };

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin') {
    return { error: 'Forbidden: Admin access required', status: 403 as const, supabase, user };
  }

  return { error: null, status: 200 as const, supabase, user };
}

export async function GET() {
  if (!getSupabaseConfig().isConfigured) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  const check = await verifyAdmin();
  if (check.error) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }

  const { data, error } = await check.supabase
    .from('upi_payments')
    .select('*')
    .order('submitted_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ payments: data });
}

export async function PATCH(request: Request) {
  if (!getSupabaseConfig().isConfigured) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  const check = await verifyAdmin();
  if (check.error) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = adminUpiReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid review payload' },
      { status: 400 }
    );
  }

  const { payment_id, action } = parsed.data;
  const db = createAdminClient() ?? check.supabase;

  const { data: payment, error: fetchError } = await db
    .from('upi_payments')
    .select('*')
    .eq('id', payment_id)
    .single();

  if (fetchError || !payment) {
    return NextResponse.json({ error: 'UPI payment record not found' }, { status: 404 });
  }

  const now = new Date();
  const nextStatus = action === 'approve' ? 'approved' : 'rejected';

  const { data: updatedPayment, error: updatePayErr } = await db
    .from('upi_payments')
    .update({
      status: nextStatus,
      reviewed_at: now.toISOString(),
    })
    .eq('id', payment_id)
    .select()
    .single();

  if (updatePayErr) {
    return NextResponse.json({ error: updatePayErr.message }, { status: 400 });
  }

  if (action === 'approve') {
    const validUntil = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const { error: subErr } = await db
      .from('subscriptions')
      .update({
        plan: payment.plan,
        status: 'active',
        amount_inr: payment.amount_inr,
        upi_utr: payment.utr_number,
        valid_until: validUntil,
        updated_at: now.toISOString(),
      })
      .eq('user_id', payment.user_id);

    if (subErr) {
      return NextResponse.json({ error: subErr.message }, { status: 400 });
    }
  } else {
    const { data: existingSub } = await db
      .from('subscriptions')
      .select('plan, valid_until')
      .eq('user_id', payment.user_id)
      .single();

    const stillValid =
      existingSub?.valid_until && new Date(existingSub.valid_until).getTime() > now.getTime();

    await db
      .from('subscriptions')
      .update({
        status: stillValid ? 'active' : existingSub?.plan === 'free' ? 'active' : 'expired',
        updated_at: now.toISOString(),
      })
      .eq('user_id', payment.user_id);
  }

  return NextResponse.json({ payment: updatedPayment });
}
