'use client';

import * as React from 'react';
import { ChevronDown, HelpCircle, Search } from 'lucide-react';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import { Badge, EmptyState, TextInput } from '@/components/ui';
import { cn } from '@/lib/utils';
import { ERP_FAQS } from './faq-data';

const CATEGORIES = [
  'All',
  'General & Access',
  'Academics & Batches',
  'CRM & Admissions',
  'Finance & Receipts',
  'Attendance & Faculty',
] as const;

export function FaqsPage() {
  const [search, setSearch] = React.useState('');
  const [category, setCategory] =
    React.useState<(typeof CATEGORIES)[number]>('All');
  const [openId, setOpenId] = React.useState<string>(ERP_FAQS[0]?.id ?? '');

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return ERP_FAQS.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [search, category]);

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Help & Knowledge Base"
        title="Frequently Asked Questions (FAQs)"
        description="Quick answers on institute roles, CRM & admissions, integer-paise fee receipts, reversals, and attendance workflows."
      />

      <SurfaceCard elevation="pop" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--erp-ink-muted)]" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search FAQs..."
              className="pl-9"
              aria-label="Search FAQs"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={cn(
                  'rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                  category === cat
                    ? 'border-[var(--g900)] bg-[var(--g900)] text-white'
                    : 'border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)] text-[var(--erp-ink)] hover:border-[var(--g500)]',
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No matching FAQs"
            description="Try a different keyword or select All categories."
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((item) => {
              const isOpen = openId === item.id;
              return (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/55 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? '' : item.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <HelpCircle className="h-4 w-4 shrink-0 text-[var(--g700)]" />
                      <span className="text-sm font-bold text-[var(--erp-ink)]">
                        {item.question}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="cream">{item.category}</Badge>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 shrink-0 text-[var(--erp-ink-muted)] transition-transform',
                          isOpen && 'rotate-180',
                        )}
                      />
                    </div>
                  </button>
                  {isOpen ? (
                    <div className="border-t border-[var(--erp-border-subtle)] bg-white px-4 py-3 text-sm leading-relaxed text-[var(--erp-ink-muted)] dark:bg-[#14261f]">
                      {item.answer}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
