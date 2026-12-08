'use client';

import * as React from 'react';

export interface LineChartDatum {
  key: string;
  label: string;
  value: number;
  subtitle?: string;
}

export function InteractiveLineChart({
  data,
  valueFormatter = (v) => v.toLocaleString('en-IN'),
  emptyMessage = 'No collection trend data for selected filters.',
}: {
  data: LineChartDatum[];
  valueFormatter?: (v: number) => string;
  emptyMessage?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-[var(--erp-border-subtle)] bg-[var(--cream)]/60 text-xs font-medium text-[var(--erp-ink-muted)]">
        {emptyMessage}
      </div>
    );
  }

  const width = 620;
  const height = 220;
  const padL = 56;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const points = data.map((d, idx) => {
    const x =
      data.length === 1
        ? padL + innerW / 2
        : padL + (idx / (data.length - 1)) * innerW;
    const y = padT + innerH - (d.value / maxVal) * innerH;
    return { ...d, x, y };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1]!.x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${points[0]!.x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-56 w-full overflow-visible"
        role="img"
        aria-label="Collection trend line chart"
      >
        <defs>
          <linearGradient id="biLineArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1b6b4f" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#fbf8ef" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padT + innerH * (1 - ratio);
          const tickVal = Math.round(maxVal * ratio);
          return (
            <g key={ratio}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#d6ddd6"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-[var(--erp-ink-muted)] text-[10px] font-medium"
              >
                {tickVal >= 1000 ? `${Math.round(tickVal / 1000)}k` : tickVal}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#biLineArea)" />
        <path
          d={linePath}
          fill="none"
          stroke="#0f3b2e"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((pt, idx) => {
          const isHovered = hoveredIdx === idx;
          const showXLabel =
            points.length <= 10 ||
            idx === 0 ||
            idx === points.length - 1 ||
            idx % Math.ceil(points.length / 6) === 0;
          return (
            <g key={pt.key}>
              {showXLabel ? (
                <text
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-[var(--erp-ink-muted)] text-[10px] font-semibold"
                >
                  {pt.label}
                </text>
              ) : null}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 6 : 4}
                fill={isHovered ? '#d9a521' : '#3f9a5c'}
                stroke="#ffffff"
                strokeWidth="2"
                className="cursor-pointer transition-all"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          );
        })}
      </svg>

      {activePoint ? (
        <div className="pointer-events-none mt-1 flex items-center justify-between rounded-xl border border-[var(--gold)]/40 bg-[var(--cream)] px-3 py-1.5 text-xs shadow-sm">
          <span className="font-bold text-[var(--g900)]">
            {activePoint.label}
            {activePoint.subtitle ? ` • ${activePoint.subtitle}` : ''}
          </span>
          <span className="font-extrabold text-[var(--g800)]">
            {valueFormatter(activePoint.value)}
          </span>
        </div>
      ) : null}
    </div>
  );
}

export interface BarChart3DItem {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  secondaryLabel?: string;
}

export function BarChart3D({
  items,
  accent = 'forest',
  emptyMessage = 'No records available for the selected filters.',
}: {
  items: BarChart3DItem[];
  accent?: 'forest' | 'gold';
  emptyMessage?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-2xl border border-dashed border-[var(--erp-border-subtle)] bg-[var(--cream)]/60 text-xs font-medium text-[var(--erp-ink-muted)]">
        {emptyMessage}
      </div>
    );
  }

  const maxVal = Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const widthPct = Math.max(
          4,
          Math.min(100, Math.round((item.value / maxVal) * 100)),
        );
        const barGradient =
          accent === 'gold'
            ? 'from-[#d9a521] via-[#c79318] to-[#a8780d]'
            : 'from-[#1b6b4f] via-[#14513d] to-[#0f3b2e]';

        return (
          <div key={item.id} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="truncate font-bold text-[var(--erp-ink)]">
                  {item.label}
                </span>
                {item.secondaryLabel ? (
                  <span className="ml-2 text-[11px] text-[var(--erp-ink-muted)]">
                    {item.secondaryLabel}
                  </span>
                ) : null}
              </div>
              <span className="shrink-0 font-extrabold text-[var(--g900)]">
                {item.displayValue}
              </span>
            </div>
            <div className="h-4 w-full overflow-hidden rounded-full bg-[var(--cream)] p-0.5 shadow-inner">
              <div
                className={`h-full rounded-full bg-gradient-to-b ${barGradient} shadow-[0_2px_0_rgba(15,59,46,0.28)] transition-all duration-500`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

export function DonutDistributionChart({
  slices,
  centerValue,
  centerLabel,
  emptyMessage = 'No distribution records yet.',
}: {
  slices: DonutSlice[];
  centerValue: string;
  centerLabel: string;
  emptyMessage?: string;
}) {
  const total = slices.reduce((acc, s) => acc + s.value, 0);
  if (total === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-[var(--erp-border-subtle)] bg-[var(--cream)]/60 text-xs font-medium text-[var(--erp-ink-muted)]">
        {emptyMessage}
      </div>
    );
  }

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 144 144" className="h-full w-full -rotate-90">
          <circle
            cx="72"
            cy="72"
            r={radius}
            fill="none"
            stroke="#f1ece0"
            strokeWidth="18"
          />
          {slices.map((slice) => {
            if (slice.value <= 0) return null;
            const frac = slice.value / total;
            const dash = frac * circumference;
            const offset = -cumulative * circumference;
            cumulative += frac;
            return (
              <circle
                key={slice.id}
                cx="72"
                cy="72"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth="18"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
                strokeLinecap="butt"
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-lg font-extrabold text-[var(--g900)]">
            {centerValue}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--erp-ink-muted)]">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="w-full space-y-2">
        {slices.map((slice) => {
          const pct = ((slice.value / total) * 100).toFixed(1);
          return (
            <div
              key={slice.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="truncate font-semibold text-[var(--erp-ink)]">
                  {slice.label}
                </span>
              </div>
              <span className="shrink-0 font-bold text-[var(--g900)]">
                {slice.value} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
