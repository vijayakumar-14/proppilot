'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Calculator, CheckCircle2, Lock, ShieldAlert } from 'lucide-react';
import {
  CURRENCY_SYMBOLS,
  PRESET_INSTRUMENTS,
  calculateAccountCompliance,
  calculatePositionSize,
  findInstrumentSpec,
  getDefaultQuoteToAccountRate,
} from '@/lib/finance';
import type { CurrencyCode } from '@/lib/finance/types';
import { hasProFeatures } from '@/lib/subscriptions';
import { formatCurrency, cn } from '@/lib/utils';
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
import type { PlanTier, Profile, TradingAccount } from '@/types/database';

export function RiskCalculator({
  accounts,
  profile,
  effectivePlan,
}: {
  accounts: TradingAccount[];
  profile: Profile | null;
  effectivePlan: PlanTier;
}) {
  const proUnlocked = hasProFeatures(effectivePlan);

  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    accounts[0]?.id ?? 'custom'
  );
  const [instrument, setInstrument] = useState<string>('XAUUSD');
  const [customSymbol, setCustomSymbol] = useState<string>('SPX500');
  const [accountCurrency, setAccountCurrency] = useState<CurrencyCode>(
    profile?.default_currency ?? 'USD'
  );
  const [balance, setBalance] = useState<string>(
    accounts[0] ? String(accounts[0].current_balance) : '100000'
  );
  const [riskPercent, setRiskPercent] = useState<string>(
    String(profile?.default_risk_pct ?? 1.0)
  );
  const [entryPrice, setEntryPrice] = useState<string>('2650.00');
  const [stopLossPrice, setStopLossPrice] = useState<string>('2640.00');
  const [takeProfitPrice, setTakeProfitPrice] = useState<string>('2675.00');

  // Broker specifications (configurable)
  const [contractSize, setContractSize] = useState<string>('100');
  const [pipSize, setPipSize] = useState<string>('0.01');
  const [pipValueOverride, setPipValueOverride] = useState<string>('');
  const [quoteToAccountRate, setQuoteToAccountRate] = useState<string>('1');

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId) ?? null,
    [accounts, selectedAccountId]
  );

  const compliance = useMemo(() => {
    if (!activeAccount) return null;
    return calculateAccountCompliance({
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
    });
  }, [activeAccount]);

  function handleAccountChange(val: string) {
    setSelectedAccountId(val);
    if (val === 'custom') return;
    const found = accounts.find((a) => a.id === val);
    if (found) {
      setBalance(String(found.current_balance));
      setAccountCurrency('USD');
      const spec = findInstrumentSpec(instrument);
      setQuoteToAccountRate(
        String(Number(getDefaultQuoteToAccountRate(spec, 'USD', Number(entryPrice)).toFixed(6)))
      );
    }
  }

  function handleInstrumentChange(sym: string) {
    setInstrument(sym);
    if (sym === 'CUSTOM') {
      setContractSize('1');
      setPipSize('1');
      setEntryPrice('5000');
      setStopLossPrice('4980');
      setTakeProfitPrice('5050');
      return;
    }

    const spec = findInstrumentSpec(sym);
    if (!spec) return;
    setContractSize(String(spec.contractSize));
    setPipSize(String(spec.pipSize));
    setPipValueOverride('');

    // Set sensible starting reference prices for quick ergonomics
    const samplePrices: Record<string, { entry: string; sl: string; tp: string }> = {
      XAUUSD: { entry: '2650.00', sl: '2640.00', tp: '2675.00' },
      EURUSD: { entry: '1.08500', sl: '1.08300', tp: '1.09100' },
      GBPUSD: { entry: '1.26800', sl: '1.26550', tp: '1.27550' },
      USDJPY: { entry: '150.000', sl: '149.500', tp: '151.250' },
      GBPJPY: { entry: '190.500', sl: '189.800', tp: '192.250' },
      US30: { entry: '43500', sl: '43420', tp: '43700' },
      NAS100: { entry: '20500', sl: '20450', tp: '20650' },
      BTCUSD: { entry: '96000', sl: '95000', tp: '98500' },
    };

    const sample = samplePrices[sym];
    if (sample) {
      setEntryPrice(sample.entry);
      setStopLossPrice(sample.sl);
      setTakeProfitPrice(sample.tp);
    }

    const rate = getDefaultQuoteToAccountRate(
      spec,
      accountCurrency,
      sample ? Number(sample.entry) : undefined
    );
    setQuoteToAccountRate(String(Number(rate.toFixed(6))));
  }

  function handleCurrencyChange(curr: CurrencyCode) {
    setAccountCurrency(curr);
    const spec = findInstrumentSpec(instrument);
    const rate = getDefaultQuoteToAccountRate(spec, curr, Number(entryPrice));
    setQuoteToAccountRate(String(Number(rate.toFixed(6))));
  }

  const result = useMemo(() => {
    const parsedOverride =
      proUnlocked && pipValueOverride.trim() !== ''
        ? Number(pipValueOverride)
        : undefined;

    return calculatePositionSize({
      accountBalance: Number(balance),
      accountCurrency,
      riskPercent: Number(riskPercent),
      entryPrice: Number(entryPrice),
      stopLossPrice: Number(stopLossPrice),
      takeProfitPrice: takeProfitPrice.trim() ? Number(takeProfitPrice) : undefined,
      contractSize: Number(contractSize),
      pipSize: Number(pipSize),
      pipValuePerStandardLotOverride: parsedOverride,
      quoteToAccountRate: Number(quoteToAccountRate) || 1,
      remainingDailyDrawdown:
        proUnlocked && compliance && accountCurrency === 'USD'
          ? compliance.dailyDrawdownRemaining
          : undefined,
    });
  }, [
    proUnlocked,
    pipValueOverride,
    balance,
    accountCurrency,
    riskPercent,
    entryPrice,
    stopLossPrice,
    takeProfitPrice,
    contractSize,
    pipSize,
    quoteToAccountRate,
    compliance,
  ]);

  const currencySymbol = CURRENCY_SYMBOLS[accountCurrency] ?? '$';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Trading Risk Calculator</h1>
          <p className="text-xs text-[#A1A1AA]">
            Precision lot-size &amp; R:R engine calibrated to your broker contract specs and daily drawdown buffer.
          </p>
        </div>
        {!proUnlocked && (
          <Button size="sm" variant="outline" asChild>
            <Link href="/dashboard/billing">
              <Lock className="h-3.5 w-3.5" /> Unlock Custom Broker Specs &amp; DD Guard (Pro)
            </Link>
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Inputs */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-[#10B981]" /> Position Parameters
            </CardTitle>
            <CardDescription>
              Link an active prop account to auto-sync balance and real-time drawdown checks.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Account Source</Label>
                <Select value={selectedAccountId} onValueChange={handleAccountChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.is_demo ? '[DEMO] ' : ''}
                        {a.name} ({formatCurrency(Number(a.current_balance))})
                      </SelectItem>
                    ))}
                    <SelectItem value="custom">Custom Balance Input</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Account Currency</Label>
                <Select
                  value={accountCurrency}
                  onValueChange={(v) => handleCurrencyChange(v as CurrencyCode)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="USD">USD ($)</SelectItem>
                    <SelectItem value="INR">INR (₹)</SelectItem>
                    <SelectItem value="EUR">EUR (€)</SelectItem>
                    <SelectItem value="GBP">GBP (£)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Instrument</Label>
                <Select value={instrument} onValueChange={handleInstrumentChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRESET_INSTRUMENTS.map((item) => (
                      <SelectItem key={item.symbol} value={item.symbol}>
                        {item.symbol} — {item.category}
                      </SelectItem>
                    ))}
                    <SelectItem value="CUSTOM">Custom Instrument</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {instrument === 'CUSTOM' && (
                <div className="space-y-1.5">
                  <Label htmlFor="customSymbol">Custom Ticker</Label>
                  <Input
                    id="customSymbol"
                    value={customSymbol}
                    onChange={(e) => setCustomSymbol(e.target.value.toUpperCase())}
                    className="font-mono"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="calcBalance">Account Balance ({currencySymbol})</Label>
                <Input
                  id="calcBalance"
                  type="number"
                  step="0.01"
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="riskPct">Risk Per Trade (%)</Label>
                <Input
                  id="riskPct"
                  type="number"
                  step="0.1"
                  value={riskPercent}
                  onChange={(e) => setRiskPercent(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="entryPrice">Entry Price</Label>
                <Input
                  id="entryPrice"
                  type="number"
                  step="any"
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="stopLossPrice">Stop-Loss Price</Label>
                <Input
                  id="stopLossPrice"
                  type="number"
                  step="any"
                  value={stopLossPrice}
                  onChange={(e) => setStopLossPrice(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="takeProfitPrice">Take-Profit Price</Label>
                <Input
                  id="takeProfitPrice"
                  type="number"
                  step="any"
                  value={takeProfitPrice}
                  onChange={(e) => setTakeProfitPrice(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            {/* Broker Specification Controls */}
            <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#FAFAFA]">
                  Broker Contract Specifications
                </span>
                <Badge variant={proUnlocked ? 'emerald' : 'muted'}>
                  {proUnlocked ? 'Pro Unlocked' : 'Standard Presets'}
                </Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <Label className="text-[11px]">Contract Size</Label>
                  <Input
                    type="number"
                    step="any"
                    value={contractSize}
                    onChange={(e) => setContractSize(e.target.value)}
                    disabled={!proUnlocked && instrument !== 'CUSTOM'}
                    className="font-mono h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Pip / Tick Size</Label>
                  <Input
                    type="number"
                    step="any"
                    value={pipSize}
                    onChange={(e) => setPipSize(e.target.value)}
                    disabled={!proUnlocked && instrument !== 'CUSTOM'}
                    className="font-mono h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Quote→Acct Rate</Label>
                  <Input
                    type="number"
                    step="any"
                    value={quoteToAccountRate}
                    onChange={(e) => setQuoteToAccountRate(e.target.value)}
                    disabled={!proUnlocked}
                    className="font-mono h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Pip Val Override</Label>
                  <Input
                    type="number"
                    step="any"
                    placeholder="Auto"
                    value={pipValueOverride}
                    onChange={(e) => setPipValueOverride(e.target.value)}
                    disabled={!proUnlocked}
                    className="font-mono h-8 text-xs"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Results Panel */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Calculated Sizing Output</CardTitle>
              {result.isValid && (
                <Badge
                  variant={result.direction === 'BUY' ? 'emerald' : 'danger'}
                  className="font-mono"
                >
                  {result.direction} {instrument === 'CUSTOM' ? customSymbol : instrument}
                </Badge>
              )}
            </div>
            <CardDescription>Rounded to 0.01 standard lot increments</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {!result.isValid ? (
              <Alert variant="danger">{result.validationError}</Alert>
            ) : (
              <>
                {result.exceedsDailyDrawdown && (
                  <Alert variant="danger" className="flex items-start gap-2.5">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                    <span>
                      <strong>Drawdown Breach Warning:</strong> Potential loss (
                      {formatCurrency(result.potentialLoss, accountCurrency)}) exceeds your
                      active account&apos;s remaining daily drawdown buffer (
                      {formatCurrency(compliance?.dailyDrawdownRemaining ?? 0)}).
                    </span>
                  </Alert>
                )}

                {!result.exceedsDailyDrawdown && activeAccount && proUnlocked && (
                  <Alert variant="emerald" className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Safe inside daily drawdown ({result.dailyDrawdownUsagePct.toFixed(1)}% of
                      remaining daily buffer).
                    </span>
                  </Alert>
                )}

                <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 p-4 text-center">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                    Recommended Standard Lots
                  </span>
                  <div className="mt-1 font-mono text-4xl font-bold tabular-nums text-[#10B981]">
                    {result.standardLots.toFixed(2)}
                  </div>
                  <div className="mt-2 flex items-center justify-center gap-4 font-mono text-xs text-[#D4D4D8] tabular-nums">
                    <span>Mini: {result.miniLots.toFixed(1)}</span>
                    <span>•</span>
                    <span>Micro: {result.microLots.toFixed(0)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
                  <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                    <span className="text-[11px] font-sans text-[#A1A1AA]">Potential Loss</span>
                    <p className="mt-1 text-base font-semibold text-[#EF4444]">
                      -{formatCurrency(result.potentialLoss, accountCurrency)}
                    </p>
                    <span className="text-[11px] text-[#A1A1AA]">
                      {result.stopDistancePips} pips/ticks
                    </span>
                  </div>

                  <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                    <span className="text-[11px] font-sans text-[#A1A1AA]">Potential Profit</span>
                    <p className="mt-1 text-base font-semibold text-[#10B981]">
                      +{formatCurrency(result.potentialProfit, accountCurrency)}
                    </p>
                    <span className="text-[11px] text-[#A1A1AA]">
                      {result.rewardDistancePips} pips/ticks
                    </span>
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-[#1F1F23] bg-[#09090B] p-3 text-xs font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="font-sans text-[#A1A1AA]">Risk-to-Reward Ratio</span>
                    <span
                      className={cn(
                        'font-semibold',
                        result.riskRewardRatio >= 1.5 ? 'text-[#10B981]' : 'text-amber-400'
                      )}
                    >
                      1 : {result.riskRewardRatio.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-[#A1A1AA]">Target Risk Amount</span>
                    <span>{formatCurrency(result.riskAmount, accountCurrency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-[#A1A1AA]">Pip Value / 1.00 Lot</span>
                    <span>{formatCurrency(result.pipValuePerStandardLot, accountCurrency)}</span>
                  </div>
                </div>

                {!proUnlocked && activeAccount && (
                  <div className="flex items-center gap-2 text-[11px] text-[#A1A1AA]">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span>Upgrade to Pro (₹399/mo) for automatic daily drawdown guard alerts.</span>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
