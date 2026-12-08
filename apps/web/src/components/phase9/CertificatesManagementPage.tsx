'use client';

import * as React from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Plus,
  QrCode,
  ShieldAlert,
  X,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import type { BatchItem } from '@/components/phase3/BatchesManagementPage';
import {
  Badge,
  ErrorState,
  FormField,
  SelectInput,
  TextInput,
} from '@/components/ui';
import { hasPermission } from '@/lib/utils';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import type { CertificateRecord, CertificateTemplateKey } from './types';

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
  const [batches, setBatches] = React.useState<BatchItem[]>([]);
  const [enrollments, setEnrollments] = React.useState<BatchDetailEnrollment[]>(
    [],
  );
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Issue form modal
  const [issueOpen, setIssueOpen] = React.useState(false);
  const [batchId, setBatchId] = React.useState('');
  const [studentUserId, setStudentUserId] = React.useState('');
  const [title, setTitle] = React.useState('');
  const [grade, setGrade] = React.useState('A+');
  const [templateKey, setTemplateKey] =
    React.useState<CertificateTemplateKey>('CLASSIC_FOREST');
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
      const [certRows, batchRows] = await Promise.all([
        apiFetch<CertificateRecord[]>('/certificates'),
        apiFetch<BatchItem[]>('/academics/batches'),
      ]);
      setCertificates(certRows);
      setBatches(batchRows.filter((b) => b.status !== 'CANCELLED'));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load certificates.',
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  // Load students when batch changes
  React.useEffect(() => {
    if (!batchId) {
      setEnrollments([]);
      setStudentUserId('');
      return;
    }
    void apiFetch<{ enrollments?: BatchDetailEnrollment[] }>(
      `/academics/batches/${batchId}`,
    )
      .then((detail) => {
        const list = detail.enrollments ?? [];
        setEnrollments(list);
        setStudentUserId(list[0]?.studentUser?.id ?? list[0]?.studentUserId ?? '');
      })
      .catch(() => setEnrollments([]));
  }, [batchId, apiFetch]);

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await apiFetch<CertificateRecord>('/certificates', {
        method: 'POST',
        body: JSON.stringify({
          batchId,
          studentUserId,
          title,
          grade: grade || undefined,
          templateKey,
          requireApproval,
          requireCompletedBatch,
        }),
      });
      pushToast({
        variant: 'success',
        title:
          created.status === 'ISSUED'
            ? 'Certificate Issued'
            : 'Submitted for Approval',
        description: `${created.certificateNumber} created.`,
      });
      setIssueOpen(false);
      setTitle('');
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Could not issue certificate',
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
            <DimensionalButton
              variant="purple"
              size="sm"
              onClick={() => {
                const firstBatch = batches[0]?.id ?? '';
                setBatchId(firstBatch);
                setIssueOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Generate Certificate
            </DimensionalButton>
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
          <SurfaceCard elevation="pop" className="w-full max-w-lg space-y-4">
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

              <FormField id="cert-student" label="Enrolled Student">
                <SelectInput
                  id="cert-student"
                  value={studentUserId}
                  onChange={(e) => setStudentUserId(e.target.value)}
                  required
                >
                  <option value="">Select Student</option>
                  {enrollments.map((enr) => (
                    <option
                      key={enr.id}
                      value={enr.studentUser?.id ?? enr.studentUserId ?? ''}
                    >
                      {enr.studentUser.fullName} ({enr.status})
                    </option>
                  ))}
                </SelectInput>
              </FormField>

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
                    <option value="CLASSIC_FOREST">Classic Forest</option>
                    <option value="ROYAL_GOLD">Royal Gold</option>
                    <option value="MODERN_EMERALD">Modern Emerald</option>
                  </SelectInput>
                </FormField>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={requireCompletedBatch}
                  onChange={(e) => setRequireCompletedBatch(e.target.checked)}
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
                  disabled={submitting || !studentUserId}
                >
                  {submitting ? 'Generating...' : 'Generate'}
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
              className={`rounded-2xl border-4 p-6 text-center ${
                previewCert.templateKey === 'ROYAL_GOLD'
                  ? 'border-[#d9a521] bg-[#fbf8ef]'
                  : previewCert.templateKey === 'MODERN_EMERALD'
                    ? 'border-[#3f9a5c] bg-white'
                    : 'border-[#0f3b2e] bg-[#fbf8ef]'
              }`}
            >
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

              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--erp-border-subtle)] pt-4 text-left">
                <div className="space-y-1 text-xs">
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
