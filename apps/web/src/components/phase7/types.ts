export type LmsMaterialType = 'PDF_DOCUMENT' | 'NOTES' | 'VIDEO_LESSON';
export type BatchTestType = 'WRITTEN_PRACTICAL' | 'MCQ';

export interface StudentDashboardPayload {
  profile: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    fatherName: string | null;
    motherName: string | null;
    parentPhone: string | null;
    hasPhoto: boolean;
    branch: { id: string; code: string; name: string; city: string | null } | null;
    role: { code: string; name: string };
  };
  enrolledCourses: Array<{
    enrollmentId: string;
    enrollmentNumber: string;
    enrollmentStatus: string;
    enrolledAt: string;
    progressPercentage: number;
    completedModules: number;
    totalModules: number;
    batch: {
      id: string;
      code: string;
      name: string;
      timingLabel: string;
      daysOfWeek: string[];
      roomOrLab: string | null;
      startDate: string;
      endDate: string;
      status: string;
      course: {
        id: string;
        code: string;
        name: string;
        durationLabel: string;
        durationHours: number;
        syllabus: Array<{ title: string; hours: number; topics: string[] }>;
      };
      facultyProfile: {
        employeeCode: string;
        user: { fullName: string };
      } | null;
      syllabusProgress: Array<{
        moduleIndex: number;
        moduleTitle: string;
        plannedHours: number;
        completedHours: number;
        isCompleted: boolean;
        completedAt: string | null;
      }>;
    };
  }>;
  attendanceSummary: {
    presentCount: number;
    absentCount: number;
    leaveCount: number;
    totalRecords: number;
    attendancePercentage: number;
    recentSessions: Array<{
      id: string;
      status: string;
      session: { sessionDate: string; topicCovered: string | null };
      batch: { code: string; name: string };
    }>;
  };
  feeSummary: {
    totalFeeRupees: number;
    totalPaidRupees: number;
    balanceDueRupees: number;
    admissions: Array<{
      id: string;
      admissionNumber: string;
      status: string;
      netFeeTotal: number;
      discountAmount: number;
      course: { code: string; name: string };
      installments: Array<{
        id: string;
        installmentNumber: number;
        title: string;
        dueDate: string;
        amountRupees: number;
        paidAmountRupees: number;
        status: string;
      }>;
      receipts: Array<{
        id: string;
        receiptNumber: string;
        financialYear: string;
        amountRupees: number;
        paymentMethod: string;
        issuedAt: string;
        isReversed: boolean;
      }>;
    }>;
  };
  marksAndResults: {
    tests: Array<{
      id: string;
      marksObtained: number;
      remarks: string | null;
      gradedAt: string;
      passed: boolean;
      test: {
        id: string;
        title: string;
        testType: BatchTestType;
        testDate: string;
        maxMarks: number;
        passingMarks: number;
        batch: { code: string; name: string };
      };
    }>;
    assignments: Array<{
      id: string;
      marksObtained: number | null;
      facultyFeedback: string | null;
      gradedAt: string | null;
      assignment: { id: string; title: string; maxMarks: number };
    }>;
  };
  certificates: Array<{
    id: string;
    certificateNumber: string;
    title: string;
    grade: string | null;
    issuedAt: string;
    course: { code: string; name: string };
    batch: { code: string; name: string };
  }>;
}

export interface StudentLmsMaterial {
  id: string;
  batchId: string;
  materialType: LmsMaterialType;
  moduleIndex: number | null;
  title: string;
  description: string | null;
  videoUrl: string | null;
  durationMinutes: number | null;
  originalName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
  uploadedBy: { id: string; fullName: string };
}

export interface StudentAssignmentItem {
  id: string;
  batchId: string;
  title: string;
  description: string;
  dueDate: string;
  maxMarks: number;
  createdAt: string;
  createdBy: { id: string; fullName: string };
  submissions?: Array<{
    id: string;
    originalName: string;
    sizeBytes: number;
    submittedAt: string;
    isLate: boolean;
    marksObtained: number | null;
    facultyFeedback: string | null;
    gradedAt: string | null;
  }>;
}

export interface StudentTestItem {
  id: string;
  batchId: string;
  testType: BatchTestType;
  title: string;
  instructions: string | null;
  mcqQuestions: Array<{
    question: string;
    options: string[];
    marks: number;
  }> | null;
  testDate: string;
  maxMarks: number;
  passingMarks: number;
  scores: Array<{
    id: string;
    marksObtained: number;
    remarks: string | null;
    gradedAt: string;
  }>;
}
