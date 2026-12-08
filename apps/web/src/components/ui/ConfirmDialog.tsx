'use client';

import * as React from 'react';
import { AlertTriangle, ShieldCheck, X } from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'purple' | 'coral';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'purple',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className="erp-glass-card w-full max-w-md p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className={
                tone === 'coral'
                  ? 'flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--erp-coral-soft)] text-[var(--erp-coral-deep)]'
                  : 'flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--erp-purple-soft)] text-[var(--erp-purple)]'
              }
            >
              {tone === 'coral' ? (
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <h2
              id="confirm-dialog-title"
              className="text-lg font-bold text-[var(--erp-ink)]"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-[var(--erp-ink-muted)] hover:bg-[var(--erp-purple-soft)] hover:text-[var(--erp-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p
          id="confirm-dialog-desc"
          className="mt-3 text-sm leading-relaxed text-[var(--erp-ink-muted)]"
        >
          {description}
        </p>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <DimensionalButton variant="cream" size="sm" onClick={onCancel}>
            {cancelLabel}
          </DimensionalButton>
          <DimensionalButton variant={tone} size="sm" onClick={onConfirm}>
            {confirmLabel}
          </DimensionalButton>
        </div>
      </div>
    </div>
  );
}
