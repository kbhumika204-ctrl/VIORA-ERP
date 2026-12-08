'use client';

import * as React from 'react';
import { ChevronRight, Home } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

export interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

export function Breadcrumbs({ items, className }: BreadcrumbsProps) {
  return (
    <nav
      aria-label="Breadcrumb"
      className={cn(
        'flex flex-wrap items-center gap-1.5 text-xs font-medium text-[var(--erp-ink-muted)]',
        className,
      )}
    >
      <span className="inline-flex items-center justify-center rounded-lg bg-[var(--erp-purple-soft)] p-1 text-[var(--erp-purple)]">
        <Home className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <React.Fragment key={`${item.label}-${idx}`}>
            <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
            {item.onClick && !isLast ? (
              <button
                type="button"
                onClick={item.onClick}
                className="rounded-md px-1.5 py-0.5 transition-colors hover:bg-[var(--erp-purple-soft)] hover:text-[var(--erp-purple)]"
              >
                {item.label}
              </button>
            ) : (
              <span
                aria-current={isLast ? 'page' : undefined}
                className={cn(
                  'px-1 py-0.5',
                  isLast && 'font-bold text-[var(--erp-ink)]',
                )}
              >
                {item.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
