import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const dimensionalButtonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-[var(--erp-radius-control)] font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--erp-purple)] active:translate-y-[2px] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        purple:
          'bg-gradient-to-b from-[var(--erp-purple-top)] to-[var(--erp-purple)] text-white hover:brightness-105 shadow-[var(--erp-shadow-btn-purple)]',
        coral:
          'bg-gradient-to-b from-[var(--erp-coral-top)] to-[var(--erp-coral)] text-white hover:brightness-105 shadow-[var(--erp-shadow-btn-coral)]',
        cream:
          'bg-[var(--erp-surface-solid)] text-[var(--erp-ink)] border border-[var(--erp-border-strong)] hover:bg-[var(--erp-surface-recessed)] shadow-[var(--erp-shadow-btn-cream)]',
        ghost:
          'bg-transparent text-[var(--erp-ink-muted)] hover:bg-[var(--erp-purple-soft)] hover:text-[var(--erp-purple)] active:translate-y-0',
      },
      size: {
        sm: 'px-3.5 py-1.5 text-xs',
        md: 'px-5 py-2.5 text-sm',
        lg: 'px-6 py-3 text-sm',
      },
    },
    defaultVariants: {
      variant: 'purple',
      size: 'md',
    },
  },
);

export interface DimensionalButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof dimensionalButtonVariants> {
  loading?: boolean;
}

export function DimensionalButton({
  className,
  variant,
  size,
  loading = false,
  disabled,
  children,
  type = 'button',
  ...props
}: DimensionalButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(dimensionalButtonVariants({ variant, size }), className)}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
