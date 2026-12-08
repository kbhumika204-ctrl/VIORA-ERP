'use client';

import * as React from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  FilePlus2,
  FileText,
  IndianRupee,
  Plus,
  ShieldCheck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import type { BatchItem } from '@/components/phase3/BatchesManagementPage';
import type { BranchItem } from '@/components/phase3/BranchesManagementPage';
import type { CourseItem } from '@/components/phase3/CoursesManagementPage';
import { SummaryStatGrid } from '@/components/phase3/SummaryStatGrid';
import {
  Badge,
  ConfirmDialog,
  DataTable,
  DataTableColumn,
  EmptyState,
  ErrorState,
  FormField,
  SelectInput,
  TextareaInput,
  TextInput,
} from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { cn, hasPermission } from '@/lib/utils';
import type {
  AdmissionDocumentType,
  AdmissionInstallmentItem,
  AdmissionItem,
  AdmissionStatus,
  InquiryItem,
  InstallmentStatus,
} from './types';

const DOC_TYPE_OPTIONS: ReadonlyArray<{
  value: AdmissionDocumentType;
  label: string;
}> = [
  { value: 'ID_PROOF', label: 'Government ID Proof' },
  { value: 'PHOTO', label: 'Passport Photo' },
  { value: 'EDUCATION_CERTIFICATE', label: 'Education Certificate / Marksheet' },
  { value: 'ADDRESS_PROOF', label: 'Address Proof' },
  { value: 'OTHER', label: 'Other Supporting Document' },
];

function admissionStatusVariant(
  status: AdmissionStatus,
): 'success' | 'warning' | 'coral' {
  if (status === 'CONFIRMED') return 'success';
  if (status === 'PENDING_DOCUMENTS') return 'warning';
  return 'coral';
}

