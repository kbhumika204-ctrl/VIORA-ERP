import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowLeft, Compass, HelpCircle, LogIn } from 'lucide-react';
import { ClayGradCapIcon } from '@/components/icons3d/ClayIllustrations';

export const metadata: Metadata = {
  title: 'Page Not Found (404)',
  description:
    'The requested page could not be found on VIORA Computer Institute ERP.',
  robots: {
    index: false,
    follow: true,
  },
};

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="erp-glass-card w-full max-w-xl p-8 text-center sm:p-10">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--g900)] text-[var(--gold2)] shadow-lg">
          <ClayGradCapIcon className="h-12 w-12" />
        </div>

        <p className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[var(--erp-purple-soft)] px-3 py-1 text-xs font-bold tracking-wider text-[var(--erp-purple)] uppercase">
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          Error 404
        </p>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[var(--erp-ink)] sm:text-3xl">
          Page Not Found
        </h1>

        <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[var(--erp-ink-muted)]">
          The page or institute route you requested does not exist or may have
          moved. Use the links below to return to the portal or browse FAQs.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-[var(--erp-radius-control)] bg-gradient-to-b from-[var(--erp-purple-top)] to-[var(--erp-purple)] px-5 py-2.5 text-sm font-semibold text-white shadow-[var(--erp-shadow-btn-purple)] transition-all hover:brightness-105"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>

          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-[var(--erp-radius-control)] border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--erp-ink)] shadow-[var(--erp-shadow-btn-cream)] transition-colors hover:text-[var(--erp-purple)]"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Portal Login</span>
          </Link>

          <Link
            href="/faqs"
            className="inline-flex items-center gap-2 rounded-[var(--erp-radius-control)] border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--erp-ink)] shadow-[var(--erp-shadow-btn-cream)] transition-colors hover:text-[var(--erp-purple)]"
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
            <span>Help &amp; FAQs</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
