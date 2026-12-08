import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SummaryStatItem {
  id: string;
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'cobalt' | 'navy' | 'white';
}

export function SummaryStatGrid({ items }: { items: SummaryStatItem[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item, idx) => {
        const Icon = item.icon;
        const accentTone = item.tone ?? (idx === 1 ? 'navy' : 'white');
        const isGoldAccent = accentTone === 'navy';
        const isLimeAccent = idx === 2;

        return (
          <div
            key={item.id}
            className="erp-3d-lift relative overflow-hidden rounded-[22px] border border-[var(--erp-border-subtle)] bg-gradient-to-br from-[#FFFFFF] via-[#FDFCF7] to-[var(--cream)] p-4 text-[var(--erp-ink)] shadow-[var(--erp-shadow-card)] dark:from-[#162822] dark:via-[#13231e] dark:to-[#0f1c18]"
          >
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold tracking-wider text-[var(--erp-ink-muted)] uppercase">
                  {item.label}
                </p>
                <p className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--erp-ink)]">
                  {item.value}
                </p>
                {item.hint ? (
                  <p className="mt-0.5 text-[11px] font-medium text-[var(--erp-ink-muted)]">
                    {item.hint}
                  </p>
                ) : null}
              </div>

              <span
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border',
                  isGoldAccent
                    ? 'border-[var(--gold)]/25 bg-[var(--erp-gold-soft)] text-[var(--g900)] dark:text-[var(--gold2)]'
                    : isLimeAccent
                      ? 'border-[var(--lime)]/30 bg-[var(--erp-lime-soft)] text-[var(--g800)] dark:text-[var(--lime2)]'
                      : 'border-[var(--g700)]/15 bg-[var(--erp-purple-soft)] text-[var(--g700)] dark:text-[var(--lime2)]',
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
