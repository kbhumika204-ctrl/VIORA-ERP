'use client';

import * as React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardPlus,
  Clock,
  Edit3,
  History,
  Kanban,
  ListFilter,
  MessageSquarePlus,
  PhoneCall,
  Plus,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import type { BranchItem } from '@/components/phase3/BranchesManagementPage';
import type { CourseItem } from '@/components/phase3/CoursesManagementPage';
import { SummaryStatGrid } from '@/components/phase3/SummaryStatGrid';
import {
  Badge,
  DataTable,
  DataTableColumn,
  EmptyState,
  ErrorState,
  FormField,
  SelectInput,
  TextareaInput,
  TextInput,
} from '@/components/ui';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/AuthProvider';
import { hasPermission } from '@/lib/utils';
import { useToast } from '@/providers/ToastProvider';
import type {
  CounselorOption,
  CrmDashboardData,
  InquiryBatchTiming,
  InquiryDetail,
  InquiryEducationStatus,
  InquiryItem,
  InquiryLeadStatus,
  InquirySource,
  InquiryStatus,
} from './types';

const LEAD_STATUS_OPTIONS: ReadonlyArray<InquiryLeadStatus> = [
  'Hot - Ready to Join',
  'Warm - Demo Requested',
  'Cold - Fee/Time Issue',
  'Just Enquiring',
];

const EDUCATION_STATUS_OPTIONS: ReadonlyArray<InquiryEducationStatus> = [
  '10th/12th',
  'College Student',
  'Graduate / Job Seeker',
  'Working',
];

const BATCH_TIMING_OPTIONS: ReadonlyArray<InquiryBatchTiming> = [
  'Morning',
  'Afternoon',
  'Evening',
  'Weekend',
];

const PIPELINE_STAGES: ReadonlyArray<{
  key: InquiryStatus;
  label: string;
  badgeVariant: 'purple' | 'warning' | 'cream' | 'success' | 'coral';
}> = [
  { key: 'NEW', label: 'New', badgeVariant: 'purple' },
  { key: 'CONTACTED', label: 'Contacted', badgeVariant: 'warning' },
  { key: 'INTERESTED', label: 'Interested', badgeVariant: 'cream' },
  { key: 'CONVERTED', label: 'Converted', badgeVariant: 'success' },
  { key: 'LOST', label: 'Lost', badgeVariant: 'coral' },
];

const SOURCE_OPTIONS: ReadonlyArray<{ value: InquirySource; label: string }> = [
  { value: 'WALK_IN', label: 'Walk-in' },
  { value: 'PHONE_CALL', label: 'Phone Call' },
  { value: 'WEBSITE', label: 'Website' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'REFERRAL', label: 'Referral' },
  { value: 'SOCIAL_MEDIA', label: 'Social Media' },
  { value: 'OTHER', label: 'Other' },
];

const EMPTY_DASHBOARD: CrmDashboardData = {
  totalInquiries: 0,
  newCount: 0,
  contactedCount: 0,
  interestedCount: 0,
  convertedCount: 0,
  lostCount: 0,
  todayFollowUpsCount: 0,
  overdueFollowUpsCount: 0,
  followUpsDueCount: 0,
  conversionRate: 0,
  counselorPerformance: [],
};

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toDateInput(iso: string | null): string {
  if (!iso) return '';
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
  if (match) return match[1];
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatDateOnly(iso: string | null): string {
  if (!iso) return 'Not scheduled';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Not scheduled';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getFollowUpState(
  item: InquiryItem,
): 'OVERDUE' | 'TODAY' | 'UPCOMING' | 'NONE' {
  if (
    !item.nextFollowUpAt ||
    item.status === 'CONVERTED' ||
    item.status === 'LOST'
  ) {
    return 'NONE';
  }
  const now = new Date();
  const target = new Date(item.nextFollowUpAt);
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0,
  );
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999,
  );
  if (target < startOfToday) return 'OVERDUE';
  if (target <= endOfToday) return 'TODAY';
  return 'UPCOMING';
}

function sourceLabel(source: InquirySource): string {
  return SOURCE_OPTIONS.find((s) => s.value === source)?.label ?? source;
}

function stageConfig(status: InquiryStatus) {
  return (
    PIPELINE_STAGES.find((s) => s.key === status) ?? {
      key: status,
      label: status,
      badgeVariant: 'cream' as const,
    }
  );
}

export interface CrmInquiriesPageProps {
  onConvertToAdmission: (inquiry: InquiryItem) => void;
}

