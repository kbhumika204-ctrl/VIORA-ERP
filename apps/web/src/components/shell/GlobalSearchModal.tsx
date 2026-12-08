'use client';

import * as React from 'react';
import { ArrowRight, Search, Sparkles, X } from 'lucide-react';
import { TextInput } from '@/components/ui/FormControls';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useErpTheme } from '@/providers/ThemeProvider';
import { cn } from '@/lib/utils';
import { ErpNavId, getVisibleNavItems } from './navigation-config';

export interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectNav: (navId: ErpNavId) => void;
}

export function GlobalSearchModal({
  open,
  onClose,
  onSelectNav,
}: GlobalSearchModalProps) {
  const { session } = useAuth();
  const { t, toggleLocale } = useI18n();
  const { toggleTheme } = useErpTheme();
  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const items = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const moduleResults = getVisibleNavItems(session?.user.roleCode).map((item) => ({
      id: `mod-${item.id}`,
      label: t.nav[item.id],
      category: t.brandName,
      onRun: () => {
        onSelectNav(item.id);
        onClose();
      },
    }));

    const quickActions = [
      {
        id: 'act-theme',
        label: `${t.topbar.themeLight} / ${t.topbar.themeDark}`,
        category: t.searchModal.actionsHeading,
        onRun: () => {
          toggleTheme();
          onClose();
        },
      },
      {
        id: 'act-lang',
        label: `${t.topbar.languageLabel}: English / हिन्दी`,
        category: t.searchModal.actionsHeading,
        onRun: () => {
          toggleLocale();
          onClose();
        },
      },
    ];

    const all = [...moduleResults, ...quickActions];
    if (!q) return all;
    return all.filter(
      (entry) =>
        entry.label.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q),
    );
  }, [query, t, onSelectNav, onClose, toggleTheme, toggleLocale, session?.user.roleCode]);

  React.useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) =>
          items.length ? (i - 1 + items.length) % items.length : 0,
        );
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onRun();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.searchModal.title}
        className="erp-glass-card w-full max-w-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--erp-border-subtle)] px-4 py-3">
          <Search
            className="h-4 w-4 shrink-0 text-[var(--erp-purple)]"
            aria-hidden="true"
          />
          <TextInput
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={t.searchModal.placeholder}
            aria-label={t.searchModal.placeholder}
            className="border-none bg-transparent px-0 py-1 shadow-none focus:bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-lg p-1 text-[var(--erp-ink-muted)] hover:bg-[var(--erp-purple-soft)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-3">
          {items.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--erp-ink-muted)]">
              {t.searchModal.noResults}
            </p>
          ) : (
            <ul className="space-y-1">
              {items.map((item, idx) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={item.onRun}
                    className={cn(
                      'flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors',
                      idx === activeIndex
                        ? 'bg-[var(--erp-purple)] text-white'
                        : 'text-[var(--erp-ink)] hover:bg-[var(--erp-purple-soft)]',
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Sparkles className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
                      <span className="font-semibold">{item.label}</span>
                    </span>
                    <span className="flex items-center gap-2 text-xs opacity-80">
                      <span>{item.category}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] px-4 py-2 text-[11px] text-[var(--erp-ink-muted)]">
          {t.searchModal.hint}
        </div>
      </div>
    </div>
  );
}
