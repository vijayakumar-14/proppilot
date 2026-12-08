import type { RiskCalculationInput, RiskCalculationResult } from './types';

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function calculatePositionSize(input: RiskCalculationInput): RiskCalculationResult {
  const {
    accountBalance,
    riskPercent,
    entryPrice,
    stopLossPrice,
    takeProfitPrice,
    contractSize,
    pipSize,
    pipValuePerStandardLotOverride,
    quoteToAccountRate = 1,
    remainingDailyDrawdown,
  } = input;

  const direction = entryPrice >= stopLossPrice ? 'BUY' : 'SELL';

  if (accountBalance <= 0 || riskPercent <= 0 || entryPrice <= 0 || stopLossPrice <= 0) {
    return emptyInvalidResult('Balance, risk %, entry, and stop-loss must be positive numbers.');
  }

  if (contractSize <= 0 || pipSize <= 0) {
    return emptyInvalidResult('Contract size and pip/tick size must be greater than zero.');
  }

  const stopDistancePrice = Math.abs(entryPrice - stopLossPrice);
  if (stopDistancePrice <= 0) {
    return emptyInvalidResult('Entry price and stop-loss price cannot be identical.');
  }

  // Validate take profit direction if supplied
  if (takeProfitPrice !== undefined && takeProfitPrice > 0) {
    const validBuyTp = direction === 'BUY' && takeProfitPrice > entryPrice;
    const validSellTp = direction === 'SELL' && takeProfitPrice < entryPrice;
    if (!validBuyTp && !validSellTp) {
      return emptyInvalidResult(
        direction === 'BUY'
          ? 'Take-profit must be above entry price for a BUY setup.'
          : 'Take-profit must be below entry price for a SELL setup.'
      );
    }
  }

  const riskAmount = roundTo(accountBalance * (riskPercent / 100), 2);
  const stopDistancePips = stopDistancePrice / pipSize;

  const pipValuePerStandardLot =
    pipValuePerStandardLotOverride !== undefined && pipValuePerStandardLotOverride > 0
      ? pipValuePerStandardLotOverride
      : contractSize * pipSize * quoteToAccountRate;

  if (pipValuePerStandardLot <= 0) {
    return emptyInvalidResult('Pip value per standard lot must be positive.');
  }

  const riskPerStandardLot = stopDistancePips * pipValuePerStandardLot;
  const rawLots = riskAmount / riskPerStandardLot;
  const standardLots = Math.max(0.01, roundTo(rawLots, 2));
  const miniLots = roundTo(standardLots * 10, 2);
  const microLots = roundTo(standardLots * 100, 2);

  const potentialLoss = roundTo(standardLots * riskPerStandardLot, 2);

  let rewardDistancePrice = 0;
  let rewardDistancePips = 0;
  let potentialProfit = 0;
  let riskRewardRatio = 0;

  if (takeProfitPrice !== undefined && takeProfitPrice > 0) {
    rewardDistancePrice = Math.abs(takeProfitPrice - entryPrice);
    rewardDistancePips = rewardDistancePrice / pipSize;
    potentialProfit = roundTo(standardLots * rewardDistancePips * pipValuePerStandardLot, 2);
    riskRewardRatio = stopDistancePrice > 0 ? roundTo(rewardDistancePrice / stopDistancePrice, 2) : 0;
  }

  const hasRemainingDd =
    remainingDailyDrawdown !== undefined && Number.isFinite(remainingDailyDrawdown);
  const exceedsDailyDrawdown = hasRemainingDd
    ? potentialLoss > Math.max(0, remainingDailyDrawdown!)
    : false;
  const dailyDrawdownUsagePct =
    hasRemainingDd && remainingDailyDrawdown! > 0
      ? roundTo((potentialLoss / remainingDailyDrawdown!) * 100, 2)
      : hasRemainingDd && potentialLoss > 0
        ? 100
        : 0;

  return {
    isValid: true,
    direction,
    riskAmount,
    stopDistancePrice: roundTo(stopDistancePrice, 6),
    stopDistancePips: roundTo(stopDistancePips, 2),
    rewardDistancePrice: roundTo(rewardDistancePrice, 6),
    rewardDistancePips: roundTo(rewardDistancePips, 2),
    pipValuePerStandardLot: roundTo(pipValuePerStandardLot, 4),
    rawLots: roundTo(rawLots, 4),
    standardLots,
    miniLots,
    microLots,
    potentialLoss,
    potentialProfit,
    riskRewardRatio,
    exceedsDailyDrawdown,
    dailyDrawdownUsagePct,
  };
}

function emptyInvalidResult(validationError: string): RiskCalculationResult {
  return {
    isValid: false,
    validationError,
    direction: 'BUY',
    riskAmount: 0,
    stopDistancePrice: 0,
    stopDistancePips: 0,
    rewardDistancePrice: 0,
    rewardDistancePips: 0,
    pipValuePerStandardLot: 0,
    rawLots: 0,
    standardLots: 0,
    miniLots: 0,
    microLots: 0,
    potentialLoss: 0,
    potentialProfit: 0,
    riskRewardRatio: 0,
    exceedsDailyDrawdown: false,
    dailyDrawdownUsagePct: 0,
  };
}
