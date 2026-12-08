import { getDashboardContext } from '@/lib/dashboard-data';
import { PropFirmsHub } from '@/components/firms/prop-firms-hub';

export const dynamic = 'force-dynamic';

export default async function FirmsPage() {
  const ctx = await getDashboardContext();

  return (
    <PropFirmsHub
      firms={ctx.firms}
      isAdmin={ctx.profile?.role === 'admin'}
    />
  );
}
