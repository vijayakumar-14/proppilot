'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { calculateAccountCompliance } from '@/lib/finance';
import { canAddTradingAccount, PLAN_DEFINITIONS } from '@/lib/subscriptions';
import { tradingAccountSchema } from '@/lib/validation/schemas';
import { formatCurrency, formatPct, formatSignedCurrency, cn } from '@/lib/utils';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { JournalEntry, PlanTier, PropFirmConfig, TradingAccount } from '@/types/database';

export function AccountsManager({
  userId,
  accounts,
  entries,
  firms,
  effectivePlan,
}: {
  userId: string;
  accounts: TradingAccount[];
  entries: JournalEntry[];
  firms: PropFirmConfig[];
  effectivePlan: PlanTier;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [presetFirm, setPresetFirm] = useState<string>('custom');
  const [name, setName] = useState('');
  const [firmName, setFirmName] = useState('FTMO');
  const [accountSize, setAccountSize] = useState('100000');
  const [profitTargetPct, setProfitTargetPct] = useState('10');
  const [dailyDrawdownPct, setDailyDrawdownPct] = useState('5');
  const [maxDrawdownPct, setMaxDrawdownPct] = useState('10');
  const [drawdownType, setDrawdownType] = useState<'static' | 'trailing'>('static');
  const [trailingMode, setTrailingMode] = useState<'eod' | 'intraday'>('eod');
  const [consistencyPct, setConsistencyPct] = useState('30');
  const [minTradingDays, setMinTradingDays] = useState('4');
  const [profitSplitPct, setProfitSplitPct] = useState('80');
  const [payoutConditions, setPayoutConditions] = useState(
    'Meet profit target, complete minimum trading days, and maintain drawdown/consistency limits.'
  );

  // Inline balance updater map
  const [editBalances, setEditBalances] = useState<
    Record<string, { balance: string; equity: string; dailyStart: string }>
  >({});

  const canAdd = canAddTradingAccount(effectivePlan, accounts.length);
  const planLimit = PLAN_DEFINITIONS[effectivePlan].maxAccounts;

  function applyFirmPreset(firmId: string) {
    setPresetFirm(firmId);
    const found = firms.find((f) => f.id === firmId);
    if (!found) return;
    setFirmName(found.name);
    setDailyDrawdownPct(String(found.daily_drawdown));
    setMaxDrawdownPct(String(found.max_drawdown));
    setDrawdownType(found.drawdown_type);
    setPayoutConditions(`${found.consistency_requirements} | ${found.payout_schedule}`);
    if (found.account_sizes?.length) {
      setAccountSize(String(found.account_sizes[found.account_sizes.length - 1]));
    }
    if (!name) {
      setName(`${found.name} Challenge`);
    }
  }

  async function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const sizeNum = Number(accountSize);
    const parsed = tradingAccountSchema.safeParse({
      name,
      firm_name: firmName,
      account_size: sizeNum,
      initial_balance: sizeNum,
      current_balance: sizeNum,
      current_equity: sizeNum,
      daily_start_balance: sizeNum,
      profit_target_pct: Number(profitTargetPct),
      daily_drawdown_pct: Number(dailyDrawdownPct),
      max_drawdown_pct: Number(maxDrawdownPct),
      drawdown_type: drawdownType,
      trailing_mode: trailingMode,
      consistency_pct: Number(consistencyPct),
      min_trading_days: Number(minTradingDays),
      profit_split_pct: Number(profitSplitPct),
      payout_conditions: payoutConditions,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid account configuration');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error: insertErr } = await supabase.from('trading_accounts').insert({
        user_id: userId,
        is_demo: false,
        high_water_mark: parsed.data.initial_balance,
        ...parsed.data,
      });
      if (insertErr) {
        setError(insertErr.message);
        return;
      }
      setOpen(false);
      setName('');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create account');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateBalance(acct: TradingAccount) {
    setError(null);
    const draft = editBalances[acct.id];
    const nextBalance = Number(draft?.balance ?? acct.current_balance);
    const nextEquity = Number(draft?.equity ?? acct.current_equity);
    const nextDailyStart = Number(draft?.dailyStart ?? acct.daily_start_balance);

    if (!Number.isFinite(nextBalance) || !Number.isFinite(nextEquity) || !Number.isFinite(nextDailyStart)) {
      setError('Balance, equity, and daily start must be valid numbers.');
      return;
    }

    const nextHwm =
      acct.drawdown_type === 'trailing' && acct.trailing_mode === 'intraday'
        ? Math.max(Number(acct.high_water_mark), nextBalance, nextEquity)
        : Math.max(Number(acct.high_water_mark), nextBalance);

    setUpdatingId(acct.id);
    try {
      const supabase = createClient();
      const { error: upErr } = await supabase
        .from('trading_accounts')
        .update({
          current_balance: nextBalance,
          current_equity: nextEquity,
          daily_start_balance: nextDailyStart,
          high_water_mark: nextHwm,
        })
        .eq('id', acct.id);

      if (upErr) {
        setError(upErr.message);
        return;
      }
      router.refresh();
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setDeletingId(id);
    try {
      const supabase = createClient();
      const { error: delErr } = await supabase.from('trading_accounts').delete().eq('id', id);
      if (delErr) {
        setError(delErr.message);
        return;
      }
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  }

  const enrichedAccounts = useMemo(() => {
    return accounts.map((acct) => {
      const acctEntries = entries.filter((e) => e.account_id === acct.id);
      const compliance = calculateAccountCompliance(
        {
          initialBalance: Number(acct.initial_balance),
          currentBalance: Number(acct.current_balance),
          currentEquity: Number(acct.current_equity),
          dailyStartBalance: Number(acct.daily_start_balance),
          highWaterMark: Number(acct.high_water_mark),
          profitTargetPct: Number(acct.profit_target_pct),
          dailyDrawdownPct: Number(acct.daily_drawdown_pct),
          maxDrawdownPct: Number(acct.max_drawdown_pct),
          drawdownType: acct.drawdown_type,
          trailingMode: acct.trailing_mode,
          consistencyPct: Number(acct.consistency_pct),
          minTradingDays: Number(acct.min_trading_days),
        },
        acctEntries.map((e) => ({
          pnl: Number(e.pnl),
          rrRatio: e.rr_ratio !== null ? Number(e.rr_ratio) : null,
          tradedAt: e.traded_at,
          emotionalState: e.emotional_state,
        }))
      );
      return { acct, compliance };
    });
  }, [accounts, entries]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Prop Firm Rule Tracker</h1>
          <p className="text-xs text-[#A1A1AA]">
            Accounts used:{' '}
            <span className="font-mono text-[#FAFAFA]">
              {accounts.length} / {planLimit ?? '∞'}
            </span>{' '}
            on {PLAN_DEFINITIONS[effectivePlan].name} plan.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {!canAdd && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard/billing">Upgrade for More Accounts</Link>
            </Button>
          )}
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" disabled={!canAdd}>
                <Plus className="h-4 w-4" /> New Prop Account
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Configure Prop Firm Account Rules</DialogTitle>
                <DialogDescription>
                  Select a verified prop firm preset or customize exact drawdown, consistency, and payout math.
                </DialogDescription>
              </DialogHeader>

              {error && <Alert variant="danger">{error}</Alert>}

              <form onSubmit={handleCreateAccount} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Load Firm Preset (Optional)</Label>
                    <Select value={presetFirm} onValueChange={applyFirmPreset}>
                      <SelectTrigger>
                        <SelectValue placeholder="Custom Rules" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="custom">Custom Configuration</SelectItem>
                        {firms.map((f) => (
                          <SelectItem key={f.id} value={f.id}>
                            {f.name} ({f.drawdown_type})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="acctName">Account Label</Label>
                    <Input
                      id="acctName"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. FTMO 100K Phase 1"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="firmName">Prop Firm</Label>
                    <Input
                      id="firmName"
                      required
                      value={firmName}
                      onChange={(e) => setFirmName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="accountSize">Account Size ($)</Label>
                    <Input
                      id="accountSize"
                      type="number"
                      step="100"
                      required
                      value={accountSize}
                      onChange={(e) => setAccountSize(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="profitSplit">Profit Split (%)</Label>
                    <Input
                      id="profitSplit"
                      type="number"
                      step="1"
                      required
                      value={profitSplitPct}
                      onChange={(e) => setProfitSplitPct(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="profitTarget">Profit Target (%)</Label>
                    <Input
                      id="profitTarget"
                      type="number"
                      step="0.5"
                      required
                      value={profitTargetPct}
                      onChange={(e) => setProfitTargetPct(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="dailyDd">Daily DD (%)</Label>
                    <Input
                      id="dailyDd"
                      type="number"
                      step="0.5"
                      required
                      value={dailyDrawdownPct}
                      onChange={(e) => setDailyDrawdownPct(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="maxDd">Max DD (%)</Label>
                    <Input
                      id="maxDd"
                      type="number"
                      step="0.5"
                      required
                      value={maxDrawdownPct}
                      onChange={(e) => setMaxDrawdownPct(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>DD Model</Label>
                    <Select
                      value={drawdownType}
                      onValueChange={(v) => setDrawdownType(v as 'static' | 'trailing')}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="static">Static</SelectItem>
                        <SelectItem value="trailing">Trailing</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Trailing Mode</Label>
                    <Select
                      value={trailingMode}
                      onValueChange={(v) => setTrailingMode(v as 'eod' | 'intraday')}
                      disabled={drawdownType === 'static'}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="eod">End-of-Day (EOD)</SelectItem>
                        <SelectItem value="intraday">Intraday Peak Equity</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="consistency">Best-Day Cap (%)</Label>
                    <Input
                      id="consistency"
                      type="number"
                      step="1"
                      required
                      value={consistencyPct}
                      onChange={(e) => setConsistencyPct(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="minDays">Min Trading Days</Label>
                    <Input
                      id="minDays"
                      type="number"
                      step="1"
                      required
                      value={minTradingDays}
                      onChange={(e) => setMinTradingDays(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="payoutCond">Payout Cycle &amp; Conditions</Label>
                  <Input
                    id="payoutCond"
                    required
                    value={payoutConditions}
                    onChange={(e) => setPayoutConditions(e.target.value)}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                      </>
                    ) : (
                      'Save Trading Account'
                    )}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {enrichedAccounts.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <Shield className="mx-auto h-8 w-8 text-[#10B981]" />
            <p className="text-sm font-medium">No prop firm accounts configured yet</p>
            <p className="text-xs text-[#A1A1AA]">
              Click &ldquo;New Prop Account&rdquo; above to add a challenge or funded account.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5">
          {enrichedAccounts.map(({ acct, compliance }) => {
            const draft = editBalances[acct.id] ?? {
              balance: String(acct.current_balance),
              equity: String(acct.current_equity),
              dailyStart: String(acct.daily_start_balance),
            };

            return (
              <Card key={acct.id} className="border-[#1F1F23] bg-[#121215]">
                <CardHeader className="border-b border-[#1F1F23]">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base">{acct.name}</CardTitle>
                        <Badge variant="muted">{acct.firm_name}</Badge>
                        {acct.is_demo && <Badge variant="amber">DEMO</Badge>}
                        <Badge variant={compliance.isPayoutEligible ? 'emerald' : 'muted'}>
                          {compliance.isPayoutEligible ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> Payout Eligible
                            </>
                          ) : (
                            'In Progress'
                          )}
                        </Badge>
                        {(compliance.isDailyBreached || compliance.isMaxBreached) && (
                          <Badge variant="danger">
                            <AlertTriangle className="h-3 w-3" /> Rule Breached
                          </Badge>
                        )}
                      </div>
                      <CardDescription>
                        {acct.drawdown_type.toUpperCase()}
                        {acct.drawdown_type === 'trailing' ? ` (${acct.trailing_mode})` : ''} •{' '}
                        {Number(acct.profit_split_pct)}% Split • Min {acct.min_trading_days} days •{' '}
                        {acct.payout_conditions}
                      </CardDescription>
                    </div>

                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleDelete(acct.id)}
                      disabled={deletingId === acct.id}
                    >
                      {deletingId === acct.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Delete
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-5">
                  {/* Real-time Distance-to-Breach Telemetry */}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 font-mono tabular-nums">
                    <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                      <span className="text-[11px] font-sans text-[#A1A1AA]">Net PnL</span>
                      <p
                        className={cn(
                          'mt-1 text-base font-semibold',
                          compliance.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        )}
                      >
                        {formatSignedCurrency(compliance.netPnl)} ({formatPct(compliance.netPnlPct)})
                      </p>
                      <span className="text-[11px] text-[#A1A1AA]">
                        Target: {formatCurrency(compliance.profitTargetAmount)}
                      </span>
                    </div>

                    <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                      <span className="text-[11px] font-sans text-[#A1A1AA]">
                        Daily DD Distance-to-Breach
                      </span>
                      <p
                        className={cn(
                          'mt-1 text-base font-semibold',
                          compliance.isDailyBreached ? 'text-[#EF4444]' : 'text-[#10B981]'
                        )}
                      >
                        {formatCurrency(compliance.dailyDrawdownRemaining)}
                      </p>
                      <span className="text-[11px] text-[#A1A1AA]">
                        Floor: {formatCurrency(compliance.dailyDrawdownFloor)}
                      </span>
                    </div>

                    <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                      <span className="text-[11px] font-sans text-[#A1A1AA]">
                        Max DD Distance-to-Breach
                      </span>
                      <p
                        className={cn(
                          'mt-1 text-base font-semibold',
                          compliance.isMaxBreached ? 'text-[#EF4444]' : 'text-[#10B981]'
                        )}
                      >
                        {formatCurrency(compliance.maxDrawdownRemaining)}
                      </p>
                      <span className="text-[11px] text-[#A1A1AA]">
                        Floor: {formatCurrency(compliance.maxDrawdownFloor)} (Ref{' '}
                        {formatCurrency(compliance.maxDrawdownReference)})
                      </span>
                    </div>

                    <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                      <span className="text-[11px] font-sans text-[#A1A1AA]">
                        Consistency &amp; Days
                      </span>
                      <p className="mt-1 text-base font-semibold text-[#FAFAFA]">
                        {formatPct(compliance.bestDaySharePct, 1)} best day
                      </p>
                      <span className="text-[11px] text-[#A1A1AA]">
                        Cap {Number(acct.consistency_pct)}% • {compliance.tradingDaysCompleted}/
                        {acct.min_trading_days} days
                      </span>
                    </div>
                  </div>

                  {/* Quick Sync Balance / Equity / Daily Start */}
                  <div className="grid gap-3 rounded-lg border border-[#1F1F23] bg-[#09090B] p-3 sm:grid-cols-4 items-end">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Current Balance ($)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        className="font-mono h-8 text-xs"
                        value={draft.balance}
                        onChange={(e) =>
                          setEditBalances((prev) => ({
                            ...prev,
                            [acct.id]: { ...draft, balance: e.target.value },
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Current Equity ($)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        className="font-mono h-8 text-xs"
                        value={draft.equity}
                        onChange={(e) =>
                          setEditBalances((prev) => ({
                            ...prev,
                            [acct.id]: { ...draft, equity: e.target.value },
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Daily Start Balance ($)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        className="font-mono h-8 text-xs"
                        value={draft.dailyStart}
                        onChange={(e) =>
                          setEditBalances((prev) => ({
                            ...prev,
                            [acct.id]: { ...draft, dailyStart: e.target.value },
                          }))
                        }
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleUpdateBalance(acct)}
                      disabled={updatingId === acct.id}
                    >
                      {updatingId === acct.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      Sync Telemetry
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
