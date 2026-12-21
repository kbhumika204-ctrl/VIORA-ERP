'use client';

import * as React from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  RefreshCw,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import {
  Badge,
  DataTable,
  DataTableColumn,
  EmptyState,
  ErrorState,
  FormField,
  SelectInput,
  TextInput,
} from '@/components/ui';
import { rawBlobRequest } from '@/lib/api-client';
import { hasPermission } from '@/lib/utils';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import type { BatchItem } from './BatchesManagementPage';
import type { BranchItem } from './BranchesManagementPage';
import { SummaryStatGrid } from './SummaryStatGrid';

export interface StudentAccountRow {
  id: string;
  tenantId: string;
  branchId: string | null;
  roleId: string;
  email: string;
  fullName: string;
  phone: string | null;
  fatherName?: string | null;
  motherName?: string | null;
  parentPhone?: string | null;
  hasPhoto?: boolean;
  enrollmentId?: string;
  enrollmentNumber?: string;
  batch?: {
    id: string;
    code: string;
    name: string;
    course: { id: string; code: string; name: string };
  };
  status: 'ACTIVE' | 'DISABLED';
  lastLoginAt: string | null;
  createdAt: string;
  branch: { id: string; code: string; name: string } | null;
}

function StudentAvatar({
  studentId,
  fullName,
  hasPhoto,
}: {
  studentId: string;
  fullName: string;
  hasPhoto?: boolean;
}) {
  const { session } = useAuth();
  const [src, setSrc] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!hasPhoto || !session?.accessToken) {
      setSrc(null);
      return;
    }
    let active = true;
    let objUrl: string | null = null;
    void rawBlobRequest(
      `/academics/batches/students/${studentId}/photo`,
      session.accessToken,
    )
      .then((blob) => {
        if (!active) return;
        objUrl = URL.createObjectURL(blob);
        setSrc(objUrl);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [hasPhoto, studentId, session?.accessToken]);

  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={fullName}
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 rounded-full border border-[var(--erp-border-subtle)] object-cover"
      />
    );
  }
  const initials = fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--erp-gold-soft)] text-xs font-extrabold text-[var(--g900)]">
      {initials || 'ST'}
    </span>
  );
}

