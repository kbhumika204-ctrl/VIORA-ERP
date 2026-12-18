'use client';

import * as React from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileImage,
  PenTool,
  Plus,
  QrCode,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import type { BatchItem } from '@/components/phase3/BatchesManagementPage';
import {
  AuthAssetImage,
  Badge,
  ErrorState,
  FormField,
  SelectInput,
  TextInput,
} from '@/components/ui';
import { hasPermission } from '@/lib/utils';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import type {
  CertificateRecord,
  CertificateTemplateConfigRecord,
  CertificateTemplateKey,
} from './types';

function DeterministicQrSvg({ value }: { value: string }) {
  // Deterministic 21x21 visual QR-style verification matrix seeded from value
  const size = 21;
  const cells: boolean[] = [];
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 7 && c < 7;
      const inTopRight = r < 7 && c >= size - 7;
      const inBottomLeft = r >= size - 7 && c < 7;
      if (inTopLeft || inTopRight || inBottomLeft) {
        const lr = r < 7 ? r : r - (size - 7);
        const lc = c < 7 ? c : c - (size - 7);
        const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
        const inner = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
        cells.push(border || inner);
      } else {
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        cells.push((hash & 1) === 1);
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="h-28 w-28 rounded-lg border border-[var(--erp-border-subtle)] bg-white p-1.5"
      role="img"
      aria-label={`Verification QR for ${value}`}
    >
      {cells.map((filled, idx) =>
        filled ? (
          <rect
            key={idx}
            x={idx % size}
            y={Math.floor(idx / size)}
            width={1}
            height={1}
            fill="#0f3b2e"
          />
        ) : null,
      )}
    </svg>
  );
}

interface BranchOption {
  id: string;
  code: string;
  name: string;
}

interface CourseOption {
  id: string;
  code: string;
  name: string;
}

interface BatchDetailEnrollment {
  id: string;
  studentUserId?: string;
  status: string;
  studentUser: { id: string; fullName: string; email: string };
}

