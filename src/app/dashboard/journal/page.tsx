import { getDashboardContext } from '@/lib/dashboard-data';
import { TradingJournal } from '@/components/journal/trading-journal';

export const dynamic = 'force-dynamic';

export default async function JournalPage() {
  const ctx = await getDashboardContext();

  return (
    <TradingJournal
      userId={ctx.userId}
      accounts={ctx.accounts}
      entries={ctx.entries}
      effectivePlan={ctx.effectivePlan}
    />
  );
}
