import * as React from 'react';
import { ArrowRight, Clock } from 'lucide-react';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import { useI18n } from '@/providers/I18nProvider';

export interface ActivityFeedItem {
  id: string;
  title: string;
  timeAgo: string;
}

export interface RecentActivitiesCardProps {
  activities?: ActivityFeedItem[];
  onViewAll?: () => void;
}

export function RecentActivitiesCard({
  activities = [],
  onViewAll,
}: RecentActivitiesCardProps) {
  const { t } = useI18n();

  return (
    <SurfaceCard elevation="pop" className="flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--erp-lime-soft)] text-[var(--g800)] dark:text-[var(--lime2)]">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </span>
          <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
            {t.dashboard.recentActivities}
          </h3>
        </div>

        {onViewAll ? (
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] px-3 py-1 text-xs font-bold text-[var(--erp-ink)] shadow-[var(--erp-shadow-layer)] hover:text-[var(--erp-purple)]"
          >
            <span>{t.dashboard.viewAll}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {activities.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-8">
          <p className="text-xs font-semibold text-[var(--erp-ink-muted)]">
            {t.dashboard.noActivitiesYet}
          </p>
        </div>
      ) : (
        <ul className="relative mt-4 space-y-3.5 pl-5 before:absolute before:top-2 before:bottom-2 before:left-[6px] before:w-[2px] before:bg-[var(--g700)]/25">
          {activities.slice(0, 4).map((item, idx) => (
            <li
              key={item.id}
              className="relative flex items-center justify-between gap-3 text-xs"
            >
              <span
                className={
                  idx === 0
                    ? 'absolute -left-5 h-3.5 w-3.5 rounded-full border-2 border-white bg-[var(--lime)] shadow-sm'
                    : 'absolute -left-5 h-3.5 w-3.5 rounded-full border-2 border-white bg-[var(--g700)] shadow-sm'
                }
              />
              <span className="truncate font-semibold text-[var(--erp-ink)]">
                {item.title}
              </span>
              <span className="shrink-0 text-[11px] font-medium text-[var(--erp-ink-muted)]">
                {item.timeAgo}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SurfaceCard>
  );
}
