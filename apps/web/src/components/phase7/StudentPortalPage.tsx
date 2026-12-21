'use client';

import * as React from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileText,
  GraduationCap,
  IndianRupee,
  PlayCircle,
  Plus,
  ShieldCheck,
  Upload,
  User,
  X,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import { SummaryStatGrid } from '@/components/phase3/SummaryStatGrid';
import {
  Badge,
  EmptyState,
  ErrorState,
  FormField,
  SelectInput,
  TextInput,
  TextareaInput,
} from '@/components/ui';
import { API_BASE_URL, rawBlobRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import type {
  StudentAssignmentItem,
  StudentDashboardPayload,
  StudentLmsMaterial,
  StudentTestItem,
} from './types';

type PortalTab = 'overview' | 'lms' | 'assignments' | 'tests' | 'certificates';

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

export function StudentPortalPage({
  initialTab = 'overview',
}: {
  initialTab?: PortalTab;
}) {
  const { apiFetch, apiDownload, session } = useAuth();
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = React.useState<PortalTab>(initialTab);
  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [dashboard, setDashboard] =
    React.useState<StudentDashboardPayload | null>(null);
  const [selectedBatchId, setSelectedBatchId] = React.useState('');

  const [materials, setMaterials] = React.useState<StudentLmsMaterial[]>([]);
  const [assignments, setAssignments] = React.useState<StudentAssignmentItem[]>(
    [],
  );
  const [tests, setTests] = React.useState<StudentTestItem[]>([]);

  // Video lesson workspace
  const [activeVideo, setActiveVideo] =
    React.useState<StudentLmsMaterial | null>(null);

  // Assignment Submission Modal
  const [submittingAssignment, setSubmittingAssignment] =
    React.useState<StudentAssignmentItem | null>(null);
  const [subFile, setSubFile] = React.useState<File | null>(null);
  const [subNotes, setSubNotes] = React.useState('');
  const [uploadingSub, setUploadingSub] = React.useState(false);

  // MCQ Test Runner Modal
  const [activeMcqTest, setActiveMcqTest] =
    React.useState<StudentTestItem | null>(null);
  const [mcqAnswers, setMcqAnswers] = React.useState<Record<number, number>>(
    {},
  );
  const [submittingMcq, setSubmittingMcq] = React.useState(false);

  // Self-enrollment modal
  const [enrollOpen, setEnrollOpen] = React.useState(false);

  // Student self-payment modal
  const [payTarget, setPayTarget] = React.useState<{
    admissionId: string;
    admissionNumber: string;
    courseName: string;
    installmentId: string;
    installmentTitle: string;
    remainingRupees: number;
  } | null>(null);
  const [payAmountRupees, setPayAmountRupees] = React.useState('');
  const [payChannel, setPayChannel] = React.useState<'UPI' | 'CARD' | 'NET_BANKING'>('UPI');
  const [payReference, setPayReference] = React.useState('');
  const [payingFee, setPayingFee] = React.useState(false);

  // Student Profile Photo & Family Details Modal
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [profilePhone, setProfilePhone] = React.useState('');
  const [fatherName, setFatherName] = React.useState('');
  const [motherName, setMotherName] = React.useState('');
  const [parentPhone, setParentPhone] = React.useState('');
  const [photoFile, setPhotoFile] = React.useState<File | null>(null);
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [photoUrl, setPhotoUrl] = React.useState<string | null>(null);
  const [photoVersion, setPhotoVersion] = React.useState(0);

  React.useEffect(() => {
    if (!dashboard?.profile.hasPhoto || !session?.accessToken) {
      setPhotoUrl(null);
      return;
    }
    let active = true;
    let objUrl: string | null = null;
    void rawBlobRequest('/student-portal/profile/photo', session.accessToken)
      .then((blob) => {
        if (!active) return;
        objUrl = URL.createObjectURL(blob);
        setPhotoUrl(objUrl);
      })
      .catch(() => {
        if (active) setPhotoUrl(null);
      });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [dashboard?.profile.hasPhoto, session?.accessToken, photoVersion]);
  const [openBatches, setOpenBatches] = React.useState<
    Array<{
      id: string;
      code: string;
      name: string;
      timingLabel: string;
      daysOfWeek: string[];
      seatsLeft: number;
      capacity: number;
      alreadyEnrolled: boolean;
      status: string;
      course: {
        id: string;
        code: string;
        name: string;
        durationLabel: string;
        defaultFee: number;
      };
      branch: { code: string; name: string };
    }>
  >([]);
  const [loadingOpenBatches, setLoadingOpenBatches] = React.useState(false);
  const [enrollingBatchId, setEnrollingBatchId] = React.useState<string | null>(
    null,
  );

  const loadPortal = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<StudentDashboardPayload>(
        '/student-portal/dashboard',
      );
      setDashboard(data);
      setSelectedBatchId((prev) =>
        prev && data.enrolledCourses.some((e) => e.batch.id === prev)
          ? prev
          : (data.enrolledCourses[0]?.batch.id ?? ''),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load student portal.',
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  React.useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  const loadBatchLearningData = React.useCallback(async () => {
    if (!selectedBatchId) return;
    try {
      const [mats, assigns, batchTests] = await Promise.all([
        apiFetch<StudentLmsMaterial[]>(
          `/lms/batches/${selectedBatchId}/materials`,
        ),
        apiFetch<StudentAssignmentItem[]>(
          `/lms/batches/${selectedBatchId}/assignments`,
        ),
        apiFetch<StudentTestItem[]>(
          `/assessments/batches/${selectedBatchId}/tests`,
        ),
      ]);
      setMaterials(mats);
      setAssignments(assigns);
      setTests(batchTests);
      const firstVideo =
        mats.find((m) => m.materialType === 'VIDEO_LESSON') ?? null;
      setActiveVideo((prev) =>
        prev && mats.some((m) => m.id === prev.id) ? prev : firstVideo,
      );
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load batch LMS content',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  }, [apiFetch, selectedBatchId, pushToast]);

  React.useEffect(() => {
    void loadBatchLearningData();
  }, [loadBatchLearningData]);

  const handleSignedMaterialDownload = async (materialId: string) => {
    try {
      const res = await apiFetch<{ url: string; expiresInSeconds: number }>(
        `/lms/materials/${materialId}/signed-url`,
        { method: 'POST' },
      );
      const fullUrl = `${API_BASE_URL.replace('/api/v1', '')}${res.url}`;
      window.open(fullUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Signed download failed',
        description: err instanceof Error ? err.message : 'Access denied.',
      });
    }
  };

  const handleSubmitAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittingAssignment || !subFile) return;
    setUploadingSub(true);
    try {
      const fd = new FormData();
      fd.append('file', subFile);
      if (subNotes.trim()) fd.append('notes', subNotes.trim());

      await apiFetch(
        `/lms/assignments/${submittingAssignment.id}/submissions`,
        {
          method: 'POST',
          body: fd,
        },
      );

      pushToast({
        variant: 'success',
        title: 'Assignment submitted securely',
        description: `${subFile.name} passed antivirus & magic-byte checks.`,
      });
      setSubmittingAssignment(null);
      setSubFile(null);
      setSubNotes('');
      await Promise.all([loadPortal(), loadBatchLearningData()]);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Submission rejected',
        description:
          err instanceof Error
            ? err.message
            : 'File failed security or size (10 MB) validation.',
      });
    } finally {
      setUploadingSub(false);
    }
  };

  const handleSubmitMcq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMcqTest || !activeMcqTest.mcqQuestions) return;
    const count = activeMcqTest.mcqQuestions.length;
    const answers = Array.from({ length: count }, (_, idx) => {
      const val = mcqAnswers[idx];
      return typeof val === 'number' ? val : 0;
    });

    setSubmittingMcq(true);
    try {
      const result = await apiFetch<{
        marksObtained: number;
        maxMarks: number;
        passed: boolean;
        correctCount: number;
        totalQuestions: number;
      }>(`/assessments/tests/${activeMcqTest.id}/submit-mcq`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });

      pushToast({
        variant: result.passed ? 'success' : 'warning',
        title: `MCQ Graded: ${result.marksObtained}/${result.maxMarks}`,
        description: `Answered ${result.correctCount} of ${result.totalQuestions} questions correctly.`,
      });
      setActiveMcqTest(null);
      setMcqAnswers({});
      await Promise.all([loadPortal(), loadBatchLearningData()]);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'MCQ submission failed',
        description: err instanceof Error ? err.message : 'Unable to submit.',
      });
    } finally {
      setSubmittingMcq(false);
    }
  };

  const handleOpenEnrollModal = async () => {
    setEnrollOpen(true);
    setLoadingOpenBatches(true);
    try {
      const list = await apiFetch<typeof openBatches>(
        '/academics/batches/open-for-student',
      );
      setOpenBatches(list);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load available batches',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    } finally {
      setLoadingOpenBatches(false);
    }
  };

  const handleSelfEnroll = async (batchId: string) => {
    setEnrollingBatchId(batchId);
    try {
      await apiFetch(`/academics/batches/${batchId}/self-enroll`, {
        method: 'POST',
      });
      pushToast({
        variant: 'success',
        title: 'Enrolled successfully!',
        description: 'You now have access to this batch in your portal.',
      });
      setEnrollOpen(false);
      await loadPortal();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Enrollment failed',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    } finally {
      setEnrollingBatchId(null);
    }
  };

  if (loading) {
    return (
      <SurfaceCard elevation="pop">
        <p className="py-12 text-center text-sm text-[var(--erp-ink-muted)]">
          Loading your Student Learning Portal...
        </p>
      </SurfaceCard>
    );
  }

  if (error || !dashboard) {
    return (
      <ErrorState
        title="Could not load Student Portal"
        description={error ?? 'Unknown error'}
        onRetry={() => void loadPortal()}
      />
    );
  }

  const avgProgress =
    dashboard.enrolledCourses.length > 0
      ? Math.round(
          dashboard.enrolledCourses.reduce(
            (sum, c) => sum + c.progressPercentage,
            0,
          ) / dashboard.enrolledCourses.length,
        )
      : 0;

  const statsItems = [
    {
      id: 'sp-courses',
      label: 'Enrolled Courses',
      value: dashboard.enrolledCourses.length,
      hint: `${avgProgress}% avg syllabus progress`,
      icon: BookOpen,
      tone: 'white' as const,
    },
    {
      id: 'sp-att',
      label: 'Attendance',
      value: `${dashboard.attendanceSummary.attendancePercentage}%`,
      hint: `${dashboard.attendanceSummary.presentCount}P / ${dashboard.attendanceSummary.absentCount}A`,
      icon: CheckCircle2,
      tone: 'navy' as const,
    },
    {
      id: 'sp-fees',
      label: 'Fee Balance Due',
      value: `₹${dashboard.feeSummary.balanceDueRupees.toLocaleString('en-IN')}`,
      hint: `Paid ₹${dashboard.feeSummary.totalPaidRupees.toLocaleString('en-IN')}`,
      icon: IndianRupee,
      tone: 'white' as const,
    },
    {
      id: 'sp-certs',
      label: 'Certificates',
      value: dashboard.certificates.length,
      hint: `${dashboard.marksAndResults.tests.length} graded test(s)`,
      icon: Award,
      tone: 'white' as const,
    },
  ];

  const videoLessons = materials.filter(
    (m) => m.materialType === 'VIDEO_LESSON',
  );
  const docAndNotes = materials.filter(
    (m) => m.materialType !== 'VIDEO_LESSON',
  );

  const primaryRegId =
    dashboard.enrolledCourses[0]?.enrollmentNumber ?? null;

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={
          primaryRegId
            ? `Student Portal • Registration ID: ${primaryRegId}`
            : 'Phase 7 • Student Learning Management Portal'
        }
        title={`Welcome, ${dashboard.profile.fullName}`}
        description="Access your enrolled courses, video lessons, lecture notes, secure assignment submissions, MCQ & practical tests, fee receipts, and verified certificates."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DimensionalButton
              variant="purple"
              size="sm"
              onClick={() => void handleOpenEnrollModal()}
            >
              <Plus className="h-4 w-4" />
              Enroll in Course / Batch
            </DimensionalButton>
            {dashboard.enrolledCourses.length > 0 ? (
              <SelectInput
                aria-label="Select enrolled batch"
                value={selectedBatchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
                className="w-auto min-w-[230px]"
              >
                {dashboard.enrolledCourses.map((c) => (
                  <option key={c.batch.id} value={c.batch.id}>
                    {c.batch.course.code} — {c.batch.code}
                  </option>
                ))}
              </SelectInput>
            ) : null}
          </div>
        }
      />

      <SummaryStatGrid items={statsItems} />

      {/* Due Payment Notification Banner */}
      {dashboard.feeSummary.balanceDueRupees > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-2.5">
            <IndianRupee className="h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-extrabold">
                Fee Payment Due: ₹
                {dashboard.feeSummary.balanceDueRupees.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-amber-800">
                Complete your pending installment via Razorpay / UPI to
                download your official fee receipt PDF.
              </p>
            </div>
          </div>
          {(() => {
            const firstUnpaid = dashboard.feeSummary.admissions
              .flatMap((adm) =>
                adm.installments.map((inst) => ({
                  adm,
                  inst,
                  remaining: Math.max(
                    0,
                    Number(
                      (inst.amountRupees - inst.paidAmountRupees).toFixed(2),
                    ),
                  ),
                })),
              )
              .find((x) => x.remaining > 0);
            if (!firstUnpaid) return null;
            return (
              <DimensionalButton
                variant="purple"
                size="sm"
                onClick={() => {
                  setPayTarget({
                    admissionId: firstUnpaid.adm.id,
                    admissionNumber: firstUnpaid.adm.admissionNumber,
                    courseName: firstUnpaid.adm.course.name,
                    installmentId: firstUnpaid.inst.id,
                    installmentTitle: firstUnpaid.inst.title,
                    remainingRupees: firstUnpaid.remaining,
                  });
                  setPayAmountRupees(String(firstUnpaid.remaining));
                  setPayChannel('UPI');
                  setPayReference('');
                }}
              >
                <IndianRupee className="h-3.5 w-3.5" />
                Pay Now (Razorpay)
              </DimensionalButton>
            );
          })()}
        </div>
      ) : null}

      {/* Portal Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', label: 'Dashboard & Progress' },
            { id: 'lms', label: `LMS & Video Lessons (${materials.length})` },
            { id: 'assignments', label: `Assignments (${assignments.length})` },
            { id: 'tests', label: `Tests & Results (${tests.length})` },
            {
              id: 'certificates',
              label: `Certificates (${dashboard.certificates.length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'rounded-full border px-4 py-2 text-xs font-bold transition-colors',
              activeTab === tab.id
                ? 'border-[var(--g900)] bg-[var(--g900)] text-white'
                : 'border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)] text-[var(--erp-ink)] hover:border-[var(--g500)]',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' ? (
        <div className="space-y-6">
          {/* Profile + Enrolled 3D Course Cards */}
          <div className="grid gap-5 lg:grid-cols-12">
            <SurfaceCard elevation="pop" className="space-y-3 lg:col-span-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photoUrl}
                      alt={dashboard.profile.fullName}
                      width={48}
                      height={48}
                      className="h-12 w-12 rounded-xl border border-[var(--erp-border-subtle)] object-cover"
                    />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--erp-gold-soft)] text-[var(--g900)]">
                      <User className="h-5 w-5" />
                    </span>
                  )}
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                      Student Profile
                    </h3>
                    <p className="text-xs text-[var(--erp-ink-muted)]">
                      {dashboard.profile.branch?.name ?? 'Main Campus'}
                    </p>
                  </div>
                </div>
                <DimensionalButton
                  variant="cream"
                  size="sm"
                  onClick={() => {
                    setProfilePhone(dashboard.profile.phone ?? '');
                    setFatherName(dashboard.profile.fatherName ?? '');
                    setMotherName(dashboard.profile.motherName ?? '');
                    setParentPhone(dashboard.profile.parentPhone ?? '');
                    setPhotoFile(null);
                    setProfileOpen(true);
                  }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Edit Profile
                </DimensionalButton>
              </div>
              <div className="space-y-1.5 text-xs">
                <p>
                  <span className="text-[var(--erp-ink-muted)]">Email:</span>{' '}
                  <strong>{dashboard.profile.email}</strong>
                </p>
                <p>
                  <span className="text-[var(--erp-ink-muted)]">Phone:</span>{' '}
                  <strong>{dashboard.profile.phone ?? 'Not provided'}</strong>
                </p>
                <p>
                  <span className="text-[var(--erp-ink-muted)]">
                    Father&apos;s Name:
                  </span>{' '}
                  <strong>
                    {dashboard.profile.fatherName ?? 'Not provided'}
                  </strong>
                </p>
                <p>
                  <span className="text-[var(--erp-ink-muted)]">
                    Mother&apos;s Name:
                  </span>{' '}
                  <strong>
                    {dashboard.profile.motherName ?? 'Not provided'}
                  </strong>
                </p>
                <p>
                  <span className="text-[var(--erp-ink-muted)]">
                    Parent Phone:
                  </span>{' '}
                  <strong>
                    {dashboard.profile.parentPhone ?? 'Not provided'}
                  </strong>
                </p>
                <p>
                  <span className="text-[var(--erp-ink-muted)]">
                    Attendance:
                  </span>{' '}
                  <strong>
                    {dashboard.attendanceSummary.attendancePercentage}% (
                    {dashboard.attendanceSummary.presentCount} Present)
                  </strong>
                </p>
              </div>
            </SurfaceCard>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
              {dashboard.enrolledCourses.length === 0 ? (
                <SurfaceCard elevation="pop" className="sm:col-span-2">
                  <EmptyState
                    title="No active course enrollments"
                    description="Contact your branch counselor to enroll in a course batch."
                  />
                </SurfaceCard>
              ) : (
                dashboard.enrolledCourses.map((item) => (
                  <SurfaceCard
                    key={item.enrollmentId}
                    elevation="pop"
                    className="erp-3d-lift flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="success">
                          {item.batch.course.code}
                        </Badge>
                        <span className="text-xs font-extrabold text-[var(--g700)]">
                          {item.progressPercentage}% Complete
                        </span>
                      </div>
                      <h4 className="mt-2 text-base font-extrabold text-[var(--erp-ink)]">
                        {item.batch.course.name}
                      </h4>
                      <p className="text-xs text-[var(--erp-ink-muted)]">
                        Batch {item.batch.code} • {item.batch.timingLabel}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--erp-ink-muted)]">
                        Faculty:{' '}
                        {item.batch.facultyProfile?.user.fullName ?? 'Assigned'}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--erp-cream-surface)]">
                        <div
                          className="h-full rounded-full bg-[var(--g700)]"
                          style={{ width: `${item.progressPercentage}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[var(--erp-ink-muted)]">
                        {item.completedModules} of {item.totalModules} modules
                        completed
                      </p>
                    </div>
                  </SurfaceCard>
                ))
              )}
            </div>
          </div>

          {/* Interactive Course Timeline */}
          {dashboard.enrolledCourses.length > 0 ? (
            <SurfaceCard elevation="pop" className="space-y-4">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-[var(--erp-ink)]">
                <Calendar className="h-4 w-4 text-[var(--gold)]" />
                Interactive Course Timeline
              </h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {dashboard.enrolledCourses[0].batch.course.syllabus.map(
                  (mod, idx) => {
                    const prog =
                      dashboard.enrolledCourses[0].batch.syllabusProgress.find(
                        (p) => p.moduleIndex === idx,
                      );
                    const done = prog?.isCompleted ?? false;
                    return (
                      <div
                        key={`${mod.title}-${idx}`}
                        className={cn(
                          'rounded-xl border p-3 text-xs',
                          done
                            ? 'border-[var(--g700)]/30 bg-[var(--erp-lime-soft)]/50'
                            : 'border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/55',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold">
                            Module {idx + 1}
                          </span>
                          <Badge variant={done ? 'success' : 'cream'}>
                            {done ? 'Completed' : `${mod.hours} hrs`}
                          </Badge>
                        </div>
                        <p className="mt-1 font-bold text-[var(--erp-ink)]">
                          {mod.title}
                        </p>
                        <p className="mt-1 text-[11px] text-[var(--erp-ink-muted)]">
                          {mod.topics.join(' • ')}
                        </p>
                      </div>
                    );
                  },
                )}
              </div>
            </SurfaceCard>
          ) : null}

          {/* Fee Installments & Receipts Quick List */}
          {dashboard.feeSummary.admissions.length > 0 ? (
            <SurfaceCard elevation="pop" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                  My Installments & Official Receipts
                </h3>
                <span className="text-xs font-bold text-[var(--erp-ink-muted)]">
                  Balance Due: ₹
                  {dashboard.feeSummary.balanceDueRupees.toLocaleString('en-IN')}
                </span>
              </div>

              {/* Installments with Pay Now */}
              <div className="space-y-2">
                {dashboard.feeSummary.admissions.map((adm) =>
                  adm.installments.map((inst) => {
                    const remaining = Math.max(
                      0,
                      Number((inst.amountRupees - inst.paidAmountRupees).toFixed(2)),
                    );
                    return (
                      <div
                        key={inst.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--erp-border-subtle)] bg-white/80 p-3 text-xs"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-[var(--g900)]">
                              {adm.course.name} — {inst.title}
                            </span>
                            <Badge
                              variant={
                                inst.status === 'PAID'
                                  ? 'success'
                                  : inst.status === 'OVERDUE'
                                    ? 'coral'
                                    : 'warning'
                              }
                            >
                              {inst.status}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--erp-ink-muted)]">
                            {adm.admissionNumber} • Total: ₹
                            {inst.amountRupees.toLocaleString('en-IN')} • Paid: ₹
                            {inst.paidAmountRupees.toLocaleString('en-IN')} • Due:{' '}
                            {formatDate(inst.dueDate)}
                          </p>
                        </div>

                        {remaining > 0 ? (
                          <DimensionalButton
                            variant="purple"
                            size="sm"
                            onClick={() => {
                              setPayTarget({
                                admissionId: adm.id,
                                admissionNumber: adm.admissionNumber,
                                courseName: adm.course.name,
                                installmentId: inst.id,
                                installmentTitle: inst.title,
                                remainingRupees: remaining,
                              });
                              setPayAmountRupees(String(remaining));
                              setPayChannel('UPI');
                              setPayReference('');
                            }}
                          >
                            <IndianRupee className="h-3.5 w-3.5" />
                            Pay ₹{remaining.toLocaleString('en-IN')}
                          </DimensionalButton>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--g700)]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                          </span>
                        )}
                      </div>
                    );
                  }),
                )}
              </div>

              {/* Official Receipts */}
              {dashboard.feeSummary.admissions.some(
                (adm) => adm.receipts.length > 0,
              ) ? (
                <div className="space-y-2 border-t border-[var(--erp-border-subtle)] pt-3">
                  <p className="text-xs font-extrabold text-[var(--erp-ink)]">
                    Official Payment Receipts (PDF)
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {dashboard.feeSummary.admissions.flatMap((adm) =>
                      adm.receipts.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/65 p-3 text-xs"
                        >
                          <div>
                            <p className="font-extrabold">{r.receiptNumber}</p>
                            <p className="text-[11px] text-[var(--erp-ink-muted)]">
                              ₹{r.amountRupees.toLocaleString('en-IN')} •{' '}
                              {r.paymentMethod} • {formatDate(r.issuedAt)}
                            </p>
                          </div>
                          <DimensionalButton
                            variant="cream"
                            size="sm"
                            onClick={() =>
                              void apiDownload(
                                `/fees/my-receipts/${r.id}/pdf`,
                                `${r.receiptNumber}.pdf`,
                              )
                            }
                          >
                            <Download className="h-3.5 w-3.5" />
                            Receipt PDF
                          </DimensionalButton>
                        </div>
                      )),
                    )}
                  </div>
                </div>
              ) : null}
            </SurfaceCard>
          ) : null}
        </div>
      ) : activeTab === 'lms' ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Video Lesson Workspace */}
          <SurfaceCard elevation="pop" className="space-y-4 lg:col-span-7">
            <div className="flex items-center gap-2">
              <PlayCircle className="h-4 w-4 text-[var(--g700)]" />
              <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                Video Lesson Workspace
              </h3>
            </div>

            {!activeVideo ? (
              <EmptyState
                title="No video lessons yet"
                description="When your faculty adds recorded video lessons for this batch, they will play here."
              />
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[var(--erp-border-subtle)] bg-[#0F3B2E] p-6 text-white">
                  <Badge variant="warning">
                    {activeVideo.durationMinutes
                      ? `${activeVideo.durationMinutes} min lesson`
                      : 'Video Lesson'}
                  </Badge>
                  <h4 className="mt-2 text-lg font-extrabold">
                    {activeVideo.title}
                  </h4>
                  <p className="mt-1 text-xs opacity-80">
                    {activeVideo.description ?? 'Batch recorded lecture'}
                  </p>
                  {activeVideo.videoUrl ? (
                    <div className="mt-4">
                      <a
                        href={activeVideo.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-[var(--gold)] px-4 py-2 text-xs font-extrabold text-[#0F3B2E]"
                      >
                        <PlayCircle className="h-4 w-4" />
                        Watch Lesson Stream
                      </a>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2">
                  {videoLessons.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setActiveVideo(v)}
                      className={cn(
                        'flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs',
                        activeVideo.id === v.id
                          ? 'border-[var(--g800)] bg-[var(--erp-lime-soft)]/50'
                          : 'border-[var(--erp-border-subtle)]',
                      )}
                    >
                      <span className="font-bold">{v.title}</span>
                      <span className="text-[var(--erp-ink-muted)]">
                        {v.durationMinutes ? `${v.durationMinutes} min` : 'Play'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </SurfaceCard>

          {/* PDFs & Lecture Notes */}
          <SurfaceCard elevation="pop" className="space-y-4 lg:col-span-5">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[var(--gold)]" />
              <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                Course PDFs & Lecture Notes ({docAndNotes.length})
              </h3>
            </div>
            {docAndNotes.length === 0 ? (
              <EmptyState
                title="No documents uploaded yet"
                description="Course PDFs and lecture notes uploaded by your faculty appear here."
              />
            ) : (
              <div className="space-y-2.5">
                {docAndNotes.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/65 p-3 text-xs"
                  >
                    <div>
                      <Badge variant="cream">{m.materialType}</Badge>
                      <p className="mt-1 font-bold">{m.title}</p>
                      <p className="text-[11px] text-[var(--erp-ink-muted)]">
                        {m.originalName} • By {m.uploadedBy.fullName}
                      </p>
                    </div>
                    <DimensionalButton
                      variant="purple"
                      size="sm"
                      onClick={() => void handleSignedMaterialDownload(m.id)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Get Link
                    </DimensionalButton>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      ) : activeTab === 'assignments' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {assignments.length === 0 ? (
            <SurfaceCard elevation="pop" className="md:col-span-2">
              <EmptyState
                title="No assignments posted yet"
                description="Batch assignments and submission deadlines will appear here."
              />
            </SurfaceCard>
          ) : (
            assignments.map((a) => {
              const latestSub = a.submissions?.[0] ?? null;
              return (
                <SurfaceCard key={a.id} elevation="pop" className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-base font-extrabold text-[var(--erp-ink)]">
                        {a.title}
                      </h4>
                      <p className="text-xs text-[var(--erp-ink-muted)]">
                        Due {formatDate(a.dueDate)} • Max {a.maxMarks} Marks
                      </p>
                    </div>
                    {latestSub ? (
                      <Badge variant={latestSub.isLate ? 'coral' : 'success'}>
                        {latestSub.isLate ? 'Submitted Late' : 'Submitted'}
                      </Badge>
                    ) : (
                      <Badge variant="warning">Pending</Badge>
                    )}
                  </div>

                  <p className="text-xs text-[var(--erp-ink)]">
                    {a.description}
                  </p>

                  {latestSub ? (
                    <div className="rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/70 p-3 text-xs">
                      <p className="font-bold">
                        File: {latestSub.originalName}
                      </p>
                      <p className="text-[11px] text-[var(--erp-ink-muted)]">
                        Submitted {formatDate(latestSub.submittedAt)}
                      </p>
                      {latestSub.marksObtained !== null ? (
                        <p className="mt-1 font-extrabold text-[var(--g700)]">
                          Marks: {latestSub.marksObtained} / {a.maxMarks}
                          {latestSub.facultyFeedback
                            ? ` — "${latestSub.facultyFeedback}"`
                            : ''}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex justify-end">
                    <DimensionalButton
                      variant="purple"
                      size="sm"
                      onClick={() => setSubmittingAssignment(a)}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {latestSub ? 'Upload New Version' : 'Submit Assignment'}
                    </DimensionalButton>
                  </div>
                </SurfaceCard>
              );
            })
          )}
        </div>
      ) : activeTab === 'tests' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {tests.length === 0 ? (
            <SurfaceCard elevation="pop" className="md:col-span-2">
              <EmptyState
                title="No tests scheduled yet"
                description="MCQ and written/practical evaluations for your batch appear here."
              />
            </SurfaceCard>
          ) : (
            tests.map((t) => {
              const myScore = t.scores[0] ?? null;
              return (
                <SurfaceCard key={t.id} elevation="pop" className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge variant="cream">{t.testType}</Badge>
                      <h4 className="mt-1 text-base font-extrabold text-[var(--erp-ink)]">
                        {t.title}
                      </h4>
                      <p className="text-xs text-[var(--erp-ink-muted)]">
                        Scheduled: {formatDate(t.testDate)} • Max {t.maxMarks}{' '}
                        (Pass {t.passingMarks})
                      </p>
                    </div>
                    {myScore ? (
                      <Badge
                        variant={
                          myScore.marksObtained >= t.passingMarks
                            ? 'success'
                            : 'coral'
                        }
                      >
                        {myScore.marksObtained} / {t.maxMarks}
                      </Badge>
                    ) : (
                      <Badge variant="warning">Pending</Badge>
                    )}
                  </div>

                  {t.instructions ? (
                    <p className="text-xs text-[var(--erp-ink-muted)]">
                      Instructions: {t.instructions}
                    </p>
                  ) : null}

                  {myScore?.remarks ? (
                    <p className="text-xs font-semibold text-[var(--g700)]">
                      Result: {myScore.remarks}
                    </p>
                  ) : null}

                  {t.testType === 'MCQ' && !myScore && t.mcqQuestions ? (
                    <div className="flex justify-end">
                      <DimensionalButton
                        variant="purple"
                        size="sm"
                        onClick={() => {
                          setActiveMcqTest(t);
                          setMcqAnswers({});
                        }}
                      >
                        <ClipboardList className="h-3.5 w-3.5" />
                        Start MCQ Test ({t.mcqQuestions.length} Qs)
                      </DimensionalButton>
                    </div>
                  ) : null}
                </SurfaceCard>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {dashboard.certificates.length === 0 ? (
            <SurfaceCard elevation="pop" className="md:col-span-2">
              <EmptyState
                title="No certificates issued yet"
                description="Completed course certificates issued by your institute appear here for PDF download."
              />
            </SurfaceCard>
          ) : (
            dashboard.certificates.map((cert) => (
              <SurfaceCard
                key={cert.id}
                elevation="pop"
                className="flex items-center justify-between gap-4"
              >
                <div>
                  <Badge variant="success">{cert.certificateNumber}</Badge>
                  <h4 className="mt-1.5 text-base font-extrabold text-[var(--erp-ink)]">
                    {cert.title}
                  </h4>
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    {cert.course.name} ({cert.batch.code})
                    {cert.grade ? ` • Grade ${cert.grade}` : ''} • Issued{' '}
                    {formatDate(cert.issuedAt)}
                  </p>
                </div>
                <DimensionalButton
                  variant="purple"
                  size="sm"
                  onClick={() =>
                    void apiDownload(
                      `/certificates/my/${cert.id}/pdf`,
                      `${cert.certificateNumber}.pdf`,
                    )
                  }
                >
                  <Download className="h-4 w-4" />
                  PDF
                </DimensionalButton>
              </SurfaceCard>
            ))
          )}
        </div>
      )}

      {/* Assignment Upload Modal */}
      {submittingAssignment ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-md">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2.5">
              <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                Submit: {submittingAssignment.title}
              </h3>
              <button
                type="button"
                onClick={() => setSubmittingAssignment(null)}
                className="rounded-xl p-1 text-[var(--erp-ink-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitAssignment} className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl bg-[var(--erp-cream-surface)] p-2.5 text-[11px] text-[var(--erp-ink-muted)]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--g700)]" />
                Max 10 MB. Verified via magic-byte inspection & antivirus scan.
              </div>
              <FormField label="Submission File" id="sub-file" required>
                <input
                  id="sub-file"
                  type="file"
                  accept=".pdf,.docx,.zip,.png,.jpg,.jpeg,.webp,.txt,.csv,.json"
                  onChange={(e) => setSubFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs"
                  required
                />
              </FormField>
              <FormField label="Notes (Optional)" id="sub-notes">
                <TextareaInput
                  id="sub-notes"
                  rows={2}
                  value={subNotes}
                  onChange={(e) => setSubNotes(e.target.value)}
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <DimensionalButton
                  type="button"
                  variant="cream"
                  onClick={() => setSubmittingAssignment(null)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  loading={uploadingSub}
                >
                  <Upload className="h-4 w-4" />
                  Upload Submission
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Interactive MCQ Test Runner Modal */}
      {activeMcqTest && activeMcqTest.mcqQuestions ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard
            elevation="pop"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto"
          >
            <div className="mb-3 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2.5">
              <div>
                <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                  {activeMcqTest.title}
                </h3>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  Max {activeMcqTest.maxMarks} Marks • Passing{' '}
                  {activeMcqTest.passingMarks}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveMcqTest(null)}
                className="rounded-xl p-1 text-[var(--erp-ink-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitMcq} className="space-y-4">
              {activeMcqTest.mcqQuestions.map((q, qIdx) => (
                <div
                  key={qIdx}
                  className="space-y-2 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/55 p-3.5"
                >
                  <p className="text-xs font-extrabold text-[var(--erp-ink)]">
                    Q{qIdx + 1}. {q.question} ({q.marks} marks)
                  </p>
                  <div className="space-y-1.5">
                    {q.options.map((opt, optIdx) => (
                      <label
                        key={optIdx}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--erp-border-subtle)] bg-white px-3 py-2 text-xs dark:bg-[#14261f]"
                      >
                        <input
                          type="radio"
                          name={`mcq-q-${qIdx}`}
                          checked={(mcqAnswers[qIdx] ?? 0) === optIdx}
                          onChange={() =>
                            setMcqAnswers((prev) => ({
                              ...prev,
                              [qIdx]: optIdx,
                            }))
                          }
                          className="accent-[var(--g800)]"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex justify-end gap-2">
                <DimensionalButton
                  type="button"
                  variant="cream"
                  onClick={() => setActiveMcqTest(null)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  loading={submittingMcq}
                >
                  <GraduationCap className="h-4 w-4" />
                  Submit MCQ Answers
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Student Self-Service Fee Payment Modal */}
      {payTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2">
              <div>
                <h3 className="text-base font-extrabold text-[var(--g900)]">
                  Pay Course Fee
                </h3>
                <p className="text-[11px] text-[var(--erp-ink-muted)]">
                  {payTarget.courseName} • {payTarget.installmentTitle}
                </p>
              </div>
              <button type="button" onClick={() => setPayTarget(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const rupees = Number(payAmountRupees);
                if (!Number.isFinite(rupees) || rupees <= 0) {
                  pushToast({
                    variant: 'error',
                    title: 'Invalid amount',
                    description: 'Enter a positive payment amount.',
                  });
                  return;
                }
                setPayingFee(true);
                try {
                  const res = await apiFetch<{
                    receipt?: { id: string; receiptNumber: string } | null;
                  }>('/fees/my-payments', {
                    method: 'POST',
                    body: JSON.stringify({
                      admissionId: payTarget.admissionId,
                      installmentId: payTarget.installmentId,
                      amountPaise: Math.round(rupees * 100),
                      paymentChannel: payChannel,
                      transactionReference: payReference.trim() || undefined,
                    }),
                  });
                  pushToast({
                    variant: 'success',
                    title: 'Payment Successful & Receipt Issued',
                    description: res.receipt
                      ? `Receipt ${res.receipt.receiptNumber} is ready.`
                      : 'Fee balance updated.',
                  });
                  setPayTarget(null);
                  await loadPortal();
                  if (res.receipt) {
                    void apiDownload(
                      `/fees/my-receipts/${res.receipt.id}/pdf`,
                      `${res.receipt.receiptNumber}.pdf`,
                    );
                  }
                } catch (err) {
                  pushToast({
                    variant: 'error',
                    title: 'Payment failed',
                    description:
                      err instanceof Error ? err.message : 'Request failed.',
                  });
                } finally {
                  setPayingFee(false);
                }
              }}
              className="space-y-3"
            >
              <FormField
                id="student-pay-amount"
                label={`Amount in ₹ (Max ₹${payTarget.remainingRupees.toLocaleString('en-IN')})`}
              >
                <TextInput
                  id="student-pay-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  max={payTarget.remainingRupees}
                  value={payAmountRupees}
                  onChange={(e) => setPayAmountRupees(e.target.value)}
                  required
                />
              </FormField>

              <FormField id="student-pay-channel" label="Payment Mode">
                <SelectInput
                  id="student-pay-channel"
                  value={payChannel}
                  onChange={(e) =>
                    setPayChannel(
                      e.target.value as 'UPI' | 'CARD' | 'NET_BANKING',
                    )
                  }
                >
                  <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                  <option value="CARD">Debit / Credit Card</option>
                  <option value="NET_BANKING">Net Banking</option>
                </SelectInput>
              </FormField>

              <FormField
                id="student-pay-ref"
                label="Transaction / UTR Reference (optional)"
              >
                <TextInput
                  id="student-pay-ref"
                  placeholder="Auto-generated if left blank"
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                />
              </FormField>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <DimensionalButton
                  variant="cream"
                  size="sm"
                  type="button"
                  onClick={() => setPayTarget(null)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  variant="cream"
                  size="sm"
                  type="button"
                  loading={payingFee}
                  onClick={async () => {
                    const rupees = Number(payAmountRupees);
                    if (!Number.isFinite(rupees) || rupees < 1) {
                      pushToast({
                        variant: 'error',
                        title: 'Invalid amount',
                        description: 'Minimum Razorpay payment is ₹1.',
                      });
                      return;
                    }
                    setPayingFee(true);
                    try {
                      const order = await apiFetch<{
                        mode: 'LIVE' | 'SANDBOX_DEMO';
                        keyId: string;
                        orderId: string;
                        amountPaise: number;
                        currency: string;
                        courseName: string;
                        installmentTitle: string;
                        studentName: string;
                        studentEmail: string;
                        studentPhone: string;
                      }>('/fees/razorpay/order', {
                        method: 'POST',
                        body: JSON.stringify({
                          admissionId: payTarget.admissionId,
                          installmentId: payTarget.installmentId,
                          amountPaise: Math.round(rupees * 100),
                        }),
                      });

                      const completeVerify = async (
                        rzpOrderId: string,
                        rzpPaymentId: string,
                        rzpSignature: string,
                      ) => {
                        const verified = await apiFetch<{
                          receipt?: { id: string; receiptNumber: string } | null;
                        }>('/fees/razorpay/verify', {
                          method: 'POST',
                          body: JSON.stringify({
                            admissionId: payTarget.admissionId,
                            installmentId: payTarget.installmentId,
                            amountPaise: order.amountPaise,
                            razorpayOrderId: rzpOrderId,
                            razorpayPaymentId: rzpPaymentId,
                            razorpaySignature: rzpSignature,
                          }),
                        });
                        pushToast({
                          variant: 'success',
                          title: 'Razorpay Payment Verified & Receipt Issued',
                          description: verified.receipt
                            ? `Receipt ${verified.receipt.receiptNumber} is ready.`
                            : 'Fee balance updated.',
                        });
                        setPayTarget(null);
                        await loadPortal();
                        if (verified.receipt) {
                          void apiDownload(
                            `/fees/my-receipts/${verified.receipt.id}/pdf`,
                            `${verified.receipt.receiptNumber}.pdf`,
                          );
                        }
                      };

                      if (order.mode === 'SANDBOX_DEMO') {
                        await completeVerify(
                          order.orderId,
                          `pay_demo_${Date.now().toString(36)}`,
                          'demo_signature',
                        );
                        return;
                      }

                      // Load Razorpay Checkout script if not already loaded
                      await new Promise<void>((resolve, reject) => {
                        if (
                          typeof window !== 'undefined' &&
                          (window as unknown as { Razorpay?: unknown }).Razorpay
                        ) {
                          resolve();
                          return;
                        }
                        const script = document.createElement('script');
                        script.src =
                          'https://checkout.razorpay.com/v1/checkout.js';
                        script.async = true;
                        script.onload = () => resolve();
                        script.onerror = () =>
                          reject(
                            new Error('Unable to load Razorpay Checkout SDK'),
                          );
                        document.body.appendChild(script);
                      });

                      const RazorpayCtor = (
                        window as unknown as {
                          Razorpay: new (opts: Record<string, unknown>) => {
                            open: () => void;
                          };
                        }
                      ).Razorpay;

                      const rzp = new RazorpayCtor({
                        key: order.keyId,
                        amount: order.amountPaise,
                        currency: order.currency,
                        name: 'VIORA Institute ERP',
                        description: `${order.courseName} — ${order.installmentTitle}`,
                        order_id: order.orderId,
                        prefill: {
                          name: order.studentName,
                          email: order.studentEmail,
                          contact: order.studentPhone,
                        },
                        theme: { color: '#0F3B2E' },
                        handler: (resp: {
                          razorpay_order_id: string;
                          razorpay_payment_id: string;
                          razorpay_signature: string;
                        }) => {
                          void completeVerify(
                            resp.razorpay_order_id,
                            resp.razorpay_payment_id,
                            resp.razorpay_signature,
                          );
                        },
                      });
                      rzp.open();
                    } catch (err) {
                      pushToast({
                        variant: 'error',
                        title: 'Razorpay payment failed',
                        description:
                          err instanceof Error ? err.message : 'Request failed.',
                      });
                    } finally {
                      setPayingFee(false);
                    }
                  }}
                >
                  Pay with Razorpay
                </DimensionalButton>
                <DimensionalButton
                  variant="purple"
                  size="sm"
                  type="submit"
                  loading={payingFee}
                >
                  Pay & Download Receipt PDF
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Student Profile Photo & Family Details Modal */}
      {profileOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2">
              <h3 className="text-base font-extrabold text-[var(--g900)]">
                Student Photo &amp; Family Details
              </h3>
              <button type="button" onClick={() => setProfileOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingProfile(true);
                try {
                  const form = new FormData();
                  form.append('phone', profilePhone.trim());
                  form.append('fatherName', fatherName.trim());
                  form.append('motherName', motherName.trim());
                  form.append('parentPhone', parentPhone.trim());
                  if (photoFile) {
                    form.append('photo', photoFile);
                  }
                  await apiFetch('/student-portal/profile', {
                    method: 'PATCH',
                    body: form,
                  });
                  pushToast({
                    variant: 'success',
                    title: 'Profile Updated',
                    description:
                      'Your photo and family details have been saved.',
                  });
                  setProfileOpen(false);
                  setPhotoVersion((v) => v + 1);
                  await loadPortal();
                } catch (err) {
                  pushToast({
                    variant: 'error',
                    title: 'Could not update profile',
                    description:
                      err instanceof Error ? err.message : 'Update failed.',
                  });
                } finally {
                  setSavingProfile(false);
                }
              }}
              className="space-y-3"
            >
              <FormField
                id="sp-photo"
                label="Student Photo (PNG / JPG / WEBP, max 5 MB)"
              >
                <input
                  id="sp-photo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                  className="block w-full rounded-xl border border-[var(--erp-border-subtle)] bg-white px-3 py-2 text-xs"
                />
              </FormField>

              <FormField id="sp-phone" label="Student Phone No.">
                <TextInput
                  id="sp-phone"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="+91-9820012345"
                />
              </FormField>

              <FormField id="sp-father" label="Father's Name">
                <TextInput
                  id="sp-father"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="Enter father's full name"
                />
              </FormField>

              <FormField id="sp-mother" label="Mother's Name">
                <TextInput
                  id="sp-mother"
                  value={motherName}
                  onChange={(e) => setMotherName(e.target.value)}
                  placeholder="Enter mother's full name"
                />
              </FormField>

              <FormField id="sp-parent-phone" label="Parents Phone No.">
                <TextInput
                  id="sp-parent-phone"
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder="+91-9820099999"
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2">
                <DimensionalButton
                  variant="cream"
                  size="sm"
                  type="button"
                  onClick={() => setProfileOpen(false)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  variant="purple"
                  size="sm"
                  type="submit"
                  loading={savingProfile}
                >
                  Save Profile
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Self-Enroll in Course / Batch Modal */}
      {enrollOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard
            elevation="pop"
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[var(--g900)]">
                  Enroll in an Open Course & Batch
                </h3>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  Available upcoming and ongoing batches in your branch
                </p>
              </div>
              <button type="button" onClick={() => setEnrollOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingOpenBatches ? (
              <p className="py-8 text-center text-xs text-[var(--erp-ink-muted)]">
                Loading open batches...
              </p>
            ) : openBatches.length === 0 ? (
              <p className="rounded-xl bg-[var(--cream)] p-6 text-center text-xs text-[var(--erp-ink-muted)]">
                No upcoming or ongoing batches are currently open in your
                branch.
              </p>
            ) : (
              <div className="space-y-3">
                {openBatches.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--cream)]/50 p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="success">{b.course.code}</Badge>
                        <span className="text-sm font-extrabold text-[var(--g900)]">
                          {b.course.name}
                        </span>
                        <Badge variant="cream">{b.status}</Badge>
                      </div>
                      <p className="text-xs font-semibold text-[var(--erp-ink)]">
                        Batch: {b.code} — {b.name} • {b.timingLabel} (
                        {b.daysOfWeek.join(', ')})
                      </p>
                      <p className="text-[11px] text-[var(--erp-ink-muted)]">
                        Duration: {b.course.durationLabel} • Course Fee: ₹
                        {b.course.defaultFee.toLocaleString('en-IN')} •{' '}
                        {b.seatsLeft} seat(s) left
                      </p>
                    </div>

                    <div>
                      {b.alreadyEnrolled ? (
                        <Badge variant="success">Enrolled</Badge>
                      ) : b.seatsLeft === 0 ? (
                        <Badge variant="coral">Full</Badge>
                      ) : (
                        <DimensionalButton
                          variant="purple"
                          size="sm"
                          loading={enrollingBatchId === b.id}
                          onClick={() => void handleSelfEnroll(b.id)}
                        >
                          Enroll Now
                        </DimensionalButton>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      ) : null}
    </div>
  );
}
