import { describe, expect, it } from 'vitest';
import {
  PAYEE_UPI_ID,
  canAddJournalEntry,
  canAddTradingAccount,
  getEffectivePlan,
  getUpiDeepLink,
} from '../subscriptions';

describe('subscriptions & direct UPI deep links', () => {
  it('generates exact UPI deep links for Pro and Premium pointing to maathesh10022008@okaxis', () => {
    expect(PAYEE_UPI_ID).toBe('maathesh10022008@okaxis');
    expect(getUpiDeepLink('pro')).toBe(
      'upi://pay?pa=maathesh10022008@okaxis&pn=PropPilot&am=399&cu=INR&tn=PropPilot_PRO'
    );
    expect(getUpiDeepLink('premium')).toBe(
      'upi://pay?pa=maathesh10022008@okaxis&pn=PropPilot&am=699&cu=INR&tn=PropPilot_PREMIUM'
    );
  });

  it('enforces account and journal limits per subscription tier', () => {
    expect(canAddTradingAccount('free', 0)).toBe(true);
    expect(canAddTradingAccount('free', 1)).toBe(false);
    // Free tier allows 1 real + 1 demo simultaneously
    expect(
      canAddTradingAccount('free', 1, { isDemo: false, realCount: 0, demoCount: 1 })
    ).toBe(true);
    expect(
      canAddTradingAccount('free', 1, { isDemo: true, realCount: 1, demoCount: 0 })
    ).toBe(true);
    expect(
      canAddTradingAccount('free', 2, { isDemo: false, realCount: 1, demoCount: 1 })
    ).toBe(false);
    expect(canAddTradingAccount('pro', 4)).toBe(true);
    expect(canAddTradingAccount('pro', 5)).toBe(false);
    expect(canAddTradingAccount('premium', 50)).toBe(true);

    expect(canAddJournalEntry('free', 14)).toBe(true);
    expect(canAddJournalEntry('free', 15)).toBe(false);
    expect(canAddJournalEntry('pro', 100)).toBe(true);
    expect(canAddJournalEntry('premium', 1000)).toBe(true);
  });

  it('downgrades expired or pending subscriptions to free effective plan', () => {
    const pastDate = new Date(Date.now() - 86_400_000).toISOString();
    const futureDate = new Date(Date.now() + 86_400_000).toISOString();

    expect(
      getEffectivePlan({
        user_id: 'u1',
        plan: 'pro',
        status: 'active',
        amount_inr: 399,
        upi_utr: '123456789012',
        valid_until: futureDate,
        updated_at: futureDate,
      })
    ).toBe('pro');

    expect(
      getEffectivePlan({
        user_id: 'u1',
        plan: 'premium',
        status: 'active',
        amount_inr: 699,
        upi_utr: '123456789012',
        valid_until: pastDate,
        updated_at: pastDate,
      })
    ).toBe('free');

    expect(
      getEffectivePlan({
        user_id: 'u1',
        plan: 'pro',
        status: 'pending_verification',
        amount_inr: 399,
        upi_utr: '123456789012',
        valid_until: null,
        updated_at: futureDate,
      })
    ).toBe('free');
  });
});