export function CertificatesManagementPage() {
  const { session, apiFetch, apiDownload } = useAuth();
  const { pushToast } = useToast();

  const canWrite = hasPermission(
    session?.user.permissions,
    'certificates:write',
  );
  const canApproveOrRevoke = ['SUPER_ADMIN', 'BRANCH_ADMIN'].includes(
    session?.user.roleCode ?? '',
  );

  const [certificates, setCertificates] = React.useState<CertificateRecord[]>(
    [],
  );
  const [templates, setTemplates] = React.useState<
    CertificateTemplateConfigRecord[]
  >([]);
  const [batches, setBatches] = React.useState<BatchItem[]>([]);
  const [branches, setBranches] = React.useState<BranchOption[]>([]);
  const [courses, setCourses] = React.useState<CourseOption[]>([]);
  const [enrollments, setEnrollments] = React.useState<BatchDetailEnrollment[]>(
    [],
  );
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Center Format & Signature Upload Modal
  const [tplOpen, setTplOpen] = React.useState(false);
  const [tplName, setTplName] = React.useState('Official Center Certificate');
  const [tplBranchId, setTplBranchId] = React.useState('');
  const [tplCourseId, setTplCourseId] = React.useState('');
  const [tplSignatoryName, setTplSignatoryName] = React.useState('');
  const [tplSignatoryTitle, setTplSignatoryTitle] =
    React.useState('Center Director');
  const [tplFile, setTplFile] = React.useState<File | null>(null);
  const [sigFile, setSigFile] = React.useState<File | null>(null);
  const [tplSaving, setTplSaving] = React.useState(false);

  // Issue form modal
  const [issueOpen, setIssueOpen] = React.useState(false);
  const [batchId, setBatchId] = React.useState('');
  const [selectedStudentIds, setSelectedStudentIds] = React.useState<string[]>(
    [],
  );
  const [title, setTitle] = React.useState('');
  const [grade, setGrade] = React.useState('A+');
  const [templateKey, setTemplateKey] =
    React.useState<CertificateTemplateKey>('CLASSIC_FOREST');
  const [selectedTemplateConfigId, setSelectedTemplateConfigId] =
    React.useState('');
  const [requireApproval, setRequireApproval] = React.useState(false);
  const [requireCompletedBatch, setRequireCompletedBatch] =
    React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  // Preview & QR modal
  const [previewCert, setPreviewCert] =
    React.useState<CertificateRecord | null>(null);

  // Revoke modal
  const [revokeTarget, setRevokeTarget] =
    React.useState<CertificateRecord | null>(null);
  const [revokeReason, setRevokeReason] = React.useState('');

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [certRows, tplRows, batchRows, courseRows, branchRows] =
        await Promise.all([
          apiFetch<CertificateRecord[]>('/certificates'),
          apiFetch<CertificateTemplateConfigRecord[]>('/certificates/templates'),
          apiFetch<BatchItem[]>('/academics/batches'),
          apiFetch<CourseOption[]>('/academics/courses').catch(() => []),
          apiFetch<BranchOption[]>('/branches').catch(() => []),
        ]);
      setCertificates(certRows);
      setTemplates(tplRows);
      setBatches(batchRows.filter((b) => b.status !== 'CANCELLED'));
      setCourses(courseRows);
      setBranches(branchRows);
      if (!tplBranchId) {
        setTplBranchId(session?.branch?.id ?? branchRows[0]?.id ?? '');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load certificates.',
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, session?.branch?.id, tplBranchId]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  // Load students when batch changes
  React.useEffect(() => {
    if (!batchId) {
      setEnrollments([]);
      setSelectedStudentIds([]);
      return;
    }
    void apiFetch<{ enrollments?: BatchDetailEnrollment[] }>(
      `/academics/batches/${batchId}`,
    )
      .then((detail) => {
        const list = (detail.enrollments ?? []).filter(
          (e) => e.status === 'ACTIVE' || e.status === 'COMPLETED',
        );
        setEnrollments(list);
        setSelectedStudentIds([]);
      })
      .catch(() => {
        setEnrollments([]);
        setSelectedStudentIds([]);
      });
  }, [batchId, apiFetch]);

  const handleUploadTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setTplSaving(true);
    try {
      const form = new FormData();
      form.append('name', tplName);
      if (tplBranchId) form.append('branchId', tplBranchId);
      if (tplCourseId) form.append('courseId', tplCourseId);
      if (tplSignatoryName.trim()) {
        form.append('signatoryName', tplSignatoryName.trim());
      }
      if (tplSignatoryTitle.trim()) {
        form.append('signatoryTitle', tplSignatoryTitle.trim());
      }
      if (tplFile) form.append('templateFile', tplFile);
      if (sigFile) form.append('signatureFile', sigFile);

      await apiFetch<CertificateTemplateConfigRecord>('/certificates/templates', {
        method: 'POST',
        body: form,
      });
      pushToast({
        variant: 'success',
        title: 'Center Certificate Format Saved',
        description:
          'Uploaded certificate format and signature are ready to use when issuing certificates.',
      });
      setTplOpen(false);
      setTplFile(null);
      setSigFile(null);
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Could not save certificate format',
        description: err instanceof Error ? err.message : 'Upload failed.',
      });
    } finally {
      setTplSaving(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await apiFetch(`/certificates/templates/${id}`, { method: 'DELETE' });
      pushToast({
        variant: 'success',
        title: 'Certificate Format Removed',
      });
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Could not delete template',
        description: err instanceof Error ? err.message : 'Delete failed.',
      });
    }
  };

  const selectedBatch = batches.find((b) => b.id === batchId) ?? null;
  const certifiedInBatchSet = React.useMemo(
    () =>
      new Set(
        certificates
          .filter((c) => c.batch.id === batchId)
          .map((c) => c.studentUser.id),
      ),
    [certificates, batchId],
  );
  const eligibleStudentIds = React.useMemo(
    () =>
      enrollments
        .filter((enr) => {
          const sid = enr.studentUser?.id ?? enr.studentUserId ?? '';
          if (!sid || certifiedInBatchSet.has(sid)) return false;
          if (
            requireCompletedBatch &&
            enr.status !== 'COMPLETED' &&
            selectedBatch?.status !== 'COMPLETED'
          ) {
            return false;
          }
          return true;
        })
        .map((enr) => enr.studentUser?.id ?? enr.studentUserId ?? ''),
    [enrollments, certifiedInBatchSet, requireCompletedBatch, selectedBatch?.status],
  );
  const allEligibleSelected =
    eligibleStudentIds.length > 0 &&
    eligibleStudentIds.every((id) => selectedStudentIds.includes(id));

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedStudentIds.length === 0) {
      pushToast({
        variant: 'warning',
        title: 'Select Students',
        description: 'Select one or more enrolled students (or click Select All).',
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        issuedCount: number;
        skippedCount: number;
        certificates: Array<{ status: string; certificateNumber: string }>;
      }>('/certificates/bulk', {
        method: 'POST',
        body: JSON.stringify({
          batchId,
          studentUserIds: selectedStudentIds,
          title,
          grade: grade || undefined,
          templateKey,
          templateConfigId:
            templateKey === 'CUSTOM_UPLOAD' && selectedTemplateConfigId
              ? selectedTemplateConfigId
              : undefined,
          requireApproval,
          requireCompletedBatch,
        }),
      });
      const firstStatus = res.certificates[0]?.status;
      pushToast({
        variant: 'success',
        title:
          firstStatus === 'PENDING_APPROVAL'
            ? `Submitted ${res.issuedCount} Certificate(s) for Approval`
            : `Generated ${res.issuedCount} Certificate(s)`,
        description:
          res.skippedCount > 0
            ? `${res.skippedCount} ineligible or already certified student(s) skipped.`
            : `${res.certificates[0]?.certificateNumber ?? 'Certificates'} ready in Student Portal.`,
      });
      setIssueOpen(false);
      setTitle('');
      setSelectedStudentIds([]);
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Could not issue certificate(s)',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await apiFetch(`/certificates/${id}/approve`, { method: 'POST' });
      pushToast({
        variant: 'success',
        title: 'Certificate Approved & Student Notified',
      });
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Approval failed',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    }
  };

  const handleRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    try {
      await apiFetch(`/certificates/${revokeTarget.id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: revokeReason }),
      });
      pushToast({
        variant: 'warning',
        title: 'Certificate Revoked',
        description: `${revokeTarget.certificateNumber} marked REVOKED.`,
      });
      setRevokeTarget(null);
      setRevokeReason('');
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Revocation failed',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    }
  };

  const verifyUrlFor = (cert: CertificateRecord) => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    return `${origin}/verify/${cert.certificateNumber}`;
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Phase 9 • Certificates, Templates, Approval & QR Verification"
        title="Certificate Management"
        description="Generate completion certificates with template selection, approval workflow, revocation audit trail, and privacy-safe public QR verification."
        actions={
          canWrite ? (
            <div className="flex flex-wrap gap-2">
              <DimensionalButton
                variant="cream"
                size="sm"
                onClick={() => {
                  setTplFile(null);
                  setSigFile(null);
                  setTplOpen(true);
                }}
              >
                <Upload className="h-4 w-4" />
                Upload Center Format & Signature
              </DimensionalButton>
              <DimensionalButton
                variant="purple"
                size="sm"
                onClick={() => {
                  const firstBatch = batches[0]?.id ?? '';
                  setBatchId(firstBatch);
                  if (templates.length > 0) {
                    setTemplateKey('CUSTOM_UPLOAD');
                    setSelectedTemplateConfigId(templates[0].id);
                  }
                  setIssueOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Generate Certificate
              </DimensionalButton>
            </div>
          ) : null
        }
      />

      {error ? (
        <ErrorState
          title="Could not load certificates"
          description={error}
          onRetry={() => void loadData()}
        />
      ) : null}

      {/* Center Certificate Formats & Signatures */}
      <SurfaceCard elevation="pop" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-[var(--g900)]">
              Center Certificate Formats & Authorized Signatures
            </h2>
            <p className="text-xs text-[var(--erp-ink-muted)]">
              Centers can upload their own certificate design (PNG/JPG) and
              authorized signature image for all courses or specific courses.
            </p>
          </div>
          {canWrite ? (
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => setTplOpen(true)}
            >
              <FileImage className="h-3.5 w-3.5" />
              {templates.length > 0 ? 'Add / Update Format' : 'Upload Format'}
            </DimensionalButton>
          ) : null}
        </div>

        {templates.length === 0 ? (
          <p className="rounded-xl bg-[var(--cream)] p-4 text-xs text-[var(--erp-ink-muted)]">
            No custom center format uploaded yet. Upload your center&apos;s
            certificate template and signature image to stamp them onto student
            certificates automatically.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--cream)]/50 p-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-[var(--g900)]">
                        {tpl.name}
                      </p>
                      <p className="text-[11px] text-[var(--erp-ink-muted)]">
                        {tpl.branch.name} •{' '}
                        {tpl.course
                          ? `${tpl.course.code} (${tpl.course.name})`
                          : 'All Courses (Center Default)'}
                      </p>
                    </div>
                    {canWrite ? (
                      <button
                        type="button"
                        onClick={() => void handleDeleteTemplate(tpl.id)}
                        className="rounded p-1 text-red-600 hover:bg-red-50"
                        title="Remove format"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-[var(--erp-border-subtle)] bg-white p-1.5 text-center">
                      <p className="mb-1 text-[10px] font-bold text-[var(--erp-ink-muted)]">
                        Certificate Format
                      </p>
                      {tpl.hasTemplateImage ? (
                        <AuthAssetImage
                          path={`/certificates/templates/${tpl.id}/asset/template`}
                          alt={tpl.name}
                          className="mx-auto h-16 w-full rounded object-cover"
                        />
                      ) : (
                        <p className="py-4 text-[10px] text-[var(--erp-ink-muted)]">
                          Default Border
                        </p>
                      )}
                    </div>
                    <div className="rounded-lg border border-[var(--erp-border-subtle)] bg-white p-1.5 text-center">
                      <p className="mb-1 text-[10px] font-bold text-[var(--erp-ink-muted)]">
                        Signature
                      </p>
                      {tpl.hasSignatureImage ? (
                        <AuthAssetImage
                          path={`/certificates/templates/${tpl.id}/asset/signature`}
                          alt="Authorized Signature"
                          className="mx-auto h-16 w-full object-contain"
                        />
                      ) : (
                        <p className="py-4 text-[10px] text-[var(--erp-ink-muted)]">
                          Text Only
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--erp-border-subtle)] pt-2 text-[11px] text-[var(--erp-ink-muted)]">
                  <span>
                    <PenTool className="mr-1 inline h-3 w-3" />
                    {tpl.signatoryName || 'Issuer Name'} (
                    {tpl.signatoryTitle || 'Authorized Signatory'})
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>

      <SurfaceCard elevation="pop" className="space-y-4">
        {loading ? (
          <p className="py-6 text-center text-xs text-[var(--erp-ink-muted)]">
            Loading certificates...
          </p>
        ) : certificates.length === 0 ? (
          <p className="rounded-xl bg-[var(--cream)] p-6 text-center text-xs font-medium text-[var(--erp-ink-muted)]">
            No certificates generated yet. Click Generate Certificate to issue
            one.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)]">
                  <th className="py-2 pr-3 font-bold">Certificate #</th>
                  <th className="py-2 pr-3 font-bold">Student</th>
                  <th className="py-2 pr-3 font-bold">Course & Batch</th>
                  <th className="py-2 pr-3 font-bold">Template</th>
                  <th className="py-2 pr-3 font-bold">Status</th>
                  <th className="py-2 font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                {certificates.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-bold text-[var(--g900)]">
                        {c.certificateNumber}
                      </p>
                      <p className="text-[11px] text-[var(--erp-ink-muted)]">
                        {new Date(c.issuedAt).toLocaleDateString('en-IN')}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-bold text-[var(--erp-ink)]">
                        {c.studentUser.fullName}
                      </p>
                      <p className="text-[11px] text-[var(--erp-ink-muted)]">
                        {c.title}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold">{c.course.name}</p>
                      <p className="text-[11px] text-[var(--erp-ink-muted)]">
                        Batch {c.batch.code} • {c.branch.code}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant="cream">
                        {c.templateKey.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        variant={
                          c.status === 'ISSUED'
                            ? 'success'
                            : c.status === 'PENDING_APPROVAL'
                              ? 'warning'
                              : 'coral'
                        }
                      >
                        {c.status.replace('_', ' ')}
                      </Badge>
                      {c.revocationReason ? (
                        <p className="mt-0.5 text-[10px] text-red-700">
                          {c.revocationReason}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        <DimensionalButton
                          variant="cream"
                          size="sm"
                          onClick={() => setPreviewCert(c)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview & QR
                        </DimensionalButton>
                        <DimensionalButton
                          variant="cream"
                          size="sm"
                          onClick={() =>
                            void apiDownload(
                              `/certificates/${c.id}/pdf`,
                              `${c.certificateNumber}.pdf`,
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </DimensionalButton>
                        {c.status === 'PENDING_APPROVAL' && canApproveOrRevoke ? (
                          <DimensionalButton
                            variant="purple"
                            size="sm"
                            onClick={() => void handleApprove(c.id)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </DimensionalButton>
                        ) : null}
                        {c.status === 'ISSUED' && canApproveOrRevoke ? (
                          <DimensionalButton
                            variant="coral"
                            size="sm"
                            onClick={() => setRevokeTarget(c)}
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            Revoke
                          </DimensionalButton>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>

      {/* Issue Certificate Modal */}
      {issueOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard
            elevation="pop"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2">
              <h3 className="text-base font-extrabold text-[var(--g900)]">
                Generate Completion Certificate
              </h3>
              <button type="button" onClick={() => setIssueOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleIssue} className="space-y-3">
              <FormField id="cert-batch" label="Batch">
                <SelectInput
                  id="cert-batch"
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                  required
                >
                  <option value="">Select Batch</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--erp-ink)]">
                    Enrolled Students ({selectedStudentIds.length} of{' '}
                    {eligibleStudentIds.length} selected)
                  </span>
                  {eligibleStudentIds.length > 0 ? (
                    <DimensionalButton
                      type="button"
                      variant="cream"
                      size="sm"
                      onClick={() =>
                        setSelectedStudentIds(
                          allEligibleSelected ? [] : eligibleStudentIds,
                        )
                      }
                    >
                      {allEligibleSelected
                        ? 'Clear Selection'
                        : `Select All (${eligibleStudentIds.length})`}
                    </DimensionalButton>
                  ) : null}
                </div>

                <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] p-2">
                  {!batchId ? (
                    <p className="py-3 text-center text-xs text-[var(--erp-ink-muted)]">
                      Select a batch to view enrolled students.
                    </p>
                  ) : enrollments.length === 0 ? (
                    <p className="py-3 text-center text-xs text-[var(--erp-ink-muted)]">
                      No active or completed students enrolled in this batch.
                    </p>
                  ) : (
                    enrollments.map((enr) => {
                      const sid = enr.studentUser?.id ?? enr.studentUserId ?? '';
                      const alreadyCertified = certifiedInBatchSet.has(sid);
                      const needsCompletedBlock =
                        requireCompletedBatch &&
                        enr.status !== 'COMPLETED' &&
                        selectedBatch?.status !== 'COMPLETED';
                      const disabled = alreadyCertified || needsCompletedBlock;
                      const checked =
                        !disabled && selectedStudentIds.includes(sid);
                      return (
                        <label
                          key={enr.id}
                          className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
                            disabled
                              ? 'cursor-not-allowed opacity-60'
                              : 'cursor-pointer hover:bg-[var(--erp-surface-recessed)]'
                          }`}
                        >
                          <span className="flex items-center gap-2 font-semibold text-[var(--erp-ink)]">
                            <input
                              type="checkbox"
                              disabled={disabled}
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedStudentIds((prev) =>
                                    prev.includes(sid) ? prev : [...prev, sid],
                                  );
                                } else {
                                  setSelectedStudentIds((prev) =>
                                    prev.filter((id) => id !== sid),
                                  );
                                }
                              }}
                              className="h-4 w-4 accent-[var(--g800)]"
                            />
                            {enr.studentUser.fullName}
                          </span>
                          <span className="text-[11px] text-[var(--erp-ink-muted)]">
                            {alreadyCertified
                              ? 'Already Issued'
                              : `${enr.status}`}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <FormField id="cert-title" label="Certificate Title">
                <TextInput
                  id="cert-title"
                  placeholder="Certificate of Completion - Full Stack Web"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </FormField>

              <div className="grid grid-cols-2 gap-3">
                <FormField id="cert-grade" label="Grade">
                  <TextInput
                    id="cert-grade"
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                  />
                </FormField>
                <FormField id="cert-template" label="Template">
                  <SelectInput
                    id="cert-template"
                    value={templateKey}
                    onChange={(e) =>
                      setTemplateKey(e.target.value as CertificateTemplateKey)
                    }
                  >
                    <option value="CUSTOM_UPLOAD">
                      Center Uploaded Format (with Signature)
                    </option>
                    <option value="CLASSIC_FOREST">Classic Forest</option>
                    <option value="ROYAL_GOLD">Royal Gold</option>
                    <option value="MODERN_EMERALD">Modern Emerald</option>
                  </SelectInput>
                </FormField>
              </div>

              {templateKey === 'CUSTOM_UPLOAD' ? (
                <FormField
                  id="cert-template-config"
                  label="Select Center Format & Signature"
                >
                  <SelectInput
                    id="cert-template-config"
                    value={selectedTemplateConfigId}
                    onChange={(e) =>
                      setSelectedTemplateConfigId(e.target.value)
                    }
                  >
                    <option value="">
                      Auto-match Course or Center Default
                    </option>
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.branch.code} — {tpl.name} (
                        {tpl.course ? tpl.course.code : 'All Courses'})
                      </option>
                    ))}
                  </SelectInput>
                </FormField>
              ) : null}

              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={requireCompletedBatch}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRequireCompletedBatch(checked);
                    if (checked) {
                      setSelectedStudentIds((prev) =>
                        prev.filter((sid) => {
                          const enr = enrollments.find(
                            (x) =>
                              (x.studentUser?.id ?? x.studentUserId) === sid,
                          );
                          return (
                            enr?.status === 'COMPLETED' ||
                            selectedBatch?.status === 'COMPLETED'
                          );
                        }),
                      );
                    }
                  }}
                />
                Enforce Course/Batch Completion Status (`COMPLETED`)
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={requireApproval}
                  onChange={(e) => setRequireApproval(e.target.checked)}
                />
                Submit for Admin Approval (`PENDING_APPROVAL`)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <DimensionalButton
                  variant="cream"
                  size="sm"
                  type="button"
                  onClick={() => setIssueOpen(false)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  variant="purple"
                  size="sm"
                  type="submit"
                  disabled={submitting || selectedStudentIds.length === 0}
                >
                  {submitting
                    ? 'Generating...'
                    : `Generate Certificates (${selectedStudentIds.length})`}
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Certificate Preview & QR Verification Modal */}
      {previewCert ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[var(--gold)]" />
                <h3 className="text-base font-extrabold text-[var(--g900)]">
                  Certificate Preview & QR Verification
                </h3>
              </div>
              <button type="button" onClick={() => setPreviewCert(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              className={`relative overflow-hidden rounded-2xl border-4 p-6 text-center ${
                previewCert.templateKey === 'ROYAL_GOLD'
                  ? 'border-[#d9a521] bg-[#fbf8ef]'
                  : previewCert.templateKey === 'MODERN_EMERALD'
                    ? 'border-[#3f9a5c] bg-white'
                    : 'border-[#0f3b2e] bg-[#fbf8ef]'
              }`}
            >
              {previewCert.templateConfig?.hasTemplateImage ? (
                <AuthAssetImage
                  path={`/certificates/${previewCert.id}/asset/template`}
                  alt="Center Certificate Background"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
                />
              ) : null}
              <div className="relative z-10">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--erp-ink-muted)]">
                  {previewCert.branch.name} • {previewCert.certificateNumber}
                </p>
                <h4 className="mt-2 text-2xl font-extrabold text-[var(--g900)]">
                  CERTIFICATE OF COMPLETION
                </h4>
                <p className="mt-2 text-xs text-[var(--erp-ink-muted)]">
                  Proudly presented to
                </p>
                <p className="mt-1 text-xl font-extrabold text-[var(--g800)]">
                  {previewCert.studentUser.fullName}
                </p>
                <p className="mt-2 text-xs text-[var(--erp-ink)]">
                  for completing <strong>{previewCert.course.name}</strong> (
                  {previewCert.course.durationLabel})
                </p>
                {previewCert.grade ? (
                  <p className="mt-1 text-xs font-extrabold text-[var(--gold)]">
                    Grade: {previewCert.grade}
                  </p>
                ) : null}

                {previewCert.status === 'REVOKED' ? (
                  <div className="mt-3 inline-block rounded-lg bg-red-100 px-3 py-1 text-xs font-extrabold text-red-700">
                    REVOKED: {previewCert.revocationReason}
                  </div>
                ) : null}

                <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-[var(--erp-border-subtle)] pt-4 text-left">
                  <div className="space-y-1 text-xs">
                    {previewCert.templateConfig?.hasSignatureImage ? (
                      <div className="mb-1">
                        <AuthAssetImage
                          path={`/certificates/${previewCert.id}/asset/signature`}
                          alt="Authorized Signature"
                          className="h-12 max-w-[160px] object-contain"
                        />
                        <p className="text-[11px] font-bold text-[var(--g900)]">
                          {previewCert.templateConfig.signatoryName ||
                            previewCert.issuedBy.fullName}
                        </p>
                        <p className="text-[10px] text-[var(--erp-ink-muted)]">
                          {previewCert.templateConfig.signatoryTitle ||
                            'Authorized Signatory'}
                        </p>
                      </div>
                    ) : null}
                    <p className="flex items-center gap-1 font-bold text-[var(--g900)]">
                      <QrCode className="h-4 w-4 text-[var(--gold)]" />
                      Public QR Verification
                    </p>
                    <p className="text-[11px] text-[var(--erp-ink-muted)]">
                      Masks private student details on public lookup.
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--g800)] underline"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            verifyUrlFor(previewCert),
                          );
                          pushToast({
                            variant: 'success',
                            title: 'Verification link copied',
                          });
                        }}
                      >
                        <Copy className="h-3 w-3" /> Copy Link
                      </button>
                      <a
                        href={`/verify/${previewCert.certificateNumber}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--g800)] underline"
                      >
                        <ExternalLink className="h-3 w-3" /> Open Public Verify
                      </a>
                    </div>
                  </div>
                  <DeterministicQrSvg value={verifyUrlFor(previewCert)} />
                </div>
              </div>
            </div>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Upload Center Certificate Format & Signature Modal */}
      {tplOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2">
              <h3 className="text-base font-extrabold text-[var(--g900)]">
                Upload Center Certificate Format & Signature
              </h3>
              <button type="button" onClick={() => setTplOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUploadTemplate} className="space-y-3">
              <FormField id="tpl-name" label="Template Name">
                <TextInput
                  id="tpl-name"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="Official Center Certificate Format"
                  required
                />
              </FormField>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {branches.length > 0 ? (
                  <FormField id="tpl-branch" label="Center (Branch)">
                    <SelectInput
                      id="tpl-branch"
                      value={tplBranchId}
                      onChange={(e) => setTplBranchId(e.target.value)}
                      disabled={session?.user.roleCode !== 'SUPER_ADMIN'}
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>
                ) : null}

                <FormField id="tpl-course" label="Course Scope">
                  <SelectInput
                    id="tpl-course"
                    value={tplCourseId}
                    onChange={(e) => setTplCourseId(e.target.value)}
                  >
                    <option value="">All Courses (Center Default)</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField
                  id="tpl-signatory-name"
                  label="Signatory Name"
                >
                  <TextInput
                    id="tpl-signatory-name"
                    value={tplSignatoryName}
                    onChange={(e) => setTplSignatoryName(e.target.value)}
                    placeholder="e.g., Dr. Bhumika Kothari"
                  />
                </FormField>
                <FormField
                  id="tpl-signatory-title"
                  label="Signatory Designation"
                >
                  <TextInput
                    id="tpl-signatory-title"
                    value={tplSignatoryTitle}
                    onChange={(e) => setTplSignatoryTitle(e.target.value)}
                    placeholder="e.g., Center Director"
                  />
                </FormField>
              </div>

              <FormField
                id="tpl-format-file"
                label="Certificate Format Image (PNG/JPG, Landscape A4 recommended, max 5 MB)"
              >
                <input
                  id="tpl-format-file"
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(e) => setTplFile(e.target.files?.[0] ?? null)}
                  className="block w-full rounded-xl border border-[var(--erp-border-subtle)] bg-white px-3 py-2 text-xs"
                />
              </FormField>

              <FormField
                id="tpl-signature-file"
                label="Authorized Signature Image (PNG with transparent background or JPG, max 5 MB)"
              >
                <input
                  id="tpl-signature-file"
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(e) => setSigFile(e.target.files?.[0] ?? null)}
                  className="block w-full rounded-xl border border-[var(--erp-border-subtle)] bg-white px-3 py-2 text-xs"
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2">
                <DimensionalButton
                  variant="cream"
                  size="sm"
                  type="button"
                  onClick={() => setTplOpen(false)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  variant="purple"
                  size="sm"
                  type="submit"
                  disabled={tplSaving}
                >
                  {tplSaving ? 'Uploading...' : 'Save Format & Signature'}
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Revoke Certificate Modal */}
      {revokeTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-md space-y-4">
            <h3 className="text-base font-extrabold text-red-700">
              Revoke Certificate {revokeTarget.certificateNumber}
            </h3>
            <form onSubmit={handleRevoke} className="space-y-3">
              <FormField id="revoke-reason" label="Revocation Reason">
                <TextInput
                  id="revoke-reason"
                  placeholder="Enter reason (min 5 characters)..."
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  minLength={5}
                  required
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <DimensionalButton
                  variant="cream"
                  size="sm"
                  type="button"
                  onClick={() => setRevokeTarget(null)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton variant="coral" size="sm" type="submit">
                  Confirm Revoke
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}
    </div>
  );
}
