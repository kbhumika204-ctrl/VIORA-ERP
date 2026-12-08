'use client';

import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastVariant = 'success' | 'info' | 'warning' | 'error';

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  pushToast: (toast: ToastInput) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<
  ToastVariant,
  { icon: React.ComponentType<{ className?: string }>; accent: string }
> = {
  success: {
    icon: CheckCircle2,
    accent: 'text-[var(--erp-success)] bg-[var(--erp-success-soft)]',
  },
  info: {
    icon: Info,
    accent: 'text-[var(--erp-purple)] bg-[var(--erp-purple-soft)]',
  },
  warning: {
    icon: AlertTriangle,
    accent: 'text-[var(--erp-warning)] bg-[var(--erp-warning-soft)]',
  },
  error: {
    icon: XCircle,
    accent: 'text-[var(--erp-danger)] bg-[var(--erp-danger-soft)]',
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const dismiss = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = React.useCallback(
    (input: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = {
        ...input,
        id,
        variant: input.variant ?? 'info',
      };
      setToasts((prev) => [...prev.slice(-3), item]);
      const duration = input.durationMs ?? 4200;
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-3 px-2 sm:px-0"
      >
        {toasts.map((toast) => {
          const meta = VARIANT_STYLES[toast.variant];
          const Icon = meta.icon;
          return (
            <div
              key={toast.id}
              role="status"
              className="erp-glass-card pointer-events-auto flex items-start gap-3 p-4 transition-all duration-200"
            >
              <span
                className={cn(
                  'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                  meta.accent,
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--erp-ink)]">
                  {toast.title}
                </p>
                {toast.description ? (
                  <p className="mt-0.5 text-xs text-[var(--erp-ink-muted)]">
                    {toast.description}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="rounded-lg p-1 text-[var(--erp-ink-muted)] hover:bg-[var(--erp-purple-soft)] hover:text-[var(--erp-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
