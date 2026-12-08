import { createClient } from '@/lib/supabase/server';
import { getDashboardContext } from '@/lib/dashboard-data';
import { BillingUpiView } from '@/components/billing/billing-upi-view';
import type { UpiPayment } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function BillingPage() {
  const ctx = await getDashboardContext();
  const supabase = await createClient();

  const { data: payments } = await supabase
    .from('upi_payments')
    .select('*')
    .eq('user_id', ctx.userId)
    .order('submitted_at', { ascending: false });

  return (
    <BillingUpiView
      subscription={ctx.subscription}
      effectivePlan={ctx.effectivePlan}
      payments={(payments as UpiPayment[] | null) ?? []}
    />
  );
}
