import type { DrawdownType, TrailingMode } from './types';

export type ChallengeStageOption = 'Phase 1' | 'Phase 2' | 'Instant Funded' | 'Custom';

export interface FirmRuleConfigInput {
  name: string;
  profit_targets?: string;
  daily_drawdown?: number;
  max_drawdown?: number;
  drawdown_type?: DrawdownType;
  consistency_requirements?: string;
  payout_schedule?: string;
}

export interface DerivedStageRules {
  profitTargetPct: number;
  dailyDrawdownPct: number;
  maxDrawdownPct: number;
  drawdownType: DrawdownType;
  trailingMode: TrailingMode;
  consistencyPct: number;
  minTradingDays: number;
  profitSplitPct: number;
  payoutConditions: string;
}

export interface RulePreviewResult {
  profitTargetUsd: number;
  dailyLossLimitUsd: number;
  maxDrawdownLimitUsd: number;
  netPnlUsd: number;
  profitTargetRemainingUsd: number;
  dailyDrawdownRemainingUsd: number;
  maxDrawdownRemainingUsd: number;
  profitTargetProgressPct: number;
}

const FIRM_STAGE_PRESETS: Record<
  string,
  Partial<Record<ChallengeStageOption, Partial<DerivedStageRules>>>
> = {
  FTMO: {
    'Phase 1': { profitTargetPct: 10, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'static', minTradingDays: 4, consistencyPct: 100, profitSplitPct: 80 },
    'Phase 2': { profitTargetPct: 5, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'static', minTradingDays: 4, consistencyPct: 100, profitSplitPct: 80 },
    'Instant Funded': { profitTargetPct: 0, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'static', minTradingDays: 4, consistencyPct: 100, profitSplitPct: 80 },
  },
  FundingPips: {
    'Phase 1': { profitTargetPct: 8, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'static', minTradingDays: 3, consistencyPct: 100, profitSplitPct: 80 },
    'Phase 2': { profitTargetPct: 5, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'static', minTradingDays: 3, consistencyPct: 100, profitSplitPct: 80 },
    'Instant Funded': { profitTargetPct: 0, dailyDrawdownPct: 3, maxDrawdownPct: 5, drawdownType: 'trailing', trailingMode: 'eod', minTradingDays: 3, consistencyPct: 30, profitSplitPct: 80 },
  },
  The5ers: {
    'Phase 1': { profitTargetPct: 8, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'static', minTradingDays: 3, consistencyPct: 100, profitSplitPct: 80 },
    'Phase 2': { profitTargetPct: 5, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'static', minTradingDays: 3, consistencyPct: 100, profitSplitPct: 80 },
    'Instant Funded': { profitTargetPct: 6, dailyDrawdownPct: 3, maxDrawdownPct: 6, drawdownType: 'static', minTradingDays: 3, consistencyPct: 100, profitSplitPct: 80 },
  },
  FundedNext: {
    'Phase 1': { profitTargetPct: 8, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'static', minTradingDays: 5, consistencyPct: 100, profitSplitPct: 80 },
    'Phase 2': { profitTargetPct: 5, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'static', minTradingDays: 5, consistencyPct: 100, profitSplitPct: 80 },
    'Instant Funded': { profitTargetPct: 0, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'static', minTradingDays: 5, consistencyPct: 40, profitSplitPct: 80 },
  },
  'Alpha Capital': {
    'Phase 1': { profitTargetPct: 8, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'trailing', trailingMode: 'eod', minTradingDays: 3, consistencyPct: 40, profitSplitPct: 80 },
    'Phase 2': { profitTargetPct: 5, dailyDrawdownPct: 5, maxDrawdownPct: 10, drawdownType: 'trailing', trailingMode: 'eod', minTradingDays: 3, consistencyPct: 40, profitSplitPct: 80 },
    'Instant Funded': { profitTargetPct: 0, dailyDrawdownPct: 4, maxDrawdownPct: 6, drawdownType: 'trailing', trailingMode: 'eod', minTradingDays: 5, consistencyPct: 40, profitSplitPct: 80 },
  },
};

