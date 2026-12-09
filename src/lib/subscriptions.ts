import type { PlanTier, Subscription } from '@/types/database';

export const PAYEE_UPI_ID = 'maathesh10022008@okaxis';
export const PAYEE_NAME = 'PropPilot';

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  priceInr: number;
  tagline: string;
  maxAccounts: number | null;
  maxMonthlyJournalEntries: number | null;
  features: string[];
  upiDeepLink?: string;
}

export const PLAN_DEFINITIONS: Record<PlanTier, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    priceInr: 0,
    tagline: 'Essential risk sizing & starter tracking',
    maxAccounts: 1,
    maxMonthlyJournalEntries: 15,
    features: [
      '1 trading account',
      'Basic risk & lot-size calculator',
      'Up to 15 journal entries / month',
      'Prop firm comparison directory',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceInr: 399,
    tagline: 'Built for active prop challenge traders',
    maxAccounts: 5,
    maxMonthlyJournalEntries: null,
    upiDeepLink: `upi://pay?pa=${PAYEE_UPI_ID}&pn=${PAYEE_NAME}&am=399&cu=INR&tn=PropPilot_PRO`,
    features: [
      'Up to 5 trading accounts',
      'Advanced risk calculator with broker specs & drawdown guard',
      'Unlimited trading journal + chart screenshot uploads',
      'Live static & trailing drawdown monitoring',
      'Payout calculator & withdrawal ledger',
    ],
  },
  premium: {
    id: 'premium',
    name: 'Premium',
    priceInr: 699,
    tagline: 'Institutional command center + AI co-pilot',
    maxAccounts: null,
    maxMonthlyJournalEntries: null,
    upiDeepLink: `upi://pay?pa=${PAYEE_UPI_ID}&pn=${PAYEE_NAME}&am=699&cu=INR&tn=PropPilot_PREMIUM`,
    features: [
      'Everything in Pro',
      'Unlimited trading accounts & prop firm profiles',
      'Multi-account analytics & consistency monitoring',
      'Gemini AI trading journal insights & assistant',
      'Downloadable CSV & print-ready PDF performance reports',
    ],
  },
};

export function getEffectivePlan(subscription: Subscription | null | undefined): PlanTier {
  if (!subscription) return 'free';
  if (subscription.plan === 'free') return 'free';
  if (subscription.status !== 'active') return 'free';
  if (subscription.valid_until) {
    const expires = new Date(subscription.valid_until).getTime();
    if (Number.isFinite(expires) && expires <= Date.now()) {
      return 'free';
    }
  }
  return subscription.plan;
}

export function getUpiDeepLink(plan: 'pro' | 'premium'): string {
  const amount = plan === 'pro' ? 399 : 699;
  const note = plan === 'pro' ? 'PropPilot_PRO' : 'PropPilot_PREMIUM';
  return `upi://pay?pa=${PAYEE_UPI_ID}&pn=${PAYEE_NAME}&am=${amount}&cu=INR&tn=${note}`;
}

export function canAddTradingAccount(
  plan: PlanTier,
  currentCount: number,
  options?: { isDemo?: boolean; realCount?: number; demoCount?: number }
): boolean {
  if (options?.isDemo !== undefined) {
    const demoLimit = plan === 'free' ? 1 : plan === 'pro' ? 2 : null;
    const realLimit = PLAN_DEFINITIONS[plan].maxAccounts;
    if (options.isDemo) {
      if (demoLimit === null) return true;
      return (options.demoCount ?? currentCount) < demoLimit;
    }
    if (realLimit === null) return true;
    return (options.realCount ?? currentCount) < realLimit;
  }

  const limit = PLAN_DEFINITIONS[plan].maxAccounts;
  if (limit === null) return true;
  return currentCount < limit;
}

export function getAccountCounts(accounts: Array<{ is_demo?: boolean | null }>) {
  let realCount = 0;
  let demoCount = 0;
  for (const a of accounts) {
    if (a.is_demo) demoCount += 1;
    else realCount += 1;
  }
  return { realCount, demoCount, totalCount: accounts.length };
}

export function canAddJournalEntry(plan: PlanTier, monthlyCount: number): boolean {
  const limit = PLAN_DEFINITIONS[plan].maxMonthlyJournalEntries;
  if (limit === null) return true;
  return monthlyCount < limit;
}

export function hasProFeatures(plan: PlanTier): boolean {
  return plan === 'pro' || plan === 'premium';
}

export function hasPremiumFeatures(plan: PlanTier): boolean {
  return plan === 'premium';
}
