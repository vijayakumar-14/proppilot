import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { CurrencyCode } from '@/lib/finance/types';
import { CURRENCY_SYMBOLS } from '@/lib/finance/instruments';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'USD',
  decimals = 2
): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? '$';
  const absFormatted = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return amount < 0 ? `-${symbol}${absFormatted}` : `${symbol}${absFormatted}`;
}

export function formatSignedCurrency(
  amount: number,
  currency: CurrencyCode = 'USD',
  decimals = 2
): string {
  if (amount > 0) return `+${formatCurrency(amount, currency, decimals)}`;
  return formatCurrency(amount, currency, decimals);
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPct(value: number, decimals = 2): string {
  return `${value.toFixed(decimals)}%`;
}
