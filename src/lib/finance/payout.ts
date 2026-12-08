import type { PayoutCalculationInput, PayoutCalculationResult } from './types';

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function calculatePayout(input: PayoutCalculationInput): PayoutCalculationResult {
  const eligibleProfit = Math.max(0, roundTo(input.totalProfit, 2));
  const clampedSplit = Math.max(0, Math.min(100, input.profitSplitPct));
  const rate = Math.max(0, input.usdToInrRate);

  const traderPayoutUsd = roundTo(eligibleProfit * (clampedSplit / 100), 2);
  const firmShareUsd = roundTo(eligibleProfit - traderPayoutUsd, 2);
  const traderPayoutInr = roundTo(traderPayoutUsd * rate, 2);
  const firmShareInr = roundTo(firmShareUsd * rate, 2);

  return {
    eligibleProfit,
    traderPayoutUsd,
    firmShareUsd,
    traderPayoutInr,
    firmShareInr,
  };
}
