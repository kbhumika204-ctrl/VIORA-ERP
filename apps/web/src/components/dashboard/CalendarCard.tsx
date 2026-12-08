'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarCard() {
  const [now] = React.useState(() => new Date());
  const [cursor, setCursor] = React.useState(
    () => new Date(now.getFullYear(), now.getMonth(), 1),
  );
  const [selectedDay, setSelectedDay] = React.useState(now.getDate());

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthTitle = cursor.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<number | null> = [
    ...Array.from({ length: firstDayOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const isCurrentMonth =
    year === now.getFullYear() && month === now.getMonth();

  return (
    <SurfaceCard elevation="pop" className="flex flex-col justify-between">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => setCursor(new Date(year, month - 1, 1))}
          className="rounded-xl p-1.5 text-[var(--erp-ink)] hover:bg-[var(--erp-purple-soft)] hover:text-[var(--erp-purple)]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
          {monthTitle}
        </h3>

        <button
          type="button"
          aria-label="Next month"
          onClick={() => setCursor(new Date(year, month + 1, 1))}
          className="rounded-xl p-1.5 text-[var(--erp-ink)] hover:bg-[var(--erp-purple-soft)] hover:text-[var(--erp-purple)]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-y-1 text-center text-xs">
        {WEEKDAYS.map((wd) => (
          <span
            key={wd}
            className="py-1 text-[11px] font-bold text-[var(--erp-ink-muted)]"
          >
            {wd}
          </span>
        ))}

        {cells.map((day, idx) => {
          if (day === null) {
            return <span key={`empty-${idx}`} />;
          }
          const isSelected =
            day === selectedDay || (isCurrentMonth && day === now.getDate() && selectedDay === now.getDate());
          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={cn(
                'mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-all',
                isSelected
                  ? 'bg-[var(--g800)] text-white ring-2 ring-[var(--gold)]/65 shadow-md'
                  : 'text-[var(--erp-ink)] hover:bg-[var(--erp-purple-soft)]',
              )}
            >
              {day}
            </button>
          );
        })}
      </div>
    </SurfaceCard>
  );
}
