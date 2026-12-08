'use client';

import * as React from 'react';
import { BarChart2, ChevronDown } from 'lucide-react';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import { useI18n } from '@/providers/I18nProvider';

export interface AttendanceOverviewCardProps {
  presentCount?: number;
  absentCount?: number;
}

export function AttendanceOverviewCard({
  presentCount = 0,
  absentCount = 0,
}: AttendanceOverviewCardProps) {
  const { t } = useI18n();
  const [period, setPeriod] = React.useState<'month' | 'week'>('month');

  const total = presentCount + absentCount;
  const percentage = total > 0 ? Math.round((presentCount / total) * 100) : 0;

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const presentStroke = total > 0 ? (presentCount / total) * circumference : 0;
  const absentStroke = total > 0 ? (absentCount / total) * circumference : 0;

  return (
    <SurfaceCard elevation="pop" className="flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-purple-soft)] text-[var(--erp-purple)]">
            <BarChart2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
            {t.dashboard.attendanceOverview}
          </h3>
        </div>

        <button
          type="button"
          onClick={() => setPeriod((p) => (p === 'month' ? 'week' : 'month'))}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] px-3 py-1.5 text-xs font-bold text-[var(--erp-ink)] shadow-[var(--erp-shadow-layer)]"
        >
          <span>{period === 'month' ? t.dashboard.thisMonth : 'This Week'}</span>
          <ChevronDown className="h-3.5 w-3.5 text-[var(--erp-ink-muted)]" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:justify-around">
        {/* Chunky 3D Beveled Donut Ring */}
        <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 140 140"
            className="h-36 w-36 -rotate-90 drop-shadow-[0_10px_16px_rgba(15,59,46,0.14)]"
            role="img"
            aria-label={`${t.dashboard.attendanceOverview}: ${percentage}%`}
          >
            <defs>
              <linearGradient id="attForest" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1B6B4F" />
                <stop offset="100%" stopColor="#0F3B2E" />
              </linearGradient>
              <linearGradient id="attGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F4D77A" />
                <stop offset="100%" stopColor="#D9A521" />
              </linearGradient>
            </defs>

            {/* Base recessed 3D track */}
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="transparent"
              stroke="var(--erp-cream-deep)"
              strokeWidth="20"
            />

            {total > 0 ? (
              <>
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="transparent"
                  stroke="url(#attForest)"
                  strokeWidth="20"
                  strokeDasharray={`${presentStroke} ${circumference}`}
                  strokeLinecap="round"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="transparent"
                  stroke="url(#attGold)"
                  strokeWidth="20"
                  strokeDasharray={`${absentStroke} ${circumference}`}
                  strokeDashoffset={-presentStroke}
                  strokeLinecap="round"
                />
              </>
            ) : null}
          </svg>

          <div className="absolute flex h-20 w-20 items-center justify-center rounded-full bg-[var(--erp-surface-solid)] shadow-[inset_0_3px_8px_rgba(15,59,46,0.12)]">
            <span className="text-2xl font-extrabold text-[var(--erp-ink)]">
              {percentage}%
            </span>
          </div>
        </div>

        {/* Present / Absent Legend */}
        <div className="space-y-4">
          <div className="flex items-start gap-2.5">
            <span className="mt-1.5 h-3 w-3 rounded-full bg-[var(--erp-purple)] shadow-sm" />
            <div>
              <p className="text-xs font-semibold text-[var(--erp-ink-muted)]">
                {t.dashboard.present}
              </p>
              <p className="text-xl font-extrabold text-[var(--erp-ink)]">
                {presentCount.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <span className="mt-1.5 h-3 w-3 rounded-full bg-[var(--gold)] shadow-sm" />
            <div>
              <p className="text-xs font-semibold text-[var(--erp-ink-muted)]">
                {t.dashboard.absent}
              </p>
              <p className="text-xl font-extrabold text-[var(--erp-ink)]">
                {absentCount.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      </div>
    </SurfaceCard>
  );
}
