import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { getSupabaseConfig } from '@/lib/supabase/env';
import {
  canAddTradingAccount,
  getAccountCounts,
  getEffectivePlan,
  PLAN_DEFINITIONS,
} from '@/lib/subscriptions';
import { createAccountRequestSchema } from '@/lib/validation/schemas';
import type { Subscription } from '@/types/database';

function isMissingColumnError(message: string | undefined): boolean {
  if (!message) return false;
  return (
    message.includes('column') ||
    message.includes('schema cache') ||
    message.includes('PGRST204')
  );
}

async function fetchMetaApiAccountInfo(accountId: string, token: string) {
  const res = await fetch(
    `https://mt-client-api-v1.agiliumtrade.agiliumtrade.ai/users/current/accounts/${encodeURIComponent(
      accountId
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
    const text = await res.text().catch(() => '');
    throw new Error(`MetaApi sync returned ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}`);
  }
  const info = (await res.json()) as {
    balance?: number;
    equity?: number;
    server?: string;
    login?: string | number;
    platform?: string;
  };
  return info;
}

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
    return NextResponse.json({ error: 'Unauthorized. Please sign in again.' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createAccountRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid account configuration' },
      { status: 400 }
    );
  }

  // Ensure profile/subscription rows exist gracefully (defaults to free if missing)
  const adminClient = createAdminClient();
  const [{ data: sub }, { data: existingAccounts }] = await Promise.all([
    supabase.from('subscriptions').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('trading_accounts').select('id, is_demo').eq('user_id', user.id),
  ]);

  if (!sub && adminClient) {
    await adminClient
      .from('profiles')
      .upsert(
        {
          id: user.id,
          email: user.email ?? '',
          display_name: user.email?.split('@')[0] ?? 'Trader',
          role: 'user',
          default_currency: 'USD',
          default_risk_pct: 1.0,
        },
        { onConflict: 'id' }
      );
    await adminClient
      .from('subscriptions')
      .upsert(
        { user_id: user.id, plan: 'free', status: 'active', amount_inr: 0 },
        { onConflict: 'user_id' }
      );
  }

  const plan = getEffectivePlan(sub as Subscription | null);
  const counts = getAccountCounts(existingAccounts ?? []);
  const isDemo = Boolean(parsed.data.is_demo);

  if (!canAddTradingAccount(plan, counts.totalCount, { isDemo, ...counts })) {
    const label = isDemo ? 'demo' : 'real';
    return NextResponse.json(
      {
        error: `Your ${plan.toUpperCase()} plan ${label} account limit has been reached. Upgrade to Pro or Premium or remove an existing ${label} account.`,
      },
      { status: 403 }
    );
  }

  let currentBalance = parsed.data.current_balance;
  let currentEquity = parsed.data.current_equity;
  let brokerServer = parsed.data.broker_server ?? null;
  let accountNumber = parsed.data.account_number ?? null;
  let platform = parsed.data.platform ?? null;
  let lastSyncedAt: string | null =
    parsed.data.connection_type === 'statement_import' ? new Date().toISOString() : null;
  let syncWarning: string | null = null;

  if (
    parsed.data.connection_type === 'broker_sync' &&
    parsed.data.metaapi_account_id &&
    parsed.data.metaapi_token
  ) {
    try {
      const metaInfo = await fetchMetaApiAccountInfo(
        parsed.data.metaapi_account_id,
        parsed.data.metaapi_token
      );
      if (typeof metaInfo.balance === 'number' && metaInfo.balance > 0) {
        currentBalance = metaInfo.balance;
      }
      if (typeof metaInfo.equity === 'number' && metaInfo.equity > 0) {
        currentEquity = metaInfo.equity;
      }
      if (metaInfo.server) brokerServer = metaInfo.server;
      if (metaInfo.login) accountNumber = String(metaInfo.login);
      if (metaInfo.platform) platform = metaInfo.platform.toUpperCase();
      lastSyncedAt = new Date().toISOString();
    } catch (err) {
      syncWarning =
        err instanceof Error
          ? `Saved connection metadata, but live MetaApi fetch failed: ${err.message}`
          : 'Saved connection metadata; live MetaApi sync was unavailable.';
    }
  }

  const highWaterMark = Math.max(
    parsed.data.initial_balance,
    currentBalance,
    currentEquity
  );

  const corePayload = {
    user_id: user.id,
    name: parsed.data.name,
    firm_name: parsed.data.firm_name,
    is_demo: isDemo,
    account_size: parsed.data.account_size,
    initial_balance: parsed.data.initial_balance,
    current_balance: currentBalance,
    current_equity: currentEquity,
    daily_start_balance: parsed.data.daily_start_balance,
    high_water_mark: highWaterMark,
    profit_target_pct: parsed.data.profit_target_pct,
    daily_drawdown_pct: parsed.data.daily_drawdown_pct,
    max_drawdown_pct: parsed.data.max_drawdown_pct,
    drawdown_type: parsed.data.drawdown_type,
    trailing_mode: parsed.data.trailing_mode,
    consistency_pct: parsed.data.consistency_pct,
    min_trading_days: parsed.data.min_trading_days,
    profit_split_pct: parsed.data.profit_split_pct,
    payout_conditions: parsed.data.payout_conditions,
  };

  const extendedPayload = {
    ...corePayload,
    challenge_stage: parsed.data.challenge_stage ?? 'Phase 1',
    platform,
    broker_server: brokerServer,
    account_number: accountNumber,
    connection_type: parsed.data.connection_type ?? 'manual',
    last_synced_at: lastSyncedAt,
  };

  let { data: account, error: insertErr } = await supabase
    .from('trading_accounts')
    .insert(extendedPayload)
    .select()
    .single();

  if (insertErr && isMissingColumnError(insertErr.message)) {
    const retry = await supabase
      .from('trading_accounts')
      .insert(corePayload)
      .select()
      .single();
    account = retry.data;
    insertErr = retry.error;
  }

  if (insertErr || !account) {
    return NextResponse.json(
      { error: insertErr?.message ?? 'Failed to insert trading account into PostgreSQL.' },
      { status: 400 }
    );
  }

  // Import parsed statement trades into journal_entries if provided
  let importedTradesCount = 0;
  let skippedTradesCount = 0;

  const trades = parsed.data.imported_trades ?? [];
  if (trades.length > 0) {
    let tradesToInsert = trades;
    const monthlyLimit = PLAN_DEFINITIONS[plan].maxMonthlyJournalEntries;

    if (monthlyLimit !== null) {
      const monthStart = new Date();
      monthStart.setUTCDate(1);
      monthStart.setUTCHours(0, 0, 0, 0);
      const { count: usedThisMonth } = await supabase
        .from('journal_entries')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('traded_at', monthStart.toISOString());

      const remainingQuota = Math.max(0, monthlyLimit - (usedThisMonth ?? 0));
      tradesToInsert = trades.slice(0, remainingQuota);
      skippedTradesCount = trades.length - tradesToInsert.length;
    }

    if (tradesToInsert.length > 0) {
      const rows = tradesToInsert.map((t) => ({
        user_id: user.id,
        account_id: account.id,
        instrument: t.instrument.toUpperCase(),
        direction: t.direction,
        lot_size: t.lotSize,
        entry_price: t.entryPrice,
        stop_loss: t.stopLoss,
        take_profit: t.takeProfit ?? null,
        exit_price: t.exitPrice,
        pnl: t.pnl,
        rr_ratio: t.rrRatio ?? null,
        strategy: 'Statement Import',
        notes: 'Imported via MT4/MT5/cTrader statement sync.',
        emotional_state: 'Calm' as const,
        traded_at: t.tradedAt ?? new Date().toISOString(),
      }));

      const { error: tradesErr } = await supabase.from('journal_entries').insert(rows);
      if (tradesErr) {
        syncWarning = syncWarning
          ? `${syncWarning} | Trade import error: ${tradesErr.message}`
          : `Account saved, but trade import failed: ${tradesErr.message}`;
      } else {
        importedTradesCount = rows.length;
      }
    }
  }

  if (skippedTradesCount > 0) {
    const capMsg = `${skippedTradesCount} trade(s) skipped due to Free plan's 15/month journal cap.`;
    syncWarning = syncWarning ? `${syncWarning} | ${capMsg}` : capMsg;
  }

  return NextResponse.json(
    {
      account,
      importedTradesCount,
      skippedTradesCount,
      warning: syncWarning,
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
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
  const id = typeof body?.id === 'string' ? body.id : null;
  if (!id) {
    return NextResponse.json({ error: 'Account id is required' }, { status: 400 });
  }

  const { data: existing, error: fetchErr } = await supabase
    .from('trading_accounts')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: 'Trading account not found' }, { status: 404 });
  }

  const nextBalance =
    body.current_balance !== undefined ? Number(body.current_balance) : Number(existing.current_balance);
  const nextEquity =
    body.current_equity !== undefined ? Number(body.current_equity) : Number(existing.current_equity);
  const nextDailyStart =
    body.daily_start_balance !== undefined
      ? Number(body.daily_start_balance)
      : Number(existing.daily_start_balance);

  if (!Number.isFinite(nextBalance) || !Number.isFinite(nextEquity) || !Number.isFinite(nextDailyStart)) {
    return NextResponse.json({ error: 'Balance, equity, and daily start must be valid numbers.' }, { status: 400 });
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
    .eq('id', id)
    .eq('user_id', user.id)
    .select()
    .single();

  if (upErr && isMissingColumnError(upErr.message)) {
    const retry = await supabase
      .from('trading_accounts')
      .update(coreUpdate)
      .eq('id', id)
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

export async function DELETE(request: Request) {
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

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Account id is required' }, { status: 400 });
  }

  const { error } = await supabase
    .from('trading_accounts')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ deleted: true });
}
