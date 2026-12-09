import { getDashboardContext } from '@/lib/dashboard-data';
import { DashboardShell } from '@/components/layout/dashboard-shell';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getDashboardContext();

  return (
    <DashboardShell
      profile={ctx.profile}
      subscription={ctx.subscription}
      effectivePlan={ctx.effectivePlan}
      email={ctx.email}
      accounts={ctx.accounts}
      firms={ctx.firms}
    >
      {children}
    </DashboardShell>
  );
}
