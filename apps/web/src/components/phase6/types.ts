export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LEAVE';
export type AttendanceSessionStatus = 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED';
export type ApprovalDecisionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AttendanceBatchItem {
  id: string;
  branchId: string;
  courseId: string;
  code: string;
  name: string;
  timingLabel: string;
  daysOfWeek: string[];
  roomOrLab: string | null;
  startDate: string;
  endDate: string;
  capacity: number;
  status: string;
  branch: { id: string; code: string; name: string };
  course: {
    id: string;
    code: string;
    name: string;
    durationLabel: string;
    syllabus: Array<{ title: string; hours: number; topics: string[] }>;
  };
  facultyProfile: {
    id: string;
    employeeCode: string;
    user: { id: string; fullName: string };
  } | null;
  _count: { enrollments: number };
}

export interface BatchRosterStudent {
  id: string;
  enrollmentNumber: string;
  enrolledAt: string;
  studentUser: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  };
}

export interface AttendanceRecordItem {
  id: string;
  studentUserId: string;
  status: AttendanceStatus;
  remarks: string | null;
  studentUser: { id: string; fullName: string; email?: string };
}

export interface AttendanceSessionItem {
  id: string;
  branchId: string;
  batchId: string;
  sessionDate: string;
  topicCovered: string | null;
  notes: string | null;
  isBackdated: boolean;
  approvalStatus: AttendanceSessionStatus;
  rejectionReason: string | null;
  createdAt: string;
  batch: {
    id: string;
    code: string;
    name: string;
    course: { id: string; code: string; name: string };
  };
  markedBy: { id: string; fullName: string };
  approvedBy: { id: string; fullName: string } | null;
  records: AttendanceRecordItem[];
}

export interface AttendanceCorrectionItem {
  id: string;
  fromStatus: AttendanceStatus;
  toStatus: AttendanceStatus;
  reason: string;
  status: ApprovalDecisionStatus;
  rejectionReason: string | null;
  createdAt: string;
  batch: { id: string; code: string; name: string };
  session: { id: string; sessionDate: string };
  studentUser: { id: string; fullName: string };
  requestedBy: { id: string; fullName: string };
  approvedBy: { id: string; fullName: string } | null;
}

export interface AttendanceReportData {
  presentCount: number;
  absentCount: number;
  leaveCount: number;
  totalRecords: number;
  attendancePercentage: number;
  monthlySummary: Array<{
    month: string;
    present: number;
    absent: number;
    leave: number;
    total: number;
    attendancePercentage: number;
  }>;
  batchAbsenteeism: Array<{
    batchId: string;
    batchCode: string;
    batchName: string;
    present: number;
    absent: number;
    leave: number;
    total: number;
    attendancePercentage: number;
    absenteeismRate: number;
  }>;
  studentSummary: Array<{
    studentUserId: string;
    studentName: string;
    present: number;
    absent: number;
    leave: number;
    total: number;
    attendancePercentage: number;
  }>;
}

export interface SyllabusProgressRow {
  id: string;
  moduleIndex: number;
  moduleTitle: string;
  plannedHours: number;
  completedHours: number;
  isCompleted: boolean;
  completedAt: string | null;
}

export interface LmsMaterialRow {
  id: string;
  batchId: string;
  title: string;
  description: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  uploadedBy: { id: string; fullName: string };
}

export interface BatchAssignmentRow {
  id: string;
  batchId: string;
  title: string;
  description: string;
  dueDate: string;
  maxMarks: number;
  createdAt: string;
  createdBy: { id: string; fullName: string };
}

export interface BatchTestRow {
  id: string;
  batchId: string;
  title: string;
  testDate: string;
  maxMarks: number;
  passingMarks: number;
  createdAt: string;
  scores: Array<{
    id: string;
    studentUserId: string;
    marksObtained: number;
    remarks: string | null;
    studentUser: { id: string; fullName: string };
  }>;
}

export interface StudentAttendanceViewData {
  presentCount: number;
  absentCount: number;
  leaveCount: number;
  totalRecords: number;
  attendancePercentage: number;
  records: Array<{
    id: string;
    status: AttendanceStatus;
    remarks: string | null;
    session: { id: string; sessionDate: string; topicCovered: string | null };
    batch: {
      id: string;
      code: string;
      name: string;
      course: { code: string; name: string };
    };
  }>;
}
