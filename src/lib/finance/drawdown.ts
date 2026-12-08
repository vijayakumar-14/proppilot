import type {
  AccountComplianceResult,
  JournalTradePoint,
  TradingAccountInput,
} from './types';

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function calculateAccountCompliance(
  account: TradingAccountInput,
  entries: JournalTradePoint[] = []
): AccountComplianceResult {
  const {
    initialBalance,
    currentBalance,
    currentEquity,
    dailyStartBalance,
    highWaterMark,
    profitTargetPct,
    dailyDrawdownPct,
    maxDrawdownPct,
    drawdownType,
    trailingMode,
    consistencyPct,
    minTradingDays,
  } = account;

  const effectiveValue = Math.min(currentBalance, currentEquity);
  const netPnl = roundTo(currentBalance - initialBalance, 2);
  const netPnlPct = initialBalance > 0 ? roundTo((netPnl / initialBalance) * 100, 2) : 0;

  // Profit target progress
  const profitTargetAmount = roundTo(initialBalance * (profitTargetPct / 100), 2);
  const profitTargetProgressPct =
    profitTargetAmount > 0
      ? roundTo(Math.max(0, Math.min(100, (netPnl / profitTargetAmount) * 100)), 2)
      : netPnl > 0
        ? 100
        : 0;
  const remainingToTarget = roundTo(Math.max(0, profitTargetAmount - netPnl), 2);

  // Daily Drawdown (based on daily start balance)
  const dailyDrawdownLimitAmount = roundTo(dailyStartBalance * (dailyDrawdownPct / 100), 2);
  const dailyDrawdownFloor = roundTo(dailyStartBalance - dailyDrawdownLimitAmount, 2);
  const dailyDrawdownUsed = roundTo(Math.max(0, dailyStartBalance - effectiveValue), 2);
  const dailyDrawdownRemaining = roundTo(Math.max(0, effectiveValue - dailyDrawdownFloor), 2);
  const dailyDrawdownRemainingPct =
    dailyDrawdownLimitAmount > 0
      ? roundTo(
          Math.max(0, Math.min(100, (dailyDrawdownRemaining / dailyDrawdownLimitAmount) * 100)),
          2
        )
      : 0;
  const isDailyBreached = effectiveValue <= dailyDrawdownFloor;

  // Max Drawdown (Static vs Trailing EOD / Intraday)
  const maxDrawdownLimitAmount = roundTo(initialBalance * (maxDrawdownPct / 100), 2);
  let maxDrawdownReference = initialBalance;

  if (drawdownType === 'trailing') {
    if (trailingMode === 'intraday') {
      maxDrawdownReference = Math.max(initialBalance, highWaterMark, currentBalance, currentEquity);
    } else {
      // EOD trailing tracks closed balance peak
      maxDrawdownReference = Math.max(initialBalance, highWaterMark, currentBalance);
    }
  }

  const maxDrawdownFloor = roundTo(maxDrawdownReference - maxDrawdownLimitAmount, 2);
  const maxDrawdownUsed = roundTo(Math.max(0, maxDrawdownReference - effectiveValue), 2);
  const maxDrawdownRemaining = roundTo(Math.max(0, effectiveValue - maxDrawdownFloor), 2);
  const maxDrawdownRemainingPct =
    maxDrawdownLimitAmount > 0
      ? roundTo(
          Math.max(0, Math.min(100, (maxDrawdownRemaining / maxDrawdownLimitAmount) * 100)),
          2
        )
      : 0;
  const isMaxBreached = effectiveValue <= maxDrawdownFloor;

  // Consistency & Trading Days calculated from journal entries
  const dailyPnlMap = new Map<string, number>();
  for (const entry of entries) {
    const dateKey = entry.tradedAt.slice(0, 10);
    dailyPnlMap.set(dateKey, (dailyPnlMap.get(dateKey) ?? 0) + entry.pnl);
  }

  const tradingDaysCompleted = dailyPnlMap.size;
  let bestDayProfit = 0;
  for (const dayPnl of dailyPnlMap.values()) {
    if (dayPnl > bestDayProfit) {
      bestDayProfit = dayPnl;
    }
  }
  bestDayProfit = roundTo(bestDayProfit, 2);

  // Best-day share of net profit
  let bestDaySharePct = 0;
  if (bestDayProfit > 0) {
    if (netPnl > 0) {
      bestDaySharePct = roundTo((bestDayProfit / netPnl) * 100, 2);
    } else {
      bestDaySharePct = 100;
    }
  }

  const isConsistencyCompliant =
    tradingDaysCompleted === 0 || netPnl <= 0
      ? false
      : bestDaySharePct <= consistencyPct;

  // Consistency health score (0-100): 100 when well within cap, degrades as best-day share exceeds cap
  let consistencyScore = 100;
  if (tradingDaysCompleted === 0) {
    consistencyScore = 0;
  } else if (netPnl <= 0) {
    consistencyScore = bestDayProfit > 0 ? 25 : 40;
  } else if (bestDaySharePct > consistencyPct) {
    const excess = bestDaySharePct - consistencyPct;
    consistencyScore = roundTo(Math.max(0, 100 - excess * 1.5), 1);
  } else {
    consistencyScore = roundTo(
      Math.max(60, Math.min(100, 100 - (bestDaySharePct / consistencyPct) * 20)),
      1
    );
  }

  const profitTargetReached = profitTargetPct > 0 ? netPnl >= profitTargetAmount : netPnl > 0;
  const minDaysMet = tradingDaysCompleted >= minTradingDays;

  const unmetEligibilityReasons: string[] = [];
  if (isDailyBreached) unmetEligibilityReasons.push('Daily drawdown breached');
  if (isMaxBreached) unmetEligibilityReasons.push('Maximum drawdown breached');
  if (!profitTargetReached) {
    unmetEligibilityReasons.push(
      `Need $${remainingToTarget.toFixed(2)} more profit to reach ${profitTargetPct}% target`
    );
  }
  if (!minDaysMet) {
    unmetEligibilityReasons.push(
      `Complete ${minTradingDays - tradingDaysCompleted} more trading day(s) (${tradingDaysCompleted}/${minTradingDays})`
    );
  }
  if (netPnl > 0 && !isConsistencyCompliant) {
    unmetEligibilityReasons.push(
      `Best day (${bestDaySharePct}%) exceeds ${consistencyPct}% consistency limit`
    );
  }

  const isPayoutEligible =
    !isDailyBreached &&
    !isMaxBreached &&
    profitTargetReached &&
    minDaysMet &&
    isConsistencyCompliant &&
    netPnl > 0;

  return {
    netPnl,
    netPnlPct,
    profitTargetAmount,
    profitTargetProgressPct,
    remainingToTarget,
    dailyDrawdownLimitAmount,
    dailyDrawdownFloor,
    dailyDrawdownUsed,
    dailyDrawdownRemaining,
    dailyDrawdownRemainingPct,
    isDailyBreached,
    maxDrawdownLimitAmount,
    maxDrawdownReference,
    maxDrawdownFloor,
    maxDrawdownUsed,
    maxDrawdownRemaining,
    maxDrawdownRemainingPct,
    isMaxBreached,
    tradingDaysCompleted,
    bestDayProfit,
    bestDaySharePct,
    consistencyScore,
    isConsistencyCompliant,
    profitTargetReached,
    minDaysMet,
    isPayoutEligible,
    unmetEligibilityReasons,
  };
}
