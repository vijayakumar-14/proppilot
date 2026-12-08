import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getDashboardContext } from '@/lib/dashboard-data';
import { AdminPaymentsPanel } from '@/components/admin/admin-payments-panel';
import type { UpiPayment } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const ctx = await getDashboardContext();
  if (ctx.profile?.role !== 'admin') {
    redirect('/dashboard');
  }

  const supabase = await createClient();
  const { data: payments } = await supabase
    .from('upi_payments')
    .select('*')
    .order('submitted_at', { ascending: false });

  return <AdminPaymentsPanel initialPayments={(payments as UpiPayment[] | null) ?? []} />;
}
