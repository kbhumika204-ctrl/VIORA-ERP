import * as React from 'react';
import { cn } from '@/lib/utils';

export interface AppShellProps {
  children: React.ReactNode;
  header?: React.ReactNode;
  className?: string;
}

/**
 * Top-level responsive workspace shell for the Computer Institute ERP.
 * Applies Warm Cream canvas background and balanced max-width framing.
 */
export function AppShell({ children, header, className }: AppShellProps) {
  return (
    <div className="min-h-screen bg-[var(--erp-cream)] text-[var(--erp-ink)]">
      {header ? (
        <header className="border-b border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]">
          <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">{header}</div>
        </header>
      ) : null}
      <main className={cn('mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8', className)}>
        {children}
      </main>
    </div>
  );
}
