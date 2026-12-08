import { getDashboardContext } from '@/lib/dashboard-data';
import { SettingsView } from '@/components/settings/settings-view';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const ctx = await getDashboardContext();

  return (
    <SettingsView
      userId={ctx.userId}
      email={ctx.email}
      profile={ctx.profile}
      subscription={ctx.subscription}
      effectivePlan={ctx.effectivePlan}
    />
  );
}
