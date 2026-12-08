import type {
  DailyPnlPoint,
  EmotionalMetric,
  EmotionalState,
  JournalStatsResult,
  JournalTradePoint,
} from './types';

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

const EMOTIONAL_STATES: EmotionalState[] = [
  'Calm',
  'Confident',
  'FOMO',
  'Revenge',
  'Hesitant',
];

export function calculateJournalStats(entries: JournalTradePoint[]): JournalStatsResult {
  const totalTrades = entries.length;
  if (totalTrades === 0) {
    return {
      totalTrades: 0,
      winningTrades: 0,
      losingTrades: 0,
      breakevenTrades: 0,
      winRatePct: 0,
      grossProfit: 0,
      grossLoss: 0,
      netPnl: 0,
      profitFactor: null,
      averageRR: 0,
      expectancy: 0,
      dailySeries: [],
      emotionalBreakdown: EMOTIONAL_STATES.map((state) => ({
        state,
        count: 0,
        netPnl: 0,
        winRatePct: 0,
      })),
    };
  }

  let winningTrades = 0;
  let losingTrades = 0;
  let breakevenTrades = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let rrSum = 0;
  let rrCount = 0;

  const dailyMap = new Map<string, { pnl: number; trades: number }>();
  const emotionMap = new Map<EmotionalState, { count: number; wins: number; netPnl: number }>();

  for (const state of EMOTIONAL_STATES) {
    emotionMap.set(state, { count: 0, wins: 0, netPnl: 0 });
  }

  for (const entry of entries) {
    if (entry.pnl > 0) {
      winningTrades += 1;
      grossProfit += entry.pnl;
    } else if (entry.pnl < 0) {
      losingTrades += 1;
      grossLoss += Math.abs(entry.pnl);
    } else {
      breakevenTrades += 1;
    }

    if (entry.rrRatio !== null && Number.isFinite(entry.rrRatio)) {
      rrSum += entry.rrRatio;
      rrCount += 1;
    }

    const dateKey = entry.tradedAt.slice(0, 10);
    const prevDay = dailyMap.get(dateKey) ?? { pnl: 0, trades: 0 };
    dailyMap.set(dateKey, {
      pnl: prevDay.pnl + entry.pnl,
      trades: prevDay.trades + 1,
    });

    const emo = emotionMap.get(entry.emotionalState) ?? { count: 0, wins: 0, netPnl: 0 };
    emo.count += 1;
    if (entry.pnl > 0) emo.wins += 1;
    emo.netPnl += entry.pnl;
    emotionMap.set(entry.emotionalState, emo);
  }

  const netPnl = roundTo(grossProfit - grossLoss, 2);
  const winRatePct = roundTo((winningTrades / totalTrades) * 100, 2);
  const profitFactor =
    grossLoss > 0 ? roundTo(grossProfit / grossLoss, 2) : grossProfit > 0 ? 99.99 : null;
  const averageRR = rrCount > 0 ? roundTo(rrSum / rrCount, 2) : 0;
  const expectancy = roundTo(netPnl / totalTrades, 2);

  const sortedDates = Array.from(dailyMap.keys()).sort();
  let runningCumulative = 0;
  const dailySeries: DailyPnlPoint[] = sortedDates.map((date) => {
    const day = dailyMap.get(date)!;
    runningCumulative += day.pnl;
    return {
      date,
      pnl: roundTo(day.pnl, 2),
      cumulativePnl: roundTo(runningCumulative, 2),
      trades: day.trades,
    };
  });

  const emotionalBreakdown: EmotionalMetric[] = EMOTIONAL_STATES.map((state) => {
    const item = emotionMap.get(state)!;
    return {
      state,
      count: item.count,
      netPnl: roundTo(item.netPnl, 2),
      winRatePct: item.count > 0 ? roundTo((item.wins / item.count) * 100, 1) : 0,
    };
  });

  return {
    totalTrades,
    winningTrades,
    losingTrades,
    breakevenTrades,
    winRatePct,
    grossProfit: roundTo(grossProfit, 2),
    grossLoss: roundTo(grossLoss, 2),
    netPnl,
    profitFactor,
    averageRR,
    expectancy,
    dailySeries,
    emotionalBreakdown,
  };
}
