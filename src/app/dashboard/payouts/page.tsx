import { getDashboardContext } from '@/lib/dashboard-data';
import { PayoutLedger } from '@/components/payouts/payout-ledger';

export const dynamic = 'force-dynamic';

export default async function PayoutsPage() {
  const ctx = await getDashboardContext();

  return (
    <PayoutLedger
      userId={ctx.userId}
      accounts={ctx.accounts}
      entries={ctx.entries}
      payouts={ctx.payouts}
      effectivePlan={ctx.effectivePlan}
    />
  );
}