export function deriveStageRules(
  firmName: string,
  stage: ChallengeStageOption,
  firmConfig?: FirmRuleConfigInput | null
): DerivedStageRules {
  const normalizedName = firmName.trim();
  const preset = FIRM_STAGE_PRESETS[normalizedName]?.[stage];

  const defaultProfitByStage =
    stage === 'Phase 1' ? 8 : stage === 'Phase 2' ? 5 : 0;

  let profitTargetPct = preset?.profitTargetPct ?? defaultProfitByStage;
  if (!preset && firmConfig?.profit_targets) {
    const stageRegex =
      stage === 'Phase 1'
        ? /Phase\s*1[^0-9]*([0-9]+(?:\.[0-9]+)?)%/i
        : stage === 'Phase 2'
          ? /Phase\s*2[^0-9]*([0-9]+(?:\.[0-9]+)?)%/i
          : null;
    const match = stageRegex?.exec(firmConfig.profit_targets);
    if (match?.[1]) {
      profitTargetPct = Number(match[1]);
    }
  }

  let consistencyPct = preset?.consistencyPct ?? 30;
  if (!preset && firmConfig?.consistency_requirements) {
    const capMatch = /([0-9]{2,3})%\s*(?:rule|cap|best-day|consistency)/i.exec(
      firmConfig.consistency_requirements
    );
    if (capMatch?.[1]) {
      consistencyPct = Number(capMatch[1]);
    } else if (/no\s+(?:strict|formal)?\s*consistency/i.test(firmConfig.consistency_requirements)) {
      consistencyPct = 100;
    }
  }

  let minTradingDays = preset?.minTradingDays ?? 4;
  if (!preset && firmConfig?.consistency_requirements) {
    const daysMatch = /([0-9]+)\s*(?:minimum|min|profitable)?\s*(?:trading\s*)?days/i.exec(
      firmConfig.consistency_requirements
    );
    if (daysMatch?.[1]) {
      minTradingDays = Number(daysMatch[1]);
    }
  }

  const dailyDrawdownPct =
    preset?.dailyDrawdownPct ?? (firmConfig?.daily_drawdown ? Number(firmConfig.daily_drawdown) : 5);
  const maxDrawdownPct =
    preset?.maxDrawdownPct ?? (firmConfig?.max_drawdown ? Number(firmConfig.max_drawdown) : 10);
  const drawdownType =
    preset?.drawdownType ?? firmConfig?.drawdown_type ?? 'static';
  const trailingMode: TrailingMode = preset?.trailingMode ?? 'eod';
  const profitSplitPct = preset?.profitSplitPct ?? 80;

  const payoutConditions = firmConfig
    ? `${stage}: ${firmConfig.consistency_requirements ?? ''} | ${firmConfig.payout_schedule ?? ''}`.trim()
    : `${stage}: Reach ${profitTargetPct}% profit target, stay within ${dailyDrawdownPct}% daily / ${maxDrawdownPct}% max (${drawdownType}) drawdown, complete ${minTradingDays} min trading days.`;

  return {
    profitTargetPct,
    dailyDrawdownPct,
    maxDrawdownPct,
    drawdownType,
    trailingMode,
    consistencyPct,
    minTradingDays,
    profitSplitPct,
    payoutConditions,
  };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computeRulePreview(params: {
  accountSize: number;
  currentBalance: number;
  currentEquity: number;
  profitTargetPct: number;
  dailyDrawdownPct: number;
  maxDrawdownPct: number;
}): RulePreviewResult {
  const size = Math.max(0, params.accountSize);
  const bal = Math.max(0, params.currentBalance);
  const eq = Math.max(0, params.currentEquity);
  const effective = Math.min(bal, eq);

  const profitTargetUsd = round2(size * (params.profitTargetPct / 100));
  const dailyLossLimitUsd = round2(bal * (params.dailyDrawdownPct / 100));
  const maxDrawdownLimitUsd = round2(size * (params.maxDrawdownPct / 100));

  const netPnlUsd = round2(bal - size);
  const profitTargetRemainingUsd = round2(Math.max(0, profitTargetUsd - netPnlUsd));
  const dailyFloor = bal - dailyLossLimitUsd;
  const maxFloor = size - maxDrawdownLimitUsd;

  const dailyDrawdownRemainingUsd = round2(Math.max(0, effective - dailyFloor));
  const maxDrawdownRemainingUsd = round2(Math.max(0, effective - maxFloor));

  const profitTargetProgressPct =
    profitTargetUsd > 0
      ? round2(Math.max(0, Math.min(100, (netPnlUsd / profitTargetUsd) * 100)))
      : netPnlUsd > 0
        ? 100
        : 0;

  return {
    profitTargetUsd,
    dailyLossLimitUsd,
    maxDrawdownLimitUsd,
    netPnlUsd,
    profitTargetRemainingUsd,
    dailyDrawdownRemainingUsd,
    maxDrawdownRemainingUsd,
    profitTargetProgressPct,
  };
}
