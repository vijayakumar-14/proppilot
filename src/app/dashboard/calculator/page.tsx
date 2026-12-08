import { getDashboardContext } from '@/lib/dashboard-data';
import { RiskCalculator } from '@/components/calculator/risk-calculator';

export const dynamic = 'force-dynamic';

export default async function CalculatorPage() {
  const ctx = await getDashboardContext();

  return (
    <RiskCalculator
      accounts={ctx.accounts}
      profile={ctx.profile}
      effectivePlan={ctx.effectivePlan}
    />
  );
}
