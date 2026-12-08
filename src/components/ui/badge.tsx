import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-tight transition-colors',
  {
    variants: {
      variant: {
        default: 'border-[#1F1F23] bg-[#18181B] text-[#FAFAFA]',
        emerald: 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]',
        danger: 'border-[#EF4444]/30 bg-[#EF4444]/10 text-[#EF4444]',
        amber: 'border-amber-500/30 bg-amber-500/10 text-amber-400',
        muted: 'border-[#1F1F23] bg-[#121215] text-[#A1A1AA]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
