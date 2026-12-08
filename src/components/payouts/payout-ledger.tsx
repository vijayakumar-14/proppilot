'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Landmark,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { calculateAccountCompliance, calculatePayout } from '@/lib/finance';
import { hasProFeatures } from '@/lib/subscriptions';
import { payoutRecordSchema } from '@/lib/validation/schemas';
import { formatCurrency, formatInr, cn } from '@/lib/utils';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { JournalEntry, PayoutRecord, PayoutStatus, PlanTier, TradingAccount } from '@/types/database';

export function PayoutLedger({
  userId,
  accounts,
  entries,
  payouts,
  effectivePlan,
}: {
  userId: string;
  accounts: TradingAccount[];
  entries: JournalEntry[];
  payouts: PayoutRecord[];
  effectivePlan: PlanTier;
}) {
  const router = useRouter();
  const proUnlocked = hasProFeatures(effectivePlan);

  const [selectedAccountId, setSelectedAccountId] = useState<string>(accounts[0]?.id ?? '');
  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId) ?? accounts[0] ?? null,
    [accounts, selectedAccountId]
  );

  const compliance = useMemo(() => {
    if (!activeAccount) return null;
    const acctEntries = entries.filter((e) => e.account_id === activeAccount.id);
    return calculateAccountCompliance(
      {
        initialBalance: Number(activeAccount.initial_balance),
        currentBalance: Number(activeAccount.current_balance),
        currentEquity: Number(activeAccount.current_equity),
        dailyStartBalance: Number(activeAccount.daily_start_balance),
        highWaterMark: Number(activeAccount.high_water_mark),
        profitTargetPct: Number(activeAccount.profit_target_pct),
        dailyDrawdownPct: Number(activeAccount.daily_drawdown_pct),
        maxDrawdownPct: Number(activeAccount.max_drawdown_pct),
        drawdownType: activeAccount.drawdown_type,
        trailingMode: activeAccount.trailing_mode,
        consistencyPct: Number(activeAccount.consistency_pct),
        minTradingDays: Number(activeAccount.min_trading_days),
      },
      acctEntries.map((e) => ({
        pnl: Number(e.pnl),
        rrRatio: e.rr_ratio !== null ? Number(e.rr_ratio) : null,
        tradedAt: e.traded_at,
        emotionalState: e.emotional_state,
      }))
    );
  }, [activeAccount, entries]);

  const [totalProfit, setTotalProfit] = useState<string>(
    activeAccount
      ? String(Math.max(0, Number(activeAccount.current_balance) - Number(activeAccount.initial_balance)))
      : '5000'
  );
  const [profitSplitPct, setProfitSplitPct] = useState<string>(
    activeAccount ? String(activeAccount.profit_split_pct) : '80'
  );
  const [usdToInrRate, setUsdToInrRate] = useState<string>('84.50');
  const [fetchingRate, setFetchingRate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleSelectAccount(id: string) {
    setSelectedAccountId(id);
    const acct = accounts.find((a) => a.id === id);
    if (acct) {
      const net = Math.max(0, Number(acct.current_balance) - Number(acct.initial_balance));
      setTotalProfit(String(net.toFixed(2)));
      setProfitSplitPct(String(acct.profit_split_pct));
    }
  }

  async function handleRefreshRate() {
    setFetchingRate(true);
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD');
      if (res.ok) {
        const json = await res.json();
        const inr = json?.rates?.INR;
        if (typeof inr === 'number' && inr > 0) {
          setUsdToInrRate(inr.toFixed(2));
        }
      }
    } catch {
      // Retain manual rate silently if offline
    } finally {
      setFetchingRate(false);
    }
  }

  const calculation = useMemo(
    () =>
      calculatePayout({
        totalProfit: Number(totalProfit) || 0,
        profitSplitPct: Number(profitSplitPct) || 0,
        usdToInrRate: Number(usdToInrRate) || 84.5,
      }),
    [totalProfit, profitSplitPct, usdToInrRate]
  );

  const recommendedStatus: PayoutStatus = compliance?.isPayoutEligible
    ? 'eligible'
    : 'estimated';

  async function handleSavePayout(status: PayoutStatus) {
    if (!proUnlocked) {
      setError('Saving payout records requires an active Pro or Premium plan.');
      return;
    }
    if (!activeAccount) {
      setError('Select a trading account first.');
      return;
    }
    if (status !== 'estimated' && !compliance?.isPayoutEligible) {
      setError(
        'Cannot mark as confirmed eligible/withdrawn while challenge rules (profit target, min days, or consistency) remain unmet.'
      );
      return;
    }

    setError(null);
    const parsed = payoutRecordSchema.safeParse({
      account_id: activeAccount.id,
      total_profit: calculation.eligibleProfit,
      profit_split_pct: Number(profitSplitPct),
      trader_payout_usd: calculation.traderPayoutUsd,
      firm_share_usd: calculation.firmShareUsd,
      usd_to_inr_rate: Number(usdToInrRate),
      trader_payout_inr: calculation.traderPayoutInr,
      status,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid payout payload');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error: insertErr } = await supabase.from('payout_records').insert({
        user_id: userId,
        ...parsed.data,
      });
      if (insertErr) {
        setError(insertErr.message);
        return;
      }
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRecord(id: string) {
    setDeletingId(id);
    try {
      const supabase = createClient();
      await supabase.from('payout_records').delete().eq('id', id);
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  }

  const accountNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of accounts) m.set(a.id, a.name);
    return m;
  }, [accounts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Payout Calculator &amp; Ledger</h1>
          <p className="text-xs text-[#A1A1AA]">
            Distinguish estimated profit-split projections from confirmed rule-verified payout eligibility.
          </p>
        </div>
        {!proUnlocked && (
          <Button size="sm" variant="outline" asChild>
            <Link href="/dashboard/billing">
              <Lock className="h-3.5 w-3.5" /> Unlock Persistent Payout Ledger (Pro)
            </Link>
          </Button>
        )}
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Estimator Inputs */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-[#10B981]" /> Payout Parameters
            </CardTitle>
            <CardDescription>
              Sync profit directly from your active prop account or test custom payout scenarios
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Linked Prop Account</Label>
              <Select value={selectedAccountId} onValueChange={handleSelectAccount}>
                <SelectTrigger>
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.is_demo ? '[DEMO] ' : ''}
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pProfit">Total Account Profit ($)</Label>
                <Input
                  id="pProfit"
                  type="number"
                  step="0.01"
                  value={totalProfit}
                  onChange={(e) => setTotalProfit(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pSplit">Trader Profit Split (%)</Label>
                <Input
                  id="pSplit"
                  type="number"
                  step="1"
                  value={profitSplitPct}
                  onChange={(e) => setProfitSplitPct(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="pRate">USD → INR Conversion Rate</Label>
                <button
                  type="button"
                  onClick={handleRefreshRate}
                  disabled={fetchingRate}
                  className="inline-flex items-center gap-1 text-[11px] text-[#10B981] hover:underline cursor-pointer"
                >
                  <RefreshCw className={cn('h-3 w-3', fetchingRate && 'animate-spin')} />
                  Fetch Live Spot Rate
                </button>
              </div>
              <Input
                id="pRate"
                type="number"
                step="0.01"
                value={usdToInrRate}
                onChange={(e) => setUsdToInrRate(e.target.value)}
                className="font-mono"
              />
            </div>

            {activeAccount && compliance && (
              <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">Eligibility Gate Status</span>
                  <Badge variant={compliance.isPayoutEligible ? 'emerald' : 'amber'}>
                    {compliance.isPayoutEligible ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Confirmed Eligible
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3 w-3" /> Estimated Only
                      </>
                    )}
                  </Badge>
                </div>
                {!compliance.isPayoutEligible && (
                  <ul className="space-y-1 text-[11px] text-[#A1A1AA]">
                    {compliance.unmetEligibilityReasons.map((r) => (
                      <li key={r}>• {r}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Breakdown Output */}
        <Card className="lg:col-span-6 flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Split &amp; INR Settlement</CardTitle>
              <Badge variant={recommendedStatus === 'eligible' ? 'emerald' : 'muted'}>
                {recommendedStatus === 'eligible' ? 'CONFIRMED ELIGIBLE' : 'ESTIMATED PROJECTION'}
              </Badge>
            </div>
            <CardDescription>Net take-home after prop firm share</CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 font-mono tabular-nums">
              <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 p-4">
                <span className="font-sans text-[11px] text-[#A1A1AA]">Your Trader Payout (USD)</span>
                <p className="mt-1 text-2xl font-bold text-[#10B981]">
                  {formatCurrency(calculation.traderPayoutUsd)}
                </p>
                <span className="text-[11px] text-[#D4D4D8]">
                  {profitSplitPct}% of {formatCurrency(calculation.eligibleProfit)}
                </span>
              </div>

              <div className="rounded-xl border border-[#1F1F23] bg-[#09090B] p-4">
                <span className="font-sans text-[11px] text-[#A1A1AA]">Estimated INR Payout</span>
                <p className="mt-1 text-2xl font-bold text-[#FAFAFA]">
                  {formatInr(calculation.traderPayoutInr)}
                </p>
                <span className="text-[11px] text-[#A1A1AA]">@ ₹{usdToInrRate} / USD</span>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-[#1F1F23] bg-[#09090B] px-4 py-3 text-xs font-mono tabular-nums">
              <span className="font-sans text-[#A1A1AA]">Prop Firm Share</span>
              <span className="text-[#FAFAFA]">
                {formatCurrency(calculation.firmShareUsd)} ({formatInr(calculation.firmShareInr)})
              </span>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <Button
                variant="outline"
                onClick={() => handleSavePayout('estimated')}
                disabled={saving || !activeAccount || !proUnlocked}
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Save Estimate
              </Button>
              <Button
                onClick={() => handleSavePayout('withdrawn')}
                disabled={
                  saving || !activeAccount || !proUnlocked || !compliance?.isPayoutEligible
                }
              >
                Record Confirmed Withdrawal
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Persistent Withdrawal History */}
      <Card>
        <CardHeader>
          <CardTitle>Withdrawal &amp; Payout History</CardTitle>
          <CardDescription>Persisted in PostgreSQL (payout_records)</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {payouts.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#A1A1AA]">
              No payout snapshots or withdrawals logged yet.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1F1F23] text-[11px] uppercase text-[#A1A1AA]">
                <tr>
                  <th className="py-2.5 pr-3">Date</th>
                  <th className="py-2.5 pr-3">Account</th>
                  <th className="py-2.5 pr-3">Profit</th>
                  <th className="py-2.5 pr-3">Split</th>
                  <th className="py-2.5 pr-3">Trader USD</th>
                  <th className="py-2.5 pr-3">Trader INR</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F1F23]">
                {payouts.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-3 font-mono text-[#A1A1AA]">
                      {new Date(row.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 pr-3">{accountNames.get(row.account_id) ?? 'Account'}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">
                      {formatCurrency(Number(row.total_profit))}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{Number(row.profit_split_pct)}%</td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#10B981] tabular-nums">
                      {formatCurrency(Number(row.trader_payout_usd))}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">
                      {formatInr(Number(row.trader_payout_inr))}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        variant={
                          row.status === 'withdrawn' || row.status === 'eligible'
                            ? 'emerald'
                            : 'muted'
                        }
                        className="uppercase"
                      >
                        {row.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDeleteRecord(row.id)}
                        disabled={deletingId === row.id}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[#A1A1AA] hover:text-[#EF4444]" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
