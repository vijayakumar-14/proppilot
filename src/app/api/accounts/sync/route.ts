import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseConfig } from '@/lib/supabase/env';
import { accountSyncSchema } from '@/lib/validation/schemas';

function isMissingColumnError(message: string | undefined): boolean {
  if (!message) return false;
  return (
    message.includes('column') ||
    message.includes('schema cache') ||
    message.includes('PGRST204')
  );
}

export async function POST(request: Request) {
  if (!getSupabaseConfig().isConfigured) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = accountSyncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid sync payload' },
      { status: 400 }
    );
  }

  const { account_id, metaapi_account_id, metaapi_token } = parsed.data;

  const { data: existing, error: fetchErr } = await supabase
    .from('trading_accounts')
    .select('*')
    .eq('id', account_id)
    .eq('user_id', user.id)
    .single();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: 'Trading account not found' }, { status: 404 });
  }

  let nextBalance = parsed.data.current_balance ?? Number(existing.current_balance);
  let nextEquity = parsed.data.current_equity ?? Number(existing.current_equity);
  const nextDailyStart =
    parsed.data.daily_start_balance ?? Number(existing.daily_start_balance);

  const token = metaapi_token || process.env.METAAPI_TOKEN?.trim();
  if (metaapi_account_id && token) {
    const res = await fetch(
      `https://mt-client-api-v1.agiliumtrade.agiliumtrade.ai/users/current/accounts/${encodeURIComponent(
        metaapi_account_id
      )}/account-information`,
      {
        headers: {
          'auth-token': token,
          Accept: 'application/json',
        },
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      return NextResponse.json(
        {
          error: `MetaApi live sync failed (${res.status})${detail ? `: ${detail.slice(0, 120)}` : ''}`,
        },
        { status: 502 }
      );
    }

    const info = (await res.json()) as { balance?: number; equity?: number };
    if (typeof info.balance === 'number' && info.balance > 0) nextBalance = info.balance;
    if (typeof info.equity === 'number' && info.equity > 0) nextEquity = info.equity;
  }

  const nextHwm =
    existing.drawdown_type === 'trailing' && existing.trailing_mode === 'intraday'
      ? Math.max(Number(existing.high_water_mark), nextBalance, nextEquity)
      : Math.max(Number(existing.high_water_mark), nextBalance);

  const coreUpdate = {
    current_balance: nextBalance,
    current_equity: nextEquity,
    daily_start_balance: nextDailyStart,
    high_water_mark: nextHwm,
  };

  let { data: updated, error: upErr } = await supabase
    .from('trading_accounts')
    .update({ ...coreUpdate, last_synced_at: new Date().toISOString() })
    .eq('id', account_id)
    .eq('user_id', user.id)
    .select()
    .single();

  if (upErr && isMissingColumnError(upErr.message)) {
    const retry = await supabase
      .from('trading_accounts')
      .update(coreUpdate)
      .eq('id', account_id)
      .eq('user_id', user.id)
      .select()
      .single();
    updated = retry.data;
    upErr = retry.error;
  }

  if (upErr) {
    return NextResponse.json({ error: upErr.message }, { status: 400 });
  }

  return NextResponse.json({ account: updated });
}
