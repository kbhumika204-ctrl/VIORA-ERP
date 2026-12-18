export type PaymentMethod = 'CASH' | 'CHEQUE' | 'BANK_TRANSFER';
export type PaymentApprovalStatus = 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED';
export type ApprovalDecisionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type LedgerEntryType =
  | 'FEE_ASSESSED'
  | 'DISCOUNT_APPLIED'
  | 'PAYMENT_CREDIT'
  | 'PAYMENT_REVERSAL'
  | 'FEE_WAIVED';
export type LedgerDirection = 'DEBIT' | 'CREDIT';

export interface FinanceDashboardData {
  totalCollectionPaise: number;
  totalCollectionRupees: number;
  todayCollectionPaise: number;
  todayCollectionRupees: number;
  monthlyCollectionPaise: number;
  monthlyCollectionRupees: number;
  pendingFeesPaise: number;
  pendingFeesRupees: number;
  overdueInstallmentsCount: number;
  overdueFeesPaise: number;
  overdueFeesRupees: number;
  pendingApprovalsCount: number;
  pendingReversalsCount: number;
  pendingDiscountsCount: number;
  branchCollection: Array<{
    branchId: string;
    branchCode: string;
    branchName: string;
    totalPaise: number;
    totalRupees: number;
  }>;
  courseCollection: Array<{
    courseId: string;
    courseCode: string;
    courseName: string;
    totalPaise: number;
    totalRupees: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    totalPaise: number;
    totalRupees: number;
  }>;
  onlinePayments: {
    enabled: boolean;
    status: string;
    supportedGateways: string[];
    message: string;
  };
}

export interface PendingInstallmentRow {
  id: string;
  admissionId: string;
  installmentNumber: number;
  title: string;
  dueDate: string;
  amountPaise: number;
  amountRupees: number;
  paidAmountPaise: number;
  paidAmountRupees: number;
  remainingPaise: number;
  remainingRupees: number;
  status: string;
  isOverdue: boolean;
  branch: { id: string; code: string; name: string };
  admission: {
    id: string;
    admissionNumber: string;
    studentName: string;
    phone: string;
    course: { id: string; code: string; name: string };
    batch: { id: string; code: string; name: string };
  };
}

export interface FeePaymentRow {
  id: string;
  admissionId: string;
  installmentId: string;
  amountPaise: number;
  amountRupees: number;
  paymentMethod: PaymentMethod;
  transactionReference: string | null;
  paymentDate: string;
  approvalStatus: PaymentApprovalStatus;
  rejectionReason: string | null;
  notes: string | null;
  approvedAt: string | null;
  createdAt: string;
  branch: { id: string; code: string; name: string };
  admission: {
    id: string;
    admissionNumber: string;
    studentName: string;
    phone: string;
    course: { id: string; code: string; name: string };
  };
  installment: { id: string; installmentNumber: number; title: string };
  recordedBy: { id: string; fullName: string };
  approvedBy: { id: string; fullName: string } | null;
  receipt: {
    id: string;
    receiptNumber: string;
    financialYear: string;
    isReversed: boolean;
  } | null;
}

export interface FeeReceiptRow {
  id: string;
  receiptNumber: string;
  financialYear: string;
  sequenceNumber: number;
  amountPaise: number;
  amountRupees: number;
  paymentMethod: PaymentMethod;
  transactionReference: string | null;
  issuedAt: string;
  isReversed: boolean;
  branch: { id: string; code: string; name: string };
  issuedBy: { id: string; fullName: string };
  admission: {
    id: string;
    admissionNumber: string;
    studentName: string;
    phone: string;
    course: { id: string; code: string; name: string };
    batch: { id: string; code: string; name: string };
  };
  payment: {
    id: string;
    installment: { id: string; title: string };
  };
}

export interface FeeReceiptTemplateConfigRecord {
  id: string;
  branchId: string;
  name: string;
  templateFileName: string | null;
  templateMimeType: string | null;
  signatureFileName: string | null;
  signatureMimeType: string | null;
  signatoryName: string | null;
  signatoryTitle: string | null;
  termsAndConditions: string | null;
  isActive: boolean;
  updatedAt: string;
  branch: { id: string; code: string; name: string };
  uploadedBy: { id: string; fullName: string };
}

