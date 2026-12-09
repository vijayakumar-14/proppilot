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
import { calculateAccountCompliance } from '@/lib/finance';
import { canAddTradingAccount, getAccountCounts, PLAN_DEFINITIONS } from '@/lib/subscriptions';
import { formatCurrency, formatPct, formatSignedCurrency, cn } from '@/lib/utils';
import { useActiveAccount } from '@/components/accounts/active-account-context';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import type { JournalEntry, PlanTier, PropFirmConfig, TradingAccount } from '@/types/database';

export function AccountsManager({
  accounts,
  entries,
  effectivePlan,
}: {
  userId: string;
  accounts: TradingAccount[];
  entries: JournalEntry[];
  firms: PropFirmConfig[];
  effectivePlan: PlanTier;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { activeAccountId, setActiveAccountId, openConnectModal } = useActiveAccount();

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editBalances, setEditBalances] = useState<
    Record<string, { balance: string; equity: string; dailyStart: string }>
  >({});

  const counts = useMemo(() => getAccountCounts(accounts), [accounts]);
  const canAddReal = canAddTradingAccount(effectivePlan, counts.totalCount, {
    isDemo: false,
    ...counts,
  });
  const planLimit = PLAN_DEFINITIONS[effectivePlan].maxAccounts;

  async function handleUpdateBalance(acct: TradingAccount) {
    setError(null);
    const draft = editBalances[acct.id];
    const nextBalance = Number(draft?.balance ?? acct.current_balance);
    const nextEquity = Number(draft?.equity ?? acct.current_equity);
    const nextDailyStart = Number(draft?.dailyStart ?? acct.daily_start_balance);

    if (
      !Number.isFinite(nextBalance) ||
      !Number.isFinite(nextEquity) ||
      !Number.isFinite(nextDailyStart)
    ) {
      const msg = 'Balance, equity, and daily start must be valid numbers.';
      setError(msg);
      toast({ title: 'Validation Error', description: msg, variant: 'error' });
      return;
    }

    setUpdatingId(acct.id);
    try {
      const res = await fetch('/api/accounts/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_id: acct.id,
          current_balance: nextBalance,
          current_equity: nextEquity,
          daily_start_balance: nextDailyStart,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error ?? 'Failed to update account telemetry';
        setError(msg);
        toast({ title: 'Sync failed', description: msg, variant: 'error' });
        return;
      }

      toast({
        title: 'Account Telemetry Synced',
        description: `${acct.name} balance & drawdown floors recalculated.`,
        variant: 'success',
      });
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      setError(msg);
      toast({ title: 'Sync error', description: msg, variant: 'error' });
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete(acct: TradingAccount) {
    setError(null);
    setDeletingId(acct.id);
    try {
      const res = await fetch(`/api/accounts?id=${encodeURIComponent(acct.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error ?? 'Failed to delete account';
        setError(msg);
        toast({ title: 'Delete failed', description: msg, variant: 'error' });
        return;
      }

      toast({
        title: 'Account Removed',
        description: `${acct.name} was removed from your workspace.`,
        variant: 'info',
      });
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed';
      setError(msg);
      toast({ title: 'Error', description: msg, variant: 'error' });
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
            Real accounts:{' '}
            <span className="font-mono text-[#FAFAFA]">
              {counts.realCount} / {planLimit ?? '∞'}
            </span>{' '}
            • Demo accounts:{' '}
            <span className="font-mono text-[#FAFAFA]">{counts.demoCount}</span> on{' '}
            {PLAN_DEFINITIONS[effectivePlan].name} plan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!canAddReal && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard/billing">Upgrade for More Accounts</Link>
            </Button>
          )}
          <Button size="sm" onClick={() => openConnectModal('challenge')}>
            <Plus className="h-4 w-4" /> Connect Trading Account
          </Button>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {enrichedAccounts.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-4">
            <Shield className="mx-auto h-8 w-8 text-[#10B981]" />
            <div className="space-y-1">
              <p className="text-sm font-medium">No prop firm accounts connected yet</p>
              <p className="text-xs text-[#A1A1AA]">
                Connect via Prop Firm Challenge Setup, MT4/MT5 Statement Sync, or Live Broker Connection.
              </p>
            </div>
            <Button size="sm" onClick={() => openConnectModal('challenge')}>
              <Plus className="h-4 w-4" /> Connect Trading Account
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5">
          {enrichedAccounts.map(({ acct, compliance }) => {
            const isActive = acct.id === activeAccountId;
            const draft = editBalances[acct.id] ?? {
              balance: String(acct.current_balance),
              equity: String(acct.current_equity),
              dailyStart: String(acct.daily_start_balance),
            };

            return (
              <Card
                key={acct.id}
                className={cn(
                  'border-[#1F1F23] bg-[#121215]',
                  isActive && 'border-[#10B981]/50'
                )}
              >
                <CardHeader className="border-b border-[#1F1F23]">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base">{acct.name}</CardTitle>
                        <Badge variant="muted">{acct.firm_name}</Badge>
                        {acct.challenge_stage && (
                          <Badge variant="muted">{acct.challenge_stage}</Badge>
                        )}
                        {acct.is_demo && <Badge variant="amber">DEMO</Badge>}
                        {isActive && <Badge variant="emerald">ACTIVE</Badge>}
                        {acct.platform && (
                          <Badge variant="default" className="font-mono text-[10px]">
                            {acct.platform}
                            {acct.account_number ? ` #${acct.account_number}` : ''}
                          </Badge>
                        )}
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
                        {Number(acct.profit_split_pct)}% Split • Min {acct.min_trading_days} days
                        {acct.broker_server ? ` • Server: ${acct.broker_server}` : ''}
                      </CardDescription>
                    </div>

                    <div className="flex items-center gap-2">
                      {!isActive && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setActiveAccountId(acct.id);
                            toast({
                              title: 'Active Account Switched',
                              description: `${acct.name} is now active across Command Center.`,
                              variant: 'info',
                            });
                          }}
                        >
                          Set Active
                        </Button>
                      )}
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDelete(acct)}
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
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-5">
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
                        Target: {formatCurrency(compliance.profitTargetAmount)} (Left{' '}
                        {formatCurrency(compliance.remainingToTarget)})
                      </span>
                    </div>

                    <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                      <span className="text-[11px] font-sans text-[#A1A1AA]">
                        Daily DD Remaining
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
                        Max DD Remaining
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
