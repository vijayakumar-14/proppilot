import { getDashboardContext } from '@/lib/dashboard-data';
import { AiAssistantView } from '@/components/assistant/ai-assistant-view';

export const dynamic = 'force-dynamic';

export default async function AssistantPage() {
  const ctx = await getDashboardContext();

  return (
    <AiAssistantView
      accounts={ctx.accounts}
      effectivePlan={ctx.effectivePlan}
    />
  );
}
