'use client';

import * as React from 'react';
import {
  Calendar,
  Clock,
  Edit3,
  Layers,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  Search,
  UserPlus,
  Users,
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
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { cn } from '@/lib/utils';
import type { BranchItem } from './BranchesManagementPage';
import type { CourseItem } from './CoursesManagementPage';
import { SummaryStatGrid } from './SummaryStatGrid';

const ALL_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;

export interface FacultySummaryItem {
  id: string;
  employeeCode: string;
  specialization: string;
  isMultiBranchApproved: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  primaryBranchId: string;
  user: { id: string; fullName: string; email: string };
  branchAssignments: Array<{ branchId: string; isApproved: boolean }>;
}

export interface BatchItem {
  id: string;
  branchId: string;
  courseId: string;
  facultyProfileId: string | null;
  code: string;
  name: string;
  timingLabel: string;
  daysOfWeek: string[];
  roomOrLab: string | null;
  startDate: string;
  endDate: string;
  capacity: number;
  status: 'UPCOMING' | 'ONGOING' | 'COMPLETED' | 'CANCELLED';
  activeEnrollmentCount?: number;
  branch: { id: string; code: string; name: string };
  course: { id: string; code: string; name: string; defaultFee: number };
  facultyProfile: {
    id: string;
    employeeCode: string;
    user: { fullName: string };
  } | null;
}

interface EnrollmentRow {
  id: string;
  enrollmentNumber: string;
  enrolledAt: string;
  feeAgreed: number;
  feePaid: number;
  status: 'ACTIVE' | 'COMPLETED' | 'DROPPED';
  notes: string | null;
  studentUser: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  };
}

interface BatchDetail extends BatchItem {
  enrollments: EnrollmentRow[];
}

interface StudentUserRow {
  id: string;
  fullName: string;
  email: string;
  branchId: string | null;
}

export interface BatchesManagementPageProps {
  initialCourseFilter?: string;
}