export function StudentsManagementPage({
  onOpenAdmissions,
  onOpenBatches,
  onStudentsChanged,
}: {
  onOpenAdmissions?: () => void;
  onOpenBatches?: () => void;
  onStudentsChanged?: () => void;
}) {
  const { session, apiFetch } = useAuth();
  const { pushToast } = useToast();

  const isSuperAdmin = session?.user.roleCode === 'SUPER_ADMIN';
  const canReadUsers = hasPermission(session?.user.permissions, 'users:read');
  const canWriteUsers = hasPermission(session?.user.permissions, 'users:write');
  const canReadAcademics = hasPermission(
    session?.user.permissions,
    'academics:read',
  );
  const canWriteAcademics = hasPermission(
    session?.user.permissions,
    'academics:write',
  );

  const [students, setStudents] = React.useState<StudentAccountRow[]>([]);
  const [branches, setBranches] = React.useState<BranchItem[]>([]);
  const [batches, setBatches] = React.useState<BatchItem[]>([]);
  const [studentRoleId, setStudentRoleId] = React.useState<string>('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [branchFilter, setBranchFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | 'ACTIVE' | 'DISABLED'>('ALL');
  const [selectedStudentIds, setSelectedStudentIds] = React.useState<string[]>([]);
  const [bulkEnrollOpen, setBulkEnrollOpen] = React.useState(false);
  const [bulkBatchId, setBulkBatchId] = React.useState('');
  const [bulkFeePaid, setBulkFeePaid] = React.useState('0');
  const [bulkEnrolling, setBulkEnrolling] = React.useState(false);

  // Add / Edit Student Modal
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<StudentAccountRow | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [branchId, setBranchId] = React.useState('');
  const [batchId, setBatchId] = React.useState('');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!canReadUsers) {
        if (canReadAcademics) {
          const [assignedStudents, batchRows] = await Promise.all([
            apiFetch<StudentAccountRow[]>('/academics/batches/my-students'),
            apiFetch<BatchItem[]>('/academics/batches'),
          ]);
          setStudents(assignedStudents);
          setBatches(batchRows.filter((b) => b.status !== 'CANCELLED'));
        }
        setLoading(false);
        return;
      }

      const [branchRows, userRows, rolesRows, batchRows] = await Promise.all([
        apiFetch<BranchItem[]>('/branches'),
        apiFetch<StudentAccountRow[]>('/users?roleCode=STUDENT'),
        apiFetch<Array<{ id: string; code: string }>>('/roles'),
        canReadAcademics
          ? apiFetch<BatchItem[]>('/academics/batches')
          : Promise.resolve([] as BatchItem[]),
      ]);

      setBranches(branchRows);
      setStudents(userRows);
      setBatches(batchRows.filter((b) => b.status !== 'CANCELLED'));
      const stuRole = rolesRows.find((r) => r.code === 'STUDENT');
      if (stuRole) setStudentRoleId(stuRole.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load students.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, canReadUsers, canReadAcademics]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreateModal = () => {
    setEditing(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    const defaultBranch =
      session?.branch?.id ??
      (branchFilter !== 'ALL' ? branchFilter : branches[0]?.id ?? '');
    setBranchId(defaultBranch);
    setBatchId('');
    setModalOpen(true);
  };

  const openEditModal = (row: StudentAccountRow) => {
    setEditing(row);
    setFullName(row.fullName);
    setEmail(row.email);
    setPhone(row.phone ?? '');
    setPassword('');
    setBranchId(row.branchId ?? branches[0]?.id ?? '');
    setBatchId('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || (!editing && (!email.trim() || password.length < 8))) {
      pushToast({
        variant: 'warning',
        title: 'Validation error',
        description:
          'Student name, valid email, and password (minimum 8 characters) are required.',
      });
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/users/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: fullName.trim(),
            phone: phone.trim() || undefined,
            ...(isSuperAdmin && branchId ? { branchId } : {}),
          }),
        });
        pushToast({
          variant: 'success',
          title: 'Student updated',
          description: `${fullName.trim()} saved.`,
        });
      } else {
        if (!studentRoleId) {
          throw new Error('System STUDENT role not found.');
        }
        const created = await apiFetch<StudentAccountRow>('/users', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim().toLowerCase(),
            phone: phone.trim() || undefined,
            password,
            roleId: studentRoleId,
            ...(branchId ? { branchId } : {}),
          }),
        });

        if (batchId && canWriteAcademics) {
          await apiFetch(`/academics/batches/${batchId}/enrollments`, {
            method: 'POST',
            body: JSON.stringify({
              studentUserId: created.id,
              feePaid: 0,
            }),
          });
        }

        pushToast({
          variant: 'success',
          title: batchId ? 'Student added & enrolled in batch' : 'Student added',
          description: `${created.fullName} saved to database.`,
        });
      }

      setModalOpen(false);
      await loadAll();
      onStudentsChanged?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: editing ? 'Could not update student' : 'Could not add student',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (row: StudentAccountRow) => {
    const nextStatus = row.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    try {
      await apiFetch(`/users/${row.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      pushToast({
        variant: 'success',
        title: `Student ${nextStatus === 'ACTIVE' ? 'activated' : 'disabled'}`,
      });
      await loadAll();
      onStudentsChanged?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    }
  };

  const filteredStudents = React.useMemo(() => {
    return students.filter((s) => {
      if (branchFilter !== 'ALL' && s.branchId !== branchFilter) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      return true;
    });
  }, [students, branchFilter, statusFilter]);

  const activeFilteredStudentIds = React.useMemo(
    () =>
      Array.from(
        new Set(
          filteredStudents
            .filter((s) => s.status === 'ACTIVE')
            .map((s) => s.id),
        ),
      ),
    [filteredStudents],
  );
  const allActiveStudentsSelected =
    activeFilteredStudentIds.length > 0 &&
    activeFilteredStudentIds.every((id) => selectedStudentIds.includes(id));

  const openBulkEnrollModal = () => {
    if (selectedStudentIds.length === 0) return;
    const selectedSet = new Set(selectedStudentIds);
    const branchIds = Array.from(
      new Set(
        students
          .filter((s) => selectedSet.has(s.id) && s.branchId)
          .map((s) => s.branchId as string),
      ),
    );
    const firstEligibleBatch =
      (branchIds.length === 1
        ? batches.find((b) => b.branchId === branchIds[0])
        : batches[0]) ?? null;
    setBulkBatchId(firstEligibleBatch?.id ?? '');
    setBulkFeePaid('0');
    setBulkEnrollOpen(true);
  };

  const handleBulkEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkBatchId || selectedStudentIds.length === 0) return;
    setBulkEnrolling(true);
    try {
      let enrolledCount = 0;
      let skippedCount = 0;
      const feePaid = Math.max(0, Number(bulkFeePaid || 0));
      for (let i = 0; i < selectedStudentIds.length; i += 100) {
        const chunk = selectedStudentIds.slice(i, i + 100);
        const res = await apiFetch<{
          enrolledCount: number;
          skippedCount: number;
        }>(`/academics/batches/${bulkBatchId}/enrollments/bulk`, {
          method: 'POST',
          body: JSON.stringify({ studentUserIds: chunk, feePaid }),
        });
        enrolledCount += res.enrolledCount;
        skippedCount += res.skippedCount;
      }
      pushToast({
        variant: 'success',
        title: `Enrolled ${enrolledCount} student(s)`,
        description:
          skippedCount > 0
            ? `${skippedCount} already enrolled or from another branch skipped.`
            : 'Students now have batch access and fee plans.',
      });
      setBulkEnrollOpen(false);
      setSelectedStudentIds([]);
      await loadAll();
      onStudentsChanged?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Bulk course enrollment failed',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    } finally {
      setBulkEnrolling(false);
    }
  };

  const matchingBatches = React.useMemo(() => {
    if (!branchId) return batches;
    return batches.filter((b) => b.branchId === branchId);
  }, [batches, branchId]);

  if (!canReadUsers) {
    return (
      <SurfaceCard elevation="pop">
        <EmptyState
          title="Student Admissions & Batch Enrollment"
          description="Use Admissions to register new students with fee plans and documents, or Batches to view enrolled students."
          actionLabel={onOpenAdmissions ? 'Open Admissions Desk' : 'Go to Batches'}
          onAction={() => {
            if (onOpenAdmissions) onOpenAdmissions();
            else onOpenBatches?.();
          }}
        />
      </SurfaceCard>
    );
  }

  const columns: DataTableColumn<StudentAccountRow>[] = [
    ...(canWriteAcademics
      ? [
          {
            key: 'select',
            header: 'Select',
            cell: (r: StudentAccountRow) => (
              <input
                type="checkbox"
                aria-label={`Select ${r.fullName}`}
                disabled={r.status !== 'ACTIVE'}
                checked={
                  r.status === 'ACTIVE' && selectedStudentIds.includes(r.id)
                }
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedStudentIds((prev) =>
                      prev.includes(r.id) ? prev : [...prev, r.id],
                    );
                  } else {
                    setSelectedStudentIds((prev) =>
                      prev.filter((id) => id !== r.id),
                    );
                  }
                }}
                className="h-4 w-4 accent-[var(--g800)]"
              />
            ),
          },
        ]
      : []),
    {
      key: 'name',
      header: 'Student',
      sortable: true,
      sortValue: (r) => r.fullName,
      cell: (r) => (
        <div className="flex items-center gap-2.5">
          <StudentAvatar
            studentId={r.id}
            fullName={r.fullName}
            hasPhoto={r.hasPhoto}
          />
          <div>
            <p className="font-bold text-[var(--erp-ink)]">{r.fullName}</p>
            <p className="text-xs text-[var(--erp-ink-muted)]">{r.email}</p>
            {r.batch ? (
              <p className="text-[11px] font-semibold text-[var(--g800)]">
                {r.batch.course.code} • {r.batch.code}
              </p>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      cell: (r) => (
        <span className="text-xs text-[var(--erp-ink)]">{r.phone || '—'}</span>
      ),
    },
    {
      key: 'parents',
      header: 'Father / Mother & Parent Phone',
      cell: (r) => (
        <div className="space-y-0.5 text-[11px] text-[var(--erp-ink-muted)]">
          <p>
            Father: <strong className="text-[var(--erp-ink)]">{r.fatherName || '—'}</strong>
          </p>
          <p>
            Mother: <strong className="text-[var(--erp-ink)]">{r.motherName || '—'}</strong>
          </p>
          <p>
            Parent Ph: <strong className="text-[var(--erp-ink)]">{r.parentPhone || '—'}</strong>
          </p>
        </div>
      ),
    },
    {
      key: 'branch',
      header: 'Branch',
      sortable: true,
      sortValue: (r) => r.branch?.code ?? '',
      cell: (r) => (
        <span className="text-xs font-semibold text-[var(--erp-ink)]">
          {r.branch ? `${r.branch.code} — ${r.branch.name}` : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      cell: (r) => (
        <Badge variant={r.status === 'ACTIVE' ? 'success' : 'coral'}>
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Manage',
      cell: (r) =>
        canWriteUsers ? (
          <div className="flex flex-wrap gap-1.5">
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => openEditModal(r)}
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </DimensionalButton>
            <DimensionalButton
              variant={r.status === 'ACTIVE' ? 'coral' : 'purple'}
              size="sm"
              onClick={() => void handleToggleStatus(r)}
            >
              {r.status === 'ACTIVE' ? 'Disable' : 'Activate'}
            </DimensionalButton>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Student Directory & Accounts"
        title="Student Management"
        description="Add student accounts, assign branches, optionally enroll in an active batch, and manage student account status."
        actions={
          <div className="flex flex-wrap gap-2">
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => void loadAll()}
              disabled={loading}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </DimensionalButton>
            {canWriteUsers ? (
              <DimensionalButton
                variant="purple"
                size="sm"
                onClick={openCreateModal}
              >
                <UserPlus className="h-4 w-4" />
                Add Student
              </DimensionalButton>
            ) : null}
          </div>
        }
      />

      <SummaryStatGrid
        items={[
          {
            id: 'stu-total',
            label: 'Total Students',
            value: students.length,
            hint: 'Registered student accounts',
            icon: Users,
            tone: 'navy',
          },
          {
            id: 'stu-active',
            label: 'Active Students',
            value: students.filter((s) => s.status === 'ACTIVE').length,
            hint: `${students.filter((s) => s.status === 'DISABLED').length} disabled`,
            icon: UserCheck,
            tone: 'white',
          },
        ]}
      />

      <SurfaceCard elevation="pop" className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin ? (
            <SelectInput
              aria-label="Filter students by branch"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="w-auto min-w-[170px]"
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
            aria-label="Filter students by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'DISABLED')
            }
            className="w-auto min-w-[150px]"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="DISABLED">Disabled</option>
          </SelectInput>

          {canWriteAcademics && activeFilteredStudentIds.length > 0 ? (
            <>
              <DimensionalButton
                type="button"
                variant="cream"
                size="sm"
                onClick={() =>
                  setSelectedStudentIds(
                    allActiveStudentsSelected ? [] : activeFilteredStudentIds,
                  )
                }
              >
                {allActiveStudentsSelected
                  ? 'Clear Selection'
                  : `Select All (${activeFilteredStudentIds.length})`}
              </DimensionalButton>
              {selectedStudentIds.length > 0 ? (
                <DimensionalButton
                  type="button"
                  variant="purple"
                  size="sm"
                  onClick={openBulkEnrollModal}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Enroll Selected in Course / Batch ({selectedStudentIds.length})
                </DimensionalButton>
              ) : null}
            </>
          ) : null}
        </div>

        {error ? (
          <ErrorState
            title="Could not load students"
            description={error}
            onRetry={() => void loadAll()}
          />
        ) : (
          <DataTable
            rows={filteredStudents}
            getRowId={(r) => r.enrollmentId ?? r.id}
            columns={columns}
            loading={loading}
            pageSize={10}
            searchPlaceholder="Search student, parent name, email, or phone..."
            searchPredicate={(row, q) =>
              `${row.fullName} ${row.email} ${row.phone ?? ''} ${row.fatherName ?? ''} ${row.motherName ?? ''} ${row.parentPhone ?? ''} ${row.branch?.name ?? ''}`
                .toLowerCase()
                .includes(q.toLowerCase())
            }
            emptyTitle="No students added yet"
            emptyDescription="Click Add Student to create a student account and optionally enroll them in a batch."
          />
        )}
      </SurfaceCard>

      {bulkEnrollOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2">
              <h3 className="text-base font-extrabold text-[var(--g900)]">
                Bulk Enroll {selectedStudentIds.length} Student(s) in Course / Batch
              </h3>
              <button type="button" onClick={() => setBulkEnrollOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleBulkEnrollSubmit} className="space-y-3">
              <FormField id="bulk-stu-batch" label="Target Course & Batch">
                <SelectInput
                  id="bulk-stu-batch"
                  value={bulkBatchId}
                  onChange={(e) => setBulkBatchId(e.target.value)}
                  required
                >
                  <option value="">Select Batch</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.course?.name ? `${b.course.name} — ` : ''}
                      {b.code} ({b.activeEnrollmentCount ?? 0}/{b.capacity} seats)
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField
                id="bulk-stu-feepaid"
                label="Initial Fee Paid per Student (₹)"
              >
                <TextInput
                  id="bulk-stu-feepaid"
                  type="number"
                  min={0}
                  step="0.01"
                  value={bulkFeePaid}
                  onChange={(e) => setBulkFeePaid(e.target.value)}
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2">
                <DimensionalButton
                  type="button"
                  variant="cream"
                  size="sm"
                  onClick={() => setBulkEnrollOpen(false)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  size="sm"
                  loading={bulkEnrolling}
                  disabled={!bulkBatchId}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Enroll {selectedStudentIds.length} Student(s)
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2">
              <h3 className="text-base font-extrabold text-[var(--g900)]">
                {editing ? 'Edit Student Details' : 'Add New Student'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <FormField id="stu-name" label="Full Name">
                <TextInput
                  id="stu-name"
                  placeholder="Rutuja Patil"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </FormField>

              {!editing ? (
                <FormField id="stu-email" label="Email Address">
                  <TextInput
                    id="stu-email"
                    type="email"
                    placeholder="student@institute.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </FormField>
              ) : null}

              <FormField id="stu-phone" label="Phone Number">
                <TextInput
                  id="stu-phone"
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </FormField>

              {!editing ? (
                <FormField id="stu-pass" label="Password (min 8 chars)">
                  <TextInput
                    id="stu-pass"
                    type="password"
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </FormField>
              ) : null}

              <FormField id="stu-branch" label="Branch">
                <SelectInput
                  id="stu-branch"
                  value={branchId}
                  disabled={!isSuperAdmin && Boolean(editing)}
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    setBatchId('');
                  }}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              {!editing && canWriteAcademics ? (
                <FormField
                  id="stu-batch"
                  label="Enroll in Batch (Optional)"
                >
                  <SelectInput
                    id="stu-batch"
                    value={batchId}
                    onChange={(e) => setBatchId(e.target.value)}
                  >
                    <option value="">No batch yet (account only)</option>
                    {matchingBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <DimensionalButton
                  variant="cream"
                  size="sm"
                  type="button"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  variant="purple"
                  size="sm"
                  type="submit"
                  disabled={saving}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Student'}
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}
    </div>
  );
}
