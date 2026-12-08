import { GoogleGenerativeAI } from '@google/generative-ai';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseConfig } from '@/lib/supabase/env';
import { getEffectivePlan, hasPremiumFeatures } from '@/lib/subscriptions';
import { aiAssistantSchema } from '@/lib/validation/schemas';
import { calculateAccountCompliance, calculateJournalStats } from '@/lib/finance';
import type { JournalEntry, Subscription, TradingAccount } from '@/types/database';

const SYSTEM_INSTRUCTION = `You are PropPilot AI, an institutional risk-management and prop firm compliance analyst.
Your purpose is strictly educational, analytical, and risk-focused:
1. Explain prop firm drawdown rules (Static vs. Trailing EOD/Intraday), consistency scores, and payout eligibility mechanics clearly.
2. Analyze the trader's actual PostgreSQL journal history and account balances provided in the context.
3. Identify behavioral and risk-management patterns (e.g., FOMO/Revenge clusters, sizing spikes after losses, best-day overconcentration).
4. Help calculate safe daily risk budgets based on remaining daily and maximum drawdown.

STRICT SAFETY GUARDRAILS (NEVER VIOLATE):
- NEVER promise, imply, or guarantee trading profits or challenge passes.
- NEVER predict market direction, price targets, or future asset performance.
- NEVER generate buy/sell trading signals, entry calls, or financial investment advice.
- If asked for trade signals, market predictions, or profit guarantees, politely refuse and redirect to objective risk management, position sizing, and journal review.`;

export async function POST(request: Request) {
  if (!getSupabaseConfig().isConfigured) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: sub } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  const plan = getEffectivePlan(sub as Subscription | null);
  if (!hasPremiumFeatures(plan)) {
    return NextResponse.json(
      { error: 'AI Trading Assistant requires an active Premium (₹699/mo) subscription.' },
      { status: 403 }
    );
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey || geminiKey.includes('your-google-gemini-api-key')) {
    return NextResponse.json(
      { error: 'GEMINI_API_KEY is not configured on the server.' },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = aiAssistantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid AI request' },
      { status: 400 }
    );
  }

  const [{ data: accountsData }, { data: journalData }] = await Promise.all([
    supabase
      .from('trading_accounts')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('journal_entries')
      .select('*')
      .eq('user_id', user.id)
      .order('traded_at', { ascending: false })
      .limit(100),
  ]);

  const accounts = (accountsData ?? []) as TradingAccount[];
  const entries = (journalData ?? []) as JournalEntry[];
  const focusAccount =
    accounts.find((a) => a.id === parsed.data.accountId) ?? accounts[0] ?? null;

  const focusEntries = focusAccount
    ? entries.filter((e) => e.account_id === focusAccount.id)
    : entries;

  const compliance = focusAccount
    ? calculateAccountCompliance(
        {
          initialBalance: Number(focusAccount.initial_balance),
          currentBalance: Number(focusAccount.current_balance),
          currentEquity: Number(focusAccount.current_equity),
          dailyStartBalance: Number(focusAccount.daily_start_balance),
          highWaterMark: Number(focusAccount.high_water_mark),
          profitTargetPct: Number(focusAccount.profit_target_pct),
          dailyDrawdownPct: Number(focusAccount.daily_drawdown_pct),
          maxDrawdownPct: Number(focusAccount.max_drawdown_pct),
          drawdownType: focusAccount.drawdown_type,
          trailingMode: focusAccount.trailing_mode,
          consistencyPct: Number(focusAccount.consistency_pct),
          minTradingDays: Number(focusAccount.min_trading_days),
        },
        focusEntries.map((e) => ({
          pnl: Number(e.pnl),
          rrRatio: e.rr_ratio !== null ? Number(e.rr_ratio) : null,
          tradedAt: e.traded_at,
          emotionalState: e.emotional_state,
        }))
      )
    : null;

  const stats = calculateJournalStats(
    focusEntries.map((e) => ({
      pnl: Number(e.pnl),
      rrRatio: e.rr_ratio !== null ? Number(e.rr_ratio) : null,
      tradedAt: e.traded_at,
      emotionalState: e.emotional_state,
    }))
  );

  const contextSnapshot = {
    totalAccounts: accounts.length,
    activeAccount: focusAccount
      ? {
          name: focusAccount.name,
          firm: focusAccount.firm_name,
          isDemo: focusAccount.is_demo,
          balance: Number(focusAccount.current_balance),
          equity: Number(focusAccount.current_equity),
          drawdownType: `${focusAccount.drawdown_type} (${focusAccount.trailing_mode})`,
          dailyDdLimitPct: Number(focusAccount.daily_drawdown_pct),
          maxDdLimitPct: Number(focusAccount.max_drawdown_pct),
          consistencyCapPct: Number(focusAccount.consistency_pct),
        }
      : null,
    complianceSummary: compliance,
    journalStats: {
      totalTrades: stats.totalTrades,
      winRatePct: stats.winRatePct,
      profitFactor: stats.profitFactor,
      averageRR: stats.averageRR,
      netPnl: stats.netPnl,
      emotionalBreakdown: stats.emotionalBreakdown,
    },
    recentTrades: focusEntries.slice(0, 15).map((e) => ({
      date: e.traded_at.slice(0, 10),
      instrument: e.instrument,
      direction: e.direction,
      lotSize: Number(e.lot_size),
      pnl: Number(e.pnl),
      rr: e.rr_ratio !== null ? Number(e.rr_ratio) : null,
      emotion: e.emotional_state,
      strategy: e.strategy,
    })),
  };

  try {
    const genAI = new GoogleGenerativeAI(geminiKey);
    const historyText = (parsed.data.history ?? [])
      .map((item) => `${item.role.toUpperCase()}: ${item.content}`)
      .join('\n');

    const prompt = `TRADER ACCOUNT & JOURNAL CONTEXT (LIVE POSTGRESQL DATA):
${JSON.stringify(contextSnapshot, null, 2)}

${historyText ? `CONVERSATION HISTORY:\n${historyText}\n\n` : ''}USER QUESTION:
${parsed.data.message}`;

    const candidateModels = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
    let lastError: unknown = null;

    for (const modelName of candidateModels) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          systemInstruction: SYSTEM_INSTRUCTION,
        });
        const result = await model.generateContent(prompt);
        const reply = result.response.text();
        return NextResponse.json({ reply, model: modelName });
      } catch (err) {
        lastError = err;
      }
    }

    const message = lastError instanceof Error ? lastError.message : 'Gemini request failed';
    return NextResponse.json({ error: message }, { status: 500 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
