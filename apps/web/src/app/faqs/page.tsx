import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowLeft, ChevronRight, Home, LogIn } from 'lucide-react';
import { FaqsPage } from '@/components/faq/FaqsPage';
import { ERP_FAQS } from '@/components/faq/faq-data';
import { ClayGradCapIcon } from '@/components/icons3d/ClayIllustrations';
import { buildBreadcrumbJsonLd, SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions (FAQs)',
  description:
    'Answers on multi-branch roles, CRM inquiries, admissions, append-only fee receipts, reversals, and attendance approvals in VIORA Computer Institute ERP.',
  alternates: {
    canonical: '/faqs',
  },
};

export default function PublicFaqsPage() {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'FAQs', path: '/faqs' },
  ]);

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: ERP_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };

  return (
    <div className="min-h-screen px-4 py-6 sm:px-8 sm:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([breadcrumbJsonLd, faqJsonLd]),
        }}
      />

      <header className="mx-auto mb-6 flex max-w-5xl flex-wrap items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5">
          <ClayGradCapIcon className="h-9 w-9" />
          <div>
            <span className="block text-base font-extrabold tracking-tight text-[var(--erp-purple-deep)] dark:text-[var(--erp-ink)]">
              {SITE_NAME}
            </span>
            <span className="block text-xs font-semibold text-[var(--erp-ink-muted)]">
              Help &amp; Knowledge Base
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] px-3.5 py-2 text-xs font-bold text-[var(--erp-ink)] shadow-[var(--erp-shadow-btn-cream)] hover:text-[var(--erp-purple)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Home</span>
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[var(--erp-purple-top)] to-[var(--erp-purple)] px-3.5 py-2 text-xs font-bold text-white shadow-[var(--erp-shadow-btn-purple)] hover:brightness-105"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Portal Sign In</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[var(--erp-ink-muted)]"
        >
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:bg-[var(--erp-purple-soft)] hover:text-[var(--erp-purple)]"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Home</span>
          </Link>
          <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
          <span aria-current="page" className="font-bold text-[var(--erp-ink)]">
            FAQs
          </span>
        </nav>

        <FaqsPage />
      </main>
    </div>
  );
}
