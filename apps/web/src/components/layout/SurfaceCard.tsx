import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SurfaceCardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevation?: 'pop' | 'layered' | 'glass';
  interactive?: boolean;
}

/**
 * Translucent 3D-inspired floating card with layered shadows and top glass rim.
 */
export function SurfaceCard({
  className,
  elevation = 'pop',
  interactive = false,
  ...props
}: SurfaceCardProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--erp-radius-card)] border border-[var(--erp-border-subtle)] p-6 backdrop-blur-md',
        elevation === 'layered'
          ? 'bg-[var(--erp-cream-surface)] shadow-[var(--erp-shadow-layer)]'
          : elevation === 'glass'
            ? 'bg-[var(--erp-surface-glass)] shadow-[var(--erp-shadow-card)]'
            : 'bg-[var(--erp-surface-solid)] [background:var(--erp-surface-elevated)] shadow-[var(--erp-shadow-card)]',
        interactive && 'erp-3d-lift cursor-pointer',
        className,
      )}
      {...props}
    />
  );
}
