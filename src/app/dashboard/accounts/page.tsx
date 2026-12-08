import { getDashboardContext } from '@/lib/dashboard-data';
import { AccountsManager } from '@/components/accounts/accounts-manager';

export const dynamic = 'force-dynamic';

export default async function AccountsPage() {
  const ctx = await getDashboardContext();

  return (
    <AccountsManager
      userId={ctx.userId}
      accounts={ctx.accounts}
      entries={ctx.entries}
      firms={ctx.firms}
      effectivePlan={ctx.effectivePlan}
    />
  );
}
