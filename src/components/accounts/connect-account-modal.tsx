'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  CheckCircle2,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  computeRulePreview,
  deriveStageRules,
  parseTradingStatement,
  type ChallengeStageOption,
  type ParsedStatementResult,
} from '@/lib/finance';
import { canAddTradingAccount, getAccountCounts, PLAN_DEFINITIONS } from '@/lib/subscriptions';
import { formatCurrency, formatSignedCurrency, cn } from '@/lib/utils';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { useActiveAccount, type ConnectTab } from './active-account-context';

const PRESET_SIZES = [5000, 10000, 25000, 50000, 100000, 200000];
const STAGES: ChallengeStageOption[] = ['Phase 1', 'Phase 2', 'Instant Funded'];

export function ConnectAccountModal() {
  const router = useRouter();
  const { toast } = useToast();
  const {
    accounts,
    firms,
    effectivePlan,
    connectOpen,
    connectTab,
    setConnectOpen,
    setConnectTab,
    setActiveAccountId,
  } = useActiveAccount();

  const counts = useMemo(() => getAccountCounts(accounts), [accounts]);
  const canAddReal = canAddTradingAccount(effectivePlan, counts.totalCount, {
    isDemo: false,
    ...counts,
  });

  // Shared Prop Firm + Stage + Rules State
  const defaultFirm = firms[0]?.name ?? 'FTMO';
  const [selectedFirmKey, setSelectedFirmKey] = useState<string>(defaultFirm);
  const [customFirmName, setCustomFirmName] = useState('My Prop Firm');
  const [stage, setStage] = useState<ChallengeStageOption>('Phase 1');
  const [accountName, setAccountName] = useState('');
  const [accountSize, setAccountSize] = useState('100000');
  const [currentBalance, setCurrentBalance] = useState('100000');
  const [currentEquity, setCurrentEquity] = useState('100000');
  const [balanceEdited, setBalanceEdited] = useState(false);

  const [profitTargetPct, setProfitTargetPct] = useState('10');
  const [dailyDrawdownPct, setDailyDrawdownPct] = useState('5');
  const [maxDrawdownPct, setMaxDrawdownPct] = useState('10');
  const [drawdownType, setDrawdownType] = useState<'static' | 'trailing'>('static');
  const [trailingMode, setTrailingMode] = useState<'eod' | 'intraday'>('eod');
  const [consistencyPct, setConsistencyPct] = useState('100');
  const [minTradingDays, setMinTradingDays] = useState('4');
  const [profitSplitPct, setProfitSplitPct] = useState('80');
  const [payoutConditions, setPayoutConditions] = useState(
    'Phase 1: Reach 10% target, 5% daily static DD, 10% max static DD, min 4 trading days.'
  );

  // Tab 2: Statement Sync State
  const [statementFileName, setStatementFileName] = useState<string | null>(null);
  const [parsedStatement, setParsedStatement] = useState<ParsedStatementResult | null>(null);
  const [importTradesToggle, setImportTradesToggle] = useState(true);

  // Tab 3: Broker Sync State
  const [platform, setPlatform] = useState<'MT4' | 'MT5' | 'cTrader'>('MT5');
  const [brokerServer, setBrokerServer] = useState('FTMO-Server3');
  const [accountNumber, setAccountNumber] = useState('');
  const [investorPassword, setInvestorPassword] = useState('');
  const [metaapiAccountId, setMetaapiAccountId] = useState('');
  const [metaapiToken, setMetaapiToken] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const effectiveFirmName =
    selectedFirmKey === 'CUSTOM' ? customFirmName.trim() || 'Custom Firm' : selectedFirmKey;

  function applyFirmAndStage(firmKey: string, nextStage: ChallengeStageOption) {
    setSelectedFirmKey(firmKey);
    setStage(nextStage);
    const firmCfg = firms.find((f) => f.name === firmKey) ?? null;
    const derived = deriveStageRules(
      firmKey === 'CUSTOM' ? customFirmName : firmKey,
      nextStage,
      firmCfg
    );
    setProfitTargetPct(String(derived.profitTargetPct));
    setDailyDrawdownPct(String(derived.dailyDrawdownPct));
    setMaxDrawdownPct(String(derived.maxDrawdownPct));
    setDrawdownType(derived.drawdownType);
    setTrailingMode(derived.trailingMode);
    setConsistencyPct(String(derived.consistencyPct));
    setMinTradingDays(String(derived.minTradingDays));
    setProfitSplitPct(String(derived.profitSplitPct));
    setPayoutConditions(derived.payoutConditions);
  }

  function handleSelectAccountSize(sizeValue: string) {
    setAccountSize(sizeValue);
    if (!balanceEdited) {
      setCurrentBalance(sizeValue);
      setCurrentEquity(sizeValue);
    }
  }

  const rulePreview = useMemo(() => {
    const sizeNum = Number(accountSize) || 0;
    const balNum =
      connectTab === 'statement' && parsedStatement
        ? parsedStatement.currentBalance
        : Number(currentBalance) || sizeNum;
    const eqNum =
      connectTab === 'statement' && parsedStatement
        ? parsedStatement.currentEquity
        : Number(currentEquity) || balNum;

    return computeRulePreview({
      accountSize: sizeNum,
      currentBalance: balNum,
      currentEquity: eqNum,
      profitTargetPct: Number(profitTargetPct) || 0,
      dailyDrawdownPct: Number(dailyDrawdownPct) || 5,
      maxDrawdownPct: Number(maxDrawdownPct) || 10,
    });
  }, [
    accountSize,
    currentBalance,
    currentEquity,
    profitTargetPct,
    dailyDrawdownPct,
    maxDrawdownPct,
    connectTab,
    parsedStatement,
  ]);

  async function handleStatementUpload(file: File | null) {
    setFormError(null);
    if (!file) return;
    setStatementFileName(file.name);
    const text = await file.text();
    const parsed = parseTradingStatement(file.name, text);
    setParsedStatement(parsed);
    if (parsed.initialDeposit > 0) {
      setAccountSize(String(parsed.initialDeposit));
      setCurrentBalance(String(parsed.currentBalance));
      setCurrentEquity(String(parsed.currentEquity));
      setBalanceEdited(true);
    }
    if (parsed.brokerServer) setBrokerServer(parsed.brokerServer);
    if (parsed.accountNumber) setAccountNumber(parsed.accountNumber);
    if (!accountName) {
      setAccountName(
        parsed.accountNumber
          ? `${effectiveFirmName} #${parsed.accountNumber}`
          : `${effectiveFirmName} Synced`
      );
    }
  }

  async function handleSubmit(mode: ConnectTab) {
    setFormError(null);

    if (!canAddReal) {
      const msg = `Your ${PLAN_DEFINITIONS[effectivePlan].name} plan limit (${PLAN_DEFINITIONS[effectivePlan].maxAccounts} real account) is reached. Upgrade to Pro or remove an existing account.`;
      setFormError(msg);
      toast({ title: 'Account limit reached', description: msg, variant: 'error' });
      return;
    }

    if (mode === 'statement' && !parsedStatement) {
      setFormError('Upload an MT4 / MT5 / cTrader .html or .csv statement first.');
      return;
    }

    if (mode === 'broker' && (!brokerServer.trim() || !accountNumber.trim())) {
      setFormError('Enter your broker server name and account login number.');
      return;
    }

    const sizeNum = Number(accountSize);
    const balNum =
      mode === 'statement' && parsedStatement
        ? parsedStatement.currentBalance
        : Number(currentBalance) || sizeNum;
    const eqNum =
      mode === 'statement' && parsedStatement
        ? parsedStatement.currentEquity
        : Number(currentEquity) || balNum;

    if (!Number.isFinite(sizeNum) || sizeNum <= 0) {
      setFormError('Account size must be a positive dollar amount.');
      return;
    }

    const autoLabel =
      accountName.trim() ||
      (mode === 'broker'
        ? `${effectiveFirmName} ${platform} #${accountNumber.trim()}`
        : mode === 'statement' && parsedStatement?.accountNumber
          ? `${effectiveFirmName} #${parsedStatement.accountNumber}`
          : `${effectiveFirmName} $${Math.round(sizeNum / 1000)}K ${stage}`);

    const connectionType =
      mode === 'statement'
        ? 'statement_import'
        : mode === 'broker'
          ? 'broker_sync'
          : 'manual';

    setSubmitting(true);
    try {
      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: autoLabel,
          firm_name: effectiveFirmName,
          is_demo: false,
          account_size: sizeNum,
          initial_balance: sizeNum,
          current_balance: balNum,
          current_equity: eqNum,
          daily_start_balance: balNum,
          profit_target_pct: Number(profitTargetPct),
          daily_drawdown_pct: Number(dailyDrawdownPct),
          max_drawdown_pct: Number(maxDrawdownPct),
          drawdown_type: drawdownType,
          trailing_mode: trailingMode,
          consistency_pct: Number(consistencyPct),
          min_trading_days: Number(minTradingDays),
          profit_split_pct: Number(profitSplitPct),
          payout_conditions: payoutConditions,
          challenge_stage: stage,
          platform: mode === 'broker' ? platform : mode === 'statement' ? 'MT4/MT5' : 'Manual',
          broker_server: mode === 'broker' ? brokerServer.trim() : parsedStatement?.brokerServer ?? null,
          account_number:
            mode === 'broker'
              ? accountNumber.trim()
              : parsedStatement?.accountNumber ?? null,
          connection_type: connectionType,
          metaapi_account_id: mode === 'broker' && metaapiAccountId.trim() ? metaapiAccountId.trim() : undefined,
          metaapi_token: mode === 'broker' && metaapiToken.trim() ? metaapiToken.trim() : undefined,
          imported_trades:
            mode === 'statement' && importTradesToggle && parsedStatement?.trades?.length
              ? parsedStatement.trades
              : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data.error ?? 'Unable to connect trading account.';
        setFormError(msg);
        toast({ title: 'Could not connect account', description: msg, variant: 'error' });
        return;
      }

      if (data.account?.id) {
        setActiveAccountId(data.account.id);
      }

      toast({
        title: 'Trading account connected',
        description: data.importedTradesCount
          ? `${autoLabel} synced with ${data.importedTradesCount} imported trade(s).`
          : `${autoLabel} is now your active Command Center account.`,
        variant: 'success',
      });

      if (data.warning) {
        toast({
          title: 'Sync notice',
          description: data.warning,
          variant: 'info',
        });
      }

      setConnectOpen(false);
      setAccountName('');
      setInvestorPassword('');
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error connecting account';
      setFormError(msg);
      toast({ title: 'Connection failed', description: msg, variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <PlugZap className="h-4 w-4 text-[#10B981]" />
            Connect Trading Account
          </DialogTitle>
          <DialogDescription>
            Auto-calculate prop firm targets &amp; drawdown floors, import MT4/MT5/cTrader statements, or link broker credentials.
          </DialogDescription>
        </DialogHeader>

        {!canAddReal && (
          <Alert variant="amber" className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Your <strong>{PLAN_DEFINITIONS[effectivePlan].name}</strong> plan currently allows{' '}
              {PLAN_DEFINITIONS[effectivePlan].maxAccounts} real account(s) (plus 1 demo account).
            </span>
            <Button size="sm" variant="outline" asChild onClick={() => setConnectOpen(false)}>
              <Link href="/dashboard/billing">Upgrade via Direct UPI</Link>
            </Button>
          </Alert>
        )}

        {formError && <Alert variant="danger">{formError}</Alert>}

        <Tabs
          value={connectTab}
          onValueChange={(v) => {
            setFormError(null);
            setConnectTab(v as ConnectTab);
          }}
        >
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="challenge" className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5" /> Prop Challenge
            </TabsTrigger>
            <TabsTrigger value="statement" className="gap-1.5">
              <FileSpreadsheet className="h-3.5 w-3.5" /> Statement Sync
            </TabsTrigger>
            <TabsTrigger value="broker" className="gap-1.5">
              <KeyRound className="h-3.5 w-3.5" /> Broker Connect
            </TabsTrigger>
          </TabsList>

          {/* Shared Firm & Stage Selector */}
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Prop Firm</Label>
              <Select
                value={selectedFirmKey}
                onValueChange={(v) => applyFirmAndStage(v, stage)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {firms.map((f) => (
                    <SelectItem key={f.id} value={f.name}>
                      {f.name} ({f.drawdown_type})
                    </SelectItem>
                  ))}
                  <SelectItem value="CUSTOM">Custom Rules</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Challenge Stage</Label>
              <Select
                value={stage}
                onValueChange={(v) => applyFirmAndStage(selectedFirmKey, v as ChallengeStageOption)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STAGES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="connAcctName">Account Nickname</Label>
              <Input
                id="connAcctName"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder={`${effectiveFirmName} 100K ${stage}`}
              />
            </div>
          </div>

          {selectedFirmKey === 'CUSTOM' && (
            <div className="mt-3 space-y-1.5">
              <Label htmlFor="customFirmInput">Custom Firm Name</Label>
              <Input
                id="customFirmInput"
                value={customFirmName}
                onChange={(e) => setCustomFirmName(e.target.value)}
                placeholder="e.g. Topstep, Maven, Personal Broker"
              />
            </div>
          )}

          {/* TAB 1: Prop Firm Challenge Setup */}
          <TabsContent value="challenge" className="space-y-4">
            <div className="space-y-2">
              <Label>Account Size ($)</Label>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => handleSelectAccountSize(String(sz))}
                    className={cn(
                      'rounded-md border px-2.5 py-1 font-mono text-xs transition-colors cursor-pointer',
                      Number(accountSize) === sz
                        ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                        : 'border-[#1F1F23] bg-[#09090B] text-[#A1A1AA] hover:text-[#FAFAFA]'
                    )}
                  >
                    ${(sz / 1000).toFixed(0)}K
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-3 pt-1">
                <div className="space-y-1">
                  <Label className="text-[11px]">Custom Size ($)</Label>
                  <Input
                    type="number"
                    step="100"
                    value={accountSize}
                    onChange={(e) => handleSelectAccountSize(e.target.value)}
                    className="font-mono h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Current Balance ($)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={currentBalance}
                    onChange={(e) => {
                      setBalanceEdited(true);
                      setCurrentBalance(e.target.value);
                    }}
                    className="font-mono h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Current Equity ($)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={currentEquity}
                    onChange={(e) => {
                      setBalanceEdited(true);
                      setCurrentEquity(e.target.value);
                    }}
                    className="font-mono h-8 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Editable Rule Parameters */}
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-[11px]">Profit Target (%)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={profitTargetPct}
                  onChange={(e) => setProfitTargetPct(e.target.value)}
                  className="font-mono h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Daily Loss (%)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={dailyDrawdownPct}
                  onChange={(e) => setDailyDrawdownPct(e.target.value)}
                  className="font-mono h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Max Drawdown (%)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={maxDrawdownPct}
                  onChange={(e) => setMaxDrawdownPct(e.target.value)}
                  className="font-mono h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">DD Model</Label>
                <Select
                  value={drawdownType}
                  onValueChange={(v) => setDrawdownType(v as 'static' | 'trailing')}
                >
                  <SelectTrigger className="h-8 text-xs">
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
              <div className="space-y-1">
                <Label className="text-[11px]">Min Trading Days</Label>
                <Input
                  type="number"
                  value={minTradingDays}
                  onChange={(e) => setMinTradingDays(e.target.value)}
                  className="font-mono h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Consistency Cap (%)</Label>
                <Input
                  type="number"
                  value={consistencyPct}
                  onChange={(e) => setConsistencyPct(e.target.value)}
                  className="font-mono h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Profit Split (%)</Label>
                <Input
                  type="number"
                  value={profitSplitPct}
                  onChange={(e) => setProfitSplitPct(e.target.value)}
                  className="font-mono h-8 text-xs"
                />
              </div>
            </div>
          </TabsContent>

          {/* TAB 2: MT4 / MT5 / cTrader Statement Sync */}
          <TabsContent value="statement" className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#2A2A32] bg-[#09090B] px-4 py-6 text-center hover:border-[#10B981]/60 transition-colors">
              <Upload className="h-6 w-6 text-[#10B981]" />
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#FAFAFA]">
                  {statementFileName ?? 'Upload MT4 / MT5 / cTrader Account History (.html or .csv)'}
                </p>
                <p className="text-[11px] text-[#A1A1AA]">
                  Parsed 100% client-side — extracts balance, equity, deposit, and closed trades instantly.
                </p>
              </div>
              <input
                type="file"
                accept=".html,.htm,.csv,text/html,text/csv"
                onChange={(e) => handleStatementUpload(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>

            {parsedStatement && (
              <div className="space-y-3 rounded-xl border border-[#1F1F23] bg-[#09090B] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#FAFAFA]">
                    Detected Statement Telemetry
                  </span>
                  <Badge variant="emerald" className="font-mono">
                    {parsedStatement.trades.length} Closed Trades Found
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 font-mono tabular-nums text-xs">
                  <div className="rounded-lg border border-[#1F1F23] bg-[#121215] p-2.5">
                    <span className="font-sans text-[10px] text-[#A1A1AA]">Initial Deposit</span>
                    <p className="mt-0.5 font-semibold">
                      {formatCurrency(parsedStatement.initialDeposit)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#1F1F23] bg-[#121215] p-2.5">
                    <span className="font-sans text-[10px] text-[#A1A1AA]">Detected Balance</span>
                    <p className="mt-0.5 font-semibold text-[#FAFAFA]">
                      {formatCurrency(parsedStatement.currentBalance)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#1F1F23] bg-[#121215] p-2.5">
                    <span className="font-sans text-[10px] text-[#A1A1AA]">Detected Equity</span>
                    <p className="mt-0.5 font-semibold text-[#FAFAFA]">
                      {formatCurrency(parsedStatement.currentEquity)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#1F1F23] bg-[#121215] p-2.5">
                    <span className="font-sans text-[10px] text-[#A1A1AA]">Net Profit / Loss</span>
                    <p
                      className={cn(
                        'mt-0.5 font-semibold',
                        parsedStatement.netProfit >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                      )}
                    >
                      {formatSignedCurrency(parsedStatement.netProfit)}
                    </p>
                  </div>
                </div>

                {parsedStatement.warnings.length > 0 && (
                  <Alert variant="amber">{parsedStatement.warnings.join(' ')}</Alert>
                )}

                {parsedStatement.trades.length > 0 && (
                  <label className="flex items-center gap-2 text-xs text-[#D4D4D8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={importTradesToggle}
                      onChange={(e) => setImportTradesToggle(e.target.checked)}
                      className="rounded border-[#27272A] accent-[#10B981]"
                    />
                    Import {parsedStatement.trades.length} closed trade(s) into my Trading Journal
                  </label>
                )}
              </div>
            )}
          </TabsContent>

          {/* TAB 3: Live Broker Connection */}
          <TabsContent value="broker" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Execution Platform</Label>
                <Select
                  value={platform}
                  onValueChange={(v) => setPlatform(v as 'MT4' | 'MT5' | 'cTrader')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MT5">MetaTrader 5 (MT5)</SelectItem>
                    <SelectItem value="MT4">MetaTrader 4 (MT4)</SelectItem>
                    <SelectItem value="cTrader">cTrader</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bServer">Broker Server Name</Label>
                <Input
                  id="bServer"
                  value={brokerServer}
                  onChange={(e) => setBrokerServer(e.target.value)}
                  placeholder="e.g. FTMO-Server3, FundingPips-Live"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bLogin">Account Login Number</Label>
                <Input
                  id="bLogin"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="e.g. 52014988"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bInvPass">Read-Only Investor Password</Label>
                <Input
                  id="bInvPass"
                  type="password"
                  value={investorPassword}
                  onChange={(e) => setInvestorPassword(e.target.value)}
                  placeholder="Read-only investor password"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-[11px]">Account Size ($)</Label>
                <Input
                  type="number"
                  value={accountSize}
                  onChange={(e) => handleSelectAccountSize(e.target.value)}
                  className="font-mono h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px]">Current Balance ($)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={currentBalance}
                  onChange={(e) => {
                    setBalanceEdited(true);
                    setCurrentBalance(e.target.value);
                  }}
                  className="font-mono h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px]">Current Equity ($)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={currentEquity}
                  onChange={(e) => {
                    setBalanceEdited(true);
                    setCurrentEquity(e.target.value);
                  }}
                  className="font-mono h-8 text-xs"
                />
              </div>
            </div>

            <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#FAFAFA]">
                  Optional MetaApi Live Sync
                </span>
                <Badge variant="muted">Zero-Cost Manual Sync Available</Badge>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Input
                  placeholder="MetaApi Account ID (optional)"
                  value={metaapiAccountId}
                  onChange={(e) => setMetaapiAccountId(e.target.value)}
                  className="font-mono h-8 text-xs"
                />
                <Input
                  type="password"
                  placeholder="MetaApi Auth Token (optional)"
                  value={metaapiToken}
                  onChange={(e) => setMetaapiToken(e.target.value)}
                  className="font-mono h-8 text-xs"
                />
              </div>
              <p className="text-[11px] text-[#A1A1AA]">
                Leave MetaApi blank to save your read-only connection metadata at zero cost and sync via one-click balance update or statement re-import.
              </p>
            </div>
          </TabsContent>

          {/* LIVE RULE PREVIEW CARD (Always visible across all 3 modes) */}
          <div className="mt-4 rounded-xl border border-[#10B981]/30 bg-[#09090B] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#10B981]" />
                <span className="text-xs font-semibold text-[#FAFAFA]">
                  Live Target &amp; Drawdown Rule Preview ({effectiveFirmName} • {stage})
                </span>
              </div>
              <Badge
                variant={drawdownType === 'static' ? 'emerald' : 'amber'}
                className="uppercase font-mono"
              >
                {drawdownType} DD
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 font-mono tabular-nums text-xs">
              <div className="rounded-lg border border-[#1F1F23] bg-[#121215] p-2.5">
                <span className="font-sans text-[10px] text-[#A1A1AA]">Profit Target</span>
                <p className="mt-0.5 font-semibold text-[#10B981]">
                  {formatCurrency(rulePreview.profitTargetUsd)} ({profitTargetPct}%)
                </p>
                <span className="text-[10px] text-[#A1A1AA]">
                  Left: {formatCurrency(rulePreview.profitTargetRemainingUsd)}
                </span>
              </div>

              <div className="rounded-lg border border-[#1F1F23] bg-[#121215] p-2.5">
                <span className="font-sans text-[10px] text-[#A1A1AA]">Daily Loss Limit</span>
                <p className="mt-0.5 font-semibold text-[#EF4444]">
                  {formatCurrency(rulePreview.dailyLossLimitUsd)} ({dailyDrawdownPct}%)
                </p>
                <span className="text-[10px] text-[#A1A1AA]">
                  Safe: {formatCurrency(rulePreview.dailyDrawdownRemainingUsd)}
                </span>
              </div>

              <div className="rounded-lg border border-[#1F1F23] bg-[#121215] p-2.5">
                <span className="font-sans text-[10px] text-[#A1A1AA]">Max Drawdown</span>
                <p className="mt-0.5 font-semibold text-[#EF4444]">
                  {formatCurrency(rulePreview.maxDrawdownLimitUsd)} ({maxDrawdownPct}%)
                </p>
                <span className="text-[10px] text-[#A1A1AA]">
                  Safe: {formatCurrency(rulePreview.maxDrawdownRemainingUsd)}
                </span>
              </div>

              <div className="rounded-lg border border-[#1F1F23] bg-[#121215] p-2.5">
                <span className="font-sans text-[10px] text-[#A1A1AA]">Min Days / Rule</span>
                <p className="mt-0.5 font-semibold text-[#FAFAFA]">{minTradingDays} Days</p>
                <span className="text-[10px] text-[#A1A1AA]">
                  {Number(consistencyPct) >= 100
                    ? 'No % cap'
                    : `${consistencyPct}% max day`}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setConnectOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => handleSubmit(connectTab)}
              disabled={submitting || !canAddReal}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Connecting...
                </>
              ) : connectTab === 'statement' ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Connect Account &amp; Sync Statement
                </>
              ) : connectTab === 'broker' ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Connect Broker Account
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Save &amp; Activate Account
                </>
              )}
            </Button>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
