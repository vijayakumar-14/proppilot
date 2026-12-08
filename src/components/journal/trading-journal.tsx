'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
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
  Download,
  Image as ImageIcon,
  Loader2,
  Lock,
  Plus,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { calculateJournalStats } from '@/lib/finance';
import type { EmotionalState, TradeDirection } from '@/lib/finance/types';
import {
  canAddJournalEntry,
  hasPremiumFeatures,
  hasProFeatures,
  PLAN_DEFINITIONS,
} from '@/lib/subscriptions';
import { journalEntrySchema } from '@/lib/validation/schemas';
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
import type { JournalEntry, PlanTier, TradingAccount } from '@/types/database';

const EMOTIONS: EmotionalState[] = ['Calm', 'Confident', 'FOMO', 'Revenge', 'Hesitant'];

export function TradingJournal({
  userId,
  accounts,
  entries,
  effectivePlan,
}: {
  userId: string;
  accounts: TradingAccount[];
  entries: JournalEntry[];
  effectivePlan: PlanTier;
}) {
  const router = useRouter();
  const proUnlocked = hasProFeatures(effectivePlan);
  const premiumUnlocked = hasPremiumFeatures(effectivePlan);

  const [filterAccountId, setFilterAccountId] = useState<string>('all');
  const [filterEmotion, setFilterEmotion] = useState<string>('all');
  const [openAdd, setOpenAdd] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Add form state
  const [accountId, setAccountId] = useState<string>(accounts[0]?.id ?? '');
  const [instrument, setInstrument] = useState('XAUUSD');
  const [direction, setDirection] = useState<TradeDirection>('BUY');
  const [lotSize, setLotSize] = useState('1.00');
  const [entryPrice, setEntryPrice] = useState('2650.00');
  const [stopLoss, setStopLoss] = useState('2642.00');
  const [takeProfit, setTakeProfit] = useState('2668.00');
  const [exitPrice, setExitPrice] = useState('2666.00');
  const [pnl, setPnl] = useState('1600');
  const [strategy, setStrategy] = useState('NY Open Structure');
  const [emotionalState, setEmotionalState] = useState<EmotionalState>('Calm');
  const [notes, setNotes] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Monthly count for Free tier gating
  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const currentMonthCount = useMemo(
    () => entries.filter((e) => e.traded_at.startsWith(currentMonthPrefix)).length,
    [entries, currentMonthPrefix]
  );
  const canLogMore = canAddJournalEntry(effectivePlan, currentMonthCount);

  const filteredEntries = useMemo(() => {
    return entries.filter((entry) => {
      if (filterAccountId !== 'all' && entry.account_id !== filterAccountId) return false;
      if (filterEmotion !== 'all' && entry.emotional_state !== filterEmotion) return false;
      return true;
    });
  }, [entries, filterAccountId, filterEmotion]);

  const stats = useMemo(
    () =>
      calculateJournalStats(
        filteredEntries.map((e) => ({
          pnl: Number(e.pnl),
          rrRatio: e.rr_ratio !== null ? Number(e.rr_ratio) : null,
          tradedAt: e.traded_at,
          emotionalState: e.emotional_state,
        }))
      ),
    [filteredEntries]
  );

  function computeRealizedRR(
    dir: TradeDirection,
    entry: number,
    sl: number,
    exit: number
  ): number | null {
    const riskDist = Math.abs(entry - sl);
    if (riskDist <= 0) return null;
    const rewardDist = dir === 'BUY' ? exit - entry : entry - exit;
    return Number((rewardDist / riskDist).toFixed(2));
  }

  async function handleLogTrade(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const entryNum = Number(entryPrice);
    const slNum = Number(stopLoss);
    const tpNum = takeProfit.trim() ? Number(takeProfit) : null;
    const exitNum = Number(exitPrice);
    const pnlNum = Number(pnl);
    const rrRatio = computeRealizedRR(direction, entryNum, slNum, exitNum);

    const parsed = journalEntrySchema.safeParse({
      account_id: accountId,
      instrument,
      direction,
      lot_size: Number(lotSize),
      entry_price: entryNum,
      stop_loss: slNum,
      take_profit: tpNum,
      exit_price: exitNum,
      pnl: pnlNum,
      rr_ratio: rrRatio,
      strategy: strategy.trim() || null,
      notes: notes.trim() || null,
      emotional_state: emotionalState,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid trade fields');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      let screenshotPath: string | null = null;
      let screenshotUrl: string | null = null;

      if (screenshotFile) {
        if (!proUnlocked) {
          setError('Chart screenshot uploads require Pro or Premium.');
          setSaving(false);
          return;
        }
        const safeName = screenshotFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `${userId}/${Date.now()}-${safeName}`;
        const { error: uploadErr } = await supabase.storage
          .from('journal-screenshots')
          .upload(path, screenshotFile, { upsert: false });

        if (uploadErr) {
          setError(`Screenshot upload failed: ${uploadErr.message}`);
          setSaving(false);
          return;
        }
        screenshotPath = path;
        const { data: signedData } = await supabase.storage
          .from('journal-screenshots')
          .createSignedUrl(path, 60 * 60 * 24 * 7);
        screenshotUrl = signedData?.signedUrl ?? null;
      }

      const { error: insertErr } = await supabase.from('journal_entries').insert({
        user_id: userId,
        ...parsed.data,
        screenshot_path: screenshotPath,
        screenshot_url: screenshotUrl,
        traded_at: new Date().toISOString(),
      });

      if (insertErr) {
        setError(insertErr.message);
        return;
      }

      // Sync account balance & high water mark when logging trade
      const targetAcct = accounts.find((a) => a.id === accountId);
      if (targetAcct) {
        const updatedBal = Number(targetAcct.current_balance) + pnlNum;
        const updatedEq = Number(targetAcct.current_equity) + pnlNum;
        const updatedHwm = Math.max(Number(targetAcct.high_water_mark), updatedBal);
        await supabase
          .from('trading_accounts')
          .update({
            current_balance: updatedBal,
            current_equity: updatedEq,
            high_water_mark: updatedHwm,
          })
          .eq('id', accountId);
      }

      setOpenAdd(false);
      setNotes('');
      setScreenshotFile(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log trade');
    } finally {
      setSaving(false);
    }
  }

  async function handleOpenScreenshot(entry: JournalEntry) {
    setPreviewTitle(`${entry.instrument} ${entry.direction} (${new Date(entry.traded_at).toLocaleDateString()})`);
    setLoadingPreview(true);
    try {
      if (entry.screenshot_path) {
        const supabase = createClient();
        const { data } = await supabase.storage
          .from('journal-screenshots')
          .createSignedUrl(entry.screenshot_path, 3600);
        setPreviewUrl(data?.signedUrl ?? entry.screenshot_url);
      } else {
        setPreviewUrl(entry.screenshot_url);
      }
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleDeleteTrade(id: string) {
    setDeletingId(id);
    try {
      const supabase = createClient();
      await supabase.from('journal_entries').delete().eq('id', id);
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  }

  function handleExportCsv() {
    if (!premiumUnlocked) return;
    const headers = [
      'Date',
      'Instrument',
      'Direction',
      'Lots',
      'Entry',
      'StopLoss',
      'TakeProfit',
      'Exit',
      'PnL_USD',
      'RR',
      'Emotion',
      'Strategy',
      'Notes',
    ];
    const rows = filteredEntries.map((e) => [
      e.traded_at,
      e.instrument,
      e.direction,
      e.lot_size,
      e.entry_price,
      e.stop_loss,
      e.take_profit ?? '',
      e.exit_price,
      e.pnl,
      e.rr_ratio ?? '',
      e.emotional_state,
      `"${(e.strategy ?? '').replace(/"/g, '""')}"`,
      `"${(e.notes ?? '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `proppilot-journal-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const accountNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of accounts) map.set(a.id, a.name);
    return map;
  }, [accounts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Trading Journal</h1>
          <p className="text-xs text-[#A1A1AA]">
            Monthly usage:{' '}
            <span className="font-mono text-[#FAFAFA]">
              {currentMonthCount} / {PLAN_DEFINITIONS[effectivePlan].maxMonthlyJournalEntries ?? '∞'}
            </span>{' '}
            entries
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {premiumUnlocked ? (
            <>
              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="h-3.5 w-3.5" /> Export CSV
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print / PDF
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard/billing">
                <Lock className="h-3.5 w-3.5" /> CSV/PDF Reports (Premium)
              </Link>
            </Button>
          )}

          <Dialog open={openAdd} onOpenChange={setOpenAdd}>
            <DialogTrigger asChild>
              <Button size="sm" disabled={accounts.length === 0 || !canLogMore}>
                <Plus className="h-4 w-4" /> Log Trade
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Log Trade Execution</DialogTitle>
                <DialogDescription>
                  Recording a trade automatically updates your linked account&apos;s balance and compliance metrics.
                </DialogDescription>
              </DialogHeader>

              {error && <Alert variant="danger">{error}</Alert>}

              <form onSubmit={handleLogTrade} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Trading Account</Label>
                    <Select value={accountId} onValueChange={setAccountId}>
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
                  <div className="space-y-1.5">
                    <Label>Direction</Label>
                    <Select
                      value={direction}
                      onValueChange={(v) => setDirection(v as TradeDirection)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="BUY">BUY</SelectItem>
                        <SelectItem value="SELL">SELL</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="jInstrument">Instrument</Label>
                    <Input
                      id="jInstrument"
                      required
                      value={instrument}
                      onChange={(e) => setInstrument(e.target.value.toUpperCase())}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="jLots">Lot Size</Label>
                    <Input
                      id="jLots"
                      type="number"
                      step="0.01"
                      required
                      value={lotSize}
                      onChange={(e) => setLotSize(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="jPnl">Net PnL ($)</Label>
                    <Input
                      id="jPnl"
                      type="number"
                      step="0.01"
                      required
                      value={pnl}
                      onChange={(e) => setPnl(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="jEntry">Entry</Label>
                    <Input
                      id="jEntry"
                      type="number"
                      step="any"
                      required
                      value={entryPrice}
                      onChange={(e) => setEntryPrice(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="jSl">Stop Loss</Label>
                    <Input
                      id="jSl"
                      type="number"
                      step="any"
                      required
                      value={stopLoss}
                      onChange={(e) => setStopLoss(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="jTp">Take Profit</Label>
                    <Input
                      id="jTp"
                      type="number"
                      step="any"
                      value={takeProfit}
                      onChange={(e) => setTakeProfit(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="jExit">Exit Price</Label>
                    <Input
                      id="jExit"
                      type="number"
                      step="any"
                      required
                      value={exitPrice}
                      onChange={(e) => setExitPrice(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="jStrategy">Strategy / Setup Tag</Label>
                    <Input
                      id="jStrategy"
                      value={strategy}
                      onChange={(e) => setStrategy(e.target.value)}
                      placeholder="e.g. London Sweep, NY Breakout"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Emotional State</Label>
                    <Select
                      value={emotionalState}
                      onValueChange={(v) => setEmotionalState(v as EmotionalState)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EMOTIONS.map((em) => (
                          <SelectItem key={em} value={em}>
                            {em}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="jNotes">Execution Notes</Label>
                  <textarea
                    id="jNotes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Setup context, rule adherence, and post-trade review..."
                    className="w-full rounded-lg border border-[#1F1F23] bg-[#09090B] px-3 py-2 text-xs text-[#FAFAFA] placeholder:text-[#52525B] focus:border-[#10B981] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="jScreenshot" className="flex items-center justify-between">
                    <span>Chart Screenshot (PNG / JPG / WEBP)</span>
                    {!proUnlocked && (
                      <span className="text-[11px] text-amber-400">Pro / Premium Feature</span>
                    )}
                  </Label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-[#A1A1AA] hover:border-[#10B981]/50">
                    <span className="flex items-center gap-2 truncate">
                      <Upload className="h-4 w-4 text-[#10B981]" />
                      {screenshotFile ? screenshotFile.name : 'Select chart screenshot...'}
                    </span>
                    <input
                      id="jScreenshot"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={!proUnlocked}
                      onChange={(e) => setScreenshotFile(e.target.files?.[0] ?? null)}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setOpenAdd(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Saving Trade...
                      </>
                    ) : (
                      'Save Journal Entry'
                    )}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {accounts.length === 0 && (
        <Alert variant="amber">
          Create a trading account (or a Demo Account in the Command Center) before logging trades.
        </Alert>
      )}

      {!canLogMore && (
        <Alert variant="amber">
          You have reached the Free tier limit of 15 journal entries this month.{' '}
          <Link href="/dashboard/billing" className="font-semibold text-[#10B981] underline">
            Upgrade to Pro (₹399/mo)
          </Link>{' '}
          for unlimited entries and chart uploads.
        </Alert>
      )}

      {/* Performance Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 font-mono tabular-nums">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="font-sans">Win Rate</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold text-[#FAFAFA]">
              {formatPct(stats.winRatePct, 1)}
            </div>
            <p className="text-[11px] text-[#A1A1AA]">
              {stats.winningTrades}W / {stats.losingTrades}L ({stats.totalTrades} trades)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="font-sans">Profit Factor</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold text-[#10B981]">
              {stats.profitFactor !== null ? stats.profitFactor.toFixed(2) : '—'}
            </div>
            <p className="text-[11px] text-[#A1A1AA]">
              Gross: {formatCurrency(stats.grossProfit)} / -{formatCurrency(stats.grossLoss)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="font-sans">Average R:R</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold text-[#FAFAFA]">
              {stats.averageRR.toFixed(2)}R
            </div>
            <p className="text-[11px] text-[#A1A1AA]">
              Expectancy: {formatSignedCurrency(stats.expectancy)}/trade
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="font-sans">Net Journal PnL</CardDescription>
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                'text-2xl font-semibold',
                stats.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
              )}
            >
              {formatSignedCurrency(stats.netPnl)}
            </div>
            <p className="text-[11px] text-[#A1A1AA]">Filtered sample</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters + Emotional Performance Chart */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Historical PnL by Session</CardTitle>
            <CardDescription>Daily net outcome across filtered trades</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            {stats.dailySeries.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#A1A1AA]">
                No trade data in current filter.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F1F23" vertical={false} />
                  <XAxis dataKey="date" stroke="#71717A" fontSize={11} tickLine={false} />
                  <YAxis stroke="#71717A" fontSize={11} tickLine={false} tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121215',
                      borderColor: '#1F1F23',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
                    {stats.dailySeries.map((pt) => (
                      <Cell key={pt.date} fill={pt.pnl >= 0 ? '#10B981' : '#EF4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Emotional Discipline Matrix</CardTitle>
            <CardDescription>PnL &amp; win rate segmented by mindset</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {stats.emotionalBreakdown.map((item) => (
              <div
                key={item.state}
                className="flex items-center justify-between rounded-lg border border-[#1F1F23] bg-[#09090B] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-medium text-[#FAFAFA]">{item.state}</span>
                  <span className="ml-2 text-[11px] text-[#A1A1AA]">
                    ({item.count} trades • {item.winRatePct}% WR)
                  </span>
                </div>
                <span
                  className={cn(
                    'font-mono font-semibold tabular-nums',
                    item.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                  )}
                >
                  {formatSignedCurrency(item.netPnl)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Filters & Trade Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Execution Ledger</CardTitle>
            <CardDescription>Click screenshot icon to inspect stored chart setups</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="w-48">
              <Select value={filterAccountId} onValueChange={setFilterAccountId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All Accounts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Accounts</SelectItem>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-40">
              <Select value={filterEmotion} onValueChange={setFilterEmotion}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All Emotions" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Emotions</SelectItem>
                  {EMOTIONS.map((em) => (
                    <SelectItem key={em} value={em}>
                      {em}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="overflow-x-auto">
          {filteredEntries.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#A1A1AA]">
              No journal entries match the current filters.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1F1F23] text-[11px] uppercase text-[#A1A1AA]">
                <tr>
                  <th className="py-2.5 pr-3">Date</th>
                  <th className="py-2.5 pr-3">Account</th>
                  <th className="py-2.5 pr-3">Pair</th>
                  <th className="py-2.5 pr-3">Side</th>
                  <th className="py-2.5 pr-3">Lots</th>
                  <th className="py-2.5 pr-3">Entry / Exit</th>
                  <th className="py-2.5 pr-3">R:R</th>
                  <th className="py-2.5 pr-3">Mindset</th>
                  <th className="py-2.5 pr-3 text-right">Net PnL</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F1F23]">
                {filteredEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#18181B]/40">
                    <td className="py-2.5 pr-3 font-mono text-[#A1A1AA]">
                      {new Date(entry.traded_at).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 pr-3 text-[#D4D4D8] max-w-[140px] truncate">
                      {accountNameMap.get(entry.account_id) ?? 'Account'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold">{entry.instrument}</td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={entry.direction === 'BUY' ? 'emerald' : 'danger'} className="font-mono">
                        {entry.direction}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">
                      {Number(entry.lot_size).toFixed(2)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-[#A1A1AA]">
                      {Number(entry.entry_price)} → {Number(entry.exit_price)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">
                      {entry.rr_ratio !== null ? `${Number(entry.rr_ratio).toFixed(2)}R` : '—'}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        variant={
                          entry.emotional_state === 'FOMO' || entry.emotional_state === 'Revenge'
                            ? 'danger'
                            : 'muted'
                        }
                      >
                        {entry.emotional_state}
                      </Badge>
                    </td>
                    <td
                      className={cn(
                        'py-2.5 pr-3 text-right font-mono font-semibold tabular-nums',
                        Number(entry.pnl) >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                      )}
                    >
                      {formatSignedCurrency(Number(entry.pnl))}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {(entry.screenshot_path || entry.screenshot_url) && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleOpenScreenshot(entry)}
                            title="View chart screenshot"
                          >
                            <ImageIcon className="h-3.5 w-3.5 text-[#10B981]" />
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleDeleteTrade(entry.id)}
                          disabled={deletingId === entry.id}
                          title="Delete entry"
                        >
                          {deletingId === entry.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5 text-[#A1A1AA] hover:text-[#EF4444]" />
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Screenshot Preview Modal */}
      <Dialog open={Boolean(previewUrl) || loadingPreview} onOpenChange={() => setPreviewUrl(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{previewTitle || 'Chart Screenshot'}</DialogTitle>
            <DialogDescription>Stored privately in Supabase Storage (journal-screenshots)</DialogDescription>
          </DialogHeader>
          {loadingPreview ? (
            <div className="flex h-64 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#10B981]" />
            </div>
          ) : previewUrl ? (
            <div className="overflow-hidden rounded-lg border border-[#1F1F23] bg-[#09090B]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewUrl} alt={previewTitle} className="w-full h-auto object-contain" />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
