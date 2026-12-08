import { ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

export function PropPilotLogo({
  collapsed = false,
  className,
}: {
  collapsed?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]">
        <ShieldCheck className="h-4 w-4" />
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span className="text-sm font-semibold tracking-tight text-[#FAFAFA]">
            Prop<span className="text-[#10B981]">Pilot</span>
          </span>
          <span className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA]">
            Risk Desk
          </span>
        </div>
      )}
    </div>
  );
}