export function CrmInquiriesPage({
  onConvertToAdmission,
}: CrmInquiriesPageProps) {
  const { session, apiFetch } = useAuth();
  const { pushToast } = useToast();

  const isSuperAdmin = session?.user.roleCode === 'SUPER_ADMIN';
  const canWriteCrm = hasPermission(session?.user.permissions, 'crm:write');
  const canConvert = hasPermission(
    session?.user.permissions,
    'admissions:write',
  );

  const [branches, setBranches] = React.useState<BranchItem[]>([]);
  const [courses, setCourses] = React.useState<CourseItem[]>([]);
  const [counselors, setCounselors] = React.useState<CounselorOption[]>([]);
  const [dashboard, setDashboard] =
    React.useState<CrmDashboardData>(EMPTY_DASHBOARD);
  const [inquiries, setInquiries] = React.useState<InquiryItem[]>([]);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [branchFilter, setBranchFilter] = React.useState<string>('ALL');
  const [followUpBucket, setFollowUpBucket] = React.useState<
    'ALL' | 'TODAY' | 'OVERDUE'
  >('ALL');
  const [stageFilter, setStageFilter] = React.useState<InquiryStatus | 'ALL'>(
    'ALL',
  );
  const [sourceFilter, setSourceFilter] = React.useState<InquirySource | 'ALL'>(
    'ALL',
  );
  const [counselorFilter, setCounselorFilter] = React.useState<string>('ALL');
  const [viewMode, setViewMode] = React.useState<'table' | 'pipeline'>('table');

  // Create / Edit Modal state
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingInquiry, setEditingInquiry] =
    React.useState<InquiryItem | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [formBranchId, setFormBranchId] = React.useState('');
  const [formStudentName, setFormStudentName] = React.useState('');
  const [formPhone, setFormPhone] = React.useState('');
  const [formAlternatePhone, setFormAlternatePhone] = React.useState('');
  const [formEmail, setFormEmail] = React.useState('');
  const [formAreaLocality, setFormAreaLocality] = React.useState('');
  const [formEducationStatus, setFormEducationStatus] = React.useState<
    InquiryEducationStatus | ''
  >('');
  const [formCourseId, setFormCourseId] = React.useState('');
  const [formBatchTiming, setFormBatchTiming] = React.useState<
    InquiryBatchTiming | ''
  >('');
  const [formSource, setFormSource] = React.useState<InquirySource>('WALK_IN');
  const [formCounselorId, setFormCounselorId] = React.useState('');
  const [formNextFollowUpAt, setFormNextFollowUpAt] = React.useState('');
  const [formOutcome, setFormOutcome] = React.useState('');
  const [formDemoScheduled, setFormDemoScheduled] = React.useState(false);
  const [formDemoScheduledDate, setFormDemoScheduledDate] = React.useState('');
  const [formNotes, setFormNotes] = React.useState('');

  // History & Follow-up Drawer state
  const [selectedInquiry, setSelectedInquiry] =
    React.useState<InquiryDetail | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [followUpNotes, setFollowUpNotes] = React.useState('');
  const [followUpOutcome, setFollowUpOutcome] = React.useState('');
  const [followUpNextStatus, setFollowUpNextStatus] = React.useState<string>('');
  const [followUpNextAt, setFollowUpNextAt] = React.useState('');
  const [followUpLostReason, setFollowUpLostReason] = React.useState('');
  const [loggingFollowUp, setLoggingFollowUp] = React.useState(false);

  const effectiveBranchQuery = React.useMemo(() => {
    if (!isSuperAdmin) return '';
    return branchFilter !== 'ALL' ? `branchId=${branchFilter}` : '';
  }, [isSuperAdmin, branchFilter]);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qsParts: string[] = [];
      if (isSuperAdmin && branchFilter !== 'ALL') {
        qsParts.push(`branchId=${encodeURIComponent(branchFilter)}`);
      }
      if (followUpBucket !== 'ALL') {
        qsParts.push(`followUpBucket=${encodeURIComponent(followUpBucket)}`);
      }
      if (stageFilter !== 'ALL') {
        qsParts.push(`status=${encodeURIComponent(stageFilter)}`);
      }
      if (sourceFilter !== 'ALL') {
        qsParts.push(`source=${encodeURIComponent(sourceFilter)}`);
      }
      if (counselorFilter !== 'ALL') {
        qsParts.push(
          `assignedCounselorId=${encodeURIComponent(counselorFilter)}`,
        );
      }

      const [
        branchRows,
        courseRows,
        counselorRows,
        dashboardData,
        inquiryRows,
      ] = await Promise.all([
        apiFetch<BranchItem[]>('/branches'),
        apiFetch<CourseItem[]>('/academics/courses'),
        apiFetch<CounselorOption[]>(
          `/crm/counselors${effectiveBranchQuery ? `?${effectiveBranchQuery}` : ''}`,
        ),
        apiFetch<CrmDashboardData>(
          `/crm/dashboard${effectiveBranchQuery ? `?${effectiveBranchQuery}` : ''}`,
        ),
        apiFetch<InquiryItem[]>(
          `/crm/inquiries${qsParts.length ? `?${qsParts.join('&')}` : ''}`,
        ),
      ]);

      setBranches(branchRows);
      setCourses(courseRows);
      setCounselors(counselorRows);
      setDashboard(dashboardData);
      setInquiries(inquiryRows);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load CRM inquiries.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    apiFetch,
    isSuperAdmin,
    branchFilter,
    followUpBucket,
    stageFilter,
    sourceFilter,
    counselorFilter,
    effectiveBranchQuery,
  ]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingInquiry(null);
    const defaultBranchId =
      session?.branch?.id ??
      (branchFilter !== 'ALL' ? branchFilter : branches[0]?.id ?? '');
    setFormBranchId(defaultBranchId);
    setFormStudentName('');
    setFormPhone('');
    setFormAlternatePhone('');
    setFormEmail('');
    setFormAreaLocality('');
    setFormEducationStatus('');
    setFormCourseId('');
    setFormBatchTiming('');
    setFormSource('WALK_IN');
    setFormCounselorId(session?.user.id ?? '');
    setFormNextFollowUpAt('');
    setFormOutcome('');
    setFormDemoScheduled(false);
    setFormDemoScheduledDate('');
    setFormNotes('');
    setFormOpen(true);
  };

  const openEditModal = (inq: InquiryItem) => {
    setEditingInquiry(inq);
    setFormBranchId(inq.branchId);
    setFormStudentName(inq.studentName);
    setFormPhone(inq.phone);
    setFormAlternatePhone(inq.alternatePhone ?? '');
    setFormEmail(inq.email ?? '');
    setFormAreaLocality(inq.areaLocality ?? '');
    setFormEducationStatus(inq.educationStatus ?? '');
    setFormCourseId(inq.interestedCourseId ?? '');
    setFormBatchTiming(inq.preferredBatchTiming ?? '');
    setFormSource(inq.source);
    setFormCounselorId(inq.assignedCounselorId ?? '');
    setFormNextFollowUpAt(toLocalDateTimeInput(inq.nextFollowUpAt));
    setFormOutcome(inq.outcome ?? '');
    setFormDemoScheduled(Boolean(inq.demoScheduled));
    setFormDemoScheduledDate(toDateInput(inq.demoScheduledDate));
    setFormNotes(inq.notes ?? '');
    setFormOpen(true);
  };

  const openInquiryDetail = async (inquiryId: string) => {
    setDetailLoading(true);
    try {
      const detail = await apiFetch<InquiryDetail>(
        `/crm/inquiries/${inquiryId}`,
      );
      setSelectedInquiry(detail);
      setFollowUpNotes('');
      setFollowUpOutcome('');
      setFollowUpNextStatus(
        detail.status === 'CONVERTED' || detail.status === 'LOST'
          ? ''
          : detail.status,
      );
      setFollowUpNextAt(toLocalDateTimeInput(detail.nextFollowUpAt));
      setFollowUpLostReason(detail.lostReason ?? '');
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to open inquiry timeline',
        description:
          err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedAltPhone = formAlternatePhone.trim();
    if (
      trimmedAltPhone &&
      !/^(?:\+?91[\s-]?)?\d{5}[\s-]?\d{5}$/.test(trimmedAltPhone)
    ) {
      pushToast({
        variant: 'error',
        title: 'Invalid Alternate / Parent Phone',
        description: 'Please enter a valid 10-digit mobile number.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const followUpIso = formNextFollowUpAt
        ? new Date(formNextFollowUpAt).toISOString()
        : undefined;
      const demoDateValue =
        formDemoScheduled && formDemoScheduledDate
          ? formDemoScheduledDate
          : null;

      if (editingInquiry) {
        await apiFetch(`/crm/inquiries/${editingInquiry.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            studentName: formStudentName.trim(),
            alternatePhone: trimmedAltPhone || null,
            email: formEmail.trim() || null,
            areaLocality: formAreaLocality.trim() || null,
            educationStatus: formEducationStatus || null,
            interestedCourseId: formCourseId || null,
            preferredBatchTiming: formBatchTiming || null,
            source: formSource,
            ...(isSuperAdmin
              ? { assignedCounselorId: formCounselorId || null }
              : {}),
            nextFollowUpAt: followUpIso ?? null,
            outcome: formOutcome.trim() || undefined,
            demoScheduled: formDemoScheduled,
            demoScheduledDate: demoDateValue,
            notes: formNotes.trim() || undefined,
          }),
        });
        pushToast({
          variant: 'success',
          title: 'Inquiry updated',
          description: `${formStudentName.trim()} saved successfully.`,
        });
      } else {
        await apiFetch('/crm/inquiries', {
          method: 'POST',
          body: JSON.stringify({
            ...(isSuperAdmin && formBranchId ? { branchId: formBranchId } : {}),
            studentName: formStudentName.trim(),
            phone: formPhone.trim(),
            ...(trimmedAltPhone ? { alternatePhone: trimmedAltPhone } : {}),
            email: formEmail.trim() || undefined,
            ...(formAreaLocality.trim()
              ? { areaLocality: formAreaLocality.trim() }
              : {}),
            ...(formEducationStatus
              ? { educationStatus: formEducationStatus }
              : {}),
            interestedCourseId: formCourseId || undefined,
            ...(formBatchTiming
              ? { preferredBatchTiming: formBatchTiming }
              : {}),
            source: formSource,
            assignedCounselorId:
              (isSuperAdmin ? formCounselorId : session?.user.id) || undefined,
            nextFollowUpAt: followUpIso,
            outcome: formOutcome.trim() || undefined,
            demoScheduled: formDemoScheduled,
            ...(demoDateValue ? { demoScheduledDate: demoDateValue } : {}),
            notes: formNotes.trim() || undefined,
          }),
        });
        pushToast({
          variant: 'success',
          title: 'Inquiry added',
          description: `New lead registered for ${formStudentName.trim()}.`,
        });
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title:
          err instanceof ApiError && err.status === 409
            ? 'Duplicate phone number in branch'
            : 'Unable to save inquiry',
        description:
          err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStageMove = async (
    inq: InquiryItem,
    nextStatus: InquiryStatus,
  ) => {
    try {
      await apiFetch(`/crm/inquiries/${inq.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      pushToast({
        variant: 'success',
        title: 'Pipeline stage updated',
        description: `${inq.studentName} moved to ${stageConfig(nextStatus).label}.`,
      });
      await loadData();
      if (selectedInquiry?.id === inq.id) {
        await openInquiryDetail(inq.id);
      }
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Stage update failed',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    }
  };

  const handleLogFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInquiry) return;
    setLoggingFollowUp(true);
    try {
      await apiFetch(`/crm/inquiries/${selectedInquiry.id}/follow-ups`, {
        method: 'POST',
        body: JSON.stringify({
          notes: followUpNotes.trim(),
          outcome: followUpOutcome.trim() || undefined,
          nextStatus:
            followUpNextStatus &&
            followUpNextStatus !== selectedInquiry.status
              ? (followUpNextStatus as InquiryStatus)
              : undefined,
          nextFollowUpAt: followUpNextAt
            ? new Date(followUpNextAt).toISOString()
            : undefined,
          lostReason:
            followUpNextStatus === 'LOST'
              ? followUpLostReason.trim() || undefined
              : undefined,
        }),
      });
      pushToast({
        variant: 'success',
        title: 'Follow-up recorded',
        description: 'Timeline & next reminder updated.',
      });
      await Promise.all([loadData(), openInquiryDetail(selectedInquiry.id)]);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Failed to log follow-up',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    } finally {
      setLoggingFollowUp(false);
    }
  };

  const columns: DataTableColumn<InquiryItem>[] = [
    {
      key: 'student',
      header: 'Lead & Phone',
      sortable: true,
      sortValue: (row) => row.studentName,
      cell: (row) => (
        <div>
          <p className="font-bold text-[var(--erp-ink)]">{row.studentName}</p>
          <p className="text-xs text-[var(--erp-ink-muted)]">
            {row.inquiryNumber} • {row.phone}
          </p>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Interested Course',
      sortable: true,
      sortValue: (row) => row.interestedCourse?.name ?? '',
      cell: (row) =>
        row.interestedCourse ? (
          <div>
            <p className="font-semibold text-[var(--erp-ink)]">
              {row.interestedCourse.code}
            </p>
            <p className="text-xs text-[var(--erp-ink-muted)]">
              {row.interestedCourse.name}
            </p>
          </div>
        ) : (
          <span className="text-xs text-[var(--erp-ink-muted)]">Undecided</span>
        ),
    },
    {
      key: 'counselor',
      header: 'Counselor & Branch',
      cell: (row) => (
        <div>
          <p className="text-xs font-semibold text-[var(--erp-ink)]">
            {row.assignedCounselor?.fullName ?? 'Unassigned'}
          </p>
          <p className="text-[11px] text-[var(--erp-ink-muted)]">
            {row.branch.code} • {sourceLabel(row.source)}
          </p>
        </div>
      ),
    },
    {
      key: 'followUp',
      header: 'Follow-Up Reminder',
      sortable: true,
      sortValue: (row) => row.nextFollowUpAt ?? '',
      cell: (row) => {
        const state = getFollowUpState(row);
        return (
          <div className="space-y-1">
            <p className="text-xs font-medium text-[var(--erp-ink)]">
              {formatDateTime(row.nextFollowUpAt)}
            </p>
            {state === 'OVERDUE' ? (
              <Badge variant="coral">Overdue</Badge>
            ) : state === 'TODAY' ? (
              <Badge variant="warning">Due Today</Badge>
            ) : state === 'UPCOMING' ? (
              <Badge variant="success">Scheduled</Badge>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Pipeline Stage',
      sortable: true,
      sortValue: (row) => row.status,
      cell: (row) => {
        const cfg = stageConfig(row.status);
        return (
          <div className="space-y-1">
            <Badge variant={cfg.badgeVariant}>{cfg.label}</Badge>
            {row.admission ? (
              <p className="text-[11px] font-semibold text-[var(--g700)] dark:text-[var(--lime2)]">
                {row.admission.admissionNumber}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (row) => {
        const canConvertRow =
          canConvert && row.status !== 'CONVERTED' && row.status !== 'LOST';
        return (
          <div className="flex flex-wrap gap-1.5">
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => void openInquiryDetail(row.id)}
            >
              <History className="h-3.5 w-3.5" />
              History ({row._count.followUps})
            </DimensionalButton>
            {canWriteCrm && row.status !== 'CONVERTED' ? (
              <DimensionalButton
                variant="cream"
                size="sm"
                onClick={() => openEditModal(row)}
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit
              </DimensionalButton>
            ) : null}
            {canConvertRow ? (
              <DimensionalButton
                variant="purple"
                size="sm"
                onClick={() => onConvertToAdmission(row)}
              >
                Convert
                <ArrowRight className="h-3.5 w-3.5" />
              </DimensionalButton>
            ) : null}
          </div>
        );
      },
    },
  ];

  const statsItems = [
    {
      id: 'total-inquiries',
      label: 'Total Inquiries',
      value: dashboard.totalInquiries,
      hint: `${dashboard.newCount} new leads awaiting triage`,
      icon: PhoneCall,
      tone: 'white' as const,
    },
    {
      id: 'follow-ups-due',
      label: 'Follow-Ups Due',
      value: dashboard.followUpsDueCount,
      hint: `${dashboard.todayFollowUpsCount} today • ${dashboard.overdueFollowUpsCount} overdue`,
      icon: CalendarClock,
      tone: 'navy' as const,
    },
    {
      id: 'converted-admissions',
      label: 'Converted Admissions',
      value: dashboard.convertedCount,
      hint: `${dashboard.lostCount} lost • ${dashboard.interestedCount} interested`,
      icon: CheckCircle2,
      tone: 'white' as const,
    },
    {
      id: 'conversion-ratio',
      label: 'Conversion Ratio',
      value: `${dashboard.conversionRate}%`,
      hint: `${dashboard.contactedCount} contacted in pipeline`,
      icon: TrendingUp,
      tone: 'white' as const,
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Phase 4 • CRM & Lead Pipeline"
        title="Inquiries & Follow-Up Pipeline"
        description="Capture prospective students, prevent duplicate leads per branch, manage counselor reminders, and convert interested inquiries directly into admissions."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)] p-1">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                  viewMode === 'table'
                    ? 'bg-[var(--g900)] text-white'
                    : 'text-[var(--erp-ink-muted)] hover:text-[var(--erp-ink)]',
                )}
              >
                <ListFilter className="h-3.5 w-3.5" />
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pipeline')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                  viewMode === 'pipeline'
                    ? 'bg-[var(--g900)] text-white'
                    : 'text-[var(--erp-ink-muted)] hover:text-[var(--erp-ink)]',
                )}
              >
                <Kanban className="h-3.5 w-3.5" />
                Pipeline
              </button>
            </div>
            {canWriteCrm ? (
              <DimensionalButton
                variant="purple"
                size="sm"
                onClick={openCreateModal}
              >
                <Plus className="h-4 w-4" />
                Add Inquiry
              </DimensionalButton>
            ) : null}
          </div>
        }
      />

      <SummaryStatGrid items={statsItems} />

      {/* Filters & Follow-Up Buckets */}
      <SurfaceCard elevation="pop" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'ALL', label: `All Leads (${dashboard.totalInquiries})` },
                {
                  key: 'TODAY',
                  label: `Today's Follow-ups (${dashboard.todayFollowUpsCount})`,
                },
                {
                  key: 'OVERDUE',
                  label: `Overdue (${dashboard.overdueFollowUpsCount})`,
                },
              ] as const
            ).map((bucket) => (
              <button
                key={bucket.key}
                type="button"
                onClick={() => setFollowUpBucket(bucket.key)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  followUpBucket === bucket.key
                    ? 'border-[var(--g800)] bg-[var(--g800)] text-white'
                    : 'border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)] text-[var(--erp-ink)] hover:border-[var(--g500)]',
                )}
              >
                {bucket.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSuperAdmin ? (
              <SelectInput
                aria-label="Filter inquiries by branch"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="w-auto min-w-[160px]"
              >
                <option value="ALL">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </SelectInput>
            ) : null}

            <SelectInput
              aria-label="Filter inquiries by stage"
              value={stageFilter}
              onChange={(e) =>
                setStageFilter(e.target.value as InquiryStatus | 'ALL')
              }
              className="w-auto min-w-[145px]"
            >
              <option value="ALL">All Stages</option>
              {PIPELINE_STAGES.map((st) => (
                <option key={st.key} value={st.key}>
                  {st.label}
                </option>
              ))}
            </SelectInput>

            <SelectInput
              aria-label="Filter inquiries by source"
              value={sourceFilter}
              onChange={(e) =>
                setSourceFilter(e.target.value as InquirySource | 'ALL')
              }
              className="w-auto min-w-[145px]"
            >
              <option value="ALL">All Sources</option>
              {SOURCE_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </SelectInput>

            <SelectInput
              aria-label="Filter inquiries by counselor"
              value={counselorFilter}
              onChange={(e) => setCounselorFilter(e.target.value)}
              className="w-auto min-w-[160px]"
            >
              <option value="ALL">All Counselors</option>
              {counselors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </SelectInput>
          </div>
        </div>

        {error ? (
          <ErrorState
            title="Could not load inquiries"
            description={error}
            onRetry={() => void loadData()}
          />
        ) : viewMode === 'pipeline' ? (
          loading ? (
            <p className="py-8 text-center text-sm text-[var(--erp-ink-muted)]">
              Loading pipeline board...
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              {PIPELINE_STAGES.map((stage) => {
                const stageCards = inquiries.filter(
                  (inq) => inq.status === stage.key,
                );
                return (
                  <div
                    key={stage.key}
                    className="flex flex-col rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/80 p-3"
                  >
                    <div className="mb-3 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2">
                      <Badge variant={stage.badgeVariant}>{stage.label}</Badge>
                      <span className="text-xs font-extrabold text-[var(--erp-ink-muted)]">
                        {stageCards.length}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {stageCards.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[var(--erp-ink-muted)]">
                          No leads in {stage.label}
                        </p>
                      ) : (
                        stageCards.map((card) => {
                          const fState = getFollowUpState(card);
                          return (
                            <div
                              key={card.id}
                              className="erp-3d-lift rounded-xl border border-[var(--erp-border-subtle)] bg-white p-3 shadow-xs dark:bg-[#14261f]"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="text-sm font-bold text-[var(--erp-ink)]">
                                    {card.studentName}
                                  </p>
                                  <p className="text-xs text-[var(--erp-ink-muted)]">
                                    {card.phone}
                                  </p>
                                </div>
                                {fState === 'OVERDUE' ? (
                                  <Badge variant="coral">Overdue</Badge>
                                ) : fState === 'TODAY' ? (
                                  <Badge variant="warning">Today</Badge>
                                ) : null}
                              </div>

                              <div className="mt-2 space-y-1 text-[11px] text-[var(--erp-ink-muted)]">
                                <p>
                                  Course:{' '}
                                  <span className="font-semibold text-[var(--erp-ink)]">
                                    {card.interestedCourse?.name ?? 'Undecided'}
                                  </span>
                                </p>
                                <p>
                                  Counselor:{' '}
                                  <span className="font-semibold text-[var(--erp-ink)]">
                                    {card.assignedCounselor?.fullName ??
                                      'Unassigned'}
                                  </span>
                                </p>
                              </div>

                              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--erp-border-subtle)] pt-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void openInquiryDetail(card.id)
                                  }
                                  className="rounded-lg bg-[var(--erp-cream-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--g800)] hover:bg-[var(--erp-lime-soft)]"
                                >
                                  Follow-up
                                </button>
                                {canWriteCrm &&
                                card.status === 'NEW' ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleQuickStageMove(
                                        card,
                                        'CONTACTED',
                                      )
                                    }
                                    className="rounded-lg bg-[var(--erp-gold-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--g900)]"
                                  >
                                    Mark Contacted
                                  </button>
                                ) : null}
                                {canWriteCrm &&
                                card.status === 'CONTACTED' ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleQuickStageMove(
                                        card,
                                        'INTERESTED',
                                      )
                                    }
                                    className="rounded-lg bg-[var(--erp-lime-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--g900)]"
                                  >
                                    Mark Interested
                                  </button>
                                ) : null}
                                {canConvert &&
                                card.status !== 'CONVERTED' &&
                                card.status !== 'LOST' ? (
                                  <button
                                    type="button"
                                    onClick={() => onConvertToAdmission(card)}
                                    className="rounded-lg bg-[var(--g800)] px-2 py-1 text-[11px] font-semibold text-white"
                                  >
                                    Convert →
                                  </button>
                                ) : null}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <DataTable
            rows={inquiries}
            getRowId={(r) => r.id}
            columns={columns}
            loading={loading}
            pageSize={8}
            searchPlaceholder="Search lead name, phone, area, inquiry # or notes..."
            searchPredicate={(row, q) =>
              `${row.studentName} ${row.phone} ${row.alternatePhone ?? ''} ${row.areaLocality ?? ''} ${row.inquiryNumber} ${row.interestedCourse?.name ?? ''} ${row.notes ?? ''}`
                .toLowerCase()
                .includes(q.toLowerCase())
            }
            emptyTitle="No inquiries found"
            emptyDescription="Add a prospective student inquiry or clear active pipeline filters."
          />
        )}
      </SurfaceCard>

      {/* Counselor Performance Card */}
      <SurfaceCard elevation="pop" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-gold-soft)] text-[var(--g900)]">
              <UserCheck className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                Counselor-Wise Performance
              </h3>
              <p className="text-xs text-[var(--erp-ink-muted)]">
                Assigned inquiries, pipeline engagement, and conversion ratio
                per counselor.
              </p>
            </div>
          </div>
          <Badge variant="cream">
            {dashboard.counselorPerformance.length} Active Counselors
          </Badge>
        </div>

        {dashboard.counselorPerformance.length === 0 ? (
          <EmptyState
            title="No counselor metrics yet"
            description="Assign counselors to inquiries to track individual conversion performance."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--erp-border-subtle)] text-xs font-bold tracking-wide text-[var(--erp-ink-muted)] uppercase">
                  <th className="px-3 py-2.5">Counselor</th>
                  <th className="px-3 py-2.5 text-right">Assigned</th>
                  <th className="px-3 py-2.5 text-right">Contacted</th>
                  <th className="px-3 py-2.5 text-right">Interested</th>
                  <th className="px-3 py-2.5 text-right">Converted</th>
                  <th className="px-3 py-2.5 text-right">Lost</th>
                  <th className="px-3 py-2.5 text-right">Conversion %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                {dashboard.counselorPerformance.map((cp) => (
                  <tr
                    key={cp.counselorId}
                    className="hover:bg-[var(--erp-cream-surface)]/50"
                  >
                    <td className="px-3 py-2.5 font-semibold text-[var(--erp-ink)]">
                      {cp.counselorName}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium">
                      {cp.totalAssigned}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {cp.contactedCount}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {cp.interestedCount}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-[var(--g700)] dark:text-[var(--lime2)]">
                      {cp.convertedCount}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[var(--erp-danger)]">
                      {cp.lostCount}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Badge
                        variant={
                          cp.conversionRate >= 30
                            ? 'success'
                            : cp.conversionRate > 0
                              ? 'warning'
                              : 'cream'
                        }
                      >
                        {cp.conversionRate}%
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>

      {/* Add / Edit Inquiry Modal */}
      {formOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard
            elevation="pop"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-[var(--erp-ink)]">
                  {editingInquiry
                    ? `Edit Inquiry ${editingInquiry.inquiryNumber}`
                    : 'Register New Inquiry'}
                </h3>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  Duplicate phone numbers within the same branch are rejected
                  automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl p-1.5 text-[var(--erp-ink-muted)] hover:bg-[var(--erp-cream-surface)]"
                aria-label="Close inquiry modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveInquiry} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {isSuperAdmin && !editingInquiry ? (
                  <FormField label="Branch" id="inq-branch" required>
                    <SelectInput
                      id="inq-branch"
                      value={formBranchId}
                      onChange={(e) => setFormBranchId(e.target.value)}
                      required
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>
                ) : null}

                <FormField
                  label="Student Full Name"
                  id="inq-name"
                  required
                >
                  <TextInput
                    id="inq-name"
                    value={formStudentName}
                    onChange={(e) => setFormStudentName(e.target.value)}
                    placeholder="Enter full name"
                    required
                  />
                </FormField>

                <FormField label="Phone Number" id="inq-phone" required>
                  <TextInput
                    id="inq-phone"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="+91 XXXXXXXXXX"
                    disabled={Boolean(editingInquiry)}
                    required
                  />
                </FormField>

                <FormField
                  label="Alternate / Parent Phone (Optional)"
                  id="inq-alt-phone"
                >
                  <TextInput
                    id="inq-alt-phone"
                    type="tel"
                    value={formAlternatePhone}
                    onChange={(e) => setFormAlternatePhone(e.target.value)}
                    placeholder="+91 XXXXXXXXXX (Backup)"
                  />
                </FormField>

                <FormField label="Email (Optional)" id="inq-email">
                  <TextInput
                    id="inq-email"
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="student@example.com"
                  />
                </FormField>

                <FormField
                  label="Area / Locality (Optional)"
                  id="inq-area"
                >
                  <TextInput
                    id="inq-area"
                    value={formAreaLocality}
                    onChange={(e) => setFormAreaLocality(e.target.value)}
                    placeholder="e.g. Umbergaon, Station Road"
                  />
                </FormField>

                <FormField
                  label="Education / Current Status"
                  id="inq-education"
                >
                  <SelectInput
                    id="inq-education"
                    value={formEducationStatus}
                    onChange={(e) =>
                      setFormEducationStatus(
                        e.target.value as InquiryEducationStatus | '',
                      )
                    }
                  >
                    <option value="">Select profile</option>
                    {EDUCATION_STATUS_OPTIONS.map((edu) => (
                      <option key={edu} value={edu}>
                        {edu}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField label="Interested Course" id="inq-course">
                  <SelectInput
                    id="inq-course"
                    value={formCourseId}
                    onChange={(e) => setFormCourseId(e.target.value)}
                  >
                    <option value="">Undecided / General Counseling</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name} (₹
                        {c.defaultFee.toLocaleString('en-IN')})
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField
                  label="Preferred Batch Timing"
                  id="inq-batch-timing"
                >
                  <SelectInput
                    id="inq-batch-timing"
                    value={formBatchTiming}
                    onChange={(e) =>
                      setFormBatchTiming(
                        e.target.value as InquiryBatchTiming | '',
                      )
                    }
                  >
                    <option value="">Select batch timing</option>
                    {BATCH_TIMING_OPTIONS.map((timing) => (
                      <option key={timing} value={timing}>
                        {timing}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField label="Inquiry Source" id="inq-source">
                  <SelectInput
                    id="inq-source"
                    value={formSource}
                    onChange={(e) =>
                      setFormSource(e.target.value as InquirySource)
                    }
                  >
                    {SOURCE_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField
                  label="Assigned Counselor"
                  id="inq-counselor"
                  hint={
                    isSuperAdmin
                      ? 'Auto-selected by default. You can reassign to another counselor.'
                      : 'Auto-selected. Only SUPER_ADMIN can reassign this field.'
                  }
                >
                  <SelectInput
                    id="inq-counselor"
                    value={formCounselorId}
                    onChange={(e) => setFormCounselorId(e.target.value)}
                    disabled={!isSuperAdmin}
                  >
                    {isSuperAdmin ? (
                      <option value="">Unassigned</option>
                    ) : null}
                    {session?.user &&
                    formCounselorId === session.user.id &&
                    !counselors.some((c) => c.id === session.user.id) ? (
                      <option value={session.user.id}>
                        {session.user.fullName} ({session.user.roleCode})
                      </option>
                    ) : null}
                    {counselors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.role.code})
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField
                  label="Follow-Up Date & Time"
                  id="inq-followup"
                >
                  <TextInput
                    id="inq-followup"
                    type="datetime-local"
                    value={formNextFollowUpAt}
                    onChange={(e) => setFormNextFollowUpAt(e.target.value)}
                  />
                </FormField>

                <FormField
                  label="Initial Outcome (Lead Status)"
                  id="inq-outcome"
                >
                  <SelectInput
                    id="inq-outcome"
                    value={formOutcome}
                    onChange={(e) => setFormOutcome(e.target.value)}
                  >
                    <option value="">Select lead status</option>
                    {LEAD_STATUS_OPTIONS.map((statusOption) => (
                      <option key={statusOption} value={statusOption}>
                        {statusOption}
                      </option>
                    ))}
                    {formOutcome &&
                    !LEAD_STATUS_OPTIONS.includes(
                      formOutcome as InquiryLeadStatus,
                    ) ? (
                      <option value={formOutcome}>{formOutcome}</option>
                    ) : null}
                  </SelectInput>
                </FormField>

                <FormField
                  label="Demo Class Scheduled (Optional)"
                  id="inq-demo-scheduled"
                >
                  <div className="flex min-h-[42px] flex-wrap items-center gap-3 rounded-xl border border-[var(--erp-border-subtle)] bg-white px-3 py-1.5 dark:bg-[#14261f]">
                    <label
                      htmlFor="inq-demo-scheduled"
                      className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[var(--erp-ink)]"
                    >
                      <input
                        id="inq-demo-scheduled"
                        type="checkbox"
                        checked={formDemoScheduled}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setFormDemoScheduled(checked);
                          if (!checked) {
                            setFormDemoScheduledDate('');
                          }
                        }}
                        className="h-4 w-4 rounded border-[var(--erp-border-subtle)] accent-[var(--g800)]"
                      />
                      Yes
                    </label>
                    {formDemoScheduled ? (
                      <div className="flex flex-1 items-center gap-2 border-l border-[var(--erp-border-subtle)] pl-3">
                        <span className="text-xs font-semibold text-[var(--erp-ink-muted)]">
                          Date:
                        </span>
                        <input
                          id="inq-demo-date"
                          aria-label="Demo class date"
                          type="date"
                          value={formDemoScheduledDate}
                          onChange={(e) =>
                            setFormDemoScheduledDate(e.target.value)
                          }
                          className="w-full bg-transparent text-sm text-[var(--erp-ink)] focus:outline-none"
                        />
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--erp-ink-muted)]">
                        Check Yes to pick a demo date
                      </span>
                    )}
                  </div>
                </FormField>
              </div>

              <FormField label="Counseling Notes" id="inq-notes">
                <TextareaInput
                  id="inq-notes"
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Background, scholarship/fee questions, specific requirements..."
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2">
                <DimensionalButton
                  type="button"
                  variant="cream"
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  loading={submitting}
                >
                  {editingInquiry ? 'Save Changes' : 'Create Inquiry'}
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Inquiry Detail, Follow-up Logger & Timeline Modal */}
      {selectedInquiry || detailLoading ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard
            elevation="pop"
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto"
          >
            {detailLoading || !selectedInquiry ? (
              <p className="py-10 text-center text-sm text-[var(--erp-ink-muted)]">
                Loading inquiry timeline...
              </p>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--erp-border-subtle)] pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-extrabold text-[var(--erp-ink)]">
                        {selectedInquiry.studentName}
                      </h3>
                      <Badge
                        variant={
                          stageConfig(selectedInquiry.status).badgeVariant
                        }
                      >
                        {stageConfig(selectedInquiry.status).label}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--erp-ink-muted)]">
                      {selectedInquiry.inquiryNumber} •{' '}
                      {selectedInquiry.phone}{' '}
                      {selectedInquiry.email
                        ? `• ${selectedInquiry.email}`
                        : ''}{' '}
                      • {selectedInquiry.branch.name}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {canConvert &&
                    selectedInquiry.status !== 'CONVERTED' &&
                    selectedInquiry.status !== 'LOST' ? (
                      <DimensionalButton
                        variant="purple"
                        size="sm"
                        onClick={() => {
                          const toConvert = selectedInquiry;
                          setSelectedInquiry(null);
                          onConvertToAdmission(toConvert);
                        }}
                      >
                        Convert to Admission
                        <ArrowRight className="h-4 w-4" />
                      </DimensionalButton>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setSelectedInquiry(null)}
                      className="rounded-xl p-1.5 text-[var(--erp-ink-muted)] hover:bg-[var(--erp-cream-surface)]"
                      aria-label="Close inquiry details"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                {/* Key Info Grid */}
                <div className="grid gap-3 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/70 p-3.5 sm:grid-cols-3">
                  <div>
                    <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                      Interested Course
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[var(--erp-ink)]">
                      {selectedInquiry.interestedCourse?.name ?? 'Undecided'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                      Counselor & Source
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[var(--erp-ink)]">
                      {selectedInquiry.assignedCounselor?.fullName ??
                        'Unassigned'}{' '}
                      ({sourceLabel(selectedInquiry.source)})
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                      Next Follow-Up
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[var(--erp-ink)]">
                      {formatDateTime(selectedInquiry.nextFollowUpAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                      Alternate Phone & Area
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[var(--erp-ink)]">
                      {selectedInquiry.alternatePhone || '—'}
                      {selectedInquiry.areaLocality
                        ? ` • ${selectedInquiry.areaLocality}`
                        : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                      Profile & Batch Timing
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[var(--erp-ink)]">
                      {selectedInquiry.educationStatus || '—'}
                      {selectedInquiry.preferredBatchTiming
                        ? ` • ${selectedInquiry.preferredBatchTiming}`
                        : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                      Lead Status & Demo Class
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[var(--erp-ink)]">
                      {selectedInquiry.outcome || '—'} •{' '}
                      {selectedInquiry.demoScheduled
                        ? `Demo: ${selectedInquiry.demoScheduledDate ? formatDateOnly(selectedInquiry.demoScheduledDate) : 'Yes'}`
                        : 'No demo'}
                    </p>
                  </div>
                </div>

                {/* Log Follow-up Form */}
                {canWriteCrm && selectedInquiry.status !== 'CONVERTED' ? (
                  <form
                    onSubmit={handleLogFollowUp}
                    className="space-y-3 rounded-2xl border border-[var(--g700)]/15 bg-white p-4 dark:bg-[#14261f]"
                  >
                    <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--erp-ink)]">
                      <MessageSquarePlus className="h-4 w-4 text-[var(--g700)]" />
                      Log Follow-Up & Schedule Next Reminder
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <FormField label="Next Stage" id="fu-stage">
                        <SelectInput
                          id="fu-stage"
                          value={followUpNextStatus}
                          onChange={(e) =>
                            setFollowUpNextStatus(e.target.value)
                          }
                        >
                          <option value="">Keep current stage</option>
                          <option value="NEW">New</option>
                          <option value="CONTACTED">Contacted</option>
                          <option value="INTERESTED">Interested</option>
                          <option value="LOST">Lost</option>
                        </SelectInput>
                      </FormField>

                      <FormField label="Next Reminder" id="fu-next-at">
                        <TextInput
                          id="fu-next-at"
                          type="datetime-local"
                          value={followUpNextAt}
                          onChange={(e) => setFollowUpNextAt(e.target.value)}
                        />
                      </FormField>

                      <FormField label="Call Outcome" id="fu-outcome">
                        <TextInput
                          id="fu-outcome"
                          value={followUpOutcome}
                          onChange={(e) => setFollowUpOutcome(e.target.value)}
                          placeholder="e.g. Demo class booked"
                        />
                      </FormField>
                    </div>

                    {followUpNextStatus === 'LOST' ? (
                      <FormField label="Lost Reason" id="fu-lost-reason">
                        <TextInput
                          id="fu-lost-reason"
                          value={followUpLostReason}
                          onChange={(e) =>
                            setFollowUpLostReason(e.target.value)
                          }
                          placeholder="e.g. Joined another institute / schedule clash"
                        />
                      </FormField>
                    ) : null}

                    <FormField
                      label="Follow-Up Notes"
                      id="fu-notes"
                      required
                    >
                      <TextareaInput
                        id="fu-notes"
                        rows={2}
                        value={followUpNotes}
                        onChange={(e) => setFollowUpNotes(e.target.value)}
                        placeholder="Summarize call discussion, parent feedback, or next action..."
                        required
                      />
                    </FormField>

                    <div className="flex justify-end">
                      <DimensionalButton
                        type="submit"
                        variant="purple"
                        size="sm"
                        loading={loggingFollowUp}
                      >
                        <ClipboardPlus className="h-4 w-4" />
                        Save Follow-Up
                      </DimensionalButton>
                    </div>
                  </form>
                ) : null}

                {/* Timeline */}
                <div className="space-y-3">
                  <h4 className="flex items-center gap-2 text-sm font-extrabold text-[var(--erp-ink)]">
                    <Clock className="h-4 w-4 text-[var(--gold)]" />
                    Inquiry History ({selectedInquiry.followUps.length})
                  </h4>

                  <div className="space-y-2.5">
                    {selectedInquiry.followUps.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/45 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge variant="cream">{entry.actionType}</Badge>
                            <span className="text-xs font-semibold text-[var(--erp-ink)]">
                              {entry.actorUser.fullName}
                            </span>
                            {entry.fromStatus &&
                            entry.toStatus &&
                            entry.fromStatus !== entry.toStatus ? (
                              <span className="text-xs font-bold text-[var(--g700)]">
                                {entry.fromStatus} → {entry.toStatus}
                              </span>
                            ) : null}
                          </div>
                          <span className="text-[11px] text-[var(--erp-ink-muted)]">
                            {formatDateTime(entry.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-[var(--erp-ink)]">
                          {entry.notes}
                        </p>
                        {entry.outcome ? (
                          <p className="mt-1 text-xs font-medium text-[var(--erp-ink-muted)]">
                            Outcome: {entry.outcome}
                          </p>
                        ) : null}
                        {entry.nextFollowUpAt ? (
                          <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-[var(--g800)]">
                            <AlertTriangle className="h-3.5 w-3.5 text-[var(--gold)]" />
                            Scheduled reminder:{' '}
                            {formatDateTime(entry.nextFollowUpAt)}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </SurfaceCard>
        </div>
      ) : null}
    </div>
  );
}
