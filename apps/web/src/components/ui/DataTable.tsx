'use client';

import * as React from 'react';
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { cn } from '@/lib/utils';
import { EmptyState } from './EmptyState';
import { SelectInput, TextInput } from './FormControls';
import { TableSkeleton } from './Skeleton';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  cell: (row: T) => React.ReactNode;
  className?: string;
}

export interface DataTableFilter<T> {
  key: string;
  allLabel: string;
  options: Array<{ label: string; value: string }>;
  predicate: (row: T, selectedValue: string) => boolean;
}

export interface DataTableProps<T> {
  rows: T[];
  getRowId: (row: T) => string;
  columns: DataTableColumn<T>[];
  searchPlaceholder?: string;
  searchPredicate?: (row: T, query: string) => boolean;
  filters?: DataTableFilter<T>[];
  pageSize?: number;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  resetLabel?: string;
  labels?: {
    showing: string;
    of: string;
    previous: string;
    next: string;
  };
}

export function DataTable<T>({
  rows,
  getRowId,
  columns,
  searchPlaceholder = 'Search...',
  searchPredicate,
  filters = [],
  pageSize = 5,
  loading = false,
  emptyTitle = 'No matching records',
  emptyDescription = 'Try adjusting your search query or filters.',
  resetLabel = 'Reset Filters',
  labels = {
    showing: 'Showing',
    of: 'of',
    previous: 'Previous',
    next: 'Next',
  },
}: DataTableProps<T>) {
  const [query, setQuery] = React.useState('');
  const [filterValues, setFilterValues] = React.useState<Record<string, string>>({});
  const [sortState, setSortState] = React.useState<{
    key: string;
    dir: 'asc' | 'desc';
  } | null>(null);
  const [page, setPage] = React.useState(1);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (q && searchPredicate && !searchPredicate(row, q)) {
        return false;
      }
      for (const filter of filters) {
        const selected = filterValues[filter.key];
        if (selected && selected !== 'ALL' && !filter.predicate(row, selected)) {
          return false;
        }
      }
      return true;
    });
  }, [rows, query, searchPredicate, filters, filterValues]);

  const sorted = React.useMemo(() => {
    if (!sortState) return filtered;
    const col = columns.find((c) => c.key === sortState.key);
    if (!col?.sortValue) return filtered;
    const getVal = col.sortValue;
    return [...filtered].sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv));
      return sortState.dir === 'asc' ? cmp : -cmp;
    });
  }, [filtered, sortState, columns]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = sorted.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  React.useEffect(() => {
    setPage(1);
  }, [query, filterValues]);

  const resetAll = () => {
    setQuery('');
    setFilterValues({});
    setSortState(null);
    setPage(1);
  };

  if (loading) {
    return <TableSkeleton rows={pageSize} />;
  }

  return (
    <div className="erp-glass-card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-[var(--erp-border-subtle)] p-5 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--erp-ink-muted)]"
            aria-hidden="true"
          />
          <TextInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {filters.map((filter) => (
            <SelectInput
              key={filter.key}
              aria-label={filter.allLabel}
              value={filterValues[filter.key] ?? 'ALL'}
              onChange={(e) =>
                setFilterValues((prev) => ({
                  ...prev,
                  [filter.key]: e.target.value,
                }))
              }
              className="w-auto min-w-[140px]"
            >
              <option value="ALL">{filter.allLabel}</option>
              {filter.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SelectInput>
          ))}
        </div>
      </div>

      {pagedRows.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            actionLabel={resetLabel}
            onAction={resetAll}
          />
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)]">
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      className={cn(
                        'px-5 py-3.5 text-xs font-bold tracking-wider text-[var(--erp-ink-muted)] uppercase',
                        col.className,
                      )}
                    >
                      {col.sortable && col.sortValue ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSortState((prev) =>
                              prev?.key === col.key
                                ? {
                                    key: col.key,
                                    dir: prev.dir === 'asc' ? 'desc' : 'asc',
                                  }
                                : { key: col.key, dir: 'asc' },
                            )
                          }
                          className="inline-flex items-center gap-1.5 hover:text-[var(--erp-purple)]"
                        >
                          <span>{col.header}</span>
                          <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                {pagedRows.map((row) => (
                  <tr
                    key={getRowId(row)}
                    className="transition-colors hover:bg-[var(--erp-purple-soft)]/45"
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={cn(
                          'px-5 py-3.5 align-middle text-[var(--erp-ink)]',
                          col.className,
                        )}
                      >
                        {col.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 border-t border-[var(--erp-border-subtle)] px-5 py-3.5 text-xs text-[var(--erp-ink-muted)] sm:flex-row sm:items-center sm:justify-between">
            <span>
              {labels.showing} {(safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, sorted.length)} {labels.of}{' '}
              {sorted.length}
            </span>
            <div className="flex items-center gap-2">
              <DimensionalButton
                variant="cream"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {labels.previous}
              </DimensionalButton>
              <span className="px-2 font-semibold text-[var(--erp-ink)]">
                {safePage} / {totalPages}
              </span>
              <DimensionalButton
                variant="cream"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                {labels.next}
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </DimensionalButton>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
