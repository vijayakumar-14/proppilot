import { getDashboardContext } from '@/lib/dashboard-data';
import { CommandDashboard } from '@/components/dashboard/command-dashboard';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const ctx = await getDashboardContext();

  return (
    <CommandDashboard
      accounts={ctx.accounts}
      entries={ctx.entries}
      effectivePlan={ctx.effectivePlan}
    />
  );
}
