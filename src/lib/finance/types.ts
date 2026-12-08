export type CurrencyCode = 'USD' | 'INR' | 'EUR' | 'GBP';
export type DrawdownType = 'static' | 'trailing';
export type TrailingMode = 'eod' | 'intraday';
export type TradeDirection = 'BUY' | 'SELL';
export type EmotionalState = 'Calm' | 'Confident' | 'FOMO' | 'Revenge' | 'Hesitant';

export interface InstrumentSpec {
  symbol: string;
  name: string;
  category: 'Forex' | 'Metals' | 'Indices' | 'Crypto' | 'Custom';
  contractSize: number;
  pipSize: number;
  defaultQuoteToUsdRate: number;
  priceDecimals: number;
  isJpyQuoted?: boolean;
}

export interface RiskCalculationInput {
  accountBalance: number;
  accountCurrency: CurrencyCode;
  riskPercent: number;
  entryPrice: number;
  stopLossPrice: number;
  takeProfitPrice?: number;
  contractSize: number;
  pipSize: number;
  /** Value of 1 pip for 1.00 standard lot in account currency. If omitted, derived from contractSize * pipSize * quoteToAccountRate */
  pipValuePerStandardLotOverride?: number;
  /** Conversion rate from instrument quote currency to account currency (default 1) */
  quoteToAccountRate?: number;
  /** Remaining daily drawdown in account currency (optional, triggers warning if exceeded) */
  remainingDailyDrawdown?: number;
}

export interface RiskCalculationResult {
  isValid: boolean;
  validationError?: string;
  direction: TradeDirection;
  riskAmount: number;
  stopDistancePrice: number;
  stopDistancePips: number;
  rewardDistancePrice: number;
  rewardDistancePips: number;
  pipValuePerStandardLot: number;
  rawLots: number;
  standardLots: number;
  miniLots: number;
  microLots: number;
  potentialLoss: number;
  potentialProfit: number;
  riskRewardRatio: number;
  exceedsDailyDrawdown: boolean;
  dailyDrawdownUsagePct: number;
}

export interface TradingAccountInput {
  initialBalance: number;
  currentBalance: number;
  currentEquity: number;
  dailyStartBalance: number;
  highWaterMark: number;
  profitTargetPct: number;
  dailyDrawdownPct: number;
  maxDrawdownPct: number;
  drawdownType: DrawdownType;
  trailingMode: TrailingMode;
  consistencyPct: number;
  minTradingDays: number;
}

export interface JournalTradePoint {
  pnl: number;
  rrRatio: number | null;
  tradedAt: string;
  emotionalState: EmotionalState;
}

export interface AccountComplianceResult {
  netPnl: number;
  netPnlPct: number;
  profitTargetAmount: number;
  profitTargetProgressPct: number;
  remainingToTarget: number;
  dailyDrawdownLimitAmount: number;
  dailyDrawdownFloor: number;
  dailyDrawdownUsed: number;
  dailyDrawdownRemaining: number;
  dailyDrawdownRemainingPct: number;
  isDailyBreached: boolean;
  maxDrawdownLimitAmount: number;
  maxDrawdownReference: number;
  maxDrawdownFloor: number;
  maxDrawdownUsed: number;
  maxDrawdownRemaining: number;
  maxDrawdownRemainingPct: number;
  isMaxBreached: boolean;
  tradingDaysCompleted: number;
  bestDayProfit: number;
  bestDaySharePct: number;
  consistencyScore: number;
  isConsistencyCompliant: boolean;
  profitTargetReached: boolean;
  minDaysMet: boolean;
  isPayoutEligible: boolean;
  unmetEligibilityReasons: string[];
}

export interface DailyPnlPoint {
  date: string;
  pnl: number;
  cumulativePnl: number;
  trades: number;
}

export interface EmotionalMetric {
  state: EmotionalState;
  count: number;
  netPnl: number;
  winRatePct: number;
}

export interface JournalStatsResult {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRatePct: number;
  grossProfit: number;
  grossLoss: number;
  netPnl: number;
  profitFactor: number | null;
  averageRR: number;
  expectancy: number;
  dailySeries: DailyPnlPoint[];
  emotionalBreakdown: EmotionalMetric[];
}

export interface PayoutCalculationInput {
  totalProfit: number;
  profitSplitPct: number;
  usdToInrRate: number;
}

export interface PayoutCalculationResult {
  eligibleProfit: number;
  traderPayoutUsd: number;
  firmShareUsd: number;
  traderPayoutInr: number;
  firmShareInr: number;
}
