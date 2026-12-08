'use client';

import * as React from 'react';
import {
  Award,
  BarChart3,
  BookOpenCheck,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  FilePlus2,
  FileText,
  GraduationCap,
  Layers,
  Plus,
  Send,
  Upload,
  UserCheck,
  UserX,
  X,
  XCircle,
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
  TextareaInput,
  TextInput,
} from '@/components/ui';
import { cn, hasPermission } from '@/lib/utils';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import type {
  AttendanceBatchItem,
  AttendanceCorrectionItem,
  AttendanceReportData,
  AttendanceSessionItem,
  AttendanceStatus,
  BatchAssignmentRow,
  BatchRosterStudent,
  BatchTestRow,
  LmsMaterialRow,
  StudentAttendanceViewData,
  SyllabusProgressRow,
} from './types';

type Phase6Tab = 'marking' | 'reports' | 'faculty' | 'approvals';

const EMPTY_REPORT: AttendanceReportData = {
  presentCount: 0,
  absentCount: 0,
  leaveCount: 0,
  totalRecords: 0,
  attendancePercentage: 0,
  monthlySummary: [],
  batchAbsenteeism: [],
  studentSummary: [],
};

function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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

function statusBadgeVariant(
  status: AttendanceStatus,
): 'success' | 'coral' | 'warning' {
  if (status === 'PRESENT') return 'success';
  if (status === 'ABSENT') return 'coral';
  return 'warning';
}

export interface AttendanceFacultyPageProps {
  onAttendanceChanged?: () => void;
}

