import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight',
  {
    variants: {
      variant: {
        purple:
          'border-[var(--erp-purple)]/25 bg-[var(--erp-purple-soft)] text-[var(--erp-purple)]',
        coral:
          'border-[var(--erp-danger)]/25 bg-[var(--erp-danger-soft)] text-[var(--erp-danger)]',
        cream:
          'border-[var(--erp-border-strong)] bg-[var(--erp-cream-surface)] text-[var(--erp-ink-muted)]',
        success:
          'border-[var(--erp-success)]/25 bg-[var(--erp-success-soft)] text-[var(--erp-success)]',
        warning:
          'border-[var(--erp-warning)]/25 bg-[var(--erp-warning-soft)] text-[var(--erp-warning)]',
      },
    },
    defaultVariants: {
      variant: 'purple',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
