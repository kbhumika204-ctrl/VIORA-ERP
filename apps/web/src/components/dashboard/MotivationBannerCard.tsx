import * as React from 'react';
import { ClayBooksWithGradCap } from '@/components/icons3d/ClayIllustrations';
import { useI18n } from '@/providers/I18nProvider';

export function MotivationBannerCard() {
  const { t } = useI18n();

  return (
    <div className="erp-3d-lift relative flex h-full flex-col items-center justify-between overflow-hidden rounded-[24px] border border-[var(--erp-border-subtle)] bg-gradient-to-br from-[#FFFFFF] via-[#FDFBF4] to-[#F3ECD9] p-5 text-center shadow-[var(--erp-shadow-card)] dark:from-[#162822] dark:via-[#12221c] dark:to-[#0d1915]">
      <svg
        viewBox="0 0 280 120"
        className="pointer-events-none absolute right-0 bottom-0 left-0 h-24 w-full"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0,120 L0,68 C58,90 128,74 185,120 Z"
          fill="rgba(27, 107, 79, 0.14)"
        />
        <path
          d="M0,120 L0,90 C44,102 90,94 128,120 Z"
          fill="rgba(217, 165, 33, 0.18)"
        />
      </svg>

      <div className="relative z-10 space-y-0.5 pt-1">
        <p className="text-xl font-extrabold italic tracking-tight text-[var(--g900)] dark:text-[var(--erp-ink)] sm:text-2xl">
          {t.dashboard.quoteLine1}
        </p>
        <p className="text-xl font-extrabold italic tracking-tight text-[var(--g700)] dark:text-[var(--lime2)] sm:text-2xl">
          {t.dashboard.quoteLine2}
        </p>
      </div>

      <ClayBooksWithGradCap className="relative z-10 mt-2 h-32 w-48 drop-shadow-xl" />
    </div>
  );
}