export function AttendanceFacultyPage({
  onAttendanceChanged,
}: AttendanceFacultyPageProps) {
  const { session, apiFetch, apiDownload } = useAuth();
  const { pushToast } = useToast();

  const roleCode = session?.user.roleCode ?? '';
  const isStudent = roleCode === 'STUDENT';
  const isApprover = roleCode === 'SUPER_ADMIN' || roleCode === 'BRANCH_ADMIN';
  const canWriteAttendance = hasPermission(
    session?.user.permissions,
    'attendance:write',
  );
  const canWriteLms = hasPermission(session?.user.permissions, 'lms:write');
  const canWriteTests = hasPermission(
    session?.user.permissions,
    'assessments:write',
  );

  const [activeTab, setActiveTab] = React.useState<Phase6Tab>('marking');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Student view state
  const [myAttendance, setMyAttendance] =
    React.useState<StudentAttendanceViewData | null>(null);

  // Staff / Faculty state
  const [batches, setBatches] = React.useState<AttendanceBatchItem[]>([]);
  const [selectedBatchId, setSelectedBatchId] = React.useState('');
  const [roster, setRoster] = React.useState<BatchRosterStudent[]>([]);
  const [sessions, setSessions] = React.useState<AttendanceSessionItem[]>([]);
  const [corrections, setCorrections] = React.useState<
    AttendanceCorrectionItem[]
  >([]);
  const [report, setReport] = React.useState<AttendanceReportData>(EMPTY_REPORT);

  // Interactive Calendar & Marking state
  const [selectedDate, setSelectedDate] = React.useState<string>(getTodayStr);
  const [calendarMonth, setCalendarMonth] = React.useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [topicCovered, setTopicCovered] = React.useState('');
  const [sessionNotes, setSessionNotes] = React.useState('');
  const [marksMap, setMarksMap] = React.useState<
    Record<string, { status: AttendanceStatus; remarks: string }>
  >({});
  const [submittingSession, setSubmittingSession] = React.useState(false);

  // Faculty Panel state (Syllabus, LMS, Assignments, Tests)
  const [syllabusModules, setSyllabusModules] = React.useState<
    Array<{ title: string; hours: number; topics: string[] }>
  >([]);
  const [syllabusProgress, setSyllabusProgress] = React.useState<
    SyllabusProgressRow[]
  >([]);
  const [materials, setMaterials] = React.useState<LmsMaterialRow[]>([]);
  const [assignments, setAssignments] = React.useState<BatchAssignmentRow[]>(
    [],
  );
  const [tests, setTests] = React.useState<BatchTestRow[]>([]);

  // Forms for LMS Upload / Assignment / Test / Marks / Correction
  const [matTitle, setMatTitle] = React.useState('');
  const [matDesc, setMatDesc] = React.useState('');
  const [matFile, setMatFile] = React.useState<File | null>(null);
  const [uploadingMat, setUploadingMat] = React.useState(false);

  const [assignTitle, setAssignTitle] = React.useState('');
  const [assignDesc, setAssignDesc] = React.useState('');
  const [assignDueDate, setAssignDueDate] = React.useState(getTodayStr);
  const [assignMaxMarks, setAssignMaxMarks] = React.useState('100');
  const [creatingAssign, setCreatingAssign] = React.useState(false);

  const [testTitle, setTestTitle] = React.useState('');
  const [testDate, setTestDate] = React.useState(getTodayStr);
  const [testMaxMarks, setTestMaxMarks] = React.useState('100');
  const [testPassingMarks, setTestPassingMarks] = React.useState('40');
  const [creatingTest, setCreatingTest] = React.useState(false);

  const [gradingTest, setGradingTest] = React.useState<BatchTestRow | null>(
    null,
  );
  const [testScoreInputs, setTestScoreInputs] = React.useState<
    Record<string, string>
  >({});
  const [savingMarks, setSavingMarks] = React.useState(false);

  const [corrTargetRecord, setCorrTargetRecord] = React.useState<{
    recordId: string;
    studentName: string;
    fromStatus: AttendanceStatus;
    sessionDate: string;
  } | null>(null);
  const [corrToStatus, setCorrToStatus] =
    React.useState<AttendanceStatus>('PRESENT');
  const [corrReason, setCorrReason] = React.useState('');
  const [submittingCorr, setSubmittingCorr] = React.useState(false);

  const loadBaseData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (isStudent) {
        const res = await apiFetch<StudentAttendanceViewData>(
          '/attendance/my-attendance',
        );
        setMyAttendance(res);
        return;
      }

      const [batchRows, corrRows, reportData] = await Promise.all([
        apiFetch<AttendanceBatchItem[]>('/attendance/batches'),
        apiFetch<AttendanceCorrectionItem[]>('/attendance/corrections'),
        apiFetch<AttendanceReportData>('/attendance/reports'),
      ]);

      setBatches(batchRows);
      setCorrections(corrRows);
      setReport(reportData);
      setSelectedBatchId((prev) =>
        prev && batchRows.some((b) => b.id === prev)
          ? prev
          : (batchRows[0]?.id ?? ''),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load attendance workspace.',
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isStudent]);

  React.useEffect(() => {
    void loadBaseData();
  }, [loadBaseData]);

  const loadBatchDetails = React.useCallback(async () => {
    if (isStudent || !selectedBatchId) return;
    try {
      const [rosterRows, sessionRows, sylData, matRows, assignRows, testRows] =
        await Promise.all([
          apiFetch<BatchRosterStudent[]>(
            `/attendance/batches/${selectedBatchId}/students`,
          ),
          apiFetch<AttendanceSessionItem[]>(
            `/attendance/sessions?batchId=${encodeURIComponent(selectedBatchId)}`,
          ),
          apiFetch<{
            courseSyllabus: Array<{
              title: string;
              hours: number;
              topics: string[];
            }>;
            progress: SyllabusProgressRow[];
          }>(`/lms/batches/${selectedBatchId}/syllabus`),
          apiFetch<LmsMaterialRow[]>(
            `/lms/batches/${selectedBatchId}/materials`,
          ),
          apiFetch<BatchAssignmentRow[]>(
            `/lms/batches/${selectedBatchId}/assignments`,
          ),
          apiFetch<BatchTestRow[]>(
            `/assessments/batches/${selectedBatchId}/tests`,
          ),
        ]);

      setRoster(rosterRows);
      setSessions(sessionRows);
      setSyllabusModules(sylData.courseSyllabus ?? []);
      setSyllabusProgress(sylData.progress ?? []);
      setMaterials(matRows);
      setAssignments(assignRows);
      setTests(testRows);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load batch details',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  }, [apiFetch, isStudent, selectedBatchId, pushToast]);

  React.useEffect(() => {
    void loadBatchDetails();
  }, [loadBatchDetails]);

  // Populate attendance marksMap whenever selectedDate, sessions, or roster changes
  React.useEffect(() => {
    const existing = sessions.find(
      (s) => s.sessionDate.slice(0, 10) === selectedDate,
    );
    if (existing) {
      setTopicCovered(existing.topicCovered ?? '');
      setSessionNotes(existing.notes ?? '');
    } else {
      setTopicCovered('');
      setSessionNotes('');
    }

    const nextMap: Record<
      string,
      { status: AttendanceStatus; remarks: string }
    > = {};
    for (const r of roster) {
      const prevRec = existing?.records.find(
        (rec) => rec.studentUserId === r.studentUser.id,
      );
      nextMap[r.studentUser.id] = {
        status: prevRec?.status ?? 'PRESENT',
        remarks: prevRec?.remarks ?? '',
      };
    }
    setMarksMap(nextMap);
  }, [selectedDate, sessions, roster]);

  const selectedBatch = React.useMemo(
    () => batches.find((b) => b.id === selectedBatchId) ?? null,
    [batches, selectedBatchId],
  );

  const handleMarkAll = (status: AttendanceStatus) => {
    setMarksMap((prev) => {
      const next: typeof prev = {};
      for (const r of roster) {
        next[r.studentUser.id] = {
          status,
          remarks: prev[r.studentUser.id]?.remarks ?? '',
        };
      }
      return next;
    });
  };

  const handleSubmitAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId || roster.length === 0) return;
    setSubmittingSession(true);
    try {
      const saved = await apiFetch<AttendanceSessionItem>(
        '/attendance/sessions',
        {
          method: 'POST',
          body: JSON.stringify({
            batchId: selectedBatchId,
            sessionDate: selectedDate,
            topicCovered: topicCovered.trim() || undefined,
            notes: sessionNotes.trim() || undefined,
            marks: roster.map((r) => ({
              studentUserId: r.studentUser.id,
              status: marksMap[r.studentUser.id]?.status ?? 'PRESENT',
              remarks: marksMap[r.studentUser.id]?.remarks?.trim() || undefined,
            })),
          }),
        },
      );

      pushToast({
        variant: 'success',
        title:
          saved.approvalStatus === 'PENDING_APPROVAL'
            ? 'Backdated Attendance Submitted'
            : 'Attendance Saved',
        description:
          saved.approvalStatus === 'PENDING_APPROVAL'
            ? 'Awaiting Branch Manager / Super Admin approval.'
            : `${roster.length} student attendance records updated for ${selectedDate}.`,
      });
      await Promise.all([loadBaseData(), loadBatchDetails()]);
      onAttendanceChanged?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Attendance submission failed',
        description: err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setSubmittingSession(false);
    }
  };

  const handleSessionDecision = async (
    sessionId: string,
    decision: 'APPROVED' | 'REJECTED',
  ) => {
    try {
      await apiFetch(`/attendance/sessions/${sessionId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      pushToast({
        variant: 'success',
        title:
          decision === 'APPROVED'
            ? 'Backdated session approved'
            : 'Backdated session rejected',
      });
      await Promise.all([loadBaseData(), loadBatchDetails()]);
      onAttendanceChanged?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Decision failed',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    }
  };

  const handleRequestCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!corrTargetRecord) return;
    setSubmittingCorr(true);
    try {
      await apiFetch('/attendance/corrections', {
        method: 'POST',
        body: JSON.stringify({
          recordId: corrTargetRecord.recordId,
          toStatus: corrToStatus,
          reason: corrReason.trim(),
        }),
      });
      pushToast({
        variant: 'success',
        title: 'Correction requested',
        description: 'Submitted to Branch Manager / Super Admin approval queue.',
      });
      setCorrTargetRecord(null);
      setCorrReason('');
      await loadBaseData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Correction request failed',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    } finally {
      setSubmittingCorr(false);
    }
  };

  const handleCorrectionDecision = async (
    correctionId: string,
    decision: 'APPROVED' | 'REJECTED',
  ) => {
    try {
      await apiFetch(`/attendance/corrections/${correctionId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      pushToast({
        variant: 'success',
        title:
          decision === 'APPROVED'
            ? 'Attendance correction approved'
            : 'Correction rejected',
      });
      await Promise.all([loadBaseData(), loadBatchDetails()]);
      onAttendanceChanged?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Decision failed',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    }
  };

  const handleToggleSyllabusModule = async (
    idx: number,
    title: string,
    plannedHours: number,
    nextCompleted: boolean,
  ) => {
    if (!selectedBatchId) return;
    try {
      await apiFetch(`/lms/batches/${selectedBatchId}/syllabus`, {
        method: 'PUT',
        body: JSON.stringify({
          moduleIndex: idx,
          moduleTitle: title,
          plannedHours,
          completedHours: nextCompleted ? plannedHours : 0,
          isCompleted: nextCompleted,
        }),
      });
      pushToast({
        variant: 'success',
        title: nextCompleted ? 'Module marked completed' : 'Module reopened',
      });
      await loadBatchDetails();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Syllabus update failed',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    }
  };

  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId || !matFile) return;
    setUploadingMat(true);
    try {
      const fd = new FormData();
      fd.append('batchId', selectedBatchId);
      fd.append('title', matTitle.trim());
      if (matDesc.trim()) fd.append('description', matDesc.trim());
      fd.append('file', matFile);

      await apiFetch('/lms/materials', { method: 'POST', body: fd });
      pushToast({
        variant: 'success',
        title: 'LMS material uploaded',
        description: `${matFile.name} added to batch resources.`,
      });
      setMatTitle('');
      setMatDesc('');
      setMatFile(null);
      await loadBatchDetails();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Material upload failed',
        description: err instanceof Error ? err.message : 'Invalid file.',
      });
    } finally {
      setUploadingMat(false);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) return;
    setCreatingAssign(true);
    try {
      await apiFetch('/lms/assignments', {
        method: 'POST',
        body: JSON.stringify({
          batchId: selectedBatchId,
          title: assignTitle.trim(),
          description: assignDesc.trim(),
          dueDate: assignDueDate,
          maxMarks: Number(assignMaxMarks) || 100,
        }),
      });
      pushToast({ variant: 'success', title: 'Assignment created' });
      setAssignTitle('');
      setAssignDesc('');
      await loadBatchDetails();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Assignment creation failed',
        description: err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setCreatingAssign(false);
    }
  };

  const handleCreateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) return;
    setCreatingTest(true);
    try {
      await apiFetch('/assessments/tests', {
        method: 'POST',
        body: JSON.stringify({
          batchId: selectedBatchId,
          title: testTitle.trim(),
          testDate,
          maxMarks: Number(testMaxMarks) || 100,
          passingMarks: Number(testPassingMarks) || 40,
        }),
      });
      pushToast({ variant: 'success', title: 'Test created' });
      setTestTitle('');
      await loadBatchDetails();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Test creation failed',
        description: err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setCreatingTest(false);
    }
  };

  const handleSaveMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingTest) return;
    setSavingMarks(true);
    try {
      const scores = roster
        .filter((r) => testScoreInputs[r.studentUser.id] !== undefined && testScoreInputs[r.studentUser.id] !== '')
        .map((r) => ({
          studentUserId: r.studentUser.id,
          marksObtained: Number(testScoreInputs[r.studentUser.id]),
        }));

      await apiFetch(`/assessments/tests/${gradingTest.id}/marks`, {
        method: 'POST',
        body: JSON.stringify({ scores }),
      });
      pushToast({
        variant: 'success',
        title: 'Marks saved',
        description: `Recorded scores for ${scores.length} student(s).`,
      });
      setGradingTest(null);
      await loadBatchDetails();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Marks entry failed',
        description: err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setSavingMarks(false);
    }
  };

  // Interactive Monthly Calendar helpers
  const calendarDays = React.useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string; day: number } | null> = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr, day: d });
    }
    return cells;
  }, [calendarMonth]);

  // Student self-service view
  if (isStudent) {
    const studentStats = [
      {
        id: 'st-present',
        label: 'Present',
        value: myAttendance?.presentCount ?? 0,
        icon: UserCheck,
        tone: 'white' as const,
      },
      {
        id: 'st-absent',
        label: 'Absent',
        value: myAttendance?.absentCount ?? 0,
        icon: UserX,
        tone: 'white' as const,
      },
      {
        id: 'st-leave',
        label: 'Leave',
        value: myAttendance?.leaveCount ?? 0,
        icon: Clock,
        tone: 'white' as const,
      },
      {
        id: 'st-pct',
        label: 'Attendance %',
        value: `${myAttendance?.attendancePercentage ?? 0}%`,
        icon: CheckCircle2,
        tone: 'navy' as const,
      },
    ];

    return (
      <div className="space-y-6">
        <SectionHeader
          eyebrow="Student Attendance Portal"
          title="My Attendance History"
          description="Track your daily attendance, leave records, and overall batch attendance percentage."
        />
        <SummaryStatGrid items={studentStats} />
        <SurfaceCard elevation="pop">
          {loading ? (
            <p className="py-8 text-center text-sm text-[var(--erp-ink-muted)]">
              Loading your attendance...
            </p>
          ) : !myAttendance || myAttendance.records.length === 0 ? (
            <EmptyState
              title="No attendance records yet"
              description="Once your faculty marks class sessions, your date-wise history will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)] uppercase">
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Batch & Course</th>
                    <th className="px-3 py-2.5">Topic Covered</th>
                    <th className="px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                  {myAttendance.records.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2.5 font-semibold">
                        {formatDate(r.session.sessionDate)}
                      </td>
                      <td className="px-3 py-2.5">
                        {r.batch.code} — {r.batch.course.name}
                      </td>
                      <td className="px-3 py-2.5">
                        {r.session.topicCovered ?? '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant={statusBadgeVariant(r.status)}>
                          {r.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SurfaceCard>
      </div>
    );
  }

  const statsItems = [
    {
      id: 'att-present',
      label: 'Present Count',
      value: report.presentCount,
      hint: `${report.totalRecords} total approved marks`,
      icon: UserCheck,
      tone: 'white' as const,
    },
    {
      id: 'att-absent',
      label: 'Absent Count',
      value: report.absentCount,
      hint: 'Across approved sessions',
      icon: UserX,
      tone: 'white' as const,
    },
    {
      id: 'att-leave',
      label: 'Leave Count',
      value: report.leaveCount,
      hint: 'Approved student leaves',
      icon: Clock,
      tone: 'white' as const,
    },
    {
      id: 'att-pct',
      label: 'Attendance Rate',
      value: `${report.attendancePercentage}%`,
      hint: `${batches.length} accessible batch(es)`,
      icon: CheckCircle2,
      tone: 'navy' as const,
    },
  ];

  const todayStr = getTodayStr();
  const isSelectedBackdated = selectedDate < todayStr;
  const pendingBackdatedSessions = sessions.filter(
    (s) => s.approvalStatus === 'PENDING_APPROVAL',
  );
  const pendingCorrections = corrections.filter((c) => c.status === 'PENDING');

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Phase 6 • Faculty Panel & Attendance Engine"
        title="Attendance & Faculty Workspace"
        description="Mark daily batch attendance, manage backdated & correction approvals, track syllabus completion, upload LMS study materials, and grade batch tests."
        actions={
          batches.length > 0 ? (
            <SelectInput
              aria-label="Select active batch"
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="w-auto min-w-[230px]"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name} ({b._count.enrollments} students)
                </option>
              ))}
            </SelectInput>
          ) : null
        }
      />

      <SummaryStatGrid items={statsItems} />

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'marking', label: 'Attendance & Calendar' },
            { id: 'reports', label: 'Reports & Monthly Charts' },
            { id: 'faculty', label: 'Faculty Panel (Syllabus, LMS, Tests)' },
            {
              id: 'approvals',
              label: `Approvals & Corrections (${pendingBackdatedSessions.length + pendingCorrections.length})`,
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

      {error ? (
        <ErrorState
          title="Could not load attendance workspace"
          description={error}
          onRetry={() => void loadBaseData()}
        />
      ) : batches.length === 0 ? (
        <SurfaceCard elevation="pop">
          <EmptyState
            title="No assigned batches found"
            description="Assign a faculty profile to an active batch or create a batch under Batches Management."
          />
        </SurfaceCard>
      ) : activeTab === 'marking' ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Interactive Calendar + Batch Timetable */}
          <div className="space-y-5 lg:col-span-5">
            {selectedBatch ? (
              <SurfaceCard elevation="pop" className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[var(--g700)]" />
                    <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                      {selectedBatch.code} Timetable
                    </h3>
                  </div>
                  <Badge variant="success">{selectedBatch.status}</Badge>
                </div>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  {selectedBatch.course.name} • {selectedBatch.timingLabel}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedBatch.daysOfWeek.map((d) => (
                    <Badge key={d} variant="cream">
                      {d}
                    </Badge>
                  ))}
                  {selectedBatch.roomOrLab ? (
                    <Badge variant="purple">{selectedBatch.roomOrLab}</Badge>
                  ) : null}
                </div>
              </SurfaceCard>
            ) : null}

            <SurfaceCard elevation="pop" className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="h-4 w-4 text-[var(--gold)]" />
                  <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                    {calendarMonth.toLocaleString('en-IN', {
                      month: 'long',
                      year: 'numeric',
                    })}
                  </h3>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth(
                        (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1),
                      )
                    }
                    className="rounded-lg border border-[var(--erp-border-subtle)] p-1.5 hover:bg-[var(--erp-cream-surface)]"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth(
                        (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1),
                      )
                    }
                    className="rounded-lg border border-[var(--erp-border-subtle)] p-1.5 hover:bg-[var(--erp-cream-surface)]"
                    aria-label="Next month"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-[var(--erp-ink-muted)]">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
                {calendarDays.map((cell, idx) => {
                  if (!cell) return <div key={`empty-${idx}`} />;
                  const sess = sessions.find(
                    (s) => s.sessionDate.slice(0, 10) === cell.dateStr,
                  );
                  const isSelected = cell.dateStr === selectedDate;
                  const isFuture = cell.dateStr > todayStr;
                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      disabled={isFuture}
                      onClick={() => setSelectedDate(cell.dateStr)}
                      className={cn(
                        'relative flex h-9 flex-col items-center justify-center rounded-xl text-xs font-bold transition-colors',
                        isSelected
                          ? 'bg-[var(--g900)] text-white shadow-xs'
                          : isFuture
                            ? 'cursor-not-allowed opacity-35'
                            : 'bg-[var(--erp-cream-surface)]/70 text-[var(--erp-ink)] hover:bg-[var(--erp-lime-soft)]',
                      )}
                    >
                      <span>{cell.day}</span>
                      {sess ? (
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            sess.approvalStatus === 'APPROVED'
                              ? 'bg-[var(--lime)]'
                              : 'bg-[var(--gold)]',
                          )}
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </SurfaceCard>
          </div>

          {/* Quick Attendance Marking Table */}
          <SurfaceCard elevation="pop" className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--erp-border-subtle)] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                  Session Attendance — {formatDate(selectedDate)}
                </h3>
                {isSelectedBackdated && !isApprover ? (
                  <p className="text-xs font-semibold text-[var(--gold)]">
                    Backdated date: submission requires Branch Manager / Super
                    Admin approval.
                  </p>
                ) : (
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    Re-submitting updates the same batch session cleanly without
                    duplicates.
                  </p>
                )}
              </div>

              {canWriteAttendance && roster.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  <DimensionalButton
                    type="button"
                    variant="cream"
                    size="sm"
                    onClick={() => handleMarkAll('PRESENT')}
                  >
                    Mark All Present
                  </DimensionalButton>
                  <DimensionalButton
                    type="button"
                    variant="cream"
                    size="sm"
                    onClick={() => handleMarkAll('ABSENT')}
                  >
                    Mark All Absent
                  </DimensionalButton>
                </div>
              ) : null}
            </div>

            {roster.length === 0 ? (
              <EmptyState
                title="No students enrolled in this batch"
                description="Enroll students in this batch before marking daily attendance."
              />
            ) : (
              <form onSubmit={handleSubmitAttendance} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Topic Covered" id="att-topic">
                    <TextInput
                      id="att-topic"
                      value={topicCovered}
                      onChange={(e) => setTopicCovered(e.target.value)}
                      placeholder="e.g. Functions, Lists & Lab 4"
                    />
                  </FormField>
                  <FormField label="Session Notes" id="att-notes">
                    <TextInput
                      id="att-notes"
                      value={sessionNotes}
                      onChange={(e) => setSessionNotes(e.target.value)}
                      placeholder="Optional class notes"
                    />
                  </FormField>
                </div>

                <div className="space-y-2">
                  {roster.map((student) => {
                    const current = marksMap[student.studentUser.id] ?? {
                      status: 'PRESENT' as AttendanceStatus,
                      remarks: '',
                    };
                    return (
                      <div
                        key={student.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/55 p-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-[var(--erp-ink)]">
                            {student.studentUser.fullName}
                          </p>
                          <p className="text-[11px] text-[var(--erp-ink-muted)]">
                            {student.enrollmentNumber} •{' '}
                            {student.studentUser.email}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {(['PRESENT', 'ABSENT', 'LEAVE'] as const).map(
                            (st) => (
                              <button
                                key={st}
                                type="button"
                                disabled={!canWriteAttendance}
                                onClick={() =>
                                  setMarksMap((prev) => ({
                                    ...prev,
                                    [student.studentUser.id]: {
                                      ...current,
                                      status: st,
                                    },
                                  }))
                                }
                                className={cn(
                                  'rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors',
                                  current.status === st
                                    ? st === 'PRESENT'
                                      ? 'border-[var(--g800)] bg-[var(--g800)] text-white'
                                      : st === 'ABSENT'
                                        ? 'border-red-600 bg-red-600 text-white'
                                        : 'border-[var(--gold)] bg-[var(--gold)] text-[#0F3B2E]'
                                    : 'border-[var(--erp-border-subtle)] bg-white text-[var(--erp-ink)] dark:bg-[#14261f]',
                                )}
                              >
                                {st}
                              </button>
                            ),
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {canWriteAttendance ? (
                  <div className="flex justify-end">
                    <DimensionalButton
                      type="submit"
                      variant="purple"
                      loading={submittingSession}
                    >
                      <ClipboardCheck className="h-4 w-4" />
                      Save Attendance Session
                    </DimensionalButton>
                  </div>
                ) : null}
              </form>
            )}
          </SurfaceCard>
        </div>
      ) : activeTab === 'reports' ? (
        <div className="space-y-6">
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Monthly Attendance Chart */}
            <SurfaceCard elevation="pop" className="space-y-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--g700)]" />
                <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                  Monthly Attendance Summary
                </h3>
              </div>
              {report.monthlySummary.length === 0 ? (
                <EmptyState
                  title="No approved attendance data yet"
                  description="Mark and approve sessions to generate monthly attendance charts."
                />
              ) : (
                <div className="space-y-3">
                  {report.monthlySummary.map((m) => (
                    <div key={m.month} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>{m.month}</span>
                        <span>
                          {m.attendancePercentage}% ({m.present}P / {m.absent}A /{' '}
                          {m.leave}L)
                        </span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-[var(--erp-cream-surface)]">
                        <div
                          className="h-full rounded-full bg-[var(--g700)]"
                          style={{ width: `${m.attendancePercentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SurfaceCard>

            {/* Batch-wise Absenteeism */}
            <SurfaceCard elevation="pop" className="space-y-4">
              <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                Batch-Wise Absenteeism & Attendance %
              </h3>
              {report.batchAbsenteeism.length === 0 ? (
                <EmptyState
                  title="No batch metrics yet"
                  description="Batch-wise absenteeism rates appear here once sessions are approved."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)] uppercase">
                        <th className="px-2 py-2">Batch</th>
                        <th className="px-2 py-2 text-right">P / A / L</th>
                        <th className="px-2 py-2 text-right">Attendance %</th>
                        <th className="px-2 py-2 text-right">Absent %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                      {report.batchAbsenteeism.map((b) => (
                        <tr key={b.batchId}>
                          <td className="px-2 py-2 font-bold">
                            {b.batchCode} — {b.batchName}
                          </td>
                          <td className="px-2 py-2 text-right">
                            {b.present} / {b.absent} / {b.leave}
                          </td>
                          <td className="px-2 py-2 text-right font-bold text-[var(--g700)]">
                            {b.attendancePercentage}%
                          </td>
                          <td className="px-2 py-2 text-right font-bold text-[var(--erp-danger)]">
                            {b.absenteeismRate}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SurfaceCard>
          </div>

          {/* Student-wise Attendance Summary */}
          <SurfaceCard elevation="pop" className="space-y-4">
            <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
              Student-Wise Attendance Percentage
            </h3>
            {report.studentSummary.length === 0 ? (
              <EmptyState
                title="No student attendance records yet"
                description="Student percentages are calculated across all approved batch sessions."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)] uppercase">
                      <th className="px-3 py-2">Student</th>
                      <th className="px-3 py-2 text-right">Present</th>
                      <th className="px-3 py-2 text-right">Absent</th>
                      <th className="px-3 py-2 text-right">Leave</th>
                      <th className="px-3 py-2 text-right">Attendance %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                    {report.studentSummary.map((s) => (
                      <tr key={s.studentUserId}>
                        <td className="px-3 py-2 font-bold">{s.studentName}</td>
                        <td className="px-3 py-2 text-right">{s.present}</td>
                        <td className="px-3 py-2 text-right">{s.absent}</td>
                        <td className="px-3 py-2 text-right">{s.leave}</td>
                        <td className="px-3 py-2 text-right">
                          <Badge
                            variant={
                              s.attendancePercentage >= 75
                                ? 'success'
                                : 'coral'
                            }
                          >
                            {s.attendancePercentage}%
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SurfaceCard>
        </div>
      ) : activeTab === 'faculty' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Syllabus Progress */}
          <SurfaceCard elevation="pop" className="space-y-4">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="h-4 w-4 text-[var(--g700)]" />
              <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                Syllabus Progress ({selectedBatch?.code})
              </h3>
            </div>
            {syllabusModules.length === 0 ? (
              <EmptyState
                title="No syllabus modules defined"
                description="Add syllabus modules in Course Management to track batch progress."
              />
            ) : (
              <div className="space-y-2.5">
                {syllabusModules.map((mod, idx) => {
                  const prog = syllabusProgress.find(
                    (p) => p.moduleIndex === idx,
                  );
                  const done = prog?.isCompleted ?? false;
                  return (
                    <div
                      key={`${mod.title}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/65 p-3"
                    >
                      <div>
                        <p className="text-xs font-extrabold text-[var(--erp-ink)]">
                          {idx + 1}. {mod.title}
                        </p>
                        <p className="text-[11px] text-[var(--erp-ink-muted)]">
                          {mod.hours} hrs • {mod.topics.join(', ')}
                        </p>
                      </div>
                      {canWriteLms ? (
                        <DimensionalButton
                          variant={done ? 'purple' : 'cream'}
                          size="sm"
                          onClick={() =>
                            void handleToggleSyllabusModule(
                              idx,
                              mod.title,
                              mod.hours,
                              !done,
                            )
                          }
                        >
                          {done ? 'Completed ✓' : 'Mark Done'}
                        </DimensionalButton>
                      ) : (
                        <Badge variant={done ? 'success' : 'cream'}>
                          {done ? 'Completed' : 'In Progress'}
                        </Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </SurfaceCard>

          {/* LMS Material Upload & Download */}
          <SurfaceCard elevation="pop" className="space-y-4">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[var(--gold)]" />
              <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                LMS Study Materials ({materials.length})
              </h3>
            </div>

            {canWriteLms ? (
              <form
                onSubmit={handleUploadMaterial}
                className="space-y-3 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/70 p-3"
              >
                <FormField label="Material Title" id="lms-title" required>
                  <TextInput
                    id="lms-title"
                    value={matTitle}
                    onChange={(e) => setMatTitle(e.target.value)}
                    placeholder="e.g. Week 3 Lab Exercises (PDF)"
                    required
                  />
                </FormField>
                <FormField label="File (PDF/Image <= 5MB)" id="lms-file" required>
                  <input
                    id="lms-file"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setMatFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs"
                    required
                  />
                </FormField>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  size="sm"
                  loading={uploadingMat}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Material
                </DimensionalButton>
              </form>
            ) : null}

            <div className="space-y-2">
              {materials.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--erp-border-subtle)] p-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold">{m.title}</p>
                    <p className="text-[11px] text-[var(--erp-ink-muted)]">
                      {m.originalName} • By {m.uploadedBy.fullName}
                    </p>
                  </div>
                  <DimensionalButton
                    variant="cream"
                    size="sm"
                    onClick={() =>
                      void apiDownload(
                        `/lms/materials/${m.id}/download`,
                        m.originalName,
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </DimensionalButton>
                </div>
              ))}
            </div>
          </SurfaceCard>

          {/* Assignments */}
          <SurfaceCard elevation="pop" className="space-y-4">
            <div className="flex items-center gap-2">
              <FilePlus2 className="h-4 w-4 text-[var(--g700)]" />
              <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                Batch Assignments ({assignments.length})
              </h3>
            </div>

            {canWriteLms ? (
              <form
                onSubmit={handleCreateAssignment}
                className="space-y-3 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/70 p-3"
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  <FormField label="Assignment Title" id="as-title" required>
                    <TextInput
                      id="as-title"
                      value={assignTitle}
                      onChange={(e) => setAssignTitle(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField label="Due Date" id="as-due" required>
                    <TextInput
                      id="as-due"
                      type="date"
                      value={assignDueDate}
                      onChange={(e) => setAssignDueDate(e.target.value)}
                      required
                    />
                  </FormField>
                </div>
                <FormField label="Instructions" id="as-desc" required>
                  <TextareaInput
                    id="as-desc"
                    rows={2}
                    value={assignDesc}
                    onChange={(e) => setAssignDesc(e.target.value)}
                    required
                  />
                </FormField>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  size="sm"
                  loading={creatingAssign}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Publish Assignment
                </DimensionalButton>
              </form>
            ) : null}

            <div className="space-y-2">
              {assignments.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-[var(--erp-border-subtle)] p-3 text-xs"
                >
                  <div className="flex justify-between font-bold">
                    <span>{a.title}</span>
                    <span>Due {formatDate(a.dueDate)}</span>
                  </div>
                  <p className="mt-1 text-[var(--erp-ink-muted)]">
                    {a.description}
                  </p>
                </div>
              ))}
            </div>
          </SurfaceCard>

          {/* Tests & Marks Entry */}
          <SurfaceCard elevation="pop" className="space-y-4">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[var(--gold)]" />
              <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                Tests & Marks Entry ({tests.length})
              </h3>
            </div>

            {canWriteTests ? (
              <form
                onSubmit={handleCreateTest}
                className="space-y-3 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/70 p-3"
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  <FormField label="Test Title" id="tst-title" required>
                    <TextInput
                      id="tst-title"
                      value={testTitle}
                      onChange={(e) => setTestTitle(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField label="Test Date" id="tst-date" required>
                    <TextInput
                      id="tst-date"
                      type="date"
                      value={testDate}
                      onChange={(e) => setTestDate(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField label="Max Marks" id="tst-max" required>
                    <TextInput
                      id="tst-max"
                      type="number"
                      min="1"
                      value={testMaxMarks}
                      onChange={(e) => setTestMaxMarks(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField label="Passing Marks" id="tst-pass" required>
                    <TextInput
                      id="tst-pass"
                      type="number"
                      min="0"
                      value={testPassingMarks}
                      onChange={(e) => setTestPassingMarks(e.target.value)}
                      required
                    />
                  </FormField>
                </div>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  size="sm"
                  loading={creatingTest}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  Create Test
                </DimensionalButton>
              </form>
            ) : null}

            <div className="space-y-2">
              {tests.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--erp-border-subtle)] p-3 text-xs"
                >
                  <div>
                    <p className="font-bold">{t.title}</p>
                    <p className="text-[11px] text-[var(--erp-ink-muted)]">
                      {formatDate(t.testDate)} • Max {t.maxMarks} (Pass{' '}
                      {t.passingMarks}) • {t.scores.length} graded
                    </p>
                  </div>
                  {canWriteTests ? (
                    <DimensionalButton
                      variant="cream"
                      size="sm"
                      onClick={() => {
                        setGradingTest(t);
                        const init: Record<string, string> = {};
                        for (const s of t.scores) {
                          init[s.studentUserId] = String(s.marksObtained);
                        }
                        setTestScoreInputs(init);
                      }}
                    >
                      Enter Marks
                    </DimensionalButton>
                  ) : null}
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Backdated Attendance Sessions Queue */}
          <SurfaceCard elevation="pop" className="space-y-4">
            <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
              Backdated Sessions & Session History
            </h3>
            {sessions.length === 0 ? (
              <EmptyState
                title="No attendance sessions yet"
                description="Marked batch sessions appear here for audit and backdated approval."
              />
            ) : (
              <div className="space-y-3">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/65 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-extrabold text-[var(--erp-ink)]">
                          {s.batch.code} • {formatDate(s.sessionDate)}
                        </p>
                        <p className="text-[11px] text-[var(--erp-ink-muted)]">
                          Marked by {s.markedBy.fullName} • {s.records.length}{' '}
                          student(s)
                        </p>
                      </div>
                      <Badge
                        variant={
                          s.approvalStatus === 'APPROVED'
                            ? 'success'
                            : s.approvalStatus === 'PENDING_APPROVAL'
                              ? 'warning'
                              : 'coral'
                        }
                      >
                        {s.approvalStatus}
                      </Badge>
                    </div>

                    {s.approvalStatus === 'PENDING_APPROVAL' && isApprover ? (
                      <div className="mt-2.5 flex gap-2">
                        <DimensionalButton
                          variant="purple"
                          size="sm"
                          onClick={() =>
                            void handleSessionDecision(s.id, 'APPROVED')
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve Backdated
                        </DimensionalButton>
                        <DimensionalButton
                          variant="coral"
                          size="sm"
                          onClick={() =>
                            void handleSessionDecision(s.id, 'REJECTED')
                          }
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </DimensionalButton>
                      </div>
                    ) : null}

                    {canWriteAttendance && s.approvalStatus === 'APPROVED' ? (
                      <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[var(--erp-border-subtle)] pt-2">
                        {s.records.map((rec) => (
                          <button
                            key={rec.id}
                            type="button"
                            onClick={() => {
                              setCorrTargetRecord({
                                recordId: rec.id,
                                studentName: rec.studentUser.fullName,
                                fromStatus: rec.status,
                                sessionDate: s.sessionDate,
                              });
                              setCorrToStatus(
                                rec.status === 'PRESENT' ? 'ABSENT' : 'PRESENT',
                              );
                              setCorrReason('');
                            }}
                            className="rounded-lg border border-[var(--erp-border-subtle)] bg-white px-2 py-1 text-[11px] font-semibold hover:border-[var(--g500)] dark:bg-[#14261f]"
                          >
                            Correct {rec.studentUser.fullName} ({rec.status})
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          {/* Correction Requests Queue */}
          <SurfaceCard elevation="pop" className="space-y-4">
            <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
              Attendance Correction Requests ({corrections.length})
            </h3>
            {corrections.length === 0 ? (
              <EmptyState
                title="No correction requests"
                description="Use Correct buttons on an approved session to request a status change with reason."
              />
            ) : (
              <div className="space-y-3">
                {corrections.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/65 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-extrabold text-[var(--erp-ink)]">
                          {c.studentUser.fullName}: {c.fromStatus} →{' '}
                          {c.toStatus}
                        </p>
                        <p className="text-[11px] text-[var(--erp-ink-muted)]">
                          {c.batch.code} • {formatDate(c.session.sessionDate)} •
                          By {c.requestedBy.fullName}
                        </p>
                      </div>
                      <Badge
                        variant={
                          c.status === 'APPROVED'
                            ? 'success'
                            : c.status === 'REJECTED'
                              ? 'coral'
                              : 'warning'
                        }
                      >
                        {c.status}
                      </Badge>
                    </div>
                    <p className="mt-1.5">Reason: {c.reason}</p>
                    {c.status === 'PENDING' && isApprover ? (
                      <div className="mt-2.5 flex gap-2">
                        <DimensionalButton
                          variant="purple"
                          size="sm"
                          onClick={() =>
                            void handleCorrectionDecision(c.id, 'APPROVED')
                          }
                        >
                          Approve
                        </DimensionalButton>
                        <DimensionalButton
                          variant="coral"
                          size="sm"
                          onClick={() =>
                            void handleCorrectionDecision(c.id, 'REJECTED')
                          }
                        >
                          Reject
                        </DimensionalButton>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      {/* Marks Entry Modal */}
      {gradingTest ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard
            elevation="pop"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto"
          >
            <div className="mb-3 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2.5">
              <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                Enter Marks — {gradingTest.title} (Max {gradingTest.maxMarks})
              </h3>
              <button
                type="button"
                onClick={() => setGradingTest(null)}
                className="rounded-xl p-1 text-[var(--erp-ink-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMarks} className="space-y-3">
              {roster.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--erp-border-subtle)] p-2.5"
                >
                  <span className="text-xs font-bold">
                    {r.studentUser.fullName}
                  </span>
                  <TextInput
                    type="number"
                    min="0"
                    max={gradingTest.maxMarks}
                    step="0.01"
                    className="w-28"
                    value={testScoreInputs[r.studentUser.id] ?? ''}
                    onChange={(e) =>
                      setTestScoreInputs((prev) => ({
                        ...prev,
                        [r.studentUser.id]: e.target.value,
                      }))
                    }
                    placeholder="Marks"
                  />
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-2">
                <DimensionalButton
                  type="button"
                  variant="cream"
                  onClick={() => setGradingTest(null)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  loading={savingMarks}
                >
                  Save Marks
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Attendance Correction Request Modal */}
      {corrTargetRecord ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-md">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2.5">
              <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                Request Attendance Correction
              </h3>
              <button
                type="button"
                onClick={() => setCorrTargetRecord(null)}
                className="rounded-xl p-1 text-[var(--erp-ink-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleRequestCorrection} className="space-y-4">
              <p className="text-xs text-[var(--erp-ink-muted)]">
                {corrTargetRecord.studentName} on{' '}
                {formatDate(corrTargetRecord.sessionDate)} (Current:{' '}
                <strong>{corrTargetRecord.fromStatus}</strong>)
              </p>
              <FormField label="Requested Status" id="corr-to" required>
                <SelectInput
                  id="corr-to"
                  value={corrToStatus}
                  onChange={(e) =>
                    setCorrToStatus(e.target.value as AttendanceStatus)
                  }
                >
                  <option value="PRESENT">PRESENT</option>
                  <option value="ABSENT">ABSENT</option>
                  <option value="LEAVE">LEAVE</option>
                </SelectInput>
              </FormField>
              <FormField label="Reason" id="corr-reason" required>
                <TextareaInput
                  id="corr-reason"
                  rows={2}
                  minLength={5}
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  required
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <DimensionalButton
                  type="button"
                  variant="cream"
                  onClick={() => setCorrTargetRecord(null)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  loading={submittingCorr}
                >
                  <Send className="h-3.5 w-3.5" />
                  Submit Request
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}
    </div>
  );
}
