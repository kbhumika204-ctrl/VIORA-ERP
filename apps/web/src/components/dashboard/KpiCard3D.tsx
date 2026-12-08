import * as React from 'react';
import { ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface KpiCard3DProps {
  label: string;
  value: string;
  variant: 'cobalt' | 'navy' | 'white' | 'purple' | 'coral';
  artwork: React.ReactNode;
  onAction?: () => void;
  actionLabel?: string;
}

/**
 * Minimal Corporate 3D KPI Card using Crisp White & Warm Cream surfaces
 * with subtle sage/gold corner accents and forest-green iconography.
 */
export function KpiCard3D({
  label,
  value,
  variant,
  artwork,
  onAction,
  actionLabel,
}: KpiCard3DProps) {
  const isGoldAccent = variant === 'navy' || variant === 'coral';
  const isMixedAccent = variant === 'white';

  return (
    <div className="erp-3d-lift relative flex items-center justify-between gap-4 overflow-hidden rounded-[24px] border border-[var(--erp-border-subtle)] bg-gradient-to-br from-[#FFFFFF] via-[#FDFCF7] to-[var(--cream)] px-5 py-5 text-[var(--erp-ink)] shadow-[var(--erp-shadow-card)] dark:from-[#162822] dark:via-[#13231e] dark:to-[#0f1c18]">
      {/* Subtle bottom-right decorative corner wave (no large green blocks) */}
      <svg
        viewBox="0 0 320 120"
        className="pointer-events-none absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M150,120 C205,88 248,104 286,78 C304,65 314,60 320,58 L320,120 Z"
          fill={
            isGoldAccent
              ? 'rgba(217, 165, 33, 0.14)'
              : isMixedAccent
                ? 'rgba(156, 198, 59, 0.16)'
                : 'rgba(63, 154, 92, 0.13)'
          }
        />
        <path
          d="M205,120 C246,98 282,102 320,74 L320,120 Z"
          fill={
            isGoldAccent
              ? 'rgba(244, 215, 122, 0.22)'
              : 'rgba(156, 198, 59, 0.16)'
          }
        />
      </svg>

      <div className="relative z-10 flex items-center gap-4">
        <div
          className={cn(
            'flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border shadow-sm',
            isGoldAccent
              ? 'border-[var(--gold)]/25 bg-[var(--erp-gold-soft)]'
              : 'border-[var(--g700)]/15 bg-[var(--erp-purple-soft)]',
          )}
        >
          <div className="scale-90">{artwork}</div>
        </div>
        <div>
          <p className="text-2xl font-extrabold tracking-tight text-[var(--erp-ink)] sm:text-3xl">
            {value}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-[var(--erp-ink-muted)] sm:text-sm">
            {label}
          </p>
        </div>
      </div>

      {onAction ? (
        <button
          type="button"
          onClick={onAction}
          aria-label={actionLabel ?? label}
          className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center self-start rounded-full border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] text-[var(--g700)] shadow-sm transition-transform hover:scale-105 hover:border-[var(--gold)] hover:bg-[var(--erp-gold-soft)] dark:text-[var(--lime2)]"
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
