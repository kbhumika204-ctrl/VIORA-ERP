import * as React from 'react';
import { Inbox } from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'erp-glass-surface flex flex-col items-center justify-center rounded-[var(--erp-radius-card)] px-6 py-12 text-center',
        className,
      )}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-purple-soft)] text-[var(--erp-purple)] shadow-[var(--erp-shadow-layer)]">
        {icon ?? <Inbox className="h-6 w-6" aria-hidden="true" />}
      </div>
      <h3 className="text-base font-bold text-[var(--erp-ink)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[var(--erp-ink-muted)]">
        {description}
      </p>
      {actionLabel && onAction ? (
        <DimensionalButton
          variant="purple"
          size="sm"
          className="mt-5"
          onClick={onAction}
        >
          {actionLabel}
        </DimensionalButton>
      ) : null}
    </div>
  );
}
