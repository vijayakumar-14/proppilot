import type { CurrencyCode, InstrumentSpec } from './types';

export const PRESET_INSTRUMENTS: InstrumentSpec[] = [
  {
    symbol: 'XAUUSD',
    name: 'Gold / US Dollar',
    category: 'Metals',
    contractSize: 100,
    pipSize: 0.01,
    defaultQuoteToUsdRate: 1,
    priceDecimals: 2,
  },
  {
    symbol: 'EURUSD',
    name: 'Euro / US Dollar',
    category: 'Forex',
    contractSize: 100000,
    pipSize: 0.0001,
    defaultQuoteToUsdRate: 1,
    priceDecimals: 5,
  },
  {
    symbol: 'GBPUSD',
    name: 'British Pound / US Dollar',
    category: 'Forex',
    contractSize: 100000,
    pipSize: 0.0001,
    defaultQuoteToUsdRate: 1,
    priceDecimals: 5,
  },
  {
    symbol: 'USDJPY',
    name: 'US Dollar / Japanese Yen',
    category: 'Forex',
    contractSize: 100000,
    pipSize: 0.01,
    defaultQuoteToUsdRate: 1 / 150,
    priceDecimals: 3,
    isJpyQuoted: true,
  },
  {
    symbol: 'GBPJPY',
    name: 'British Pound / Japanese Yen',
    category: 'Forex',
    contractSize: 100000,
    pipSize: 0.01,
    defaultQuoteToUsdRate: 1 / 150,
    priceDecimals: 3,
    isJpyQuoted: true,
  },
  {
    symbol: 'US30',
    name: 'Dow Jones Industrial Average',
    category: 'Indices',
    contractSize: 1,
    pipSize: 1,
    defaultQuoteToUsdRate: 1,
    priceDecimals: 2,
  },
  {
    symbol: 'NAS100',
    name: 'Nasdaq 100 Index',
    category: 'Indices',
    contractSize: 1,
    pipSize: 1,
    defaultQuoteToUsdRate: 1,
    priceDecimals: 2,
  },
  {
    symbol: 'BTCUSD',
    name: 'Bitcoin / US Dollar',
    category: 'Crypto',
    contractSize: 1,
    pipSize: 1,
    defaultQuoteToUsdRate: 1,
    priceDecimals: 2,
  },
];

export const CURRENCY_USD_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  INR: 84.5,
  EUR: 0.92,
  GBP: 0.79,
};

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  INR: '₹',
  EUR: '€',
  GBP: '£',
};

export function findInstrumentSpec(symbol: string): InstrumentSpec | undefined {
  return PRESET_INSTRUMENTS.find((item) => item.symbol === symbol.toUpperCase());
}

/**
 * Returns default conversion rate from USD-quoted instrument to account currency.
 * For JPY-quoted pairs, divides by reference USDJPY price (defaults to entryPrice if USDJPY or 150).
 */
export function getDefaultQuoteToAccountRate(
  spec: InstrumentSpec | undefined,
  accountCurrency: CurrencyCode,
  entryPrice?: number
): number {
  const usdToAccount = CURRENCY_USD_RATES[accountCurrency] ?? 1;

  if (!spec) {
    return usdToAccount;
  }

  if (spec.isJpyQuoted) {
    const jpyPerUsd =
      spec.symbol === 'USDJPY' && entryPrice && entryPrice > 20 ? entryPrice : 150;
    return usdToAccount / jpyPerUsd;
  }

  return spec.defaultQuoteToUsdRate * usdToAccount;
}
