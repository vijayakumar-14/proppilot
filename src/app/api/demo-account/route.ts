import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseConfig } from '@/lib/supabase/env';
import { canAddTradingAccount, getAccountCounts, getEffectivePlan } from '@/lib/subscriptions';
import type { Subscription } from '@/types/database';

export async function POST() {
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

  const [{ data: sub }, { data: existingAccounts }] = await Promise.all([
    supabase.from('subscriptions').select('*').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('trading_accounts')
      .select('id, is_demo')
      .eq('user_id', user.id),
  ]);

  const plan = getEffectivePlan(sub as Subscription | null);
  const counts = getAccountCounts(existingAccounts ?? []);
  if (!canAddTradingAccount(plan, counts.totalCount, { isDemo: true, ...counts })) {
    return NextResponse.json(
      {
        error: `Your ${plan.toUpperCase()} plan demo account limit has been reached. Delete an existing demo account or upgrade.`,
      },
      { status: 403 }
    );
  }

  const { data: demoAccount, error: insertAcctError } = await supabase
    .from('trading_accounts')
    .insert({
      user_id: user.id,
      name: 'DEMO — FTMO 100K Challenge',
      firm_name: 'FTMO',
      is_demo: true,
      account_size: 100000,
      initial_balance: 100000,
      current_balance: 104850,
      current_equity: 104850,
      daily_start_balance: 104100,
      high_water_mark: 105100,
      profit_target_pct: 10,
      daily_drawdown_pct: 5,
      max_drawdown_pct: 10,
      drawdown_type: 'static',
      trailing_mode: 'eod',
      consistency_pct: 35,
      min_trading_days: 4,
      profit_split_pct: 80,
      payout_conditions:
        'DEMO ACCOUNT: 10% profit target, 5% daily static drawdown, 10% max static drawdown, 4 min trading days.',
    })
    .select()
    .single();

  if (insertAcctError || !demoAccount) {
    return NextResponse.json(
      { error: insertAcctError?.message ?? 'Failed to create demo account' },
      { status: 400 }
    );
  }

  const now = Date.now();
  const dayMs = 86_400_000;

  const sampleTrades = [
    {
      user_id: user.id,
      account_id: demoAccount.id,
      instrument: 'EURUSD',
      direction: 'BUY',
      lot_size: 2.0,
      entry_price: 1.084,
      stop_loss: 1.0815,
      take_profit: 1.089,
      exit_price: 1.0888,
      pnl: 960,
      rr_ratio: 1.92,
      strategy: 'London Open Liquidity Sweep',
      notes: 'Clean displacement after sweeping Asia low. Executed per plan.',
      emotional_state: 'Calm',
      traded_at: new Date(now - 5 * dayMs).toISOString(),
    },
    {
      user_id: user.id,
      account_id: demoAccount.id,
      instrument: 'XAUUSD',
      direction: 'SELL',
      lot_size: 1.0,
      entry_price: 2664.5,
      stop_loss: 2672.5,
      take_profit: 2648.5,
      exit_price: 2650.0,
      pnl: 1450,
      rr_ratio: 1.81,
      strategy: 'NY Session Supply Rejection',
      notes: 'Strong M15 bearish engulfing at daily resistance.',
      emotional_state: 'Confident',
      traded_at: new Date(now - 4 * dayMs).toISOString(),
    },
    {
      user_id: user.id,
      account_id: demoAccount.id,
      instrument: 'NAS100',
      direction: 'BUY',
      lot_size: 1.5,
      entry_price: 20420,
      stop_loss: 20360,
      take_profit: 20540,
      exit_price: 20360,
      pnl: -520,
      rr_ratio: -1.0,
      strategy: 'NY Opening Range Breakout',
      notes: 'Entered slightly early before candle close confirmation.',
      emotional_state: 'FOMO',
      traded_at: new Date(now - 3 * dayMs).toISOString(),
    },
    {
      user_id: user.id,
      account_id: demoAccount.id,
      instrument: 'GBPUSD',
      direction: 'BUY',
      lot_size: 2.5,
      entry_price: 1.268,
      stop_loss: 1.2655,
      take_profit: 1.274,
      exit_price: 1.2738,
      pnl: 1450,
      rr_ratio: 2.32,
      strategy: 'Higher-Timeframe Order Block',
      notes: 'Waited patiently for 4H pullback into discount zone.',
      emotional_state: 'Calm',
      traded_at: new Date(now - 2 * dayMs).toISOString(),
    },
    {
      user_id: user.id,
      account_id: demoAccount.id,
      instrument: 'XAUUSD',
      direction: 'BUY',
      lot_size: 1.2,
      entry_price: 2642.0,
      stop_loss: 2635.0,
      take_profit: 2658.0,
      exit_price: 2654.6,
      pnl: 1510,
      rr_ratio: 1.8,
      strategy: 'NY Continuation Pullback',
      notes: 'Trailed stop below higher low and exited near key round number.',
      emotional_state: 'Confident',
      traded_at: new Date(now - 1 * dayMs).toISOString(),
    },
  ];

  const { error: tradesError } = await supabase.from('journal_entries').insert(sampleTrades);
  if (tradesError) {
    return NextResponse.json(
      {
        account: demoAccount,
        warning: `Demo account created, but sample trades failed: ${tradesError.message}`,
      },
      { status: 201 }
    );
  }

  return NextResponse.json({ account: demoAccount }, { status: 201 });
}