function installmentStatusVariant(
  status: InstallmentStatus,
): 'success' | 'warning' | 'cream' | 'coral' {
  if (status === 'PAID') return 'success';
  if (status === 'PARTIAL') return 'warning';
  if (status === 'WAIVED') return 'cream';
  return 'coral';
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function docTypeLabel(docType: AdmissionDocumentType): string {
  return DOC_TYPE_OPTIONS.find((d) => d.value === docType)?.label ?? docType;
}

export interface AdmissionsManagementPageProps {
  initialInquiry?: InquiryItem | null;
  onClearInitialInquiry?: () => void;
  onAdmissionChanged?: () => void;
}

export function AdmissionsManagementPage({
  initialInquiry,
  onClearInitialInquiry,
  onAdmissionChanged,
}: AdmissionsManagementPageProps) {
  const { session, apiFetch, apiDownload } = useAuth();
  const { pushToast } = useToast();

  const isSuperAdmin = session?.user.roleCode === 'SUPER_ADMIN';
  const canWriteAdmissions = hasPermission(
    session?.user.permissions,
    'admissions:write',
  );
  const canReadCrm = hasPermission(session?.user.permissions, 'crm:read');
  const canReadAcademics = hasPermission(
    session?.user.permissions,
    'academics:read',
  );

  const [branches, setBranches] = React.useState<BranchItem[]>([]);
  const [courses, setCourses] = React.useState<CourseItem[]>([]);
  const [batches, setBatches] = React.useState<BatchItem[]>([]);
  const [openInquiries, setOpenInquiries] = React.useState<InquiryItem[]>([]);
  const [admissions, setAdmissions] = React.useState<AdmissionItem[]>([]);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [branchFilter, setBranchFilter] = React.useState('ALL');
  const [courseFilter, setCourseFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState<
    AdmissionStatus | 'ALL'
  >('ALL');

  // Create Admission Modal state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const [linkedInquiryId, setLinkedInquiryId] = React.useState('');
  const [formBranchId, setFormBranchId] = React.useState('');
  const [formCourseId, setFormCourseId] = React.useState('');
  const [formBatchId, setFormBatchId] = React.useState('');
  const [formStudentName, setFormStudentName] = React.useState('');
  const [formPhone, setFormPhone] = React.useState('');
  const [formEmail, setFormEmail] = React.useState('');
  const [formPassword, setFormPassword] = React.useState('');
  const [formAdmissionDate, setFormAdmissionDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [formInitialStatus, setFormInitialStatus] = React.useState<
    'CONFIRMED' | 'PENDING_DOCUMENTS'
  >('CONFIRMED');
  const [formDob, setFormDob] = React.useState('');
  const [formGender, setFormGender] = React.useState('');
  const [formGuardianName, setFormGuardianName] = React.useState('');
  const [formGuardianPhone, setFormGuardianPhone] = React.useState('');
  const [formAddress, setFormAddress] = React.useState('');
  const [formQualification, setFormQualification] = React.useState('');
  const [formNotes, setFormNotes] = React.useState('');

  // Fee plan state
  const [formDiscount, setFormDiscount] = React.useState('0');
  const [formUpfrontPaid, setFormUpfrontPaid] = React.useState('0');
  const [formInstallmentCount, setFormInstallmentCount] = React.useState('3');
  const [formFirstDueDate, setFormFirstDueDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [formIntervalDays, setFormIntervalDays] = React.useState('30');

  // Detail Modal / Drawer state
  const [selectedAdmission, setSelectedAdmission] =
    React.useState<AdmissionItem | null>(null);
  const [payingInstallment, setPayingInstallment] =
    React.useState<AdmissionInstallmentItem | null>(null);
  const [payAmount, setPayAmount] = React.useState('');
  const [payingSaving, setPayingSaving] = React.useState(false);

  // Document Upload state
  const [docType, setDocType] =
    React.useState<AdmissionDocumentType>('ID_PROOF');
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = React.useState(false);
  const [downloadingDocId, setDownloadingDocId] = React.useState<string | null>(
    null,
  );

  // Status Cancel Confirmation
  const [confirmCancelOpen, setConfirmCancelOpen] = React.useState(false);
  const [statusUpdating, setStatusUpdating] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs: string[] = [];
      if (isSuperAdmin && branchFilter !== 'ALL') {
        qs.push(`branchId=${encodeURIComponent(branchFilter)}`);
      }
      if (courseFilter !== 'ALL') {
        qs.push(`courseId=${encodeURIComponent(courseFilter)}`);
      }
      if (statusFilter !== 'ALL') {
        qs.push(`status=${encodeURIComponent(statusFilter)}`);
      }

      const [
        branchRows,
        courseRows,
        batchRows,
        admissionRows,
        inquiryRows,
      ] = await Promise.all([
        apiFetch<BranchItem[]>('/branches'),
        canReadAcademics
          ? apiFetch<CourseItem[]>('/academics/courses')
          : Promise.resolve([] as CourseItem[]),
        canReadAcademics
          ? apiFetch<BatchItem[]>('/academics/batches')
          : Promise.resolve([] as BatchItem[]),
        apiFetch<AdmissionItem[]>(
          `/admissions${qs.length ? `?${qs.join('&')}` : ''}`,
        ),
        canReadCrm
          ? apiFetch<InquiryItem[]>('/crm/inquiries')
          : Promise.resolve([] as InquiryItem[]),
      ]);

      setBranches(branchRows);
      setCourses(courseRows.filter((c) => c.status === 'ACTIVE'));
      setBatches(batchRows.filter((b) => b.status !== 'CANCELLED'));
      setAdmissions(admissionRows);
      setOpenInquiries(
        inquiryRows.filter(
          (i) => i.status !== 'CONVERTED' && i.status !== 'LOST',
        ),
      );

      setSelectedAdmission((prev) =>
        prev ? admissionRows.find((a) => a.id === prev.id) ?? null : null,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load admissions.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    apiFetch,
    isSuperAdmin,
    branchFilter,
    courseFilter,
    statusFilter,
    canReadCrm,
    canReadAcademics,
  ]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const populateFromInquiry = React.useCallback(
    (inq: InquiryItem) => {
      setLinkedInquiryId(inq.id);
      setFormBranchId(inq.branchId);
      setFormCourseId(inq.interestedCourseId ?? courses[0]?.id ?? '');
      setFormBatchId('');
      setFormStudentName(inq.studentName);
      setFormPhone(inq.phone);
      setFormEmail(inq.email ?? '');
      setFormNotes(inq.notes ?? '');
    },
    [courses],
  );

  // Automatically open pre-filled modal when navigated via CRM "Convert ->"
  React.useEffect(() => {
    if (initialInquiry && canWriteAdmissions) {
      populateFromInquiry(initialInquiry);
      setFormDiscount('0');
      setFormUpfrontPaid('0');
      setFormInstallmentCount('3');
      setFormInitialStatus('CONFIRMED');
      setCreateOpen(true);
    }
  }, [initialInquiry, canWriteAdmissions, populateFromInquiry]);

  const openDirectAdmissionModal = () => {
    onClearInitialInquiry?.();
    setLinkedInquiryId('');
    const defaultBranchId =
      session?.branch?.id ??
      (branchFilter !== 'ALL' ? branchFilter : branches[0]?.id ?? '');
    setFormBranchId(defaultBranchId);
    const defaultCourseId = courses[0]?.id ?? '';
    setFormCourseId(defaultCourseId);
    setFormBatchId('');
    setFormStudentName('');
    setFormPhone('');
    setFormEmail('');
    setFormPassword('');
    setFormDob('');
    setFormGender('');
    setFormGuardianName('');
    setFormGuardianPhone('');
    setFormAddress('');
    setFormQualification('');
    setFormNotes('');
    setFormDiscount('0');
    setFormUpfrontPaid('0');
    setFormInstallmentCount('3');
    setFormAdmissionDate(new Date().toISOString().slice(0, 10));
    setFormFirstDueDate(new Date().toISOString().slice(0, 10));
    setFormIntervalDays('30');
    setFormInitialStatus('CONFIRMED');
    setCreateOpen(true);
  };

  // Matching batches filtered by branch + course
  const matchingBatches = React.useMemo(() => {
    const targetBranchId = formBranchId || session?.branch?.id || '';
    return batches.filter((b) => {
      if (targetBranchId && b.branchId !== targetBranchId) return false;
      if (formCourseId && b.courseId !== formCourseId) return false;
      return true;
    });
  }, [batches, formBranchId, formCourseId, session?.branch?.id]);

  // Auto-select first matching batch when course/branch changes
  React.useEffect(() => {
    if (!createOpen) return;
    if (
      formBatchId &&
      matchingBatches.some((b) => b.id === formBatchId)
    ) {
      return;
    }
    setFormBatchId(matchingBatches[0]?.id ?? '');
  }, [createOpen, matchingBatches, formBatchId]);

  const selectedCourseObj = React.useMemo(
    () => courses.find((c) => c.id === formCourseId) ?? null,
    [courses, formCourseId],
  );

  // Live WYSIWYG Installment Schedule Preview (matches backend integer-cent split)
  const feePreview = React.useMemo(() => {
    const tuition = selectedCourseObj?.defaultFee ?? 0;
    const registration = selectedCourseObj?.registrationFee ?? 0;
    const gross = tuition + registration;
    const discount = isSuperAdmin
      ? Math.max(0, Number(formDiscount) || 0)
      : 0;
    const netTotal = Math.max(0, Number((gross - discount).toFixed(2)));
    const upfront = Math.min(
      netTotal,
      Math.max(0, Number(formUpfrontPaid) || 0),
    );
    const count = Math.min(
      12,
      Math.max(1, parseInt(formInstallmentCount, 10) || 1),
    );
    const interval = Math.min(
      90,
      Math.max(7, parseInt(formIntervalDays, 10) || 30),
    );
    const baseDate = formFirstDueDate
      ? new Date(formFirstDueDate)
      : new Date();

    const totalCents = Math.round(netTotal * 100);
    const baseCents = Math.floor(totalCents / count);
    const remCents = totalCents - baseCents * count;
    let remainingUpfrontCents = Math.round(upfront * 100);

    const rows = Array.from({ length: count }, (_, idx) => {
      const amountCents =
        idx === count - 1 ? baseCents + remCents : baseCents;
      const paidCents = Math.min(amountCents, remainingUpfrontCents);
      remainingUpfrontCents -= paidCents;
      const due = new Date(baseDate);
      due.setDate(due.getDate() + idx * interval);
      const status: InstallmentStatus =
        paidCents >= amountCents
          ? 'PAID'
          : paidCents > 0
            ? 'PARTIAL'
            : 'PENDING';
      return {
        num: idx + 1,
        dueDate: due.toISOString(),
        amount: amountCents / 100,
        paid: paidCents / 100,
        status,
      };
    });

    return { tuition, registration, gross, discount, netTotal, upfront, rows };
  }, [
    selectedCourseObj,
    isSuperAdmin,
    formDiscount,
    formUpfrontPaid,
    formInstallmentCount,
    formIntervalDays,
    formFirstDueDate,
  ]);

  const handleCreateAdmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCourseId || !formBatchId) {
      pushToast({
        variant: 'error',
        title: 'Course and batch required',
        description: 'Select an active course and batch with available seats.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiFetch<AdmissionItem>('/admissions', {
        method: 'POST',
        body: JSON.stringify({
          ...(isSuperAdmin && formBranchId ? { branchId: formBranchId } : {}),
          ...(linkedInquiryId ? { inquiryId: linkedInquiryId } : {}),
          courseId: formCourseId,
          batchId: formBatchId,
          studentName: formStudentName.trim(),
          phone: formPhone.trim(),
          email: formEmail.trim() || undefined,
          studentPassword: formPassword.trim() || undefined,
          admissionDate: formAdmissionDate
            ? new Date(formAdmissionDate).toISOString()
            : undefined,
          status: formInitialStatus,
          dateOfBirth: formDob
            ? new Date(formDob).toISOString()
            : undefined,
          gender: formGender.trim() || undefined,
          guardianName: formGuardianName.trim() || undefined,
          guardianPhone: formGuardianPhone.trim() || undefined,
          address: formAddress.trim() || undefined,
          qualification: formQualification.trim() || undefined,
          notes: formNotes.trim() || undefined,
          discountAmount: isSuperAdmin ? Number(formDiscount) || 0 : 0,
          upfrontPaid: Number(formUpfrontPaid) || 0,
          installmentCount: parseInt(formInstallmentCount, 10) || 1,
          firstDueDate: formFirstDueDate
            ? new Date(formFirstDueDate).toISOString()
            : undefined,
          installmentIntervalDays: parseInt(formIntervalDays, 10) || 30,
        }),
      });

      pushToast({
        variant: 'success',
        title: 'Admission created',
        description: `${created.admissionNumber} confirmed for ${created.studentName}.`,
      });
      setCreateOpen(false);
      onClearInitialInquiry?.();
      await loadData();
      setSelectedAdmission(created);
      onAdmissionChanged?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to record admission',
        description:
          err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdmission || !payingInstallment) return;
    setPayingSaving(true);
    try {
      const updated = await apiFetch<AdmissionItem>(
        `/admissions/${selectedAdmission.id}/installments/${payingInstallment.id}/pay`,
        {
          method: 'POST',
          body: JSON.stringify({ amountPaid: Number(payAmount) }),
        },
      );
      pushToast({
        variant: 'success',
        title: 'Installment payment recorded',
        description: `Collected ₹${Number(payAmount).toLocaleString('en-IN')} towards ${payingInstallment.title}.`,
      });
      setPayingInstallment(null);
      setPayAmount('');
      setSelectedAdmission(updated);
      await loadData();
      onAdmissionChanged?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Payment failed',
        description:
          err instanceof Error ? err.message : 'Unable to record payment.',
      });
    } finally {
      setPayingSaving(false);
    }
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdmission || !docFile) return;
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('documentType', docType);
      fd.append('file', docFile);

      await apiFetch(`/admissions/${selectedAdmission.id}/documents`, {
        method: 'POST',
        body: fd,
      });

      pushToast({
        variant: 'success',
        title: 'Document uploaded securely',
        description: `${docFile.name} encrypted and stored in private vault.`,
      });
      setDocFile(null);
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Document upload failed',
        description:
          err instanceof Error ? err.message : 'Invalid file format or size.',
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDownloadDocument = async (
    admissionId: string,
    docId: string,
    filename: string,
  ) => {
    setDownloadingDocId(docId);
    try {
      await apiDownload(
        `/admissions/${admissionId}/documents/${docId}/download`,
        filename,
      );
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Download failed',
        description:
          err instanceof Error ? err.message : 'Unable to download document.',
      });
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handleUpdateAdmissionStatus = async (
    newStatus: AdmissionStatus,
  ) => {
    if (!selectedAdmission) return;
    setStatusUpdating(true);
    try {
      const updated = await apiFetch<AdmissionItem>(
        `/admissions/${selectedAdmission.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: newStatus }),
        },
      );
      pushToast({
        variant: 'success',
        title: 'Admission status updated',
        description: `${updated.admissionNumber} marked ${newStatus}.`,
      });
      setConfirmCancelOpen(false);
      setSelectedAdmission(updated);
      await loadData();
      onAdmissionChanged?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    } finally {
      setStatusUpdating(false);
    }
  };

  const statsSummary = React.useMemo(() => {
    const total = admissions.length;
    const confirmed = admissions.filter(
      (a) => a.status === 'CONFIRMED',
    ).length;
    const pendingDocs = admissions.filter(
      (a) => a.status === 'PENDING_DOCUMENTS',
    ).length;
    const collected = admissions.reduce((acc, a) => acc + a.totalPaid, 0);
    const totalNet = admissions.reduce((acc, a) => acc + a.netFeeTotal, 0);

    return [
      {
        id: 'adm-total',
        label: 'Total Admissions',
        value: total,
        hint: `${admissions.filter((a) => Boolean(a.inquiryId)).length} converted from CRM leads`,
        icon: ClipboardCheck,
        tone: 'white' as const,
      },
      {
        id: 'adm-confirmed',
        label: 'Confirmed',
        value: confirmed,
        hint: `${admissions.filter((a) => a.status === 'CANCELLED').length} cancelled`,
        icon: CheckCircle2,
        tone: 'navy' as const,
      },
      {
        id: 'adm-pending',
        label: 'Pending Documents',
        value: pendingDocs,
        hint: 'Awaiting KYC / certificate upload',
        icon: FileText,
        tone: 'white' as const,
      },
      {
        id: 'adm-fees',
        label: 'Fees Collected',
        value: `₹${collected.toLocaleString('en-IN')}`,
        hint: `of ₹${totalNet.toLocaleString('en-IN')} net fee plans`,
        icon: IndianRupee,
        tone: 'white' as const,
      },
    ];
  }, [admissions]);

  const columns: DataTableColumn<AdmissionItem>[] = [
    {
      key: 'admission',
      header: 'Admission #',
      sortable: true,
      sortValue: (row) => row.admissionNumber,
      cell: (row) => (
        <div>
          <p className="font-bold text-[var(--erp-ink)]">
            {row.admissionNumber}
          </p>
          <p className="text-xs text-[var(--erp-ink-muted)]">
            {formatDate(row.admissionDate)}
            {row.inquiry ? ` • From ${row.inquiry.inquiryNumber}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'student',
      header: 'Student & Phone',
      sortable: true,
      sortValue: (row) => row.studentName,
      cell: (row) => (
        <div>
          <p className="font-bold text-[var(--erp-ink)]">{row.studentName}</p>
          <p className="text-xs text-[var(--erp-ink-muted)]">
            {row.phone} {row.email ? `• ${row.email}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'academic',
      header: 'Course & Batch',
      cell: (row) => (
        <div>
          <p className="font-semibold text-[var(--erp-ink)]">
            {row.course.code} — {row.course.name}
          </p>
          <p className="text-xs text-[var(--erp-ink-muted)]">
            Batch {row.batch.code} • {row.branch.code}
          </p>
        </div>
      ),
    },
    {
      key: 'fees',
      header: 'Fee Plan & Balance',
      sortable: true,
      sortValue: (row) => row.netFeeTotal,
      cell: (row) => (
        <div>
          <p className="text-xs font-bold text-[var(--erp-ink)]">
            Paid ₹{row.totalPaid.toLocaleString('en-IN')} / ₹
            {row.netFeeTotal.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-[var(--erp-ink-muted)]">
            {row.installmentCount} installment(s) • Due ₹
            {row.balanceDue.toLocaleString('en-IN')}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status & Docs',
      sortable: true,
      sortValue: (row) => row.status,
      cell: (row) => (
        <div className="space-y-1">
          <Badge variant={admissionStatusVariant(row.status)}>
            {row.status.replace('_', ' ')}
          </Badge>
          <p className="text-[11px] text-[var(--erp-ink-muted)]">
            {row.documents.length} document(s)
          </p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Manage',
      cell: (row) => (
        <DimensionalButton
          variant="cream"
          size="sm"
          onClick={() => setSelectedAdmission(row)}
        >
          <FileCheck2 className="h-3.5 w-3.5" />
          Details & Docs
        </DimensionalButton>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Phase 4 • Admissions, Fee Plans & KYC Vault"
        title="Admissions & Enrollment Desk"
        description="Convert CRM leads or register direct admissions, auto-generate batch enrollments and installment schedules, collect installment payments, and manage private admission documents."
        actions={
          canWriteAdmissions ? (
            <DimensionalButton
              variant="purple"
              size="sm"
              onClick={openDirectAdmissionModal}
            >
              <FilePlus2 className="h-4 w-4" />
              New Admission
            </DimensionalButton>
          ) : null
        }
      />

      <SummaryStatGrid items={statsSummary} />

      <SurfaceCard elevation="pop" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {isSuperAdmin ? (
              <SelectInput
                aria-label="Filter admissions by branch"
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
              aria-label="Filter admissions by course"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="w-auto min-w-[180px]"
            >
              <option value="ALL">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </SelectInput>

            <SelectInput
              aria-label="Filter admissions by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as AdmissionStatus | 'ALL')
              }
              className="w-auto min-w-[170px]"
            >
              <option value="ALL">All Statuses</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="PENDING_DOCUMENTS">Pending Documents</option>
              <option value="CANCELLED">Cancelled</option>
            </SelectInput>
          </div>
        </div>

        {error ? (
          <ErrorState
            title="Could not load admissions"
            description={error}
            onRetry={() => void loadData()}
          />
        ) : (
          <DataTable
            rows={admissions}
            getRowId={(r) => r.id}
            columns={columns}
            loading={loading}
            pageSize={8}
            searchPlaceholder="Search admission #, student name, phone or course..."
            searchPredicate={(row, q) =>
              `${row.admissionNumber} ${row.studentName} ${row.phone} ${row.course.name} ${row.batch.code}`
                .toLowerCase()
                .includes(q.toLowerCase())
            }
            emptyTitle="No admissions recorded yet"
            emptyDescription="Convert an open CRM inquiry or click New Admission to register a student with a course fee plan."
          />
        )}
      </SurfaceCard>

      {/* Create / Convert Admission Modal */}
      {createOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard
            elevation="pop"
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-[var(--erp-ink)]">
                  {linkedInquiryId
                    ? 'Convert Inquiry into Admission'
                    : 'Create New Admission'}
                </h3>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  Creates Student account if new, syncs Batch Enrollment, and
                  generates installment schedule atomically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  onClearInitialInquiry?.();
                }}
                className="rounded-xl p-1.5 text-[var(--erp-ink-muted)] hover:bg-[var(--erp-cream-surface)]"
                aria-label="Close admission modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAdmission} className="space-y-5">
              {/* Optional Link Existing Open Inquiry */}
              {openInquiries.length > 0 ? (
                <div className="rounded-2xl border border-[var(--gold)]/30 bg-[var(--erp-gold-soft)]/45 p-3.5">
                  <FormField
                    label="Reuse CRM Inquiry (Optional — auto-fills details & marks inquiry Converted)"
                    id="adm-inquiry"
                  >
                    <SelectInput
                      id="adm-inquiry"
                      value={linkedInquiryId}
                      onChange={(e) => {
                        const id = e.target.value;
                        if (!id) {
                          setLinkedInquiryId('');
                          onClearInitialInquiry?.();
                          return;
                        }
                        const found = openInquiries.find((i) => i.id === id);
                        if (found) populateFromInquiry(found);
                      }}
                    >
                      <option value="">Direct Walk-in / No CRM Inquiry</option>
                      {openInquiries.map((inq) => (
                        <option key={inq.id} value={inq.id}>
                          {inq.inquiryNumber} — {inq.studentName} ({inq.phone})
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>
                </div>
              ) : null}

              {/* Academic Placement */}
              <div className="grid gap-4 sm:grid-cols-3">
                {isSuperAdmin ? (
                  <FormField label="Branch" id="adm-branch" required>
                    <SelectInput
                      id="adm-branch"
                      value={formBranchId}
                      onChange={(e) => setFormBranchId(e.target.value)}
                      disabled={Boolean(linkedInquiryId)}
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

                <FormField label="Course" id="adm-course" required>
                  <SelectInput
                    id="adm-course"
                    value={formCourseId}
                    onChange={(e) => setFormCourseId(e.target.value)}
                    required
                  >
                    <option value="">Select active course...</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name} (₹
                        {c.defaultFee.toLocaleString('en-IN')})
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField label="Batch" id="adm-batch" required>
                  <SelectInput
                    id="adm-batch"
                    value={formBatchId}
                    onChange={(e) => setFormBatchId(e.target.value)}
                    required
                  >
                    <option value="">
                      {matchingBatches.length
                        ? 'Select batch...'
                        : 'No matching batch in branch'}
                    </option>
                    {matchingBatches.map((b) => {
                      const seatsLeft = Math.max(
                        0,
                        b.capacity - (b.activeEnrollmentCount ?? 0),
                      );
                      return (
                        <option key={b.id} value={b.id} disabled={seatsLeft === 0}>
                          {b.code} — {b.name} ({seatsLeft} seats left)
                        </option>
                      );
                    })}
                  </SelectInput>
                </FormField>
              </div>

              {/* Student & Guardian Details */}
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  label="Student Full Name"
                  id="adm-name"
                  required
                >
                  <TextInput
                    id="adm-name"
                    value={formStudentName}
                    onChange={(e) => setFormStudentName(e.target.value)}
                    required
                  />
                </FormField>

                <FormField label="Phone Number" id="adm-phone" required>
                  <TextInput
                    id="adm-phone"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    required
                  />
                </FormField>

                <FormField
                  label="Student Email (Portal Login)"
                  id="adm-email"
                >
                  <TextInput
                    id="adm-email"
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="Auto-generated if omitted"
                  />
                </FormField>

                <FormField label="Admission Date" id="adm-date" required>
                  <TextInput
                    id="adm-date"
                    type="date"
                    value={formAdmissionDate}
                    onChange={(e) => setFormAdmissionDate(e.target.value)}
                    required
                  />
                </FormField>

                <FormField label="Initial Status" id="adm-status">
                  <SelectInput
                    id="adm-status"
                    value={formInitialStatus}
                    onChange={(e) =>
                      setFormInitialStatus(
                        e.target.value as 'CONFIRMED' | 'PENDING_DOCUMENTS',
                      )
                    }
                  >
                    <option value="CONFIRMED">Confirmed</option>
                    <option value="PENDING_DOCUMENTS">Pending Documents</option>
                  </SelectInput>
                </FormField>

                <FormField
                  label="Portal Password (Optional)"
                  id="adm-password"
                >
                  <TextInput
                    id="adm-password"
                    type="password"
                    minLength={8}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="Min 8 chars if setting manually"
                  />
                </FormField>

                <FormField label="Date of Birth" id="adm-dob">
                  <TextInput
                    id="adm-dob"
                    type="date"
                    value={formDob}
                    onChange={(e) => setFormDob(e.target.value)}
                  />
                </FormField>

                <FormField label="Guardian Name" id="adm-guardian">
                  <TextInput
                    id="adm-guardian"
                    value={formGuardianName}
                    onChange={(e) => setFormGuardianName(e.target.value)}
                  />
                </FormField>

                <FormField label="Qualification" id="adm-qual">
                  <TextInput
                    id="adm-qual"
                    value={formQualification}
                    onChange={(e) => setFormQualification(e.target.value)}
                    placeholder="e.g. HSC / B.Sc IT"
                  />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Guardian Phone" id="adm-gphone">
                  <TextInput
                    id="adm-gphone"
                    value={formGuardianPhone}
                    onChange={(e) => setFormGuardianPhone(e.target.value)}
                  />
                </FormField>

                <FormField label="Address" id="adm-address">
                  <TextInput
                    id="adm-address"
                    value={formAddress}
                    onChange={(e) => setFormAddress(e.target.value)}
                  />
                </FormField>
              </div>

              {/* Fee Plan & Installment Schedule Configurator */}
              <div className="space-y-3 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/75 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-extrabold text-[var(--erp-ink)]">
                      Fee Plan & Installment Schedule
                    </h4>
                    <p className="text-xs text-[var(--erp-ink-muted)]">
                      Tuition ₹{feePreview.tuition.toLocaleString('en-IN')} +
                      Registration ₹
                      {feePreview.registration.toLocaleString('en-IN')} = Net ₹
                      {feePreview.netTotal.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <Badge variant="success">
                    Net Fee: ₹{feePreview.netTotal.toLocaleString('en-IN')}
                  </Badge>
                </div>

                <div className="grid gap-3 sm:grid-cols-5">
                  <FormField
                    label={
                      isSuperAdmin
                        ? 'Discount (₹)'
                        : 'Discount (Super Admin Only)'
                    }
                    id="adm-discount"
                  >
                    <TextInput
                      id="adm-discount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={isSuperAdmin ? formDiscount : '0'}
                      onChange={(e) => setFormDiscount(e.target.value)}
                      disabled={!isSuperAdmin}
                    />
                  </FormField>

                  <FormField label="Upfront Paid (₹)" id="adm-upfront">
                    <TextInput
                      id="adm-upfront"
                      type="number"
                      min="0"
                      max={feePreview.netTotal}
                      step="0.01"
                      value={formUpfrontPaid}
                      onChange={(e) => setFormUpfrontPaid(e.target.value)}
                    />
                  </FormField>

                  <FormField label="Installments (1-12)" id="adm-inst">
                    <TextInput
                      id="adm-inst"
                      type="number"
                      min="1"
                      max="12"
                      value={formInstallmentCount}
                      onChange={(e) =>
                        setFormInstallmentCount(e.target.value)
                      }
                    />
                  </FormField>

                  <FormField label="First Due Date" id="adm-due">
                    <TextInput
                      id="adm-due"
                      type="date"
                      value={formFirstDueDate}
                      onChange={(e) => setFormFirstDueDate(e.target.value)}
                    />
                  </FormField>

                  <FormField label="Interval (Days)" id="adm-interval">
                    <TextInput
                      id="adm-interval"
                      type="number"
                      min="7"
                      max="90"
                      value={formIntervalDays}
                      onChange={(e) => setFormIntervalDays(e.target.value)}
                    />
                  </FormField>
                </div>

                {/* Live Installment Preview Table */}
                <div className="overflow-x-auto rounded-xl border border-[var(--erp-border-subtle)] bg-white dark:bg-[#14261f]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)]">
                        <th className="px-3 py-2">Installment</th>
                        <th className="px-3 py-2">Due Date</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="px-3 py-2 text-right">Upfront Applied</th>
                        <th className="px-3 py-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                      {feePreview.rows.map((r) => (
                        <tr key={r.num}>
                          <td className="px-3 py-1.5 font-semibold">
                            Installment {r.num}
                          </td>
                          <td className="px-3 py-1.5">
                            {formatDate(r.dueDate)}
                          </td>
                          <td className="px-3 py-1.5 text-right font-semibold">
                            ₹{r.amount.toLocaleString('en-IN')}
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            ₹{r.paid.toLocaleString('en-IN')}
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            <Badge variant={installmentStatusVariant(r.status)}>
                              {r.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <FormField label="Admission Notes" id="adm-notes">
                <TextareaInput
                  id="adm-notes"
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                />
              </FormField>

              <div className="flex justify-end gap-2">
                <DimensionalButton
                  type="button"
                  variant="cream"
                  onClick={() => {
                    setCreateOpen(false);
                    onClearInitialInquiry?.();
                  }}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  loading={submitting}
                >
                  Confirm & Generate Schedule
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Admission Details, Installments & Secure Documents Modal */}
      {selectedAdmission ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard
            elevation="pop"
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto"
          >
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--erp-border-subtle)] pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-extrabold text-[var(--erp-ink)]">
                      {selectedAdmission.studentName}
                    </h3>
                    <Badge
                      variant={admissionStatusVariant(selectedAdmission.status)}
                    >
                      {selectedAdmission.status.replace('_', ' ')}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-[var(--erp-ink-muted)]">
                    {selectedAdmission.admissionNumber} •{' '}
                    {selectedAdmission.course.name} (Batch{' '}
                    {selectedAdmission.batch.code}) •{' '}
                    {selectedAdmission.branch.name}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canWriteAdmissions &&
                  selectedAdmission.status === 'PENDING_DOCUMENTS' ? (
                    <DimensionalButton
                      variant="purple"
                      size="sm"
                      loading={statusUpdating}
                      onClick={() =>
                        void handleUpdateAdmissionStatus('CONFIRMED')
                      }
                    >
                      Mark Confirmed
                    </DimensionalButton>
                  ) : null}
                  {canWriteAdmissions &&
                  selectedAdmission.status !== 'CANCELLED' ? (
                    <DimensionalButton
                      variant="coral"
                      size="sm"
                      onClick={() => setConfirmCancelOpen(true)}
                    >
                      Cancel Admission
                    </DimensionalButton>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAdmission(null);
                      setPayingInstallment(null);
                    }}
                    className="rounded-xl p-1.5 text-[var(--erp-ink-muted)] hover:bg-[var(--erp-cream-surface)]"
                    aria-label="Close admission detail modal"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Fee Summary Bar */}
              <div className="grid gap-3 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/70 p-4 sm:grid-cols-4">
                <div>
                  <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                    Net Fee Plan
                  </p>
                  <p className="mt-0.5 text-base font-extrabold text-[var(--erp-ink)]">
                    ₹{selectedAdmission.netFeeTotal.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                    Total Collected
                  </p>
                  <p className="mt-0.5 text-base font-extrabold text-[var(--g700)] dark:text-[var(--lime2)]">
                    ₹{selectedAdmission.totalPaid.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                    Balance Due
                  </p>
                  <p className="mt-0.5 text-base font-extrabold text-[var(--erp-ink)]">
                    ₹{selectedAdmission.balanceDue.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                    Discount Applied
                  </p>
                  <p className="mt-0.5 text-base font-bold text-[var(--erp-ink)]">
                    ₹{selectedAdmission.discountAmount.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              {/* Installments Schedule */}
              <div className="space-y-3">
                <h4 className="flex items-center gap-2 text-sm font-extrabold text-[var(--erp-ink)]">
                  <Clock className="h-4 w-4 text-[var(--gold)]" />
                  Installment Schedule ({selectedAdmission.installments.length})
                </h4>

                <div className="overflow-x-auto rounded-2xl border border-[var(--erp-border-subtle)]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/70 text-[var(--erp-ink-muted)]">
                        <th className="px-3 py-2.5">Title</th>
                        <th className="px-3 py-2.5">Due Date</th>
                        <th className="px-3 py-2.5 text-right">Amount</th>
                        <th className="px-3 py-2.5 text-right">Paid</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                      {selectedAdmission.installments.map((inst) => {
                        const rem = Math.max(
                          0,
                          Number((inst.amount - inst.paidAmount).toFixed(2)),
                        );
                        return (
                          <tr key={inst.id}>
                            <td className="px-3 py-2.5 font-semibold text-[var(--erp-ink)]">
                              {inst.title}
                            </td>
                            <td className="px-3 py-2.5">
                              {formatDate(inst.dueDate)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold">
                              ₹{inst.amount.toLocaleString('en-IN')}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              ₹{inst.paidAmount.toLocaleString('en-IN')}
                            </td>
                            <td className="px-3 py-2.5">
                              <Badge
                                variant={installmentStatusVariant(inst.status)}
                              >
                                {inst.status}
                              </Badge>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              {canWriteAdmissions &&
                              selectedAdmission.status !== 'CANCELLED' &&
                              inst.status !== 'PAID' &&
                              inst.status !== 'WAIVED' ? (
                                <DimensionalButton
                                  variant="cream"
                                  size="sm"
                                  onClick={() => {
                                    setPayingInstallment(inst);
                                    setPayAmount(String(rem));
                                  }}
                                >
                                  Record Payment
                                </DimensionalButton>
                              ) : inst.paidAt ? (
                                <span className="text-[11px] text-[var(--erp-ink-muted)]">
                                  Paid {formatDate(inst.paidAt)}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {payingInstallment ? (
                  <form
                    onSubmit={handlePayInstallment}
                    className="flex flex-wrap items-end gap-3 rounded-2xl border border-[var(--g700)]/20 bg-[var(--erp-cream-surface)] p-3.5"
                  >
                    <div className="min-w-[220px] flex-1">
                      <FormField
                        label={`Collect Payment for ${payingInstallment.title} (₹)`}
                        id="pay-amount"
                      >
                        <TextInput
                          id="pay-amount"
                          type="number"
                          min="0.01"
                          max={Number(
                            (
                              payingInstallment.amount -
                              payingInstallment.paidAmount
                            ).toFixed(2),
                          )}
                          step="0.01"
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          required
                        />
                      </FormField>
                    </div>
                    <DimensionalButton
                      type="submit"
                      variant="purple"
                      size="sm"
                      loading={payingSaving}
                    >
                      Confirm Receipt
                    </DimensionalButton>
                    <DimensionalButton
                      type="button"
                      variant="cream"
                      size="sm"
                      onClick={() => setPayingInstallment(null)}
                    >
                      Cancel
                    </DimensionalButton>
                  </form>
                ) : null}
              </div>

              {/* Secure Private Document Vault */}
              <div className="space-y-3 border-t border-[var(--erp-border-subtle)] pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 text-sm font-extrabold text-[var(--erp-ink)]">
                    <ShieldCheck className="h-4 w-4 text-[var(--g700)]" />
                    Secure Admission Documents Vault (
                    {selectedAdmission.documents.length})
                  </h4>
                  <span className="text-[11px] text-[var(--erp-ink-muted)]">
                    PDF, PNG, JPG, WEBP • Max 5 MB • Private Authenticated Access
                  </span>
                </div>

                {canWriteAdmissions &&
                selectedAdmission.status !== 'CANCELLED' ? (
                  <form
                    onSubmit={handleUploadDocument}
                    className="flex flex-wrap items-end gap-3 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/70 p-3.5"
                  >
                    <div className="min-w-[200px]">
                      <FormField
                        label="Document Type"
                        id="doc-type"
                      >
                        <SelectInput
                          id="doc-type"
                          value={docType}
                          onChange={(e) =>
                            setDocType(e.target.value as AdmissionDocumentType)
                          }
                        >
                          {DOC_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>
                    </div>

                    <div className="min-w-[220px] flex-1">
                      <FormField
                        label="Select File"
                        id="doc-file"
                      >
                        <input
                          id="doc-file"
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                          onChange={(e) =>
                            setDocFile(e.target.files?.[0] ?? null)
                          }
                          className="block w-full rounded-xl border border-[var(--erp-border-subtle)] bg-white px-3 py-2 text-xs text-[var(--erp-ink)] file:mr-3 file:rounded-lg file:border-0 file:bg-[var(--g800)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white dark:bg-[#14261f]"
                          required
                        />
                      </FormField>
                    </div>

                    <DimensionalButton
                      type="submit"
                      variant="purple"
                      size="sm"
                      loading={uploadingDoc}
                    >
                      <Upload className="h-4 w-4" />
                      Upload Securely
                    </DimensionalButton>
                  </form>
                ) : null}

                {selectedAdmission.documents.length === 0 ? (
                  <EmptyState
                    title="No documents uploaded yet"
                    description="Upload ID proof, passport photo, or qualification certificates to keep admission records compliant."
                  />
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {selectedAdmission.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--erp-border-subtle)] bg-white p-3 dark:bg-[#14261f]"
                      >
                        <div className="min-w-0">
                          <Badge variant="cream">
                            {docTypeLabel(doc.documentType)}
                          </Badge>
                          <p className="mt-1 truncate text-xs font-bold text-[var(--erp-ink)]">
                            {doc.originalName}
                          </p>
                          <p className="text-[11px] text-[var(--erp-ink-muted)]">
                            {formatBytes(doc.sizeBytes)} •{' '}
                            {formatDate(doc.createdAt)}
                          </p>
                        </div>
                        <DimensionalButton
                          variant="cream"
                          size="sm"
                          loading={downloadingDocId === doc.id}
                          onClick={() =>
                            void handleDownloadDocument(
                              selectedAdmission.id,
                              doc.id,
                              doc.originalName,
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </DimensionalButton>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </SurfaceCard>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmCancelOpen}
        onCancel={() => setConfirmCancelOpen(false)}
        onConfirm={() => void handleUpdateAdmissionStatus('CANCELLED')}
        tone="coral"
        title="Cancel this admission?"
        description="Cancelling will mark the linked Batch Enrollment as DROPPED and waive any unpaid fee installments. Recorded payments remain in audit history."
        confirmLabel={statusUpdating ? 'Cancelling...' : 'Confirm Cancellation'}
      />
    </div>
  );
}
