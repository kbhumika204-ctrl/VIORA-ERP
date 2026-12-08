'use client';

import * as React from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  GraduationCap,
  IndianRupee,
  Printer,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import { SummaryStatGrid } from '@/components/phase3/SummaryStatGrid';
import {
  Badge,
  ErrorState,
  FormField,
  SelectInput,
  TextInput,
} from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import {
  BarChart3D,
  DonutDistributionChart,
  InteractiveLineChart,
} from './BiCharts';
import type {
  BranchComparisonRow,
  ReportExportJobStatus,
  ReportsOverviewResponse,
} from './types';

function formatInr(rupees: number): string {
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

const COURSE_DONUT_COLORS = [
  '#0f3b2e',
  '#d9a521',
  '#3f9a5c',
  '#9cc63b',
  '#1b6b4f',
  '#f4d77a',
];

export function ReportsBiPage() {
  const { apiFetch, apiDownload } = useAuth();
  const { pushToast } = useToast();

  const [data, setData] = React.useState<ReportsOverviewResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Global Filters
  const [academicYear, setAcademicYear] = React.useState('');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [branchId, setBranchId] = React.useState('');
  const [courseId, setCourseId] = React.useState('');
  const [batchId, setBatchId] = React.useState('');
  const [counselorId, setCounselorId] = React.useState('');
  const [facultyId, setFacultyId] = React.useState('');

  // Local search & sort for branch & counselor tables
  const [branchSearch, setBranchSearch] = React.useState('');
  const [branchSortKey, setBranchSortKey] = React.useState<
    'revenueRupees' | 'admissionsCount' | 'conversionRatePct' | 'attendanceRatePct'
  >('revenueRupees');
  const [counselorSearch, setCounselorSearch] = React.useState('');

  // Drill-down modal state
  const [drilldownBranch, setDrilldownBranch] =
    React.useState<BranchComparisonRow | null>(null);

  // Pagination
  const [duesPage, setDuesPage] = React.useState(1);
  const [absenteeismPage, setAbsenteeismPage] = React.useState(1);

  // Chart toggles
  const [trendMode, setTrendMode] = React.useState<'monthly' | 'daily'>(
    'monthly',
  );
  const [admTrendMode, setAdmTrendMode] = React.useState<'monthly' | 'yearly'>(
    'monthly',
  );

  // Exports
  const [exportingFormat, setExportingFormat] = React.useState<
    'xlsx' | 'pdf' | null
  >(null);
  const [bgJob, setBgJob] = React.useState<ReportExportJobStatus | null>(null);

  const buildQueryString = React.useCallback(
    (extra?: Record<string, string>) => {
      const params = new URLSearchParams();
      if (academicYear) params.set('academicYear', academicYear);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      if (branchId) params.set('branchId', branchId);
      if (courseId) params.set('courseId', courseId);
      if (batchId) params.set('batchId', batchId);
      if (counselorId) params.set('counselorId', counselorId);
      if (facultyId) params.set('facultyId', facultyId);
      params.set('duesPage', String(duesPage));
      params.set('duesPageSize', '8');
      params.set('absenteeismPage', String(absenteeismPage));
      params.set('absenteeismPageSize', '8');
      if (extra) {
        Object.entries(extra).forEach(([k, v]) => params.set(k, v));
      }
      return params.toString();
    },
    [
      academicYear,
      dateFrom,
      dateTo,
      branchId,
      courseId,
      batchId,
      counselorId,
      facultyId,
      duesPage,
      absenteeismPage,
    ],
  );

  const loadReports = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryString();
      const res = await apiFetch<ReportsOverviewResponse>(
        `/reports/overview?${qs}`,
      );
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load Analytics & Reports.',
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, buildQueryString]);

  React.useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleResetFilters = () => {
    setAcademicYear('');
    setDateFrom('');
    setDateTo('');
    setBranchId('');
    setCourseId('');
    setBatchId('');
    setCounselorId('');
    setFacultyId('');
    setDuesPage(1);
    setAbsenteeismPage(1);
  };

  const handleDirectExport = async (format: 'xlsx' | 'pdf') => {
    setExportingFormat(format);
    try {
      const qs = buildQueryString({ format });
      const stamp = new Date().toISOString().slice(0, 10);
      await apiDownload(
        `/reports/export?${qs}`,
        `viora-analytics-report-${stamp}.${format}`,
      );
      pushToast({
        variant: 'success',
        title: `${format.toUpperCase()} Report Downloaded`,
        description:
          'Exported figures match your active on-screen filters and scope.',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Export failed',
        description:
          err instanceof Error ? err.message : 'Unable to export report.',
      });
    } finally {
      setExportingFormat(null);
    }
  };

  const handleQueueBackgroundExport = async (format: 'xlsx' | 'pdf') => {
    try {
      const qs = buildQueryString({ format });
      const created = await apiFetch<ReportExportJobStatus>(
        `/reports/exports?${qs}`,
        { method: 'POST' },
      );
      setBgJob(created);
      pushToast({
        variant: 'info',
        title: 'Background export queued',
        description: `Preparing ${created.filename}...`,
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Could not queue export',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    }
  };

  React.useEffect(() => {
    if (!bgJob || (bgJob.status !== 'QUEUED' && bgJob.status !== 'PROCESSING')) {
      return;
    }
    const timer = window.setInterval(async () => {
      try {
        const next = await apiFetch<ReportExportJobStatus>(
          `/reports/exports/${bgJob.jobId}`,
        );
        setBgJob(next);
        if (next.status === 'COMPLETED') {
          window.clearInterval(timer);
          await apiDownload(
            `/reports/exports/${next.jobId}/download`,
            next.filename,
          );
          pushToast({
            variant: 'success',
            title: 'Background export ready',
            description: `${next.filename} downloaded.`,
          });
        } else if (next.status === 'FAILED') {
          window.clearInterval(timer);
          pushToast({
            variant: 'error',
            title: 'Background export failed',
            description: next.error ?? 'Unknown error',
          });
        }
      } catch {
        window.clearInterval(timer);
      }
    }, 600);
    return () => window.clearInterval(timer);
  }, [bgJob, apiFetch, apiDownload, pushToast]);

  const executiveKpiItems = React.useMemo(() => {
    if (!data) return [];
    if (data.executiveOverview) {
      const ex = data.executiveOverview;
      return [
        {
          id: 'ex-branches',
          label: 'Total Branches',
          value: ex.totalBranches,
          hint: 'Active campuses in scope',
          icon: Building2,
          tone: 'white' as const,
        },
        {
          id: 'ex-enquiries',
          label: 'Total Enquiries',
          value: ex.totalEnquiries,
          hint: `${data.admissions?.openInquiries ?? 0} open leads`,
          icon: Users,
          tone: 'white' as const,
        },
        {
          id: 'ex-admissions',
          label: 'Total Admissions',
          value: ex.totalAdmissions,
          hint: `${data.admissions?.confirmedAdmissions ?? 0} confirmed`,
          icon: GraduationCap,
          tone: 'white' as const,
        },
        {
          id: 'ex-students',
          label: 'Active Students',
          value: ex.totalStudents,
          hint: 'Enrolled across active batches',
          icon: Users,
          tone: 'white' as const,
        },
        {
          id: 'ex-revenue',
          label: 'Total Revenue',
          value: formatInr(ex.totalRevenueRupees),
          hint: `Today: ${formatInr(data.finance?.todayCollectionRupees ?? 0)}`,
          icon: IndianRupee,
          tone: 'navy' as const,
        },
        {
          id: 'ex-pending',
          label: 'Pending Fees',
          value: formatInr(ex.pendingFeesRupees),
          hint: `Overdue: ${formatInr(data.finance?.overdueFeesRupees ?? 0)}`,
          icon: Clock,
          tone: 'white' as const,
        },
        {
          id: 'ex-conversion',
          label: 'Conversion Rate',
          value: `${ex.overallConversionRatePct}%`,
          hint: `${data.admissions?.convertedInquiries ?? 0} converted`,
          icon: TrendingUp,
          tone: 'white' as const,
        },
        {
          id: 'ex-attendance',
          label: 'Avg Attendance',
          value: `${ex.averageAttendancePct}%`,
          hint: `${data.attendance?.totalSessions ?? 0} sessions recorded`,
          icon: ClipboardCheck,
          tone: 'white' as const,
        },
      ];
    }

    // Role-scoped KPIs for Counselor / Faculty / Accountant
    const items = [];
    if (data.finance) {
      items.push(
        {
          id: 'bi-total-col',
          label: 'Total Collection',
          value: formatInr(data.finance.totalCollectionRupees),
          hint: `Today: ${formatInr(data.finance.todayCollectionRupees)}`,
          icon: IndianRupee,
          tone: 'navy' as const,
        },
        {
          id: 'bi-pending-dues',
          label: 'Pending Fees & Dues',
          value: formatInr(data.finance.pendingFeesRupees),
          hint: `Overdue: ${formatInr(data.finance.overdueFeesRupees)}`,
          icon: Clock,
          tone: 'white' as const,
        },
      );
    }
    if (data.admissions) {
      items.push({
        id: 'bi-conversion',
        label: 'Inquiry Conversion',
        value: `${data.admissions.conversionRatioPct}%`,
        hint: `${data.admissions.convertedInquiries}/${data.admissions.totalInquiries} inquiries`,
        icon: TrendingUp,
        tone: 'white' as const,
      });
    }
    if (data.attendance) {
      items.push({
        id: 'bi-attendance',
        label: 'Attendance Rate',
        value: `${data.attendance.overallAttendancePct}%`,
        hint: `${data.attendance.totalSessions} sessions`,
        icon: ClipboardCheck,
        tone: 'white' as const,
      });
    }
    return items;
  }, [data]);

  const filteredBranches = React.useMemo(() => {
    if (!data?.branchComparison) return [];
    const q = branchSearch.trim().toLowerCase();
    return [...data.branchComparison]
      .filter((b) =>
        `${b.branchCode} ${b.branchName}`.toLowerCase().includes(q),
      )
      .sort((a, b) => b[branchSortKey] - a[branchSortKey]);
  }, [data?.branchComparison, branchSearch, branchSortKey]);

  const filteredCounselors = React.useMemo(() => {
    if (!data?.admissions?.counselorWise) return [];
    const q = counselorSearch.trim().toLowerCase();
    return data.admissions.counselorWise.filter((c) =>
      c.counselorName.toLowerCase().includes(q),
    );
  }, [data?.admissions?.counselorWise, counselorSearch]);

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <SectionHeader
          eyebrow="VIORA • Centralized Analytics & Performance Dashboard"
          title="Analytics & Reports"
          description={
            data?.scopeDescription ??
            'Consolidated real-time analytics across branches, admissions, revenue, counselors, faculty, and student progress.'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <DimensionalButton
                variant="cream"
                size="sm"
                onClick={() => void loadReports()}
                disabled={loading}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                />
                Refresh
              </DimensionalButton>
              <DimensionalButton
                variant="cream"
                size="sm"
                onClick={() => void handleDirectExport('xlsx')}
                disabled={exportingFormat !== null || !data}
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--g800)]" />
                {exportingFormat === 'xlsx' ? 'Exporting...' : 'Export Excel'}
              </DimensionalButton>
              <DimensionalButton
                variant="purple"
                size="sm"
                onClick={() => void handleDirectExport('pdf')}
                disabled={exportingFormat !== null || !data}
              >
                <FileText className="h-3.5 w-3.5" />
                {exportingFormat === 'pdf' ? 'Exporting...' : 'Export PDF'}
              </DimensionalButton>
              <DimensionalButton
                variant="coral"
                size="sm"
                onClick={() => void handleQueueBackgroundExport('xlsx')}
                disabled={!data}
              >
                <Download className="h-3.5 w-3.5" />
                Async Job
              </DimensionalButton>
              <DimensionalButton
                variant="cream"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </DimensionalButton>
            </div>
          }
        />
      </div>

      {/* Print-only executive header */}
      <div className="hidden border-b-2 border-[var(--g900)] pb-3 print:block">
        <h1 className="text-xl font-extrabold text-[var(--g900)]">
          {data?.tenantName ?? 'VIORA ERP'} — Analytics & Reports
        </h1>
        <p className="text-xs text-[var(--erp-ink-muted)]">
          Role: {data?.viewerRole} • Scope: {data?.scopeDescription} •
          Generated: {data?.generatedAt.slice(0, 19).replace('T', ' ')}
        </p>
      </div>

      {/* Global Filters Bar */}
      <SurfaceCard elevation="pop" className="space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--g900)]">
            <Filter className="h-3.5 w-3.5 text-[var(--gold)]" />
            <span>Global Analytics Filters</span>
            {data ? <Badge variant="success">{data.viewerRole}</Badge> : null}
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs font-semibold text-[var(--g800)] underline hover:text-[var(--g900)]"
          >
            Reset All Filters
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
          <FormField id="bi-ay" label="Academic Year">
            <SelectInput
              id="bi-ay"
              value={academicYear}
              onChange={(e) => {
                setAcademicYear(e.target.value);
                setDuesPage(1);
                setAbsenteeismPage(1);
              }}
            >
              <option value="">All Years</option>
              {(data?.filters.academicYears ?? ['2025-26', '2026-27', '2027-28']).map(
                (ay) => (
                  <option key={ay} value={ay}>
                    AY {ay}
                  </option>
                ),
              )}
            </SelectInput>
          </FormField>

          <FormField id="bi-date-from" label="Date From">
            <TextInput
              id="bi-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setDuesPage(1);
                setAbsenteeismPage(1);
              }}
            />
          </FormField>

          <FormField id="bi-date-to" label="Date To">
            <TextInput
              id="bi-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setDuesPage(1);
                setAbsenteeismPage(1);
              }}
            />
          </FormField>

          <FormField id="bi-branch" label="Branch">
            <SelectInput
              id="bi-branch"
              aria-label="Filter by branch"
              value={branchId}
              disabled={!data?.capabilities.canFilterAllBranches}
              onChange={(e) => {
                setBranchId(e.target.value);
                setBatchId('');
                setDuesPage(1);
                setAbsenteeismPage(1);
              }}
            >
              {data?.capabilities.canFilterAllBranches ? (
                <option value="">All Branches</option>
              ) : null}
              {data?.filters.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField id="bi-course" label="Course">
            <SelectInput
              id="bi-course"
              aria-label="Filter by course"
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setBatchId('');
                setDuesPage(1);
                setAbsenteeismPage(1);
              }}
            >
              <option value="">All Courses</option>
              {data?.filters.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField id="bi-batch" label="Batch">
            <SelectInput
              id="bi-batch"
              aria-label="Filter by batch"
              value={batchId}
              onChange={(e) => {
                setBatchId(e.target.value);
                setDuesPage(1);
                setAbsenteeismPage(1);
              }}
            >
              <option value="">All Batches</option>
              {data?.filters.batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </SelectInput>
          </FormField>

          {data?.capabilities.canViewAdmissions ? (
            <FormField id="bi-counselor" label="Counselor">
              <SelectInput
                id="bi-counselor"
                aria-label="Filter by counselor"
                value={counselorId}
                onChange={(e) => {
                  setCounselorId(e.target.value);
                  setDuesPage(1);
                }}
              >
                <option value="">All Counselors</option>
                {data.filters.counselors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          ) : null}

          {data?.capabilities.canViewAttendance ? (
            <FormField id="bi-faculty" label="Faculty">
              <SelectInput
                id="bi-faculty"
                aria-label="Filter by faculty"
                value={facultyId}
                onChange={(e) => {
                  setFacultyId(e.target.value);
                  setAbsenteeismPage(1);
                }}
              >
                <option value="">All Faculty</option>
                {data.filters.faculty.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          ) : null}
        </div>

        {bgJob ? (
          <div className="flex items-center justify-between rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--cream)] px-3 py-2 text-xs">
            <span>
              Background Job <strong>{bgJob.filename}</strong>:{' '}
              <Badge
                variant={
                  bgJob.status === 'COMPLETED'
                    ? 'success'
                    : bgJob.status === 'FAILED'
                      ? 'coral'
                      : 'warning'
                }
              >
                {bgJob.status}
              </Badge>
            </span>
            {bgJob.status === 'COMPLETED' ? (
              <button
                type="button"
                className="font-bold text-[var(--g800)] underline"
                onClick={() =>
                  void apiDownload(
                    `/reports/exports/${bgJob.jobId}/download`,
                    bgJob.filename,
                  )
                }
              >
                Download Again
              </button>
            ) : null}
          </div>
        ) : null}
      </SurfaceCard>

      {error ? (
        <ErrorState
          title="Could not load analytics"
          description={error}
          onRetry={() => void loadReports()}
        />
      ) : null}

      {/* SECTION 0: 8-KPI CENTRALIZED OVERVIEW */}
      {executiveKpiItems.length > 0 ? (
        <SummaryStatGrid items={executiveKpiItems} />
      ) : null}

      {/* SECTION 1: BRANCH-WISE ANALYTICS & COMPARISON */}
      {data?.branchComparison && data.branchComparison.length > 0 ? (
        <div className="space-y-5">
          {data.branchHighlights ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SurfaceCard elevation="pop" className="space-y-1">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--g700)]">
                  <Award className="h-3.5 w-3.5 text-[var(--gold)]" />
                  Best Performing Branch
                </p>
                <p className="text-sm font-extrabold text-[var(--g900)]">
                  {data.branchHighlights.bestPerformingBranch
                    ? `${data.branchHighlights.bestPerformingBranch.branchCode} — ${data.branchHighlights.bestPerformingBranch.branchName}`
                    : '—'}
                </p>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  {data.branchHighlights.bestPerformingBranch
                    ? `Revenue ${formatInr(data.branchHighlights.bestPerformingBranch.revenueRupees)} • ${data.branchHighlights.bestPerformingBranch.conversionRatePct}% conv.`
                    : 'Insufficient data'}
                </p>
              </SurfaceCard>

              <SurfaceCard elevation="pop" className="space-y-1">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--erp-ink-muted)]">
                  <TrendingDown className="h-3.5 w-3.5 text-amber-600" />
                  Lowest Performing Branch
                </p>
                <p className="text-sm font-extrabold text-[var(--g900)]">
                  {data.branchHighlights.lowestPerformingBranch
                    ? `${data.branchHighlights.lowestPerformingBranch.branchCode} — ${data.branchHighlights.lowestPerformingBranch.branchName}`
                    : 'Single branch active'}
                </p>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  {data.branchHighlights.lowestPerformingBranch
                    ? `Revenue ${formatInr(data.branchHighlights.lowestPerformingBranch.revenueRupees)}`
                    : 'Add 2+ branches to compare'}
                </p>
              </SurfaceCard>

              <SurfaceCard elevation="pop" className="space-y-1">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--g700)]">
                  <TrendingUp className="h-3.5 w-3.5 text-[var(--g500)]" />
                  Branches Showing Growth
                </p>
                <p className="text-sm font-extrabold text-[var(--g900)]">
                  {data.branchHighlights.growingBranches.length} Branch(es)
                </p>
                <p className="truncate text-xs text-[var(--erp-ink-muted)]">
                  {data.branchHighlights.growingBranches
                    .map((b) => `${b.branchCode} (+${b.growthPct}%)`)
                    .join(', ') || 'No positive 30d admission growth yet'}
                </p>
              </SurfaceCard>

              <SurfaceCard elevation="pop" className="space-y-1">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-red-700">
                  <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                  Requiring Attention
                </p>
                <p className="text-sm font-extrabold text-[var(--g900)]">
                  {data.branchHighlights.attentionBranches.length} Branch(es)
                </p>
                <p className="truncate text-xs text-[var(--erp-ink-muted)]">
                  {data.branchHighlights.attentionBranches
                    .map((b) => b.branchCode)
                    .join(', ') || 'All branches healthy'}
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          <SurfaceCard elevation="pop" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[var(--g900)]">
                  Branch-Wise Performance Comparison
                </h3>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  Click any branch row to inspect detailed drill-down metrics
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--erp-ink-muted)]" />
                  <TextInput
                    placeholder="Search branch..."
                    value={branchSearch}
                    onChange={(e) => setBranchSearch(e.target.value)}
                    className="pl-8 text-xs"
                  />
                </div>
                <SelectInput
                  aria-label="Sort branches by"
                  value={branchSortKey}
                  onChange={(e) =>
                    setBranchSortKey(
                      e.target.value as typeof branchSortKey,
                    )
                  }
                  className="w-auto text-xs"
                >
                  <option value="revenueRupees">Sort by Revenue</option>
                  <option value="admissionsCount">Sort by Admissions</option>
                  <option value="conversionRatePct">Sort by Conversion %</option>
                  <option value="attendanceRatePct">Sort by Attendance %</option>
                </SelectInput>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)]">
                    <th className="py-2 pr-3 font-bold">Branch</th>
                    <th className="py-2 pr-3 font-bold">Enquiries</th>
                    <th className="py-2 pr-3 font-bold">Admissions</th>
                    <th className="py-2 pr-3 font-bold">Conv. %</th>
                    <th className="py-2 pr-3 font-bold">Revenue</th>
                    <th className="py-2 pr-3 font-bold">Pending</th>
                    <th className="py-2 pr-3 font-bold">Students</th>
                    <th className="py-2 pr-3 font-bold">Attendance</th>
                    <th className="py-2 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                  {filteredBranches.map((b) => (
                    <tr
                      key={b.branchId}
                      onClick={() => setDrilldownBranch(b)}
                      className="cursor-pointer transition hover:bg-[var(--cream)]/70"
                    >
                      <td className="py-2.5 pr-3">
                        <p className="font-bold text-[var(--g900)]">
                          {b.branchCode} — {b.branchName}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">
                        {b.enquiriesCount}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">
                        {b.admissionsCount}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-[var(--g800)]">
                        {b.conversionRatePct}%
                      </td>
                      <td className="py-2.5 pr-3 font-extrabold text-[var(--g900)]">
                        {formatInr(b.revenueRupees)}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-amber-700">
                        {formatInr(b.pendingFeesRupees)}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">
                        {b.activeStudentsCount}
                      </td>
                      <td className="py-2.5 pr-3 font-bold">
                        {b.attendanceRatePct}%
                      </td>
                      <td className="py-2.5">
                        <Badge
                          variant={b.needsAttention ? 'coral' : 'success'}
                        >
                          {b.needsAttention ? 'Attention' : 'Healthy'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        </div>
      ) : null}

      {/* SECTION 2: FINANCIAL ANALYTICS */}
      {data?.finance ? (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-12">
            <SurfaceCard elevation="pop" className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-[var(--g900)]">
                    Collection Trends
                  </h3>
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    Verified approved payments excluding reversed receipts
                  </p>
                </div>
                <div className="flex rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--cream)] p-0.5 print:hidden">
                  <button
                    type="button"
                    onClick={() => setTrendMode('monthly')}
                    className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                      trendMode === 'monthly'
                        ? 'bg-[var(--g900)] text-white'
                        : 'text-[var(--erp-ink-muted)]'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrendMode('daily')}
                    className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                      trendMode === 'daily'
                        ? 'bg-[var(--g900)] text-white'
                        : 'text-[var(--erp-ink-muted)]'
                    }`}
                  >
                    Daily
                  </button>
                </div>
              </div>

              <InteractiveLineChart
                data={
                  trendMode === 'monthly'
                    ? data.finance.monthlyCollection.map((m) => ({
                        key: m.monthKey,
                        label: m.label,
                        value: m.totalRupees,
                        subtitle: `${m.paymentCount} payments`,
                      }))
                    : data.finance.dailyCollection.map((d) => ({
                        key: d.date,
                        label: d.label,
                        value: d.totalRupees,
                        subtitle: `${d.paymentCount} payments`,
                      }))
                }
                valueFormatter={formatInr}
              />
            </SurfaceCard>

            <SurfaceCard elevation="pop" className="lg:col-span-5 space-y-4">
              <div>
                <h3 className="text-base font-extrabold text-[var(--g900)]">
                  Branch-Wise Collection
                </h3>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  Collected vs. pending dues per branch
                </p>
              </div>
              <BarChart3D
                accent="forest"
                items={data.finance.branchWiseCollection.map((b) => ({
                  id: b.branchId,
                  label: `${b.branchCode} — ${b.branchName}`,
                  secondaryLabel: `Pending ${formatInr(b.pendingRupees)}`,
                  value: b.totalRupees,
                  displayValue: formatInr(b.totalRupees),
                }))}
              />
            </SurfaceCard>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            <SurfaceCard elevation="pop" className="lg:col-span-5 space-y-4">
              <div>
                <h3 className="text-base font-extrabold text-[var(--g900)]">
                  Course-Wise Collection
                </h3>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  Revenue distribution across active courses
                </p>
              </div>
              <BarChart3D
                accent="gold"
                items={data.finance.courseWiseCollection.map((c) => ({
                  id: c.courseId,
                  label: `${c.courseCode} — ${c.courseName}`,
                  secondaryLabel: `${c.admissionCount} admissions`,
                  value: c.totalRupees,
                  displayValue: formatInr(c.totalRupees),
                }))}
              />
            </SurfaceCard>

            <SurfaceCard elevation="pop" className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-[var(--g900)]">
                    Pending Fees & Dues
                  </h3>
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    {data.finance.pendingDues.total} student admission(s) with
                    outstanding balance
                  </p>
                </div>
                <Badge variant="warning">
                  Overdue: {data.finance.overdueInstallmentsCount}
                </Badge>
              </div>

              {data.finance.pendingDues.items.length === 0 ? (
                <p className="rounded-xl bg-[var(--cream)] p-4 text-xs font-medium text-[var(--erp-ink-muted)]">
                  No pending fees found for the selected filters.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)]">
                        <th className="py-2 pr-2 font-bold">Student</th>
                        <th className="py-2 pr-2 font-bold">Course / Batch</th>
                        <th className="py-2 pr-2 font-bold">Pending</th>
                        <th className="py-2 font-bold">Next Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                      {data.finance.pendingDues.items.map((due) => (
                        <tr key={due.admissionId}>
                          <td className="py-2 pr-2">
                            <p className="font-bold text-[var(--erp-ink)]">
                              {due.studentName}
                            </p>
                            <p className="text-[11px] text-[var(--erp-ink-muted)]">
                              {due.admissionNumber} • {due.branchCode}
                            </p>
                          </td>
                          <td className="py-2 pr-2">
                            <p className="font-semibold text-[var(--erp-ink)]">
                              {due.courseName}
                            </p>
                            <p className="text-[11px] text-[var(--erp-ink-muted)]">
                              Batch {due.batchCode}
                            </p>
                          </td>
                          <td className="py-2 pr-2 font-extrabold text-[var(--g900)]">
                            {formatInr(due.pendingRupees)}
                            {due.overdueInstallments > 0 ? (
                              <span className="ml-1.5 inline-block rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                {due.overdueInstallments} overdue
                              </span>
                            ) : null}
                          </td>
                          <td className="py-2 text-[var(--erp-ink-muted)]">
                            {due.nextDueDate ?? '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {data.finance.pendingDues.totalPages > 1 ? (
                <div className="flex items-center justify-between pt-2 text-xs print:hidden">
                  <span className="text-[var(--erp-ink-muted)]">
                    Page {data.finance.pendingDues.page} of{' '}
                    {data.finance.pendingDues.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <DimensionalButton
                      variant="cream"
                      size="sm"
                      disabled={duesPage <= 1}
                      onClick={() => setDuesPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </DimensionalButton>
                    <DimensionalButton
                      variant="cream"
                      size="sm"
                      disabled={
                        duesPage >= data.finance.pendingDues.totalPages
                      }
                      onClick={() => setDuesPage((p) => p + 1)}
                    >
                      Next
                    </DimensionalButton>
                  </div>
                </div>
              ) : null}
            </SurfaceCard>
          </div>
        </div>
      ) : null}

      {/* SECTION 3: ADMISSIONS, TRENDS, SOURCES & COUNSELOR PERFORMANCE */}
      {data?.admissions ? (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-12">
            <SurfaceCard elevation="pop" className="lg:col-span-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-[var(--g900)]">
                    Admission Conversion Funnel
                  </h3>
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    Stage progression & drop-offs
                  </p>
                </div>
                <Badge variant="success">
                  {data.admissions.conversionRatioPct}% Conv.
                </Badge>
              </div>

              <div className="space-y-2.5">
                {data.admissions.funnel.map((stage, idx) => (
                  <div key={stage.stage} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[var(--erp-ink)]">
                        {idx + 1}. {stage.label}
                      </span>
                      <span className="font-extrabold text-[var(--g900)]">
                        {stage.count} ({stage.percentage}%)
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--cream)]">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(4, stage.percentage)}%`,
                          backgroundColor:
                            stage.stage === 'CONVERTED'
                              ? '#3f9a5c'
                              : stage.stage === 'LOST'
                                ? '#b91c1c'
                                : '#0f3b2e',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </SurfaceCard>

            <SurfaceCard elevation="pop" className="lg:col-span-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-[var(--g900)]">
                    Enquiry vs Admission Trends
                  </h3>
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    Admissions over time
                  </p>
                </div>
                <div className="flex rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--cream)] p-0.5 print:hidden">
                  <button
                    type="button"
                    onClick={() => setAdmTrendMode('monthly')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      admTrendMode === 'monthly'
                        ? 'bg-[var(--g900)] text-white'
                        : 'text-[var(--erp-ink-muted)]'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdmTrendMode('yearly')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      admTrendMode === 'yearly'
                        ? 'bg-[var(--g900)] text-white'
                        : 'text-[var(--erp-ink-muted)]'
                    }`}
                  >
                    Yearly
                  </button>
                </div>
              </div>
              <InteractiveLineChart
                data={(admTrendMode === 'monthly'
                  ? data.admissions.monthlyTrends
                  : data.admissions.yearlyTrends
                ).map((p) => ({
                  key: p.periodKey,
                  label: p.label,
                  value: p.admissions,
                  subtitle: `${p.enquiries} enquiries (${p.conversionPct}% conv.)`,
                }))}
                valueFormatter={(v) => `${v} adm`}
                emptyMessage="No admission trend data for selected filters."
              />
            </SurfaceCard>

            <SurfaceCard elevation="pop" className="lg:col-span-4 space-y-4">
              <div>
                <h3 className="text-base font-extrabold text-[var(--g900)]">
                  Admission Source Analysis
                </h3>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  Enquiries & conversions by source
                </p>
              </div>
              <BarChart3D
                accent="gold"
                items={data.admissions.sourceAnalysis.map((s) => ({
                  id: s.source,
                  label: s.label,
                  secondaryLabel: `${s.convertedCount} converted (${s.conversionRatePct}%)`,
                  value: s.enquiriesCount,
                  displayValue: `${s.enquiriesCount} enq`,
                }))}
              />
            </SurfaceCard>
          </div>

          {/* Counselor Performance Table */}
          <SurfaceCard elevation="pop" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[var(--g900)]">
                  Counselor Performance Analytics
                </h3>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  Assigned enquiries, follow-ups, conversions, and attributed
                  fee collections
                </p>
              </div>
              <div className="relative print:hidden">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--erp-ink-muted)]" />
                <TextInput
                  placeholder="Search counselor..."
                  value={counselorSearch}
                  onChange={(e) => setCounselorSearch(e.target.value)}
                  className="pl-8 text-xs"
                />
              </div>
            </div>

            {filteredCounselors.length === 0 ? (
              <p className="rounded-xl bg-[var(--cream)] p-4 text-xs text-[var(--erp-ink-muted)]">
                No counselor performance records found.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)]">
                      <th className="py-2 pr-3 font-bold">Counselor</th>
                      <th className="py-2 pr-3 font-bold">Assigned</th>
                      <th className="py-2 pr-3 font-bold">Handled</th>
                      <th className="py-2 pr-3 font-bold">Follow-Ups</th>
                      <th className="py-2 pr-3 font-bold">Pending</th>
                      <th className="py-2 pr-3 font-bold">Conversions</th>
                      <th className="py-2 pr-3 font-bold">Conv. %</th>
                      <th className="py-2 pr-3 font-bold">Fees Collected</th>
                      <th className="py-2 font-bold">Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                    {filteredCounselors.map((c) => (
                      <tr key={c.counselorId}>
                        <td className="py-2 pr-3 font-bold text-[var(--g900)]">
                          {c.counselorName}
                        </td>
                        <td className="py-2 pr-3">{c.totalInquiries}</td>
                        <td className="py-2 pr-3">{c.enquiriesHandled}</td>
                        <td className="py-2 pr-3">{c.followUpsCompleted}</td>
                        <td className="py-2 pr-3">
                          <Badge
                            variant={
                              c.pendingFollowUps > 0 ? 'warning' : 'cream'
                            }
                          >
                            {c.pendingFollowUps}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3 font-bold">
                          {c.admissionsCount}
                        </td>
                        <td className="py-2 pr-3 font-extrabold text-[var(--g800)]">
                          {c.conversionRatePct}%
                        </td>
                        <td className="py-2 pr-3 font-bold text-[var(--g900)]">
                          {formatInr(c.feesCollectedRupees)}
                        </td>
                        <td className="py-2 text-amber-700">
                          {formatInr(c.outstandingFeesRupees)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SurfaceCard>
        </div>
      ) : null}

      {/* SECTION 4: ATTENDANCE, FACULTY WORKLOAD & STUDENT PROGRESS */}
      {data?.attendance || data?.facultyAnalytics || data?.studentProgress ? (
        <div className="space-y-5">
          {data.attendance ? (
            <div className="grid gap-5 lg:grid-cols-12">
              <SurfaceCard elevation="pop" className="lg:col-span-4 space-y-4">
                <div>
                  <h3 className="text-base font-extrabold text-[var(--g900)]">
                    Attendance Analytics
                  </h3>
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    Approved attendance sessions breakdown
                  </p>
                </div>
                <DonutDistributionChart
                  centerValue={`${data.attendance.overallAttendancePct}%`}
                  centerLabel="Present Rate"
                  slices={[
                    {
                      id: 'present',
                      label: 'Present',
                      value: data.attendance.presentCount,
                      color: '#1b6b4f',
                    },
                    {
                      id: 'absent',
                      label: 'Absent',
                      value: data.attendance.absentCount,
                      color: '#c2410c',
                    },
                    {
                      id: 'leave',
                      label: 'On Leave',
                      value: data.attendance.leaveCount,
                      color: '#d9a521',
                    },
                  ]}
                />
              </SurfaceCard>

              <SurfaceCard elevation="pop" className="lg:col-span-4 space-y-4">
                <div>
                  <h3 className="text-base font-extrabold text-[var(--g900)]">
                    Batch-Wise Attendance
                  </h3>
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    Attendance percentage across active batches
                  </p>
                </div>
                <BarChart3D
                  accent="forest"
                  items={data.attendance.batchWise.map((b) => ({
                    id: b.batchId,
                    label: `${b.batchCode} — ${b.batchName}`,
                    secondaryLabel: `${b.sessionsCount} sessions • ${b.facultyName}`,
                    value: b.attendanceRatePct,
                    displayValue: `${b.attendanceRatePct}%`,
                  }))}
                />
              </SurfaceCard>

              <SurfaceCard elevation="pop" className="lg:col-span-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-extrabold text-[var(--g900)]">
                      Student-Wise Absenteeism
                    </h3>
                    <p className="text-xs text-[var(--erp-ink-muted)]">
                      Sorted by highest absence rate
                    </p>
                  </div>
                  <Badge variant="cream">
                    {data.attendance.studentAbsenteeism.total} students
                  </Badge>
                </div>

                {data.attendance.studentAbsenteeism.items.length === 0 ? (
                  <p className="rounded-xl bg-[var(--cream)] p-4 text-xs font-medium text-[var(--erp-ink-muted)]">
                    No attendance marks recorded for the selected filters.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.attendance.studentAbsenteeism.items.map((stu) => (
                      <div
                        key={`${stu.studentUserId}-${stu.batchCode}`}
                        className="flex items-center justify-between rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--cream)]/50 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[var(--erp-ink)]">
                            {stu.studentName}
                          </p>
                          <p className="text-[11px] text-[var(--erp-ink-muted)]">
                            {stu.batchCode} • {stu.absentCount}/
                            {stu.totalSessions} absent
                          </p>
                        </div>
                        <Badge
                          variant={
                            stu.absenteeismRatePct >= 25
                              ? 'coral'
                              : stu.absenteeismRatePct > 0
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {stu.absenteeismRatePct}%
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}

                {data.attendance.studentAbsenteeism.totalPages > 1 ? (
                  <div className="flex items-center justify-between pt-2 text-xs print:hidden">
                    <span className="text-[var(--erp-ink-muted)]">
                      Page {data.attendance.studentAbsenteeism.page} of{' '}
                      {data.attendance.studentAbsenteeism.totalPages}
                    </span>
                    <div className="flex gap-2">
                      <DimensionalButton
                        variant="cream"
                        size="sm"
                        disabled={absenteeismPage <= 1}
                        onClick={() =>
                          setAbsenteeismPage((p) => Math.max(1, p - 1))
                        }
                      >
                        Previous
                      </DimensionalButton>
                      <DimensionalButton
                        variant="cream"
                        size="sm"
                        disabled={
                          absenteeismPage >=
                          data.attendance.studentAbsenteeism.totalPages
                        }
                        onClick={() => setAbsenteeismPage((p) => p + 1)}
                      >
                        Next
                      </DimensionalButton>
                    </div>
                  </div>
                ) : null}
              </SurfaceCard>
            </div>
          ) : null}

          {data.facultyAnalytics || data.studentProgress ? (
            <div className="grid gap-5 lg:grid-cols-12">
              {data.facultyAnalytics ? (
                <SurfaceCard elevation="pop" className="lg:col-span-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-extrabold text-[var(--g900)]">
                        Faculty Workload & Delivery
                      </h3>
                      <p className="text-xs text-[var(--erp-ink-muted)]">
                        {data.facultyAnalytics.totalFaculty} active faculty •{' '}
                        {data.facultyAnalytics.totalAssignedBatches} batches
                      </p>
                    </div>
                    <Badge variant="success">
                      Avg Syllabus:{' '}
                      {data.facultyAnalytics.avgSyllabusCompletionPct}%
                    </Badge>
                  </div>

                  {data.facultyAnalytics.facultyWorkload.length === 0 ? (
                    <p className="rounded-xl bg-[var(--cream)] p-4 text-xs text-[var(--erp-ink-muted)]">
                      No faculty workload records found.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)]">
                            <th className="py-2 pr-2 font-bold">Faculty</th>
                            <th className="py-2 pr-2 font-bold">Batches</th>
                            <th className="py-2 pr-2 font-bold">Students</th>
                            <th className="py-2 pr-2 font-bold">Syllabus</th>
                            <th className="py-2 font-bold">Attendance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                          {data.facultyAnalytics.facultyWorkload.map((f) => (
                            <tr key={f.facultyId}>
                              <td className="py-2 pr-2">
                                <p className="font-bold text-[var(--g900)]">
                                  {f.facultyName}
                                </p>
                                <p className="text-[11px] text-[var(--erp-ink-muted)]">
                                  {f.branchCode} • {f.specialization}
                                </p>
                              </td>
                              <td className="py-2 pr-2 font-semibold">
                                {f.assignedBatchesCount}
                              </td>
                              <td className="py-2 pr-2 font-semibold">
                                {f.activeStudentsCount}
                              </td>
                              <td className="py-2 pr-2 font-bold text-[var(--g800)]">
                                {f.avgSyllabusCompletionPct}%
                              </td>
                              <td className="py-2 font-bold">
                                {f.avgAttendancePct}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </SurfaceCard>
              ) : null}

              {data.studentProgress ? (
                <SurfaceCard elevation="pop" className="lg:col-span-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-extrabold text-[var(--g900)]">
                        Batch & Student Progress
                      </h3>
                      <p className="text-xs text-[var(--erp-ink-muted)]">
                        {data.studentProgress.totalActiveStudents} active
                        students •{' '}
                        {data.studentProgress.lowAttendanceStudents.length} low
                        attendance (&lt;75%)
                      </p>
                    </div>
                    <Badge variant="cream">
                      Completion: {data.studentProgress.avgCourseCompletionPct}%
                    </Badge>
                  </div>

                  {data.studentProgress.batchProgress.length === 0 ? (
                    <p className="rounded-xl bg-[var(--cream)] p-4 text-xs text-[var(--erp-ink-muted)]">
                      No batch progress records found.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)]">
                            <th className="py-2 pr-2 font-bold">Batch</th>
                            <th className="py-2 pr-2 font-bold">Students</th>
                            <th className="py-2 pr-2 font-bold">Modules</th>
                            <th className="py-2 pr-2 font-bold">Progress</th>
                            <th className="py-2 font-bold">Att. %</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                          {data.studentProgress.batchProgress.map((bp) => (
                            <tr key={bp.batchId}>
                              <td className="py-2 pr-2">
                                <p className="font-bold text-[var(--g900)]">
                                  {bp.batchCode} — {bp.batchName}
                                </p>
                                <p className="text-[11px] text-[var(--erp-ink-muted)]">
                                  {bp.courseName} ({bp.branchCode})
                                </p>
                              </td>
                              <td className="py-2 pr-2 font-semibold">
                                {bp.activeStudents}
                              </td>
                              <td className="py-2 pr-2">
                                {bp.syllabusModulesCompleted}/
                                {bp.syllabusModulesTotal}
                              </td>
                              <td className="py-2 pr-2 font-bold text-[var(--g800)]">
                                {bp.courseCompletionPct}%
                              </td>
                              <td className="py-2 font-bold">
                                {bp.attendanceRatePct}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </SurfaceCard>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Branch Drill-Down Modal */}
      {drilldownBranch ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2">
              <div>
                <h3 className="text-base font-extrabold text-[var(--g900)]">
                  {drilldownBranch.branchCode} — {drilldownBranch.branchName}
                </h3>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  Branch Performance Drill-Down
                </p>
              </div>
              <button type="button" onClick={() => setDrilldownBranch(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[var(--cream)] p-3">
                <p className="text-[var(--erp-ink-muted)]">Enquiries</p>
                <p className="text-base font-extrabold text-[var(--g900)]">
                  {drilldownBranch.enquiriesCount}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--cream)] p-3">
                <p className="text-[var(--erp-ink-muted)]">Admissions</p>
                <p className="text-base font-extrabold text-[var(--g900)]">
                  {drilldownBranch.admissionsCount} ({drilldownBranch.conversionRatePct}%)
                </p>
              </div>
              <div className="rounded-xl bg-[var(--cream)] p-3">
                <p className="text-[var(--erp-ink-muted)]">Revenue Collected</p>
                <p className="text-base font-extrabold text-[var(--g800)]">
                  {formatInr(drilldownBranch.revenueRupees)}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--cream)] p-3">
                <p className="text-[var(--erp-ink-muted)]">Pending Fees</p>
                <p className="text-base font-extrabold text-amber-700">
                  {formatInr(drilldownBranch.pendingFeesRupees)}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--cream)] p-3">
                <p className="text-[var(--erp-ink-muted)]">Active Students</p>
                <p className="text-base font-extrabold text-[var(--g900)]">
                  {drilldownBranch.activeStudentsCount}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--cream)] p-3">
                <p className="text-[var(--erp-ink-muted)]">Attendance Rate</p>
                <p className="text-base font-extrabold text-[var(--g900)]">
                  {drilldownBranch.attendanceRatePct}%
                </p>
              </div>
            </div>

            {drilldownBranch.attentionReason ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                Attention: {drilldownBranch.attentionReason}
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-1">
              {data?.capabilities.canFilterAllBranches ? (
                <DimensionalButton
                  variant="purple"
                  size="sm"
                  onClick={() => {
                    setBranchId(drilldownBranch.branchId);
                    setDrilldownBranch(null);
                  }}
                >
                  Filter Dashboard to This Branch
                </DimensionalButton>
              ) : null}
              <DimensionalButton
                variant="cream"
                size="sm"
                onClick={() => setDrilldownBranch(null)}
              >
                Close
              </DimensionalButton>
            </div>
          </SurfaceCard>
        </div>
      ) : null}
    </div>
  );
}
