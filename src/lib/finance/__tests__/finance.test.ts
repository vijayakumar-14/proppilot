import { describe, expect, it } from 'vitest';
import {
  calculateAccountCompliance,
  calculateJournalStats,
  calculatePayout,
  calculatePositionSize,
  findInstrumentSpec,
  getDefaultQuoteToAccountRate,
} from '../index';

describe('calculatePositionSize', () => {
  it('calculates exact EURUSD lot size for 1% risk on $100,000 account with 20 pip SL', () => {
    const result = calculatePositionSize({
      accountBalance: 100000,
      accountCurrency: 'USD',
      riskPercent: 1,
      entryPrice: 1.1000,
      stopLossPrice: 1.0980,
      takeProfitPrice: 1.1060,
      contractSize: 100000,
      pipSize: 0.0001,
      quoteToAccountRate: 1,
      remainingDailyDrawdown: 5000,
    });

    expect(result.isValid).toBe(true);
    expect(result.direction).toBe('BUY');
    expect(result.riskAmount).toBe(1000);
    expect(result.stopDistancePips).toBe(20);
    expect(result.pipValuePerStandardLot).toBe(10);
    expect(result.standardLots).toBe(5);
    expect(result.miniLots).toBe(50);
    expect(result.microLots).toBe(500);
    expect(result.potentialLoss).toBe(1000);
    expect(result.potentialProfit).toBe(3000);
    expect(result.riskRewardRatio).toBe(3);
    expect(result.exceedsDailyDrawdown).toBe(false);
  });

  it('calculates exact XAUUSD SELL lot size and flags daily drawdown breach risk', () => {
    const gold = findInstrumentSpec('XAUUSD')!;
    const result = calculatePositionSize({
      accountBalance: 50000,
      accountCurrency: 'USD',
      riskPercent: 2,
      entryPrice: 2650.0,
      stopLossPrice: 2660.0,
      takeProfitPrice: 2625.0,
      contractSize: gold.contractSize,
      pipSize: gold.pipSize,
      quoteToAccountRate: getDefaultQuoteToAccountRate(gold, 'USD'),
      remainingDailyDrawdown: 750,
    });

    expect(result.isValid).toBe(true);
    expect(result.direction).toBe('SELL');
    expect(result.riskAmount).toBe(1000);
    expect(result.stopDistancePips).toBe(1000);
    expect(result.pipValuePerStandardLot).toBe(1);
    expect(result.standardLots).toBe(1);
    expect(result.potentialLoss).toBe(1000);
    expect(result.potentialProfit).toBe(2500);
    expect(result.riskRewardRatio).toBe(2.5);
    expect(result.exceedsDailyDrawdown).toBe(true);
  });

  it('supports JPY-quoted pairs and INR account currency conversion', () => {
    const usdjpy = findInstrumentSpec('USDJPY')!;
    const rate = getDefaultQuoteToAccountRate(usdjpy, 'INR', 150);
    const result = calculatePositionSize({
      accountBalance: 1000000,
      accountCurrency: 'INR',
      riskPercent: 1,
      entryPrice: 150.0,
      stopLossPrice: 149.5,
      contractSize: usdjpy.contractSize,
      pipSize: usdjpy.pipSize,
      quoteToAccountRate: rate,
    });

    expect(result.isValid).toBe(true);
    expect(result.riskAmount).toBe(10000);
    expect(result.stopDistancePips).toBe(50);
    // 100000 * 0.01 * (84.5 / 150) = 563.3333 INR per pip per lot
    expect(result.pipValuePerStandardLot).toBeCloseTo(563.3333, 2);
    expect(result.standardLots).toBeCloseTo(0.36, 2);
  });

  it('supports index contract size = 1 (NAS100) and custom pip value override', () => {
    const result = calculatePositionSize({
      accountBalance: 25000,
      accountCurrency: 'USD',
      riskPercent: 1,
      entryPrice: 20500,
      stopLossPrice: 20450,
      takeProfitPrice: 20650,
      contractSize: 1,
      pipSize: 1,
      pipValuePerStandardLotOverride: 10,
    });

    expect(result.isValid).toBe(true);
    expect(result.riskAmount).toBe(250);
    expect(result.stopDistancePips).toBe(50);
    expect(result.standardLots).toBe(0.5);
    expect(result.potentialProfit).toBe(750);
  });

  it('rejects invalid take profit side relative to entry', () => {
    const result = calculatePositionSize({
      accountBalance: 10000,
      accountCurrency: 'USD',
      riskPercent: 1,
      entryPrice: 1.1,
      stopLossPrice: 1.095,
      takeProfitPrice: 1.099,
      contractSize: 100000,
      pipSize: 0.0001,
    });

    expect(result.isValid).toBe(false);
    expect(result.validationError).toContain('above entry price');
  });
});