export interface FeeReceiptPreviewData {
  id: string;
  receiptNumber: string;
  financialYear: string;
  issuedAt: string;
  isReversed: boolean;
  tenantName: string;
  branch: { code: string; name: string; address: string | null };
  issuedByName: string;
  studentName: string;
  studentPhone: string;
  admissionNumber: string;
  courseName: string;
  courseCode: string;
  batchName: string;
  batchCode: string;
  installmentTitle: string;
  paymentMethod: PaymentMethod;
  transactionReference: string | null;
  amountRupees: number;
  netFeeRupees: number;
  totalPaidRupees: number;
  balanceDueRupees: number;
  paymentHistory: Array<{
    id: string;
    receiptNumber: string;
    issuedAt: string;
    paymentMethod: PaymentMethod;
    amountRupees: number;
    isReversed: boolean;
    isCurrent: boolean;
  }>;
  pendingInstallments: Array<{
    id: string;
    installmentNumber: number;
    title: string;
    dueDate: string;
    remainingRupees: number;
  }>;
  termsAndConditions: string;
  signatoryName: string;
  signatoryTitle: string;
  templateConfigId: string | null;
  hasTemplateImage: boolean;
  hasSignatureImage: boolean;
}

export interface FeeLedgerRow {
  id: string;
  admissionId: string;
  entryType: LedgerEntryType;
  direction: LedgerDirection;
  amountPaise: number;
  amountRupees: number;
  runningBalancePaise: number;
  runningBalanceRupees: number;
  description: string;
  referenceCode: string | null;
  createdAt: string;
  branch: { id: string; code: string; name: string };
  admission: {
    id: string;
    admissionNumber: string;
    studentName: string;
  };
  createdBy: { id: string; fullName: string } | null;
}

export interface PaymentReversalRow {
  id: string;
  amountPaise: number;
  amountRupees: number;
  reason: string;
  status: ApprovalDecisionStatus;
  rejectionReason: string | null;
  approvedAt: string | null;
  createdAt: string;
  branch: { id: string; code: string; name: string };
  admission: {
    id: string;
    admissionNumber: string;
    studentName: string;
  };
  payment: {
    id: string;
    paymentMethod: PaymentMethod;
    transactionReference: string | null;
    receipt: { receiptNumber: string } | null;
  };
  requestedBy: { id: string; fullName: string };
  approvedBy: { id: string; fullName: string } | null;
}

export interface DiscountRequestRow {
  id: string;
  amountPaise: number;
  amountRupees: number;
  reason: string;
  status: ApprovalDecisionStatus;
  rejectionReason: string | null;
  approvedAt: string | null;
  createdAt: string;
  branch: { id: string; code: string; name: string };
  admission: {
    id: string;
    admissionNumber: string;
    studentName: string;
    netFeeTotal: number;
  };
  requestedBy: { id: string; fullName: string };
  approvedBy: { id: string; fullName: string } | null;
}

export interface StudentMyFeesAdmission {
  id: string;
  admissionNumber: string;
  admissionDate: string;
  status: string;
  netFeeTotal: number;
  discountAmount: number;
  course: { id: string; code: string; name: string };
  batch: { id: string; code: string; name: string };
  branch: { id: string; code: string; name: string };
  installments: Array<{
    id: string;
    installmentNumber: number;
    title: string;
    dueDate: string;
    amountPaise: number;
    amountRupees: number;
    paidAmountPaise: number;
    paidAmountRupees: number;
    status: string;
    paidAt: string | null;
  }>;
  receipts: Array<{
    id: string;
    receiptNumber: string;
    financialYear: string;
    amountPaise: number;
    amountRupees: number;
    paymentMethod: PaymentMethod;
    transactionReference: string | null;
    issuedAt: string;
    isReversed: boolean;
  }>;
}