export function BatchesManagementPage({
  initialCourseFilter = 'ALL',
}: BatchesManagementPageProps) {
  const { apiFetch, session } = useAuth();
  const { pushToast } = useToast();

  const roleCode = session?.user.roleCode;
  const isSuperAdmin = roleCode === 'SUPER_ADMIN';
  const canManageBatches =
    roleCode === 'SUPER_ADMIN' || roleCode === 'BRANCH_ADMIN';

  const [batches, setBatches] = React.useState<BatchItem[]>([]);
  const [branches, setBranches] = React.useState<BranchItem[]>([]);
  const [courses, setCourses] = React.useState<CourseItem[]>([]);
  const [facultyList, setFacultyList] = React.useState<FacultySummaryItem[]>(
    [],
  );
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [viewMode, setViewMode] = React.useState<'schedule' | 'table'>(
    'schedule',
  );
  const [search, setSearch] = React.useState('');
  const [branchFilter, setBranchFilter] = React.useState('ALL');
  const [courseFilter, setCourseFilter] = React.useState(initialCourseFilter);
  const [statusFilter, setStatusFilter] = React.useState('ALL');

  React.useEffect(() => {
    setCourseFilter(initialCourseFilter);
  }, [initialCourseFilter]);

  // Create / Edit Batch form
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingBatch, setEditingBatch] = React.useState<BatchItem | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [branchId, setBranchId] = React.useState('');
  const [courseId, setCourseId] = React.useState('');
  const [facultyProfileId, setFacultyProfileId] = React.useState('');
  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [timingLabel, setTimingLabel] = React.useState('09:00 AM - 11:00 AM');
  const [daysOfWeek, setDaysOfWeek] = React.useState<string[]>([
    'MON',
    'WED',
    'FRI',
  ]);
  const [roomOrLab, setRoomOrLab] = React.useState('Lab 1');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [capacity, setCapacity] = React.useState('30');
  const [status, setStatus] = React.useState<
    'UPCOMING' | 'ONGOING' | 'COMPLETED' | 'CANCELLED'
  >('UPCOMING');

  // Enrolled Students modal
  const [activeBatchDetail, setActiveBatchDetail] =
    React.useState<BatchDetail | null>(null);
  const [loadingRosterBatchId, setLoadingRosterBatchId] = React.useState<
    string | null
  >(null);
  const [branchStudents, setBranchStudents] = React.useState<StudentUserRow[]>(
    [],
  );
  const [enrollMode, setEnrollMode] = React.useState<
    'existing' | 'bulk' | 'new'
  >('existing');
  const [selectedStudentId, setSelectedStudentId] = React.useState('');
  const [selectedBulkIds, setSelectedBulkIds] = React.useState<string[]>([]);
  const [newStudentName, setNewStudentName] = React.useState('');
  const [newStudentEmail, setNewStudentEmail] = React.useState('');
  const [newStudentPhone, setNewStudentPhone] = React.useState('');
  const [newStudentPassword, setNewStudentPassword] = React.useState('');
  const [enrollFeePaid, setEnrollFeePaid] = React.useState('0');
  const [enrolling, setEnrolling] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [batchRes, branchRes, courseRes, facRes] = await Promise.allSettled(
        [
          apiFetch<BatchItem[]>('/academics/batches'),
          apiFetch<BranchItem[]>('/branches'),
          apiFetch<CourseItem[]>('/academics/courses'),
          canManageBatches
            ? apiFetch<FacultySummaryItem[]>('/faculty')
            : Promise.resolve([] as FacultySummaryItem[]),
        ],
      );
      if (batchRes.status === 'fulfilled') setBatches(batchRes.value);
      if (branchRes.status === 'fulfilled') setBranches(branchRes.value);
      if (courseRes.status === 'fulfilled') setCourses(courseRes.value);
      if (facRes.status === 'fulfilled') setFacultyList(facRes.value);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load batches');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, canManageBatches]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreateForm = () => {
    setEditingBatch(null);
    setBranchId(branches[0]?.id ?? session?.branch?.id ?? '');
    setCourseId(
      courses.find((c) => c.status === 'ACTIVE')?.id ?? courses[0]?.id ?? '',
    );
    setFacultyProfileId('');
    setCode('');
    setName('');
    setTimingLabel('09:00 AM - 11:00 AM');
    setDaysOfWeek(['MON', 'WED', 'FRI']);
    setRoomOrLab('Lab 1');
    const today = new Date().toISOString().slice(0, 10);
    const sixMonths = new Date(Date.now() + 180 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    setStartDate(today);
    setEndDate(sixMonths);
    setCapacity('30');
    setStatus('UPCOMING');
    setFormOpen(true);
  };

  const openEditForm = (b: BatchItem) => {
    setEditingBatch(b);
    setBranchId(b.branchId);
    setCourseId(b.courseId);
    setFacultyProfileId(b.facultyProfileId ?? '');
    setCode(b.code);
    setName(b.name);
    setTimingLabel(b.timingLabel);
    setDaysOfWeek(b.daysOfWeek.length ? b.daysOfWeek : ['MON', 'WED', 'FRI']);
    setRoomOrLab(b.roomOrLab ?? '');
    setStartDate(b.startDate.slice(0, 10));
    setEndDate(b.endDate.slice(0, 10));
    setCapacity(String(b.capacity));
    setStatus(b.status);
    setFormOpen(true);
  };

  const toggleDay = (day: string) => {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const eligibleFacultyForBranch = React.useMemo(
    () =>
      facultyList.filter((f) => {
        if (f.status !== 'ACTIVE') return false;
        if (!branchId) return true;
        if (f.primaryBranchId === branchId) return true;
        return (
          f.isMultiBranchApproved &&
          f.branchAssignments.some(
            (a) => a.branchId === branchId && a.isApproved,
          )
        );
      }),
    [facultyList, branchId],
  );

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !name.trim() ||
      (!editingBatch && (!code.trim() || !courseId || !branchId)) ||
      daysOfWeek.length === 0
    ) {
      pushToast({
        variant: 'warning',
        title: 'Validation',
        description:
          'Branch, course, batch code, name, and at least one day are required.',
      });
      return;
    }

    const parsedCap = Number.parseInt(capacity, 10);
    const safeCapacity = Number.isFinite(parsedCap)
      ? Math.min(500, Math.max(1, parsedCap))
      : 30;

    setSaving(true);
    try {
      if (editingBatch) {
        await apiFetch(`/academics/batches/${editingBatch.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            facultyProfileId: facultyProfileId || null,
            name: name.trim(),
            timingLabel: timingLabel.trim(),
            daysOfWeek,
            roomOrLab: roomOrLab.trim() || undefined,
            startDate,
            endDate,
            capacity: safeCapacity,
            status,
          }),
        });
        pushToast({ variant: 'success', title: 'Batch updated' });
      } else {
        await apiFetch('/academics/batches', {
          method: 'POST',
          body: JSON.stringify({
            branchId,
            courseId,
            facultyProfileId: facultyProfileId || undefined,
            code: code.trim().toUpperCase(),
            name: name.trim(),
            timingLabel: timingLabel.trim(),
            daysOfWeek,
            roomOrLab: roomOrLab.trim() || undefined,
            startDate,
            endDate,
            capacity: safeCapacity,
            status,
          }),
        });
        pushToast({ variant: 'success', title: 'Batch created' });
      }

      setFormOpen(false);
      setEditingBatch(null);
      await loadAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Batch save failed',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setSaving(false);
    }
  };

  const openEnrolledStudents = async (b: BatchItem) => {
    setLoadingRosterBatchId(b.id);
    try {
      const [detail, studentsRes] = await Promise.all([
        apiFetch<BatchDetail>(`/academics/batches/${b.id}`),
        canManageBatches
          ? apiFetch<StudentUserRow[]>(
              `/users?roleCode=STUDENT&status=ACTIVE&branchId=${b.branchId}`,
            )
          : Promise.resolve([] as StudentUserRow[]),
      ]);
      const enrolledSet = new Set(detail.enrollments.map((e) => e.studentUser.id));
      const unenrolled = studentsRes.filter((s) => !enrolledSet.has(s.id));
      setActiveBatchDetail(detail);
      setBranchStudents(studentsRes);
      setSelectedStudentId(unenrolled[0]?.id ?? studentsRes[0]?.id ?? '');
      setSelectedBulkIds([]);
      setEnrollMode(
        studentsRes.length === 0
          ? 'new'
          : unenrolled.length > 1
            ? 'bulk'
            : 'existing',
      );
      setNewStudentName('');
      setNewStudentEmail('');
      setNewStudentPhone('');
      setNewStudentPassword('');
      setEnrollFeePaid('0');
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cannot load batch roster',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setLoadingRosterBatchId(null);
    }
  };

  const handleBulkEnrollStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBatchDetail || selectedBulkIds.length === 0) return;

    setEnrolling(true);
    try {
      const res = await apiFetch<{
        enrolledCount: number;
        skippedCount: number;
      }>(`/academics/batches/${activeBatchDetail.id}/enrollments/bulk`, {
        method: 'POST',
        body: JSON.stringify({
          studentUserIds: selectedBulkIds,
          feePaid: Math.max(0, Number(enrollFeePaid || 0)),
        }),
      });
      pushToast({
        variant: 'success',
        title: `Enrolled ${res.enrolledCount} student(s)`,
        description:
          res.skippedCount > 0
            ? `${res.skippedCount} already enrolled or ineligible skipped.`
            : undefined,
      });
      await openEnrolledStudents(activeBatchDetail);
      await loadAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Bulk enrollment failed',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setEnrolling(false);
    }
  };

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBatchDetail) return;

    setEnrolling(true);
    try {
      let targetStudentId = selectedStudentId;

      if (enrollMode === 'new') {
        if (
          !newStudentName.trim() ||
          !newStudentEmail.trim() ||
          newStudentPassword.length < 8
        ) {
          pushToast({
            variant: 'warning',
            title: 'Validation',
            description:
              'Student full name, valid email, and password (min 8 chars) are required.',
          });
          setEnrolling(false);
          return;
        }
        const rolesRes = await apiFetch<Array<{ id: string; code: string }>>(
          '/roles',
        );
        const studentRole = rolesRes.find((r) => r.code === 'STUDENT');
        if (!studentRole) {
          throw new Error('System STUDENT role not found');
        }
        const createdUser = await apiFetch<{ id: string }>('/users', {
          method: 'POST',
          body: JSON.stringify({
            fullName: newStudentName.trim(),
            email: newStudentEmail.trim().toLowerCase(),
            phone: newStudentPhone.trim() || undefined,
            password: newStudentPassword,
            roleId: studentRole.id,
            branchId: activeBatchDetail.branchId,
          }),
        });
        targetStudentId = createdUser.id;
      }

      if (!targetStudentId) {
        setEnrolling(false);
        return;
      }

      await apiFetch(`/academics/batches/${activeBatchDetail.id}/enrollments`, {
        method: 'POST',
        body: JSON.stringify({
          studentUserId: targetStudentId,
          feePaid: Math.max(0, Number(enrollFeePaid || 0)),
        }),
      });
      pushToast({
        variant: 'success',
        title:
          enrollMode === 'new'
            ? 'Student account created & enrolled!'
            : 'Student enrolled in batch!',
      });
      await openEnrolledStudents(activeBatchDetail);
      await loadAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Enrollment failed',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setEnrolling(false);
    }
  };

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches.filter((b) => {
      if (branchFilter !== 'ALL' && b.branchId !== branchFilter) return false;
      if (courseFilter !== 'ALL' && b.courseId !== courseFilter) return false;
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.course.name.toLowerCase().includes(q) ||
        (b.facultyProfile?.user.fullName ?? '').toLowerCase().includes(q)
      );
    });
  }, [batches, search, branchFilter, courseFilter, statusFilter]);

  const totalSeats = batches.reduce((s, b) => s + b.capacity, 0);
  const activeEnrolled = batches.reduce(
    (s, b) => s + (b.activeEnrollmentCount ?? 0),
    0,
  );
  const runningCount = batches.filter(
    (b) => b.status === 'ONGOING' || b.status === 'UPCOMING',
  ).length;

  const columns: DataTableColumn<BatchItem>[] = [
    {
      key: 'name',
      header: 'Batch',
      sortable: true,
      sortValue: (r) => r.name,
      cell: (r) => (
        <div>
          <p className="font-bold text-[var(--erp-ink)]">
            {r.name} <span className="text-xs text-[var(--erp-ink-muted)]">({r.code})</span>
          </p>
          <p className="text-xs text-[var(--erp-ink-muted)]">
            {r.course.name} • {r.branch.name}
          </p>
        </div>
      ),
    },
    {
      key: 'schedule',
      header: 'Schedule',
      cell: (r) => (
        <div className="text-xs">
          <p className="font-bold">{r.timingLabel}</p>
          <p className="text-[var(--erp-ink-muted)]">
            {r.daysOfWeek.join(', ')} {r.roomOrLab ? `• ${r.roomOrLab}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'faculty',
      header: 'Faculty',
      cell: (r) =>
        r.facultyProfile ? (
          <span className="text-xs font-semibold">
            {r.facultyProfile.user.fullName}
          </span>
        ) : (
          <span className="text-xs text-[var(--erp-ink-muted)]">Unassigned</span>
        ),
    },
    {
      key: 'seats',
      header: 'Capacity',
      cell: (r) => (
        <span className="text-xs font-extrabold">
          {r.activeEnrollmentCount ?? 0} / {r.capacity}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => <Badge variant="purple">{r.status}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (r) => (
        <div className="flex gap-1.5">
          <DimensionalButton
            variant="purple"
            size="sm"
            loading={loadingRosterBatchId === r.id}
            onClick={() => void openEnrolledStudents(r)}
          >
            Enroll / Students ({r.activeEnrollmentCount ?? 0})
          </DimensionalButton>
          {canManageBatches ? (
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => openEditForm(r)}
            >
              Edit
            </DimensionalButton>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <section className="space-y-5">
      <SectionHeader
        eyebrow="Phase 3 • Academic Scheduling"
        title="Batch Schedule & Enrollment Management"
        description="Assign courses and approved branch faculty, manage batch timings and seat capacities, and inspect enrolled students."
        actions={
          canManageBatches ? (
            <DimensionalButton variant="purple" size="sm" onClick={openCreateForm}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Batch
            </DimensionalButton>
          ) : null
        }
      />

      <SummaryStatGrid
        items={[
          {
            id: 'ba-total',
            label: 'Total Batches',
            value: batches.length,
            icon: Layers,
            tone: 'cobalt',
          },
          {
            id: 'ba-active',
            label: 'Ongoing & Upcoming',
            value: runningCount,
            icon: Calendar,
            tone: 'navy',
          },
          {
            id: 'ba-enrolled',
            label: 'Enrolled Students',
            value: activeEnrolled,
            hint: `of ${totalSeats} total capacity`,
            icon: Users,
            tone: 'white',
          },
          {
            id: 'ba-fac',
            label: 'Assigned Faculty',
            value: new Set(
              batches
                .map((b) => b.facultyProfileId)
                .filter(Boolean),
            ).size,
            icon: Clock,
            tone: 'white',
          },
        ]}
      />

      {error ? (
        <ErrorState
          title="Cannot Load Batches"
          description={error}
          onRetry={() => void loadAll()}
        />
      ) : null}

      {formOpen && canManageBatches ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
        <SurfaceCard
          elevation="pop"
          className="max-h-[92vh] w-full max-w-3xl overflow-y-auto"
        >
          <div className="mb-4 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-3">
            <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
              {editingBatch ? `Edit Batch (${editingBatch.code})` : 'Create Batch'}
            </h3>
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => {
                setFormOpen(false);
                setEditingBatch(null);
              }}
            >
              Cancel
            </DimensionalButton>
          </div>
          <form onSubmit={handleSaveBatch} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField id="batch-branch" label="Branch" required>
                <SelectInput
                  id="batch-branch"
                  value={branchId}
                  disabled={Boolean(editingBatch) || !isSuperAdmin}
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    setFacultyProfileId('');
                  }}
                >
                  {branches.map((br) => (
                    <option key={br.id} value={br.id}>
                      {br.name} ({br.code})
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField id="batch-course" label="Course" required>
                <SelectInput
                  id="batch-course"
                  value={courseId}
                  disabled={Boolean(editingBatch)}
                  onChange={(e) => setCourseId(e.target.value)}
                >
                  <option value="">Select course...</option>
                  {courses
                    .filter((c) => c.status === 'ACTIVE' || c.id === courseId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code}) — ₹{c.defaultFee}
                      </option>
                    ))}
                </SelectInput>
              </FormField>

              <FormField id="batch-faculty" label="Assigned Faculty">
                <SelectInput
                  id="batch-faculty"
                  value={facultyProfileId}
                  onChange={(e) => setFacultyProfileId(e.target.value)}
                >
                  <option value="">Assign later...</option>
                  {eligibleFacultyForBranch.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.user.fullName} ({f.employeeCode})
                      {f.primaryBranchId !== branchId ? ' • Multi-Branch' : ''}
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField id="batch-code" label="Batch Code" required>
                <TextInput
                  id="batch-code"
                  value={code}
                  disabled={Boolean(editingBatch)}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="ADCA-MORN-01"
                />
              </FormField>

              <FormField id="batch-name" label="Batch Name" required>
                <TextInput
                  id="batch-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Morning Practical Batch A"
                />
              </FormField>

              <FormField id="batch-timing" label="Batch Timing" required>
                <TextInput
                  id="batch-timing"
                  value={timingLabel}
                  onChange={(e) => setTimingLabel(e.target.value)}
                  placeholder="09:00 AM - 11:00 AM"
                />
              </FormField>

              <FormField id="batch-room" label="Room / Lab">
                <TextInput
                  id="batch-room"
                  value={roomOrLab}
                  onChange={(e) => setRoomOrLab(e.target.value)}
                  placeholder="Lab 1"
                />
              </FormField>

              <div className="grid grid-cols-2 gap-3">
                <FormField id="batch-start" label="Start Date" required>
                  <TextInput
                    id="batch-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </FormField>
                <FormField id="batch-end" label="End Date" required>
                  <TextInput
                    id="batch-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField id="batch-capacity" label="Capacity" required>
                  <TextInput
                    id="batch-capacity"
                    type="number"
                    min={1}
                    max={500}
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                  />
                </FormField>
                <FormField id="batch-status" label="Status">
                  <SelectInput
                    id="batch-status"
                    value={status}
                    onChange={(e) =>
                      setStatus(
                        e.target.value as
                          | 'UPCOMING'
                          | 'ONGOING'
                          | 'COMPLETED'
                          | 'CANCELLED',
                      )
                    }
                  >
                    <option value="UPCOMING">UPCOMING</option>
                    <option value="ONGOING">ONGOING</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </SelectInput>
                </FormField>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-bold tracking-wide text-[var(--erp-ink)] uppercase">
                Class Days
              </p>
              <div className="flex flex-wrap gap-2">
                {ALL_DAYS.map((day) => {
                  const active = daysOfWeek.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={cn(
                        'rounded-xl px-3 py-1.5 text-xs font-bold transition-all',
                        active
                          ? 'erp-kpi-purple text-white shadow-sm'
                          : 'border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] text-[var(--erp-ink-muted)]',
                      )}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <DimensionalButton
                type="button"
                variant="cream"
                onClick={() => {
                  setFormOpen(false);
                  setEditingBatch(null);
                }}
              >
                Cancel
              </DimensionalButton>
              <DimensionalButton type="submit" variant="purple" loading={saving}>
                {editingBatch ? 'Save Batch Changes' : 'Create Batch'}
              </DimensionalButton>
            </div>
          </form>
        </SurfaceCard>
        </div>
      ) : null}

      {/* Enrolled Students & Bulk Enroll Modal */}
      {activeBatchDetail ? (() => {
        const enrolledIds = new Set(
          activeBatchDetail.enrollments.map((e) => e.studentUser.id),
        );
        const unenrolledStudents = branchStudents.filter(
          (s) => !enrolledIds.has(s.id),
        );
        const allSelected =
          unenrolledStudents.length > 0 &&
          unenrolledStudents.every((s) => selectedBulkIds.includes(s.id));

        return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
        <SurfaceCard
          elevation="pop"
          className="max-h-[92vh] w-full max-w-3xl overflow-y-auto"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--erp-border-subtle)] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-extrabold text-[var(--erp-ink)]">
                  Enrolled Students • {activeBatchDetail.name}
                </h3>
                <Badge variant="purple">
                  {activeBatchDetail.enrollments.filter((e) => e.status === 'ACTIVE').length} /{' '}
                  {activeBatchDetail.capacity} seats
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-[var(--erp-ink-muted)]">
                {activeBatchDetail.course.name} • Global Tuition Fee: ₹{' '}
                {activeBatchDetail.course.defaultFee.toLocaleString('en-IN')}
              </p>
            </div>
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => setActiveBatchDetail(null)}
            >
              Close Roster
            </DimensionalButton>
          </div>

          {canManageBatches ? (
            <div className="mt-4 space-y-3 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold tracking-wide text-[var(--erp-ink)] uppercase">
                  Enroll Student in {activeBatchDetail.name}
                </p>
                <div className="inline-flex flex-wrap rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] p-1">
                  <button
                    type="button"
                    onClick={() => setEnrollMode('bulk')}
                    className={cn(
                      'rounded-lg px-3 py-1 text-xs font-bold',
                      enrollMode === 'bulk'
                        ? 'bg-[var(--g800)] text-white'
                        : 'text-[var(--erp-ink-muted)]',
                    )}
                  >
                    Bulk Enroll ({unenrolledStudents.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnrollMode('existing')}
                    className={cn(
                      'rounded-lg px-3 py-1 text-xs font-bold',
                      enrollMode === 'existing'
                        ? 'bg-[var(--g800)] text-white'
                        : 'text-[var(--erp-ink-muted)]',
                    )}
                  >
                    Single Student ({unenrolledStudents.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnrollMode('new')}
                    className={cn(
                      'rounded-lg px-3 py-1 text-xs font-bold',
                      enrollMode === 'new'
                        ? 'bg-[var(--g800)] text-white'
                        : 'text-[var(--erp-ink-muted)]',
                    )}
                  >
                    + Register & Enroll New
                  </button>
                </div>
              </div>

              {enrollMode === 'bulk' ? (
                <form onSubmit={handleBulkEnrollStudents} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[var(--erp-ink-muted)]">
                      {unenrolledStudents.length === 0
                        ? 'All active branch students are already enrolled in this batch.'
                        : `${selectedBulkIds.length} of ${unenrolledStudents.length} un-enrolled student(s) selected`}
                    </p>
                    {unenrolledStudents.length > 0 ? (
                      <DimensionalButton
                        type="button"
                        variant="cream"
                        size="sm"
                        onClick={() =>
                          setSelectedBulkIds(
                            allSelected ? [] : unenrolledStudents.map((s) => s.id),
                          )
                        }
                      >
                        {allSelected
                          ? 'Clear Selection'
                          : `Select All (${unenrolledStudents.length})`}
                      </DimensionalButton>
                    ) : null}
                  </div>

                  {unenrolledStudents.length > 0 ? (
                    <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] p-2">
                      {unenrolledStudents.map((st) => {
                        const checked = selectedBulkIds.includes(st.id);
                        return (
                          <label
                            key={st.id}
                            className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--erp-surface-recessed)]"
                          >
                            <span className="flex items-center gap-2 font-semibold text-[var(--erp-ink)]">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedBulkIds((prev) => [...prev, st.id]);
                                  } else {
                                    setSelectedBulkIds((prev) =>
                                      prev.filter((id) => id !== st.id),
                                    );
                                  }
                                }}
                                className="h-4 w-4 accent-[var(--g800)]"
                              />
                              {st.fullName}
                            </span>
                            <span className="text-[11px] text-[var(--erp-ink-muted)]">
                              {st.email}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  ) : null}

                  <div className="grid items-end gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <FormField
                        id="bulk-enroll-paid"
                        label="Initial Fee Paid per Student (₹)"
                      >
                        <TextInput
                          id="bulk-enroll-paid"
                          type="number"
                          min={0}
                          step="0.01"
                          value={enrollFeePaid}
                          onChange={(e) => setEnrollFeePaid(e.target.value)}
                        />
                      </FormField>
                    </div>
                    <div className="sm:col-span-7">
                      <DimensionalButton
                        type="submit"
                        variant="purple"
                        loading={enrolling}
                        disabled={selectedBulkIds.length === 0}
                        className="w-full"
                      >
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                        Enroll Selected Students ({selectedBulkIds.length})
                      </DimensionalButton>
                    </div>
                  </div>
                </form>
              ) : (
              <form onSubmit={handleEnrollStudent} className="space-y-3">
                {enrollMode === 'existing' ? (
                  <div className="grid items-end gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <FormField id="enroll-student" label="Select Branch Student">
                        <SelectInput
                          id="enroll-student"
                          value={selectedStudentId}
                          onChange={(e) => setSelectedStudentId(e.target.value)}
                        >
                          {unenrolledStudents.length === 0 ? (
                            <option value="">
                              All branch students enrolled — switch to &quot;+ Register &amp; Enroll&quot;
                            </option>
                          ) : (
                            unenrolledStudents.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.fullName} ({st.email})
                              </option>
                            ))
                          )}
                        </SelectInput>
                      </FormField>
                    </div>
                    <div className="sm:col-span-3">
                      <FormField id="enroll-paid" label="Initial Fee Paid (₹)">
                        <TextInput
                          id="enroll-paid"
                          type="number"
                          min={0}
                          step="0.01"
                          value={enrollFeePaid}
                          onChange={(e) => setEnrollFeePaid(e.target.value)}
                        />
                      </FormField>
                    </div>
                    <div className="sm:col-span-3">
                      <DimensionalButton
                        type="submit"
                        variant="purple"
                        loading={enrolling}
                        disabled={!selectedStudentId}
                        className="w-full"
                      >
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                        Enroll Student
                      </DimensionalButton>
                    </div>
                  </div>
                ) : (
                  <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
                    <div className="lg:col-span-2">
                      <FormField id="ns-name" label="Student Full Name" required>
                        <TextInput
                          id="ns-name"
                          value={newStudentName}
                          onChange={(e) => setNewStudentName(e.target.value)}
                          placeholder="Rutuja Patil"
                        />
                      </FormField>
                    </div>
                    <div className="lg:col-span-2">
                      <FormField id="ns-email" label="Student Email (Login ID)" required>
                        <TextInput
                          id="ns-email"
                          type="email"
                          value={newStudentEmail}
                          onChange={(e) => setNewStudentEmail(e.target.value)}
                          placeholder="rutuja@student.edu"
                        />
                      </FormField>
                    </div>
                    <div>
                      <FormField id="ns-pass" label="Login Password (min 8)" required>
                        <TextInput
                          id="ns-pass"
                          type="password"
                          value={newStudentPassword}
                          onChange={(e) => setNewStudentPassword(e.target.value)}
                          placeholder="••••••••"
                        />
                      </FormField>
                    </div>
                    <div>
                      <FormField id="ns-paid" label="Initial Fee Paid (₹)">
                        <TextInput
                          id="ns-paid"
                          type="number"
                          min={0}
                          step="0.01"
                          value={enrollFeePaid}
                          onChange={(e) => setEnrollFeePaid(e.target.value)}
                        />
                      </FormField>
                    </div>
                    <div className="lg:col-span-3">
                      <FormField id="ns-phone" label="Phone (Optional)">
                        <TextInput
                          id="ns-phone"
                          value={newStudentPhone}
                          onChange={(e) => setNewStudentPhone(e.target.value)}
                          placeholder="+91-9876543210"
                        />
                      </FormField>
                    </div>
                    <div className="flex justify-end lg:col-span-3">
                      <DimensionalButton
                        type="submit"
                        variant="purple"
                        loading={enrolling}
                        className="w-full"
                      >
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                        Create Student & Enroll
                      </DimensionalButton>
                    </div>
                  </div>
                )}
              </form>
              )}
            </div>
          ) : null}

          <div className="mt-4 space-y-2">
            {activeBatchDetail.enrollments.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--erp-ink-muted)]">
                No students enrolled in this batch yet.
              </p>
            ) : (
              activeBatchDetail.enrollments.map((enr) => (
                <div
                  key={enr.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] px-4 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-[var(--erp-ink)]">
                      {enr.studentUser.fullName}{' '}
                      <span className="text-[var(--erp-ink-muted)]">
                        ({enr.enrollmentNumber})
                      </span>
                    </p>
                    <p className="text-[var(--erp-ink-muted)]">
                      {enr.studentUser.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="font-extrabold text-[var(--erp-ink)]">
                        Paid: ₹ {enr.feePaid.toLocaleString('en-IN')} / ₹{' '}
                        {enr.feeAgreed.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-[var(--erp-ink-muted)]">
                        Enrolled {new Date(enr.enrolledAt).toLocaleDateString()}
                      </p>
                    </div>
                    {canManageBatches ? (
                      <SelectInput
                        aria-label={`Enrollment status for ${enr.studentUser.fullName}`}
                        value={enr.status}
                        onChange={async (e) => {
                          const nextStatus = e.target.value as
                            | 'ACTIVE'
                            | 'COMPLETED'
                            | 'DROPPED';
                          try {
                            await apiFetch(
                              `/academics/batches/${activeBatchDetail.id}/enrollments/${enr.id}`,
                              {
                                method: 'PATCH',
                                body: JSON.stringify({ status: nextStatus }),
                              },
                            );
                            pushToast({
                              variant: 'success',
                              title: `Enrollment marked ${nextStatus}`,
                            });
                            await openEnrolledStudents(activeBatchDetail);
                            await loadAll();
                          } catch (err) {
                            pushToast({
                              variant: 'error',
                              title: 'Status update failed',
                              description:
                                err instanceof Error
                                  ? err.message
                                  : 'Request failed',
                            });
                          }
                        }}
                        className="w-36 text-xs"
                      >
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="COMPLETED">COMPLETED</option>
                        <option value="DROPPED">DROPPED</option>
                      </SelectInput>
                    ) : (
                      <Badge
                        variant={
                          enr.status === 'ACTIVE'
                            ? 'success'
                            : enr.status === 'DROPPED'
                              ? 'coral'
                              : 'purple'
                        }
                      >
                        {enr.status}
                      </Badge>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </SurfaceCard>
        </div>
        );
      })() : null}

      {/* Filter Toolbar */}
      <SurfaceCard
        elevation="pop"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--erp-ink-muted)]"
              aria-hidden="true"
            />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search batches, courses, or faculty..."
              className="pl-10"
            />
          </div>
          {branches.length > 1 ? (
            <SelectInput
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="w-44"
            >
              <option value="ALL">All Branches</option>
              {branches.map((br) => (
                <option key={br.id} value={br.id}>
                  {br.name}
                </option>
              ))}
            </SelectInput>
          ) : null}
          <SelectInput
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="w-44"
          >
            <option value="ALL">All Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </SelectInput>
          <SelectInput
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-40"
          >
            <option value="ALL">All Statuses</option>
            <option value="UPCOMING">Upcoming</option>
            <option value="ONGOING">Ongoing</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </SelectInput>
        </div>

        <div className="inline-flex rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] p-1">
          <button
            type="button"
            onClick={() => setViewMode('schedule')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
              viewMode === 'schedule'
                ? 'bg-[var(--erp-purple)] text-white'
                : 'text-[var(--erp-ink-muted)]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Schedule
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
              viewMode === 'table'
                ? 'bg-[var(--erp-purple)] text-white'
                : 'text-[var(--erp-ink-muted)]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Table
          </button>
        </div>
      </SurfaceCard>

      {viewMode === 'table' ? (
        <DataTable
          rows={filtered}
          getRowId={(r) => r.id}
          columns={columns}
          loading={loading}
          emptyTitle="No Batches Found"
          emptyDescription="Create a batch to start scheduling classes and enrolling students."
        />
      ) : filtered.length === 0 ? (
        <SurfaceCard elevation="pop">
          <EmptyState
            title="No Batches Scheduled Yet"
            description="Schedule a batch by linking an active course, branch, and faculty member."
            actionLabel={canManageBatches ? 'Create Batch' : undefined}
            onAction={canManageBatches ? openCreateForm : undefined}
          />
        </SurfaceCard>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((b) => {
            const filled = b.activeEnrollmentCount ?? 0;
            const fillPct = Math.min(
              100,
              Math.round((filled / Math.max(1, b.capacity)) * 100),
            );
            return (
              <SurfaceCard
                key={b.id}
                elevation="pop"
                className="flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant="purple">{b.code}</Badge>
                    <Badge
                      variant={
                        b.status === 'ONGOING'
                          ? 'success'
                          : b.status === 'CANCELLED'
                            ? 'coral'
                            : 'cream'
                      }
                    >
                      {b.status}
                    </Badge>
                  </div>

                  <h3 className="mt-2.5 text-lg font-extrabold text-[var(--erp-ink)]">
                    {b.name}
                  </h3>
                  <p className="text-xs font-semibold text-[var(--erp-purple)]">
                    {b.course.name} ({b.course.code})
                  </p>

                  <div className="mt-3 space-y-1.5 text-xs text-[var(--erp-ink-muted)]">
                    <p className="flex items-center gap-1.5 font-semibold text-[var(--erp-ink)]">
                      <Clock className="h-3.5 w-3.5 text-[var(--erp-purple)]" />
                      {b.timingLabel} {b.roomOrLab ? `• ${b.roomOrLab}` : ''}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[var(--erp-purple)]" />
                      {b.branch.name} •{' '}
                      {b.facultyProfile
                        ? b.facultyProfile.user.fullName
                        : 'Faculty unassigned'}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[var(--erp-purple)]" />
                      {new Date(b.startDate).toLocaleDateString()} –{' '}
                      {new Date(b.endDate).toLocaleDateString()}
                    </p>
                  </div>

                  {/* Weekday Schedule Pills */}
                  <div className="mt-3 flex flex-wrap gap-1">
                    {ALL_DAYS.map((day) => (
                      <span
                        key={day}
                        className={cn(
                          'rounded-lg px-2 py-0.5 text-[10px] font-bold',
                          b.daysOfWeek.includes(day)
                            ? 'bg-[var(--erp-purple)] text-white'
                            : 'bg-[var(--erp-surface-recessed)] text-[var(--erp-ink-muted)]/60',
                        )}
                      >
                        {day}
                      </span>
                    ))}
                  </div>

                  {/* Capacity Bar */}
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] font-bold">
                      <span className="text-[var(--erp-ink-muted)]">Seats</span>
                      <span className="text-[var(--erp-ink)]">
                        {filled} / {b.capacity}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--erp-surface-recessed)]">
                      <div
                        className="erp-kpi-purple h-full rounded-full transition-all"
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <DimensionalButton
                    variant="purple"
                    size="sm"
                    loading={loadingRosterBatchId === b.id}
                    onClick={() => void openEnrolledStudents(b)}
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    Enroll / Students ({filled})
                  </DimensionalButton>
                  {canManageBatches ? (
                    <DimensionalButton
                      variant="cream"
                      size="sm"
                      onClick={() => openEditForm(b)}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </DimensionalButton>
                  ) : null}
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      )}
    </section>
  );
}
