export type InquiryStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'INTERESTED'
  | 'CONVERTED'
  | 'LOST';

export type InquirySource =
  | 'WALK_IN'
  | 'PHONE_CALL'
  | 'WEBSITE'
  | 'WHATSAPP'
  | 'REFERRAL'
  | 'SOCIAL_MEDIA'
  | 'OTHER';

export type InquiryEducationStatus =
  | '10th/12th'
  | 'College Student'
  | 'Graduate / Job Seeker'
  | 'Working';

export type InquiryBatchTiming =
  | 'Morning'
  | 'Afternoon'
  | 'Evening'
  | 'Weekend';

export type InquiryLeadStatus =
  | 'Hot - Ready to Join'
  | 'Warm - Demo Requested'
  | 'Cold - Fee/Time Issue'
  | 'Just Enquiring';

export type AdmissionStatus = 'PENDING_DOCUMENTS' | 'CONFIRMED' | 'CANCELLED';
export type InstallmentStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'WAIVED';
export type AdmissionDocumentType =
  | 'ID_PROOF'
  | 'PHOTO'
  | 'EDUCATION_CERTIFICATE'
  | 'ADDRESS_PROOF'
  | 'OTHER';

export interface CounselorOption {
  id: string;
  fullName: string;
  email: string;
  branchId: string | null;
  role: { code: string; name: string };
  branch: { id: string; code: string; name: string } | null;
}

export interface InquiryItem {
  id: string;
  tenantId: string;
  branchId: string;
  interestedCourseId: string | null;
  assignedCounselorId: string | null;
  createdByUserId: string;
  inquiryNumber: string;
  studentName: string;
  phone: string;
  normalizedPhone: string;
  alternatePhone: string | null;
  email: string | null;
  areaLocality: string | null;
  educationStatus: InquiryEducationStatus | null;
  preferredBatchTiming: InquiryBatchTiming | null;
  demoScheduled: boolean;
  demoScheduledDate: string | null;
  source: InquirySource;
  status: InquiryStatus;
  inquiryDate: string;
  nextFollowUpAt: string | null;
  notes: string | null;
  outcome: string | null;
  lostReason: string | null;
  convertedAt: string | null;
  createdAt: string;
  updatedAt: string;
  branch: { id: string; code: string; name: string };
  interestedCourse: {
    id: string;
    code: string;
    name: string;
    defaultFee: number;
  } | null;
  assignedCounselor: { id: string; fullName: string; email: string } | null;
  admission: { id: string; admissionNumber: string; status: AdmissionStatus } | null;
  _count: { followUps: number };
}

export interface InquiryFollowUpRow {
  id: string;
  actionType: string;
  fromStatus: InquiryStatus | null;
  toStatus: InquiryStatus | null;
  followUpAt: string | null;
  nextFollowUpAt: string | null;
  notes: string;
  outcome: string | null;
  isCompleted: boolean;
  createdAt: string;
  actorUser: { id: string; fullName: string };
}

export interface InquiryDetail extends InquiryItem {
  followUps: InquiryFollowUpRow[];
}

export interface CounselorPerformanceRow {
  counselorId: string;
  counselorName: string;
  totalAssigned: number;
  contactedCount: number;
  interestedCount: number;
  convertedCount: number;
  lostCount: number;
  conversionRate: number;
}

export interface CrmDashboardData {
  totalInquiries: number;
  newCount: number;
  contactedCount: number;
  interestedCount: number;
  convertedCount: number;
  lostCount: number;
  todayFollowUpsCount: number;
  overdueFollowUpsCount: number;
  followUpsDueCount: number;
  conversionRate: number;
  counselorPerformance: CounselorPerformanceRow[];
}

export interface AdmissionInstallmentItem {
  id: string;
  installmentNumber: number;
  title: string;
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: InstallmentStatus;
  paidAt: string | null;
}

export interface AdmissionDocumentItem {
  id: string;
  documentType: AdmissionDocumentType;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface AdmissionItem {
  id: string;
  tenantId: string;
  branchId: string;
  inquiryId: string | null;
  studentUserId: string;
  courseId: string;
  batchId: string;
  batchEnrollmentId: string | null;
  counselorUserId: string | null;
  admissionNumber: string;
  admissionDate: string;
  status: AdmissionStatus;
  studentName: string;
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  address: string | null;
  qualification: string | null;
  notes: string | null;
  tuitionFee: number;
  registrationFee: number;
  discountAmount: number;
  netFeeTotal: number;
  upfrontPaid: number;
  installmentCount: number;
  totalPaid: number;
  balanceDue: number;
  createdAt: string;
  updatedAt: string;
  branch: { id: string; code: string; name: string };
  course: {
    id: string;
    code: string;
    name: string;
    durationLabel: string;
  };
  batch: { id: string; code: string; name: string; timingLabel: string };
  counselorUser: { id: string; fullName: string; email: string } | null;
  inquiry: { id: string; inquiryNumber: string; source: InquirySource } | null;
  installments: AdmissionInstallmentItem[];
  documents: AdmissionDocumentItem[];
}
