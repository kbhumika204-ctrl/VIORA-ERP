'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

const baseControlClass =
  'w-full rounded-[var(--erp-radius-control)] border border-[var(--erp-border-strong)] bg-[var(--erp-surface-recessed)] px-3.5 py-2.5 text-sm text-[var(--erp-ink)] placeholder:text-[var(--erp-ink-muted)]/70 shadow-inner transition-colors focus:border-[var(--erp-purple)] focus:bg-[var(--erp-surface-solid)] focus:outline-2 focus:outline-[var(--erp-purple)]/25 disabled:cursor-not-allowed disabled:opacity-50';

export interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}

export function FormField({
  id,
  label,
  required,
  hint,
  error,
  children,
}: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="flex items-center gap-1 text-xs font-bold tracking-wide text-[var(--erp-ink)] uppercase"
      >
        <span>{label}</span>
        {required ? (
          <span className="text-[var(--erp-danger)]" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-[var(--erp-danger)]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-[var(--erp-ink-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}

export const TextInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { hasError?: boolean }
>(({ className, hasError, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      baseControlClass,
      hasError && 'border-[var(--erp-danger)] focus:border-[var(--erp-danger)]',
      className,
    )}
    {...props}
  />
));
TextInput.displayName = 'TextInput';

export const SelectInput = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { hasError?: boolean }
>(({ className, hasError, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      baseControlClass,
      hasError && 'border-[var(--erp-danger)] focus:border-[var(--erp-danger)]',
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
SelectInput.displayName = 'SelectInput';

export const TextareaInput = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { hasError?: boolean }
>(({ className, hasError, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      baseControlClass,
      'min-h-[96px] resize-y',
      hasError && 'border-[var(--erp-danger)] focus:border-[var(--erp-danger)]',
      className,
    )}
    {...props}
  />
));
TextareaInput.displayName = 'TextareaInput';

export interface SwitchToggleProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}

export function SwitchToggle({
  id,
  checked,
  onChange,
  label,
  description,
}: SwitchToggleProps) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-[var(--erp-radius-control)] border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] px-4 py-3">
      <div>
        <label
          htmlFor={id}
          className="cursor-pointer text-sm font-semibold text-[var(--erp-ink)]"
        >
          {label}
        </label>
        {description ? (
          <p className="text-xs text-[var(--erp-ink-muted)]">{description}</p>
        ) : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--erp-purple)]',
          checked
            ? 'border-[var(--erp-purple)] bg-[var(--erp-purple)]'
            : 'border-[var(--erp-border-strong)] bg-[var(--erp-cream-deep)]',
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-6' : 'translate-x-1',
          )}
        />
      </button>
    </div>
  );
}
