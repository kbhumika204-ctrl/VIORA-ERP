'use client';

import * as React from 'react';
import { ChevronDown, HelpCircle, Search } from 'lucide-react';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import { Badge, EmptyState, TextInput } from '@/components/ui';
import { cn } from '@/lib/utils';

interface FaqItem {
  id: string;
  category:
    | 'General & Access'
    | 'Academics & Batches'
    | 'CRM & Admissions'
    | 'Finance & Receipts'
    | 'Attendance & Faculty';
  question: string;
  answer: string;
}

const ERP_FAQS: readonly FaqItem[] = [
  {
    id: 'login-roles',
    category: 'General & Access',
    question: 'How do Students, Faculty, Counselors, and Accountants log in?',
    answer:
      'Every user logs in from the Opening Login Page using the institute slug, their registered email address, and password. Navigation items and permissions automatically adapt to their assigned role (Super Admin, Branch Admin, Counselor, Accountant, Faculty, or Student).',
  },
  {
    id: 'branch-scope',
    category: 'General & Access',
    question: 'Why do Branch Managers and Counselors only see their own branch?',
    answer:
      'Multi-branch data isolation is enforced at both the API layer and PostgreSQL Row-Level Security (RLS). Super Admins can switch across all branches, while branch staff only view and manage records within their assigned branch.',
  },
  {
    id: 'course-fees-global',
    category: 'Academics & Batches',
    question: 'Who can create branches or modify global course fee structures?',
    answer:
      'Only Super Admin can create or deactivate branches and modify global course fee structures. Branch Managers can manage batches, enrollments, and branch-level operations.',
  },
  {
    id: 'duplicate-inquiry',
    category: 'CRM & Admissions',
    question: 'Why was an inquiry rejected as a duplicate phone number?',
    answer:
      'To keep CRM leads clean, the system normalizes phone numbers and prevents duplicate inquiries with the same phone number inside the same branch. Leads with the same phone in a different branch are permitted.',
  },
  {
    id: 'convert-inquiry',
    category: 'CRM & Admissions',
    question: 'How do I convert a CRM inquiry into an admission?',
    answer:
      'Open CRM & Inquiries, click Convert on an open inquiry (New, Contacted, or Interested), and the Admissions form opens pre-filled with the student’s name, phone, email, and course. Selecting a batch automatically creates the student account (if new), batch enrollment, and installment schedule.',
  },
  {
    id: 'offline-payments',
    category: 'Finance & Receipts',
    question: 'Which payment methods are active, and how do Cheque/Bank Transfer approvals work?',
    answer:
      'Approved offline modes are Cash, Cheque, and Bank Transfer. Cash payments are approved immediately and issue a receipt right away. Cheque and Bank Transfer entries recorded by staff enter Pending Approval until a Branch Manager or Super Admin approves clearance.',
  },
  {
    id: 'reversals-ledger',
    category: 'Finance & Receipts',
    question: 'Can completed fee payments or receipts be edited or deleted?',
    answer:
      'No. The fee ledger is strictly append-only and protected at the database level. Mistakes are corrected by submitting a Payment Reversal request with a mandatory reason; once approved, a reversal debit entry is appended and the receipt is marked Reversed.',
  },
  {
    id: 'online-payments',
    category: 'Finance & Receipts',
    question: 'Why are online payments (Razorpay / Cashfree) disabled?',
    answer:
      'Online payment gateways remain inactive until client approval of the gateway provider, account ownership, and bank settlement configuration.',
  },
  {
    id: 'backdated-attendance',
    category: 'Attendance & Faculty',
    question: 'What happens when Faculty marks attendance for a past date?',
    answer:
      'Same-day attendance marked by Faculty is approved immediately. Backdated attendance submitted by Faculty is saved as Pending Approval and excluded from official attendance percentages until approved by a Branch Manager or Super Admin.',
  },
  {
    id: 'faculty-privacy',
    category: 'Attendance & Faculty',
    question: 'Can Faculty view student fee balances or batches assigned to other faculty?',
    answer:
      'No. Faculty can only access batches assigned to their faculty profile, cannot view any fee information, and cannot mark or grade students outside their assigned batches.',
  },
];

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
