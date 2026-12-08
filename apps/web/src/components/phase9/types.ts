export type NotificationType =
  | 'FOLLOW_UP_REMINDER'
  | 'FEE_DUE_REMINDER'
  | 'ASSIGNMENT_ALERT'
  | 'TEST_ALERT'
  | 'CERTIFICATE_ISSUED'
  | 'SYSTEM_ALERT';

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP';

export type NotificationDeliveryStatus =
  | 'QUEUED'
  | 'PROCESSING'
  | 'SENT'
  | 'FAILED'
  | 'SKIPPED_NO_CONSENT'
  | 'DISABLED_CHANNEL';

export interface NotificationRecord {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  actionNav: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsListResponse {
  items: NotificationRecord[];
  unreadCount: number;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface NotificationDeliveryRecord {
  id: string;
  channel: NotificationChannel;
  status: NotificationDeliveryStatus;
  recipientAddress: string | null;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  providerMessageId: string | null;
  sentAt: string | null;
  createdAt: string;
  notification: {
    id: string;
    type: NotificationType;
    title: string;
  };
  user: {
    id: string;
    fullName: string;
    email: string;
  };
}

export interface NotificationPreferenceRecord {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  emailConsentGranted: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  smsConsentGranted: boolean;
  whatsappConsentGranted: boolean;
  followUpReminders: boolean;
  feeDueReminders: boolean;
  assignmentAlerts: boolean;
  testAlerts: boolean;
  certificateAlerts: boolean;
  smsChannelLocked?: boolean;
  whatsappChannelLocked?: boolean;
  lockReason?: string;
}

export interface ReminderScanResult {
  scannedAt: string;
  followUpsDispatched: number;
  feeDuesDispatched: number;
  academicAlertsDispatched: number;
  deduplicatedSkipped: number;
}

export type CertificateTemplateKey =
  | 'CLASSIC_FOREST'
  | 'ROYAL_GOLD'
  | 'MODERN_EMERALD'
  | 'CUSTOM_UPLOAD';

export type CertificateStatus = 'PENDING_APPROVAL' | 'ISSUED' | 'REVOKED';

export interface CertificateTemplateConfigSummary {
  id: string;
  name: string;
  hasTemplateImage: boolean;
  hasSignatureImage: boolean;
  signatoryName: string | null;
  signatoryTitle: string | null;
}

export interface CertificateTemplateConfigRecord {
  id: string;
  branchId: string;
  courseId: string | null;
  name: string;
  hasTemplateImage: boolean;
  templateMimeType: string | null;
  templateFileName: string | null;
  hasSignatureImage: boolean;
  signatureMimeType: string | null;
  signatureFileName: string | null;
  signatoryName: string | null;
  signatoryTitle: string | null;
  isActive: boolean;
  updatedAt: string;
  branch: { id: string; code: string; name: string };
  course: { id: string; code: string; name: string } | null;
  uploadedBy: { id: string; fullName: string };
}

export interface CertificateRecord {
  id: string;
  certificateNumber: string;
  verificationToken: string;
  templateKey: CertificateTemplateKey;
  templateConfigId?: string | null;
  templateConfig?: CertificateTemplateConfigSummary | null;
  status: CertificateStatus;
  title: string;
  grade: string | null;
  remarks: string | null;
  issuedAt: string;
  approvedAt: string | null;
  revokedAt: string | null;
  revocationReason: string | null;
  branch: { id: string; code: string; name: string };
  course: { id: string; code: string; name: string; durationLabel: string };
  batch: { id: string; code: string; name: string };
  studentUser: { id: string; fullName: string; email: string };
  issuedBy: { id: string; fullName: string };
}

export interface PublicCertificateVerifyResponse {
  valid: boolean;
  status: CertificateStatus;
  certificateNumber: string;
  title: string;
  grade: string | null;
  courseName: string;
  courseDuration: string;
  instituteName: string;
  branchName: string;
  maskedStudentName: string;
  issuedAt: string;
  revokedAt: string | null;
  revocationReason: string | null;
}
