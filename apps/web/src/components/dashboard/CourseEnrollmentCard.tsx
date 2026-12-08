'use client';

import * as React from 'react';
import { ChevronDown, GraduationCap } from 'lucide-react';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import { useI18n } from '@/providers/I18nProvider';
import { cn } from '@/lib/utils';

export interface CourseBarItem {
  code: string;
  count: number;
}

export interface CourseEnrollmentCardProps {
  courses?: CourseBarItem[];
}

export function CourseEnrollmentCard({
  courses = [],
}: CourseEnrollmentCardProps) {
  const { t } = useI18n();
  const [period, setPeriod] = React.useState<'year' | 'quarter'>('year');

  const maxCount = Math.max(...courses.map((c) => c.count), 1);

  return (
    <SurfaceCard elevation="pop" className="flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-purple-soft)] text-[var(--erp-purple)]">
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
          </span>
          <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
            {t.dashboard.courseEnrollment}
          </h3>
        </div>

        <button
          type="button"
          onClick={() => setPeriod((p) => (p === 'year' ? 'quarter' : 'year'))}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] px-3 py-1.5 text-xs font-bold text-[var(--erp-ink)] shadow-[var(--erp-shadow-layer)]"
        >
          <span>{period === 'year' ? t.dashboard.thisYear : 'This Quarter'}</span>
          <ChevronDown className="h-3.5 w-3.5 text-[var(--erp-ink-muted)]" aria-hidden="true" />
        </button>
      </div>

      {courses.length === 0 ? (
        <div className="mt-6 flex flex-col items-center justify-end">
          <div className="flex h-28 w-full items-center justify-center">
            <p className="text-center text-xs font-semibold text-[var(--erp-ink-muted)]">
              {t.dashboard.noCoursesYet}
            </p>
          </div>
          {/* 3D Cream Plinth Base */}
          <div className="h-6 w-full rounded-2xl border border-[var(--erp-border-subtle)] bg-gradient-to-b from-[#ffffff] to-[#ede5cf] shadow-[var(--erp-shadow-layer)] dark:from-[#1d322b] dark:to-[#13221d]" />
        </div>
      ) : (
        <div className="mt-6 flex flex-col justify-end">
          <div className="grid grid-cols-3 items-end gap-4 px-3">
            {courses.slice(0, 3).map((course, idx) => {
              const heightPct = Math.max(
                18,
                Math.round((course.count / maxCount) * 100),
              );
              const isGold = idx % 2 === 1;
              return (
                <div key={course.code} className="flex flex-col items-center">
                  <span className="mb-1.5 text-sm font-extrabold text-[var(--erp-ink)]">
                    {course.count}
                  </span>
                  <div className="flex h-28 w-full items-end justify-center">
                    <div
                      className={cn(
                        'w-12 rounded-t-xl transition-all duration-300',
                        isGold
                          ? 'bg-gradient-to-b from-[var(--gold2)] to-[var(--gold)] shadow-[0_8px_16px_-6px_rgba(217,165,33,0.45)]'
                          : 'erp-kpi-purple',
                      )}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-3 rounded-2xl border border-[var(--erp-border-subtle)] bg-gradient-to-b from-[#ffffff] to-[#ede5cf] px-3 py-1.5 text-center text-xs font-extrabold text-[var(--erp-ink)] shadow-[var(--erp-shadow-layer)] dark:from-[#1d322b] dark:to-[#13221d]">
            {courses.slice(0, 3).map((c) => (
              <span key={c.code}>{c.code}</span>
            ))}
          </div>
        </div>
      )}
    </SurfaceCard>
  );
}
