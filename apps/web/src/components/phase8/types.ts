export interface ReportFilterOption {
  id: string;
  label: string;
  code?: string;
}

export interface ReportFiltersMeta {
  dateFrom: string | null;
  dateTo: string | null;
  academicYear: string | null;
  branchId: string | null;
  compareBranchIds: string[];
  courseId: string | null;
  batchId: string | null;
  counselorId: string | null;
  facultyId: string | null;
  branches: ReportFilterOption[];
  courses: ReportFilterOption[];
  batches: ReportFilterOption[];
  counselors: ReportFilterOption[];
  faculty: ReportFilterOption[];
  academicYears: string[];
}

export interface ExecutiveOverviewKpis {
  totalBranches: number;
  totalEnquiries: number;
  totalAdmissions: number;
  totalStudents: number;
  totalRevenueRupees: number;
  pendingFeesRupees: number;
  overallConversionRatePct: number;
  averageAttendancePct: number;
}

export interface BranchComparisonRow {
  branchId: string;
  branchCode: string;
  branchName: string;
  enquiriesCount: number;
  admissionsCount: number;
  conversionRatePct: number;
  revenuePaise: number;
  revenueRupees: number;
  pendingFeesPaise: number;
  pendingFeesRupees: number;
  activeStudentsCount: number;
  recentAdmissions30d: number;
  previousAdmissions30d: number;
  growthPct: number;
  attendanceRatePct: number;
  needsAttention: boolean;
  attentionReason: string | null;
}

export interface BranchHighlights {
  bestPerformingBranch: BranchComparisonRow | null;
  lowestPerformingBranch: BranchComparisonRow | null;
  growingBranches: BranchComparisonRow[];
  attentionBranches: BranchComparisonRow[];
}

export interface DailyCollectionPoint {
  date: string;
  label: string;
  totalPaise: number;
  totalRupees: number;
  paymentCount: number;
}

export interface MonthlyCollectionPoint {
  monthKey: string;
  label: string;
  totalPaise: number;
  totalRupees: number;
  paymentCount: number;
}

export interface BranchCollectionRow {
  branchId: string;
  branchCode: string;
  branchName: string;
  totalPaise: number;
  totalRupees: number;
  paymentCount: number;
  pendingPaise: number;
  pendingRupees: number;
}

export interface CourseCollectionRow {
  courseId: string;
  courseCode: string;
  courseName: string;
  totalPaise: number;
  totalRupees: number;
  admissionCount: number;
  pendingPaise: number;
  pendingRupees: number;
}

