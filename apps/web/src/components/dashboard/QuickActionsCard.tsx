'use client';

import * as React from 'react';
import {
  CalendarPlus,
  FilePlus2,
  IndianRupee,
  UserPlus,
  Zap,
} from 'lucide-react';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import { canAccessNavItem, ErpNavId } from '@/components/shell/navigation-config';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { cn } from '@/lib/utils';

export interface QuickActionsCardProps {
  onSelectAction: (navId: ErpNavId) => void;
}

export function QuickActionsCard({ onSelectAction }: QuickActionsCardProps) {
  const { session } = useAuth();
  const { t } = useI18n();

  const actions: Array<{
    id: ErpNavId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: 'primaryGreen' | 'softSage' | 'softGold' | 'softLime';
  }> = [
    {
      id: 'students',
      label: t.dashboard.addStudent,
      icon: UserPlus,
      tone: 'primaryGreen',
    },
    {
      id: 'admissions',
      label: t.dashboard.newAdmission,
      icon: FilePlus2,
      tone: 'softSage',
    },
    {
      id: 'fees',
      label: t.dashboard.collectFee,
      icon: IndianRupee,
      tone: 'softGold',
    },
    {
      id: 'attendance',
      label: t.dashboard.markAttendance,
      icon: CalendarPlus,
      tone: 'softLime',
    },
  ];

  const visibleActions = actions.filter((item) =>
    canAccessNavItem(item.id, session?.user.roleCode),
  );

  return (
    <SurfaceCard elevation="pop" className="flex flex-col justify-between">
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-gold-soft)] text-[var(--gold)]">
          <Zap className="h-4 w-4" aria-hidden="true" />
        </span>
        <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
          {t.dashboard.quickActions}
        </h3>
      </div>

      <div
        className={cn(
          'mt-4 grid grid-cols-2 gap-3',
          visibleActions.length >= 4 && 'sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4',
        )}
      >
        {visibleActions.map((item) => {
          const Icon = item.icon;
          const isPrimary = item.tone === 'primaryGreen';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectAction(item.id)}
              className={cn(
                'erp-3d-lift flex flex-col items-center justify-center gap-2.5 rounded-2xl border px-2.5 py-4 text-center transition-transform active:translate-y-[2px]',
                isPrimary &&
                  'border-[var(--g900)] bg-gradient-to-b from-[var(--g800)] to-[var(--g900)] text-white shadow-[var(--erp-shadow-btn-coral)]',
                item.tone === 'softSage' &&
                  'border-[var(--g700)]/15 bg-[#E7F0E9] text-[var(--g900)] dark:bg-[#1b362b] dark:text-[#eef6f0]',
                item.tone === 'softGold' &&
                  'border-[var(--gold)]/25 bg-[#F5E7C4] text-[var(--g900)] dark:bg-[#2d2716] dark:text-[var(--gold2)]',
                item.tone === 'softLime' &&
                  'border-[var(--lime)]/30 bg-[#E6EFCE] text-[var(--g900)] dark:bg-[#21331a] dark:text-[var(--lime2)]',
              )}
            >
              <span
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-xl',
                  isPrimary
                    ? 'bg-white/15 text-white'
                    : 'bg-white/75 text-[var(--g900)] shadow-xs dark:bg-black/20 dark:text-current',
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-xs leading-tight font-bold">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </SurfaceCard>
  );
}
