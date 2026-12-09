'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Plus,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { calculateAccountCompliance, calculateJournalStats } from '@/lib/finance';
import { canAddTradingAccount, getAccountCounts, PLAN_DEFINITIONS } from '@/lib/subscriptions';
import { formatCurrency, formatPct, formatSignedCurrency, cn } from '@/lib/utils';
import { useActiveAccount } from '@/components/accounts/active-account-context';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import type { JournalEntry, PlanTier, TradingAccount } from '@/types/database';

export function CommandDashboard({
  accounts,
  entries,
  effectivePlan,
}: {
  accounts: TradingAccount[];
  entries: JournalEntry[];
  effectivePlan: PlanTier;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { activeAccountId, setActiveAccountId, openConnectModal } = useActiveAccount();
  const [creatingDemo, setCreatingDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === activeAccountId) ?? accounts[0] ?? null,
    [accounts, activeAccountId]
  );

  const accountEntries = useMemo(
    () =>
      activeAccount
        ? entries.filter((e) => e.account_id === activeAccount.id)
        : [],
    [activeAccount, entries]
  );

  const compliance = useMemo(() => {
    if (!activeAccount) return null;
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
      accountEntries.map((e) => ({
        pnl: Number(e.pnl),
        rrRatio: e.rr_ratio !== null ? Number(e.rr_ratio) : null,
        tradedAt: e.traded_at,
        emotionalState: e.emotional_state,
      }))
    );
  }, [activeAccount, accountEntries]);

  const journalStats = useMemo(
    () =>
      calculateJournalStats(
        accountEntries.map((e) => ({
          pnl: Number(e.pnl),
          rrRatio: e.rr_ratio !== null ? Number(e.rr_ratio) : null,
          tradedAt: e.traded_at,
          emotionalState: e.emotional_state,
        }))
      ),
    [accountEntries]
  );

  async function handleCreateDemo() {
    setError(null);
    setCreatingDemo(true);
    try {
      const res = await fetch('/api/demo-account', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error ?? 'Unable to create demo account';
        setError(msg);
        toast({ title: 'Demo creation blocked', description: msg, variant: 'error' });
        return;
      }
      if (data.account?.id) {
        setActiveAccountId(data.account.id);
      }
      toast({
        title: 'Demo Account Ready',
        description: 'FTMO 100K Demo Account with 5 sample trades is now active.',
        variant: 'success',
      });
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create demo account';
      setError(msg);
      toast({ title: 'Error', description: msg, variant: 'error' });
    } finally {
      setCreatingDemo(false);
    }
  }

  const counts = getAccountCounts(accounts);
  const canCreateDemo = canAddTradingAccount(effectivePlan, counts.totalCount, {
    isDemo: true,
    ...counts,
  });

  if (!activeAccount || !compliance) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Command Center</h1>
            <p className="text-xs text-[#A1A1AA]">
              No trading accounts found in PostgreSQL yet. Connect your prop firm account or test with a labeled demo account.
            </p>
          </div>
        </div>

        {error && <Alert variant="danger">{error}</Alert>}

        <Card className="border-[#1F1F23] bg-[#121215]">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center space-y-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]">
              <Activity className="h-6 w-6" />
            </div>
            <div className="max-w-md space-y-2">
              <h2 className="text-lg font-semibold">Connect Your First Trading Account</h2>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                PropPilot never displays fake hardcoded data. Connect a prop firm challenge,
                upload an MT4/MT5 statement, link broker credentials, or insert a clearly labeled{' '}
                <strong>DEMO</strong> account to test telemetry immediately.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button onClick={() => openConnectModal('challenge')}>
                <Plus className="h-4 w-4" /> Connect Trading Account
              </Button>
              <Button variant="outline" onClick={handleCreateDemo} disabled={creatingDemo}>
                {creatingDemo ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Creating Demo Account...
                  </>
                ) : (
                  <>
                    <FlaskConical className="h-4 w-4" /> Create Demo Account
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const dailyBufferColor =
    compliance.isDailyBreached || compliance.dailyDrawdownRemainingPct < 25
      ? 'bg-[#EF4444]'
      : 'bg-[#10B981]';
  const maxBufferColor =
    compliance.isMaxBreached || compliance.maxDrawdownRemainingPct < 25
      ? 'bg-[#EF4444]'
      : 'bg-[#10B981]';

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      {/* Top Bar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">Command Center</h1>
            {activeAccount.is_demo && (
              <Badge variant="amber" className="font-mono">
                DEMO ACCOUNT
              </Badge>
            )}
            <Badge variant={compliance.isPayoutEligible ? 'emerald' : 'muted'}>
              {compliance.isPayoutEligible ? (
                <>
                  <CheckCircle2 className="h-3 w-3" /> Payout Eligible
                </>
              ) : (
                'Evaluation / In Progress'
              )}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Tracking {accounts.length} account(s) on{' '}
            <span className="font-mono text-[#FAFAFA] uppercase">
              {PLAN_DEFINITIONS[effectivePlan].name}
            </span>{' '}
            tier • Model:{' '}
            <span className="font-mono text-[#FAFAFA] uppercase">
              {activeAccount.drawdown_type}
              {activeAccount.drawdown_type === 'trailing'
                ? ` (${activeAccount.trailing_mode})`
                : ''}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-64">
            <Select
              value={activeAccount.id}
              onValueChange={(val) => {
                if (val === '__connect_new__') {
                  openConnectModal('challenge');
                  return;
                }
                setActiveAccountId(val);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select trading account" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((acct) => (
                  <SelectItem key={acct.id} value={acct.id}>
                    {acct.is_demo ? '[DEMO] ' : ''}
                    {acct.name}
                  </SelectItem>
                ))}
                <SelectItem value="__connect_new__" className="text-[#10B981] font-semibold">
                  + Connect Trading Account
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button variant="outline" size="sm" onClick={() => openConnectModal('challenge')}>
            <Plus className="h-3.5 w-3.5" /> Connect Account
          </Button>

          {canCreateDemo && (
            <Button variant="outline" size="sm" onClick={handleCreateDemo} disabled={creatingDemo}>
              {creatingDemo ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FlaskConical className="h-3.5 w-3.5" />
              )}
              Create Demo
            </Button>
          )}

          <Button size="sm" asChild>
            <Link href="/dashboard/journal">
              <Plus className="h-3.5 w-3.5" /> Log Trade
            </Link>
          </Button>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {(compliance.isDailyBreached || compliance.isMaxBreached) && (
        <Alert variant="danger" className="flex items-center gap-2.5">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#EF4444]" />
          <span>
            <strong>Rule Breach Alert:</strong>{' '}
            {compliance.isDailyBreached ? 'Daily drawdown floor breached. ' : ''}
            {compliance.isMaxBreached ? 'Maximum drawdown floor breached.' : ''}
          </span>
        </Alert>
      )}

      {/* Primary KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardDescription>Total Accounts</CardDescription>
              <Wallet className="h-4 w-4 text-[#A1A1AA]" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-2xl font-semibold tabular-nums">
              {accounts.length}
            </div>
            <p className="mt-1 text-[11px] text-[#A1A1AA]">
              Active: <span className="text-[#FAFAFA]">{activeAccount.firm_name}</span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardDescription>Balance / Equity</CardDescription>
              <TrendingUp className="h-4 w-4 text-[#10B981]" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-2xl font-semibold tabular-nums">
              {formatCurrency(Number(activeAccount.current_balance))}
            </div>
            <p className="mt-1 font-mono text-[11px] text-[#A1A1AA] tabular-nums">
              Equity: {formatCurrency(Number(activeAccount.current_equity))}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardDescription>Net Profit &amp; Loss</CardDescription>
              <ArrowUpRight
                className={cn(
                  'h-4 w-4',
                  compliance.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                )}
              />
            </div>
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                'font-mono text-2xl font-semibold tabular-nums',
                compliance.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
              )}
            >
              {formatSignedCurrency(compliance.netPnl)}
            </div>
            <p className="mt-1 font-mono text-[11px] text-[#A1A1AA] tabular-nums">
              {compliance.netPnlPct >= 0 ? '+' : ''}
              {formatPct(compliance.netPnlPct)} vs initial
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardDescription>Consistency Score</CardDescription>
              <Activity className="h-4 w-4 text-[#10B981]" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-2xl font-semibold tabular-nums">
              {formatPct(compliance.consistencyScore, 1)}
            </div>
            <p className="mt-1 font-mono text-[11px] text-[#A1A1AA] tabular-nums">
              Best day: {formatPct(compliance.bestDaySharePct, 1)} (Cap{' '}
              {Number(activeAccount.consistency_pct)}%)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Drawdown Buffers & Profit Target Progress */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle>Daily Drawdown Remaining</CardTitle>
              <Badge variant={compliance.isDailyBreached ? 'danger' : 'emerald'} className="font-mono">
                {formatPct(compliance.dailyDrawdownRemainingPct, 1)} left
              </Badge>
            </div>
            <CardDescription>
              Floor: <span className="font-mono tabular-nums">{formatCurrency(compliance.dailyDrawdownFloor)}</span> ({Number(activeAccount.daily_drawdown_pct)}%)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-baseline justify-between font-mono">
              <span className="text-xl font-semibold tabular-nums text-[#FAFAFA]">
                {formatCurrency(compliance.dailyDrawdownRemaining)}
              </span>
              <span className="text-xs text-[#A1A1AA] tabular-nums">
                of {formatCurrency(compliance.dailyDrawdownLimitAmount)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#1F1F23]">
              <div
                className={cn('h-full rounded-full transition-all', dailyBufferColor)}
                style={{ width: `${compliance.dailyDrawdownRemainingPct}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle>Max Drawdown Remaining</CardTitle>
              <Badge variant={compliance.isMaxBreached ? 'danger' : 'emerald'} className="font-mono">
                {formatPct(compliance.maxDrawdownRemainingPct, 1)} left
              </Badge>
            </div>
            <CardDescription>
              Floor: <span className="font-mono tabular-nums">{formatCurrency(compliance.maxDrawdownFloor)}</span> ({activeAccount.drawdown_type})
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-baseline justify-between font-mono">
              <span className="text-xl font-semibold tabular-nums text-[#FAFAFA]">
                {formatCurrency(compliance.maxDrawdownRemaining)}
              </span>
              <span className="text-xs text-[#A1A1AA] tabular-nums">
                of {formatCurrency(compliance.maxDrawdownLimitAmount)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#1F1F23]">
              <div
                className={cn('h-full rounded-full transition-all', maxBufferColor)}
                style={{ width: `${compliance.maxDrawdownRemainingPct}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle>Profit Target Progress</CardTitle>
              <Badge variant={compliance.profitTargetReached ? 'emerald' : 'muted'} className="font-mono">
                {formatPct(compliance.profitTargetProgressPct, 1)}
              </Badge>
            </div>
            <CardDescription>
              Target: <span className="font-mono tabular-nums">{formatCurrency(compliance.profitTargetAmount)}</span> ({Number(activeAccount.profit_target_pct)}%)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-baseline justify-between font-mono">
              <span className="text-xl font-semibold tabular-nums text-[#10B981]">
                {formatCurrency(Math.max(0, compliance.netPnl))}
              </span>
              <span className="text-xs text-[#A1A1AA] tabular-nums">
                {compliance.remainingToTarget > 0
                  ? `${formatCurrency(compliance.remainingToTarget)} left`
                  : 'Target Hit'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#1F1F23]">
              <div
                className="h-full rounded-full bg-[#10B981] transition-all"
                style={{ width: `${compliance.profitTargetProgressPct}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Daily Net PnL</CardTitle>
            <CardDescription>Realized session profit and loss grouped by trading day</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {journalStats.dailySeries.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#A1A1AA]">
                Log trades in your journal to visualize daily PnL distribution.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={journalStats.dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F1F23" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#71717A"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#71717A"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `$${v}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121215',
                      borderColor: '#1F1F23',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(val) => [formatSignedCurrency(Number(val)), 'Daily PnL']}
                  />
                  <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
                    {journalStats.dailySeries.map((entry) => (
                      <Cell
                        key={entry.date}
                        fill={entry.pnl >= 0 ? '#10B981' : '#EF4444'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cumulative Equity Curve</CardTitle>
            <CardDescription>Cumulative realized performance across trading sessions</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {journalStats.dailySeries.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#A1A1AA]">
                Your cumulative PnL curve appears once trades are logged.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={journalStats.dailySeries}>
                  <defs>
                    <linearGradient id="emeraldEquity" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F1F23" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#71717A"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#71717A"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `$${v}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121215',
                      borderColor: '#1F1F23',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(val) => [formatSignedCurrency(Number(val)), 'Cumulative PnL']}
                  />
                  <Area
                    type="monotone"
                    dataKey="cumulativePnl"
                    stroke="#10B981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#emeraldEquity)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Eligibility Checklist + Recent Activity Feed */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Payout Eligibility Checklist</CardTitle>
            <CardDescription>
              Trading days completed:{' '}
              <span className="font-mono text-[#FAFAFA]">
                {compliance.tradingDaysCompleted} / {activeAccount.min_trading_days}
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {compliance.isPayoutEligible ? (
              <Alert variant="emerald" className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>All prop firm payout criteria satisfied for {activeAccount.firm_name}.</span>
              </Alert>
            ) : (
              <div className="space-y-2">
                {compliance.unmetEligibilityReasons.map((reason) => (
                  <div
                    key={reason}
                    className="flex items-start gap-2 rounded-lg border border-[#1F1F23] bg-[#09090B] px-3 py-2 text-xs text-[#D4D4D8]"
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>{reason}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="pt-2 flex items-center justify-between text-xs text-[#A1A1AA]">
              <span>Profit Split</span>
              <span className="font-mono text-[#FAFAFA]">{Number(activeAccount.profit_split_pct)}% Trader</span>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Trading Activity</CardTitle>
              <CardDescription>Latest executions linked to {activeAccount.name}</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/journal">View All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {accountEntries.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#A1A1AA]">
                No trades logged for this account yet.
              </p>
            ) : (
              <div className="divide-y divide-[#1F1F23]">
                {accountEntries.slice(0, 5).map((trade) => (
                  <div
                    key={trade.id}
                    className="flex items-center justify-between py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <Badge
                        variant={trade.direction === 'BUY' ? 'emerald' : 'danger'}
                        className="font-mono w-12 justify-center"
                      >
                        {trade.direction}
                      </Badge>
                      <div>
                        <p className="font-mono font-medium text-[#FAFAFA]">
                          {trade.instrument}{' '}
                          <span className="text-[#A1A1AA]">
                            • {Number(trade.lot_size).toFixed(2)} lots
                          </span>
                        </p>
                        <p className="text-[11px] text-[#A1A1AA]">
                          {new Date(trade.traded_at).toLocaleDateString()} • {trade.emotional_state}
                        </p>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p
                        className={cn(
                          'font-semibold',
                          Number(trade.pnl) >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        )}
                      >
                        {formatSignedCurrency(Number(trade.pnl))}
                      </p>
                      {trade.rr_ratio !== null && (
                        <p className="text-[11px] text-[#A1A1AA]">
                          {Number(trade.rr_ratio).toFixed(2)}R
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}
