import * as React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { cn } from '@/lib/utils';

export interface ErrorStateProps {
  title: string;
  description: string;
  retryLabel?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title,
  description,
  retryLabel = 'Retry',
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'erp-glass-surface flex flex-col items-center justify-center rounded-[var(--erp-radius-card)] border-[var(--erp-danger)]/35 px-6 py-10 text-center',
        className,
      )}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-danger-soft)] text-[var(--erp-danger)] shadow-[var(--erp-shadow-layer)]">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-bold text-[var(--erp-ink)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[var(--erp-ink-muted)]">
        {description}
      </p>
      {onRetry ? (
        <DimensionalButton
          variant="purple"
          size="sm"
          className="mt-5"
          onClick={onRetry}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          {retryLabel}
        </DimensionalButton>
      ) : null}
    </div>
  );
}