export interface PendingDueRow {
  admissionId: string;
  admissionNumber: string;
  studentName: string;
  phone: string;
  branchCode: string;
  courseName: string;
  batchCode: string;
  netFeePaise: number;
  paidPaise: number;
  pendingPaise: number;
  pendingRupees: number;
  overdueInstallments: number;
  nextDueDate: string | null;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface FinanceAnalyticsSection {
  totalCollectionPaise: number;
  totalCollectionRupees: number;
  todayCollectionPaise: number;
  todayCollectionRupees: number;
  monthlyCollectionPaise: number;
  monthlyCollectionRupees: number;
  pendingFeesPaise: number;
  pendingFeesRupees: number;
  overdueFeesPaise: number;
  overdueFeesRupees: number;
  overdueInstallmentsCount: number;
  dailyCollection: DailyCollectionPoint[];
  monthlyCollection: MonthlyCollectionPoint[];
  branchWiseCollection: BranchCollectionRow[];
  courseWiseCollection: CourseCollectionRow[];
  pendingDues: PaginatedResult<PendingDueRow>;
}

export interface InquiryFunnelStage {
  stage: string;
  label: string;
  count: number;
  percentage: number;
  dropOffCount: number;
}

export interface EnquiryVsAdmissionPoint {
  periodKey: string;
  label: string;
  enquiries: number;
  admissions: number;
  conversionPct: number;
}

export interface AdmissionSourceRow {
  source: string;
  label: string;
  enquiriesCount: number;
  convertedCount: number;
  conversionRatePct: number;
}

export interface CounselorAdmissionRow {
  counselorId: string;
  counselorName: string;
  totalInquiries: number;
  enquiriesHandled: number;
  followUpsCompleted: number;
  pendingFollowUps: number;
  convertedInquiries: number;
  admissionsCount: number;
  conversionRatePct: number;
  feesCollectedRupees: number;
  outstandingFeesRupees: number;
}

export interface StudentDistributionRow {
  courseId: string;
  courseCode: string;
  courseName: string;
  activeStudents: number;
  completedStudents: number;
  droppedStudents: number;
  totalStudents: number;
  sharePct: number;
}

export interface AdmissionsAnalyticsSection {
  totalInquiries: number;
  openInquiries: number;
  convertedInquiries: number;
  lostInquiries: number;
  conversionRatioPct: number;
  totalAdmissions: number;
  confirmedAdmissions: number;
  pendingDocsAdmissions: number;
  cancelledAdmissions: number;
  funnel: InquiryFunnelStage[];
  monthlyTrends: EnquiryVsAdmissionPoint[];
  yearlyTrends: EnquiryVsAdmissionPoint[];
  sourceAnalysis: AdmissionSourceRow[];
  counselorWise: CounselorAdmissionRow[];
  studentDistribution: StudentDistributionRow[];
}

export interface BatchAttendanceRow {
  batchId: string;
  batchCode: string;
  batchName: string;
  courseName: string;
  branchCode: string;
  facultyName: string;
  sessionsCount: number;
  presentCount: number;
  absentCount: number;
  leaveCount: number;
  attendanceRatePct: number;
}

export interface StudentAbsenteeismRow {
  studentUserId: string;
  studentName: string;
  email: string;
  batchCode: string;
  batchName: string;
  branchCode: string;
  presentCount: number;
  absentCount: number;
  leaveCount: number;
  totalSessions: number;
  absenteeismRatePct: number;
}

export interface AttendanceAnalyticsSection {
  totalSessions: number;
  totalMarkedRecords: number;
  presentCount: number;
  absentCount: number;
  leaveCount: number;
  overallAttendancePct: number;
  batchWise: BatchAttendanceRow[];
  studentAbsenteeism: PaginatedResult<StudentAbsenteeismRow>;
}

export interface FacultyWorkloadRow {
  facultyId: string;
  facultyName: string;
  branchCode: string;
  specialization: string;
  assignedBatchesCount: number;
  activeStudentsCount: number;
  avgSyllabusCompletionPct: number;
  avgAttendancePct: number;
  totalPlannedHours: number;
  totalCompletedHours: number;
}

export interface FacultyAnalyticsSection {
  totalFaculty: number;
  totalAssignedBatches: number;
  avgSyllabusCompletionPct: number;
  facultyWorkload: FacultyWorkloadRow[];
}

export interface BatchProgressRow {
  batchId: string;
  batchCode: string;
  batchName: string;
  courseName: string;
  branchCode: string;
  activeStudents: number;
  syllabusModulesTotal: number;
  syllabusModulesCompleted: number;
  courseCompletionPct: number;
  attendanceRatePct: number;
}

export interface StudentProgressSection {
  totalActiveStudents: number;
  avgCourseCompletionPct: number;
  avgAttendancePct: number;
  lowAttendanceThresholdPct: number;
  batchProgress: BatchProgressRow[];
  lowAttendanceStudents: StudentAbsenteeismRow[];
  behindScheduleBatches: BatchProgressRow[];
}

export interface ReportsOverviewResponse {
  generatedAt: string;
  tenantName: string;
  viewerRole: string;
  scopeDescription: string;
  capabilities: {
    canViewFinance: boolean;
    canViewAdmissions: boolean;
    canViewAttendance: boolean;
    canFilterAllBranches: boolean;
  };
  filters: ReportFiltersMeta;
  executiveOverview: ExecutiveOverviewKpis | null;
  branchComparison: BranchComparisonRow[];
  branchHighlights: BranchHighlights | null;
  finance: FinanceAnalyticsSection | null;
  admissions: AdmissionsAnalyticsSection | null;
  attendance: AttendanceAnalyticsSection | null;
  facultyAnalytics: FacultyAnalyticsSection | null;
  studentProgress: StudentProgressSection | null;
}

export interface ReportExportJobStatus {
  jobId: string;
  format: 'xlsx' | 'pdf';
  status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  filename: string;
  mimeType: string;
  createdAt: string;
  completedAt: string | null;
  error: string | null;
}