describe('calculateAccountCompliance', () => {
  it('computes static drawdown, consistency, and payout eligibility accurately', () => {
    const compliance = calculateAccountCompliance(
      {
        initialBalance: 100000,
        currentBalance: 109000,
        currentEquity: 109000,
        dailyStartBalance: 108500,
        highWaterMark: 109000,
        profitTargetPct: 8,
        dailyDrawdownPct: 5,
        maxDrawdownPct: 10,
        drawdownType: 'static',
        trailingMode: 'eod',
        consistencyPct: 30,
        minTradingDays: 5,
      },
      [
        { pnl: 2000, rrRatio: 2, tradedAt: '2026-12-01T10:00:00Z', emotionalState: 'Calm' },
        { pnl: 2200, rrRatio: 2.2, tradedAt: '2026-12-02T10:00:00Z', emotionalState: 'Confident' },
        { pnl: 1800, rrRatio: 1.8, tradedAt: '2026-12-03T10:00:00Z', emotionalState: 'Calm' },
        { pnl: 1500, rrRatio: 1.5, tradedAt: '2026-12-04T10:00:00Z', emotionalState: 'Calm' },
        { pnl: 1500, rrRatio: 1.5, tradedAt: '2026-12-05T10:00:00Z', emotionalState: 'Calm' },
      ]
    );

    expect(compliance.netPnl).toBe(9000);
    expect(compliance.profitTargetReached).toBe(true);
    expect(compliance.tradingDaysCompleted).toBe(5);
    expect(compliance.minDaysMet).toBe(true);
    expect(compliance.bestDayProfit).toBe(2200);
    expect(compliance.bestDaySharePct).toBeCloseTo(24.44, 2);
    expect(compliance.isConsistencyCompliant).toBe(true);
    expect(compliance.maxDrawdownFloor).toBe(90000);
    expect(compliance.maxDrawdownRemaining).toBe(19000);
    expect(compliance.isDailyBreached).toBe(false);
    expect(compliance.isMaxBreached).toBe(false);
    expect(compliance.isPayoutEligible).toBe(true);
  });

  it('tracks trailing intraday drawdown from peak equity and blocks payout on consistency violation', () => {
    const compliance = calculateAccountCompliance(
      {
        initialBalance: 100000,
        currentBalance: 104000,
        currentEquity: 103000,
        dailyStartBalance: 104000,
        highWaterMark: 108000,
        profitTargetPct: 8,
        dailyDrawdownPct: 5,
        maxDrawdownPct: 6,
        drawdownType: 'trailing',
        trailingMode: 'intraday',
        consistencyPct: 30,
        minTradingDays: 3,
      },
      [
        { pnl: 3500, rrRatio: 3, tradedAt: '2026-12-01T10:00:00Z', emotionalState: 'FOMO' },
        { pnl: 500, rrRatio: 1, tradedAt: '2026-12-02T10:00:00Z', emotionalState: 'Calm' },
      ]
    );

    // 6% of 100k = 6000 allowance, trailing from 108000 HWM -> floor = 102000
    expect(compliance.maxDrawdownReference).toBe(108000);
    expect(compliance.maxDrawdownFloor).toBe(102000);
    // Current equity 103000 -> remaining = 1000
    expect(compliance.maxDrawdownRemaining).toBe(1000);
    expect(compliance.isMaxBreached).toBe(false);
    expect(compliance.bestDaySharePct).toBe(87.5);
    expect(compliance.isConsistencyCompliant).toBe(false);
    expect(compliance.isPayoutEligible).toBe(false);
    expect(compliance.unmetEligibilityReasons.length).toBeGreaterThanOrEqual(2);
  });

  it('flags daily and max drawdown breaches when equity drops below floor', () => {
    const compliance = calculateAccountCompliance({
      initialBalance: 50000,
      currentBalance: 47200,
      currentEquity: 47000,
      dailyStartBalance: 49500,
      highWaterMark: 50000,
      profitTargetPct: 10,
      dailyDrawdownPct: 5,
      maxDrawdownPct: 6,
      drawdownType: 'static',
      trailingMode: 'eod',
      consistencyPct: 30,
      minTradingDays: 5,
    });

    // Daily floor = 49500 - 2475 = 47025; currentEquity = 47000 -> breached
    // Max floor = 50000 - 3000 = 47000; currentEquity = 47000 -> breached
    expect(compliance.isDailyBreached).toBe(true);
    expect(compliance.isMaxBreached).toBe(true);
    expect(compliance.dailyDrawdownRemaining).toBe(0);
    expect(compliance.maxDrawdownRemaining).toBe(0);
  });
});

describe('calculateJournalStats & calculatePayout', () => {
  it('aggregates win rate, profit factor, average RR, and cumulative daily equity', () => {
    const stats = calculateJournalStats([
      { pnl: 500, rrRatio: 2.5, tradedAt: '2026-12-01T09:00:00Z', emotionalState: 'Calm' },
      { pnl: -250, rrRatio: -1, tradedAt: '2026-12-01T14:00:00Z', emotionalState: 'FOMO' },
      { pnl: 750, rrRatio: 3, tradedAt: '2026-12-02T11:00:00Z', emotionalState: 'Confident' },
    ]);

    expect(stats.totalTrades).toBe(3);
    expect(stats.winningTrades).toBe(2);
    expect(stats.losingTrades).toBe(1);
    expect(stats.winRatePct).toBeCloseTo(66.67, 2);
    expect(stats.grossProfit).toBe(1250);
    expect(stats.grossLoss).toBe(250);
    expect(stats.netPnl).toBe(1000);
    expect(stats.profitFactor).toBe(5);
    expect(stats.averageRR).toBe(1.5);
    expect(stats.dailySeries).toEqual([
      { date: '2026-12-01', pnl: 250, cumulativePnl: 250, trades: 2 },
      { date: '2026-12-02', pnl: 750, cumulativePnl: 1000, trades: 1 },
    ]);
  });

  it('computes trader split, prop firm share, and INR payout conversion', () => {
    const payout = calculatePayout({
      totalProfit: 10000,
      profitSplitPct: 80,
      usdToInrRate: 84.5,
    });

    expect(payout.traderPayoutUsd).toBe(8000);
    expect(payout.firmShareUsd).toBe(2000);
    expect(payout.traderPayoutInr).toBe(676000);
    expect(payout.firmShareInr).toBe(169000);
  });
});
