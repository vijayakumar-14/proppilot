import * as React from 'react';
import { cn } from '@/lib/utils';

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('animate-pulse rounded-lg bg-[#1F1F23]/70', className)}
      {...props}
    />
  );
}

export function Alert({
  variant = 'default',
  className,
  children,
}: {
  variant?: 'default' | 'danger' | 'emerald' | 'amber';
  className?: string;
  children: React.ReactNode;
}) {
  const styles = {
    default: 'border-[#1F1F23] bg-[#121215] text-[#FAFAFA]',
    danger: 'border-[#EF4444]/30 bg-[#EF4444]/10 text-[#FCA5A5]',
    emerald: 'border-[#10B981]/30 bg-[#10B981]/10 text-[#6EE7B7]',
    amber: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
  };

  return (
    <div
      role="alert"
      className={cn('rounded-lg border px-4 py-3 text-xs leading-relaxed', styles[variant], className)}
    >
      {children}
    </div>
  );
}
