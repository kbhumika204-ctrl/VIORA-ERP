'use client';

import * as React from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileText,
  IndianRupee,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import type { BranchItem } from '@/components/phase3/BranchesManagementPage';
import type { CourseItem } from '@/components/phase3/CoursesManagementPage';
import { SummaryStatGrid } from '@/components/phase3/SummaryStatGrid';
import type { AdmissionItem } from '@/components/phase4/types';
import {
  Badge,
  DataTable,
  DataTableColumn,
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
  DiscountRequestRow,
  FeeLedgerRow,
  FeePaymentRow,
  FeeReceiptRow,
  FinanceDashboardData,
  PaymentMethod,
  PaymentReversalRow,
  PendingInstallmentRow,
  StudentMyFeesAdmission,
} from './types';

type FinanceTab =
  | 'overview'
  | 'pending'
  | 'payments'
  | 'receipts'
  | 'approvals';

const EMPTY_DASHBOARD: FinanceDashboardData = {
  totalCollectionPaise: 0,
  totalCollectionRupees: 0,
  todayCollectionPaise: 0,
  todayCollectionRupees: 0,
  monthlyCollectionPaise: 0,
  monthlyCollectionRupees: 0,
  pendingFeesPaise: 0,
  pendingFeesRupees: 0,
  overdueInstallmentsCount: 0,
  overdueFeesPaise: 0,
  overdueFeesRupees: 0,
  pendingApprovalsCount: 0,
  pendingReversalsCount: 0,
  pendingDiscountsCount: 0,
  branchCollection: [],
  courseCollection: [],
  monthlyTrend: [],
  onlinePayments: {
    enabled: false,
    status: 'PENDING_CLIENT_APPROVAL',
    supportedGateways: ['RAZORPAY', 'CASHFREE'],
    message:
      'Online payments remain disabled until client approves gateway, ownership, and bank-account settlement decisions.',
  },
};

function formatRupees(rupees: number): string {
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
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

function rupeesInputToPaise(val: string): number {
  const cleaned = val.trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

export function FeesManagementPage() {
  const { session, apiFetch, apiDownload } = useAuth();
  const { pushToast } = useToast();

  const roleCode = session?.user.roleCode ?? '';
  const isStudent = roleCode === 'STUDENT';
  const isSuperAdmin = roleCode === 'SUPER_ADMIN';
  const isApprover = roleCode === 'SUPER_ADMIN' || roleCode === 'BRANCH_ADMIN';
  const canWriteFees = hasPermission(session?.user.permissions, 'fees:write');
  const canReadAcademics = hasPermission(
    session?.user.permissions,
    'academics:read',
  );
  const canReadAdmissions = hasPermission(
    session?.user.permissions,
    'admissions:read',
  );

  const [activeTab, setActiveTab] = React.useState<FinanceTab>('overview');
  const [branchFilter, setBranchFilter] = React.useState('ALL');
  const [courseFilter, setCourseFilter] = React.useState('ALL');
  const [overdueOnly, setOverdueOnly] = React.useState(false);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Staff state
  const [branches, setBranches] = React.useState<BranchItem[]>([]);
  const [courses, setCourses] = React.useState<CourseItem[]>([]);
  const [admissions, setAdmissions] = React.useState<AdmissionItem[]>([]);
  const [dashboard, setDashboard] =
    React.useState<FinanceDashboardData>(EMPTY_DASHBOARD);
  const [pendingInstallments, setPendingInstallments] = React.useState<
    PendingInstallmentRow[]
  >([]);
  const [payments, setPayments] = React.useState<FeePaymentRow[]>([]);
  const [receipts, setReceipts] = React.useState<FeeReceiptRow[]>([]);
  const [ledger, setLedger] = React.useState<FeeLedgerRow[]>([]);
  const [reversals, setReversals] = React.useState<PaymentReversalRow[]>([]);
  const [discounts, setDiscounts] = React.useState<DiscountRequestRow[]>([]);

  // Student self-service state
  const [myFees, setMyFees] = React.useState<StudentMyFeesAdmission[]>([]);

  // Record Payment Modal state
  const [paymentModalOpen, setPaymentModalOpen] = React.useState(false);
  const [selectedPendingRow, setSelectedPendingRow] =
    React.useState<PendingInstallmentRow | null>(null);
  const [payMethod, setPayMethod] = React.useState<PaymentMethod>('CASH');
  const [payAmountRupees, setPayAmountRupees] = React.useState('');
  const [payReference, setPayReference] = React.useState('');
  const [payDate, setPayDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [payApproveImmediately, setPayApproveImmediately] =
    React.useState(true);
  const [payNotes, setPayNotes] = React.useState('');
  const [payIdempotencyKey, setPayIdempotencyKey] = React.useState('');
  const [recordingPayment, setRecordingPayment] = React.useState(false);

  // Receipt Preview Modal state
  const [previewReceipt, setPreviewReceipt] =
    React.useState<FeeReceiptRow | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = React.useState<string | null>(
    null,
  );

  // Reversal Request Modal state
  const [reversalTargetPayment, setReversalTargetPayment] =
    React.useState<FeePaymentRow | null>(null);
  const [reversalReason, setReversalReason] = React.useState('');
  const [submittingReversal, setSubmittingReversal] = React.useState(false);

  // Discount Request Modal state
  const [discountModalOpen, setDiscountModalOpen] = React.useState(false);
  const [discountAdmissionId, setDiscountAdmissionId] = React.useState('');
  const [discountAmountRupees, setDiscountAmountRupees] = React.useState('');
  const [discountReason, setDiscountReason] = React.useState('');
  const [submittingDiscount, setSubmittingDiscount] = React.useState(false);

  // Custom Installment Modal state
  const [customInstOpen, setCustomInstOpen] = React.useState(false);
  const [customInstAdmId, setCustomInstAdmId] = React.useState('');
  const [customInstTitle, setCustomInstTitle] = React.useState('');
  const [customInstDueDate, setCustomInstDueDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [customInstRupees, setCustomInstRupees] = React.useState('');
  const [submittingCustomInst, setSubmittingCustomInst] = React.useState(false);

  const loadFinanceData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (isStudent) {
        const myRows = await apiFetch<StudentMyFeesAdmission[]>(
          '/fees/my-fees',
        );
        setMyFees(myRows);
        return;
      }

      const bQuery =
        isSuperAdmin && branchFilter !== 'ALL'
          ? `branchId=${encodeURIComponent(branchFilter)}`
          : '';
      const pendingQs: string[] = [];
      if (bQuery) pendingQs.push(bQuery);
      if (courseFilter !== 'ALL') {
        pendingQs.push(`courseId=${encodeURIComponent(courseFilter)}`);
      }
      if (overdueOnly) pendingQs.push('overdueOnly=true');

      const [
        branchRows,
        courseRows,
        admissionRows,
        dashData,
        pendingRows,
        paymentRows,
        receiptRows,
        ledgerRows,
        reversalRows,
        discountRows,
      ] = await Promise.all([
        apiFetch<BranchItem[]>('/branches'),
        canReadAcademics
          ? apiFetch<CourseItem[]>('/academics/courses')
          : Promise.resolve([] as CourseItem[]),
        canReadAdmissions
          ? apiFetch<AdmissionItem[]>(
              `/admissions${bQuery ? `?${bQuery}` : ''}`,
            )
          : Promise.resolve([] as AdmissionItem[]),
        apiFetch<FinanceDashboardData>(
          `/fees/dashboard${bQuery ? `?${bQuery}` : ''}`,
        ),
        apiFetch<PendingInstallmentRow[]>(
          `/fees/pending${pendingQs.length ? `?${pendingQs.join('&')}` : ''}`,
        ),
        apiFetch<FeePaymentRow[]>(
          `/fees/payments${bQuery ? `?${bQuery}` : ''}`,
        ),
        apiFetch<FeeReceiptRow[]>(
          `/fees/receipts${bQuery ? `?${bQuery}` : ''}`,
        ),
        apiFetch<FeeLedgerRow[]>(
          `/fees/ledger${bQuery ? `?${bQuery}` : ''}`,
        ),
        apiFetch<PaymentReversalRow[]>(
          `/fees/reversals${bQuery ? `?${bQuery}` : ''}`,
        ),
        apiFetch<DiscountRequestRow[]>(
          `/fees/discounts${bQuery ? `?${bQuery}` : ''}`,
        ),
      ]);

      setBranches(branchRows);
      setCourses(courseRows);
      setAdmissions(admissionRows.filter((a) => a.status !== 'CANCELLED'));
      setDashboard(dashData);
      setPendingInstallments(pendingRows);
      setPayments(paymentRows);
      setReceipts(receiptRows);
      setLedger(ledgerRows);
      setReversals(reversalRows);
      setDiscounts(discountRows);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load finance data.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    apiFetch,
    isStudent,
    isSuperAdmin,
    branchFilter,
    courseFilter,
    overdueOnly,
    canReadAcademics,
    canReadAdmissions,
  ]);

  React.useEffect(() => {
    void loadFinanceData();
  }, [loadFinanceData]);

  const openPaymentModal = (row: PendingInstallmentRow) => {
    setSelectedPendingRow(row);
    setPayMethod('CASH');
    setPayAmountRupees(String(row.remainingRupees));
    setPayReference('');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayApproveImmediately(isApprover);
    setPayNotes('');
    setPayIdempotencyKey(`web-${row.id}-${Date.now()}`);
    setPaymentModalOpen(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPendingRow) return;
    const amountPaise = rupeesInputToPaise(payAmountRupees);
    if (amountPaise <= 0) {
      pushToast({
        variant: 'error',
        title: 'Invalid payment amount',
        description: 'Enter a valid amount greater than ₹0.',
      });
      return;
    }

    setRecordingPayment(true);
    try {
      const res = await apiFetch<{
        duplicate: boolean;
        payment: { approvalStatus: string };
        receipt: { receiptNumber: string } | null;
      }>('/fees/payments', {
        method: 'POST',
        body: JSON.stringify({
          admissionId: selectedPendingRow.admissionId,
          installmentId: selectedPendingRow.id,
          amountPaise,
          paymentMethod: payMethod,
          transactionReference: payReference.trim() || undefined,
          paymentDate: new Date(payDate).toISOString(),
          approveImmediately:
            payMethod === 'CASH' ? true : isApprover && payApproveImmediately,
          idempotencyKey: payIdempotencyKey,
          notes: payNotes.trim() || undefined,
        }),
      });

      pushToast({
        variant: 'success',
        title: res.receipt
          ? `Receipt ${res.receipt.receiptNumber} Issued`
          : 'Payment Submitted for Approval',
        description: res.receipt
          ? `${formatRupees(amountPaise / 100)} credited to ${selectedPendingRow.admission.studentName}.`
          : `${payMethod} entry awaiting Super Admin / Branch Manager approval.`,
      });
      setPaymentModalOpen(false);
      await loadFinanceData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Payment could not be recorded',
        description: err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setRecordingPayment(false);
    }
  };

  const handlePaymentDecision = async (
    paymentId: string,
    decision: 'APPROVED' | 'REJECTED',
  ) => {
    try {
      await apiFetch(`/fees/payments/${paymentId}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(decision === 'REJECTED'
            ? { rejectionReason: 'Instrument clearance declined' }
            : {}),
        }),
      });
      pushToast({
        variant: 'success',
        title:
          decision === 'APPROVED'
            ? 'Payment approved & receipt issued'
            : 'Payment rejected',
      });
      await loadFinanceData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Decision failed',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    }
  };

  const handleRequestReversal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversalTargetPayment) return;
    setSubmittingReversal(true);
    try {
      await apiFetch('/fees/reversals', {
        method: 'POST',
        body: JSON.stringify({
          paymentId: reversalTargetPayment.id,
          reason: reversalReason.trim(),
        }),
      });
      pushToast({
        variant: 'success',
        title: 'Reversal requested',
        description: 'Submitted to approval queue for Branch Manager / Super Admin review.',
      });
      setReversalTargetPayment(null);
      setReversalReason('');
      await loadFinanceData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Reversal request failed',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    } finally {
      setSubmittingReversal(false);
    }
  };

  const handleReversalDecision = async (
    reversalId: string,
    decision: 'APPROVED' | 'REJECTED',
  ) => {
    try {
      await apiFetch(`/fees/reversals/${reversalId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      pushToast({
        variant: 'success',
        title:
          decision === 'APPROVED'
            ? 'Payment reversed in ledger'
            : 'Reversal request rejected',
      });
      await loadFinanceData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Reversal decision failed',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    }
  };

  const handleRequestDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = rupeesInputToPaise(discountAmountRupees);
    if (!discountAdmissionId || amountPaise <= 0) {
      pushToast({
        variant: 'error',
        title: 'Invalid discount request',
        description: 'Select an admission and enter a valid amount.',
      });
      return;
    }
    setSubmittingDiscount(true);
    try {
      await apiFetch('/fees/discounts', {
        method: 'POST',
        body: JSON.stringify({
          admissionId: discountAdmissionId,
          amountPaise,
          reason: discountReason.trim(),
        }),
      });
      pushToast({
        variant: 'success',
        title: 'Discount request submitted',
        description: 'Awaiting Super Admin approval.',
      });
      setDiscountModalOpen(false);
      setDiscountAmountRupees('');
      setDiscountReason('');
      await loadFinanceData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Discount request failed',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    } finally {
      setSubmittingDiscount(false);
    }
  };

  const handleDiscountDecision = async (
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
  ) => {
    try {
      await apiFetch(`/fees/discounts/${requestId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      pushToast({
        variant: 'success',
        title:
          decision === 'APPROVED'
            ? 'Discount approved & fee plan updated'
            : 'Discount request rejected',
      });
      await loadFinanceData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Discount decision failed',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    }
  };

  const handleCreateCustomInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = rupeesInputToPaise(customInstRupees);
    if (!customInstAdmId || amountPaise <= 0) return;
    setSubmittingCustomInst(true);
    try {
      await apiFetch('/fees/installments', {
        method: 'POST',
        body: JSON.stringify({
          admissionId: customInstAdmId,
          title: customInstTitle.trim(),
          dueDate: new Date(customInstDueDate).toISOString(),
          amountPaise,
        }),
      });
      pushToast({
        variant: 'success',
        title: 'Installment added',
        description: 'Fee plan and ledger updated.',
      });
      setCustomInstOpen(false);
      setCustomInstTitle('');
      setCustomInstRupees('');
      await loadFinanceData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Could not add installment',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    } finally {
      setSubmittingCustomInst(false);
    }
  };

  const handleDownloadReceiptPdf = async (
    receiptId: string,
    receiptNumber: string,
  ) => {
    setDownloadingPdfId(receiptId);
    try {
      const endpoint = isStudent
        ? `/fees/my-receipts/${receiptId}/pdf`
        : `/fees/receipts/${receiptId}/pdf`;
      await apiDownload(endpoint, `${receiptNumber}.pdf`);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'PDF download failed',
        description: err instanceof Error ? err.message : 'Unable to download receipt.',
      });
    } finally {
      setDownloadingPdfId(null);
    }
  };

  // Student self-service view
  if (isStudent) {
    return (
      <div className="space-y-6">
        <SectionHeader
          eyebrow="Student Fee Portal"
          title="My Fee Plans & Receipts"
          description="View your course fee schedule, due dates, payment history, and download official PDF receipts."
        />
        {error ? (
          <ErrorState
            title="Could not load your fees"
            description={error}
            onRetry={() => void loadFinanceData()}
          />
        ) : loading ? (
          <SurfaceCard elevation="pop">
            <p className="py-8 text-center text-sm text-[var(--erp-ink-muted)]">
              Loading your fee schedule...
            </p>
          </SurfaceCard>
        ) : myFees.length === 0 ? (
          <SurfaceCard elevation="pop">
            <EmptyState
              title="No fee plans assigned yet"
              description="Once your admission is processed, your installment schedule and receipts will appear here."
            />
          </SurfaceCard>
        ) : (
          myFees.map((adm) => (
            <SurfaceCard key={adm.id} elevation="pop" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--erp-border-subtle)] pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                    {adm.course.name} ({adm.batch.name})
                  </h3>
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    {adm.admissionNumber} • {adm.branch.name} • Net Fee{' '}
                    {formatRupees(adm.netFeeTotal)}
                  </p>
                </div>
                <Badge variant="success">{adm.status}</Badge>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)]">
                      <th className="px-3 py-2">Installment</th>
                      <th className="px-3 py-2">Due Date</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2 text-right">Paid</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                    {adm.installments.map((i) => (
                      <tr key={i.id}>
                        <td className="px-3 py-2 font-semibold">{i.title}</td>
                        <td className="px-3 py-2">{formatDate(i.dueDate)}</td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {formatRupees(i.amountRupees)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatRupees(i.paidAmountRupees)}
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant={
                              i.status === 'PAID'
                                ? 'success'
                                : i.status === 'OVERDUE'
                                  ? 'coral'
                                  : 'warning'
                            }
                          >
                            {i.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {adm.receipts.length > 0 ? (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-extrabold text-[var(--erp-ink)] uppercase">
                    Official Fee Receipts
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {adm.receipts.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/70 p-3"
                      >
                        <div>
                          <p className="text-xs font-extrabold text-[var(--erp-ink)]">
                            {r.receiptNumber}{' '}
                            {r.isReversed ? '(REVERSED)' : ''}
                          </p>
                          <p className="text-[11px] text-[var(--erp-ink-muted)]">
                            {formatRupees(r.amountRupees)} • {r.paymentMethod} •{' '}
                            {formatDate(r.issuedAt)}
                          </p>
                        </div>
                        <DimensionalButton
                          variant="cream"
                          size="sm"
                          loading={downloadingPdfId === r.id}
                          onClick={() =>
                            void handleDownloadReceiptPdf(r.id, r.receiptNumber)
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </DimensionalButton>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </SurfaceCard>
          ))
        )}
      </div>
    );
  }

  // Staff Fintech View
  const maxTrendRupees = Math.max(
    1,
    ...dashboard.monthlyTrend.map((m) => m.totalRupees),
  );
  const maxBranchRupees = Math.max(
    1,
    ...dashboard.branchCollection.map((b) => b.totalRupees),
  );
  const maxCourseRupees = Math.max(
    1,
    ...dashboard.courseCollection.map((c) => c.totalRupees),
  );

  const pendingColumns: DataTableColumn<PendingInstallmentRow>[] = [
    {
      key: 'student',
      header: 'Student & Admission',
      sortable: true,
      sortValue: (r) => r.admission.studentName,
      cell: (r) => (
        <div>
          <p className="font-bold text-[var(--erp-ink)]">
            {r.admission.studentName}
          </p>
          <p className="text-xs text-[var(--erp-ink-muted)]">
            {r.admission.admissionNumber} • {r.admission.phone}
          </p>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Course & Installment',
      cell: (r) => (
        <div>
          <p className="font-semibold text-[var(--erp-ink)]">{r.title}</p>
          <p className="text-xs text-[var(--erp-ink-muted)]">
            {r.admission.course.code} • {r.branch.code}
          </p>
        </div>
      ),
    },
    {
      key: 'due',
      header: 'Due Date',
      sortable: true,
      sortValue: (r) => r.dueDate,
      cell: (r) => (
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[var(--erp-ink)]">
            {formatDate(r.dueDate)}
          </p>
          {r.isOverdue ? (
            <Badge variant="coral">Overdue</Badge>
          ) : (
            <Badge variant="warning">{r.status}</Badge>
          )}
        </div>
      ),
    },
    {
      key: 'balance',
      header: 'Remaining Due',
      sortable: true,
      sortValue: (r) => r.remainingPaise,
      cell: (r) => (
        <div>
          <p className="text-sm font-extrabold text-[var(--erp-ink)]">
            {formatRupees(r.remainingRupees)}
          </p>
          <p className="text-[11px] text-[var(--erp-ink-muted)]">
            Paid {formatRupees(r.paidAmountRupees)} of{' '}
            {formatRupees(r.amountRupees)}
          </p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      cell: (r) =>
        canWriteFees ? (
          <DimensionalButton
            variant="purple"
            size="sm"
            onClick={() => openPaymentModal(r)}
          >
            <IndianRupee className="h-3.5 w-3.5" />
            Collect
          </DimensionalButton>
        ) : (
          <span className="text-xs text-[var(--erp-ink-muted)]">Read-only</span>
        ),
    },
  ];

  const receiptColumns: DataTableColumn<FeeReceiptRow>[] = [
    {
      key: 'number',
      header: 'Receipt # & FY',
      sortable: true,
      sortValue: (r) => r.receiptNumber,
      cell: (r) => (
        <div>
          <p className="font-extrabold text-[var(--erp-ink)]">
            {r.receiptNumber}
          </p>
          <p className="text-xs text-[var(--erp-ink-muted)]">
            FY {r.financialYear} • {r.branch.code}
          </p>
        </div>
      ),
    },
    {
      key: 'student',
      header: 'Student & Course',
      sortable: true,
      sortValue: (r) => r.admission.studentName,
      cell: (r) => (
        <div>
          <p className="font-semibold text-[var(--erp-ink)]">
            {r.admission.studentName}
          </p>
          <p className="text-xs text-[var(--erp-ink-muted)]">
            {r.admission.admissionNumber} • {r.payment.installment.title}
          </p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount & Mode',
      sortable: true,
      sortValue: (r) => r.amountPaise,
      cell: (r) => (
        <div>
          <p className="font-extrabold text-[var(--erp-ink)]">
            {formatRupees(r.amountRupees)}
          </p>
          <p className="text-xs text-[var(--erp-ink-muted)]">
            {r.paymentMethod}
            {r.transactionReference ? ` • ${r.transactionReference}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) =>
        r.isReversed ? (
          <Badge variant="coral">REVERSED</Badge>
        ) : (
          <Badge variant="success">ISSUED</Badge>
        ),
    },
    {
      key: 'actions',
      header: 'Receipt',
      cell: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <DimensionalButton
            variant="cream"
            size="sm"
            onClick={() => setPreviewReceipt(r)}
          >
            <Eye className="h-3.5 w-3.5" />
            Preview
          </DimensionalButton>
          <DimensionalButton
            variant="purple"
            size="sm"
            loading={downloadingPdfId === r.id}
            onClick={() =>
              void handleDownloadReceiptPdf(r.id, r.receiptNumber)
            }
          >
            <Download className="h-3.5 w-3.5" />
            PDF
          </DimensionalButton>
        </div>
      ),
    },
  ];

  const statsItems = [
    {
      id: 'fin-total',
      label: 'Total Collection',
      value: formatRupees(dashboard.totalCollectionRupees),
      hint: `${receipts.filter((r) => !r.isReversed).length} active receipts`,
      icon: IndianRupee,
      tone: 'white' as const,
    },
    {
      id: 'fin-today',
      label: "Today's Collection",
      value: formatRupees(dashboard.todayCollectionRupees),
      hint: `Monthly: ${formatRupees(dashboard.monthlyCollectionRupees)}`,
      icon: Banknote,
      tone: 'navy' as const,
    },
    {
      id: 'fin-pending',
      label: 'Pending Fees',
      value: formatRupees(dashboard.pendingFeesRupees),
      hint: `${pendingInstallments.length} open installment(s)`,
      icon: CalendarClock,
      tone: 'white' as const,
    },
    {
      id: 'fin-overdue',
      label: 'Overdue Installments',
      value: dashboard.overdueInstallmentsCount,
      hint: `Overdue value: ${formatRupees(dashboard.overdueFeesRupees)}`,
      icon: AlertTriangle,
      tone: 'white' as const,
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Phase 5 • Integer-Paise Fee Ledger & Receipts"
        title="Finance, Fees & Payment Management"
        description="Track collections, enforce row-locked installment credits, approve Cheque/Bank transfers, issue branch & financial-year PDF receipts, and audit append-only ledger history."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isSuperAdmin ? (
              <SelectInput
                aria-label="Filter finance by branch"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="w-auto min-w-[165px]"
              >
                <option value="ALL">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </SelectInput>
            ) : null}

            {canWriteFees && admissions.length > 0 ? (
              <DimensionalButton
                variant="cream"
                size="sm"
                onClick={() => {
                  setCustomInstAdmId(admissions[0]?.id ?? '');
                  setCustomInstOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add Installment
              </DimensionalButton>
            ) : null}
            {canWriteFees && admissions.length > 0 ? (
              <DimensionalButton
                variant="purple"
                size="sm"
                onClick={() => {
                  setDiscountAdmissionId(admissions[0]?.id ?? '');
                  setDiscountModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Request Discount
              </DimensionalButton>
            ) : null}
          </div>
        }
      />

      <SummaryStatGrid items={statsItems} />

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', label: 'Dashboard & Charts' },
            {
              id: 'pending',
              label: `Pending & Overdue (${pendingInstallments.length})`,
            },
            {
              id: 'payments',
              label: `Payments (${payments.length})`,
            },
            {
              id: 'receipts',
              label: `Receipts & Ledger (${receipts.length})`,
            },
            {
              id: 'approvals',
              label: `Approvals & Reversals (${dashboard.pendingApprovalsCount + dashboard.pendingReversalsCount + dashboard.pendingDiscountsCount})`,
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
          title="Could not load finance workspace"
          description={error}
          onRetry={() => void loadFinanceData()}
        />
      ) : activeTab === 'overview' ? (
        <div className="space-y-5">
          {/* Online Payment Gateway Status Banner */}
          <SurfaceCard elevation="pop" className="border-l-4 border-l-[var(--gold)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-gold-soft)] text-[var(--g900)]">
                  <Lock className="h-5 w-5" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                      Online Payment Gateway (Razorpay / Cashfree)
                    </h3>
                    <Badge variant="warning">Pending Client Approval</Badge>
                  </div>
                  <p className="mt-1 text-xs text-[var(--erp-ink-muted)]">
                    {dashboard.onlinePayments.message} Approved offline modes:
                    Cash, Cheque (with clearance approval), and Bank Transfer
                    (with settlement approval).
                  </p>
                </div>
              </div>
              <DimensionalButton
                variant="purple"
                size="sm"
                onClick={() => setActiveTab('pending')}
              >
                <CreditCard className="h-4 w-4" />
                Collect Approved Offline Fee
              </DimensionalButton>
            </div>
          </SurfaceCard>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Monthly Collection Trend Chart */}
            <SurfaceCard elevation="pop" className="space-y-4 lg:col-span-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[var(--g700)]" />
                  <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                    6-Month Collection Trend
                  </h3>
                </div>
                <Badge variant="cream">Integer-Paise Ledger</Badge>
              </div>
              <div className="grid grid-cols-6 items-end gap-3 pt-4">
                {dashboard.monthlyTrend.map((m) => {
                  const pct = Math.max(
                    6,
                    Math.round((m.totalRupees / maxTrendRupees) * 100),
                  );
                  return (
                    <div
                      key={m.month}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <span className="text-[10px] font-bold text-[var(--erp-ink-muted)]">
                        {m.totalRupees > 0
                          ? `₹${Math.round(m.totalRupees / 1000)}k`
                          : '₹0'}
                      </span>
                      <div className="flex h-32 w-full items-end rounded-xl bg-[var(--erp-cream-surface)] p-1">
                        <div
                          className="w-full rounded-lg bg-gradient-to-t from-[var(--g900)] to-[var(--g500)] transition-all"
                          style={{ height: `${pct}%` }}
                          title={`${m.month}: ${formatRupees(m.totalRupees)}`}
                        />
                      </div>
                      <span className="text-[11px] font-semibold text-[var(--erp-ink)]">
                        {m.month.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </SurfaceCard>

            {/* Branch-wise & Course-wise Breakdown */}
            <SurfaceCard elevation="pop" className="space-y-4 lg:col-span-6">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[var(--gold)]" />
                <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                  Branch & Course Collection Split
                </h3>
              </div>

              <div className="space-y-3">
                <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                  Branch-Wise Collection
                </p>
                {dashboard.branchCollection.length === 0 ? (
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    No approved collections recorded yet.
                  </p>
                ) : (
                  dashboard.branchCollection.map((b) => (
                    <div key={b.branchId} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>
                          {b.branchCode} — {b.branchName}
                        </span>
                        <span>{formatRupees(b.totalRupees)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--erp-cream-surface)]">
                        <div
                          className="h-full rounded-full bg-[var(--g700)]"
                          style={{
                            width: `${Math.round((b.totalRupees / maxBranchRupees) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-3 border-t border-[var(--erp-border-subtle)] pt-3">
                <p className="text-[11px] font-bold text-[var(--erp-ink-muted)] uppercase">
                  Course-Wise Collection
                </p>
                {dashboard.courseCollection.length === 0 ? (
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    No course collections yet.
                  </p>
                ) : (
                  dashboard.courseCollection.map((c) => (
                    <div key={c.courseId} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>
                          {c.courseCode} — {c.courseName}
                        </span>
                        <span>{formatRupees(c.totalRupees)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--erp-cream-surface)]">
                        <div
                          className="h-full rounded-full bg-[var(--gold)]"
                          style={{
                            width: `${Math.round((c.totalRupees / maxCourseRupees) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </SurfaceCard>
          </div>
        </div>
      ) : activeTab === 'pending' ? (
        <SurfaceCard elevation="pop" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {courses.length > 0 ? (
                <SelectInput
                  aria-label="Filter pending fees by course"
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  className="w-auto min-w-[180px]"
                >
                  <option value="ALL">All Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </SelectInput>
              ) : null}

              <button
                type="button"
                onClick={() => setOverdueOnly((v) => !v)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  overdueOnly
                    ? 'border-[var(--erp-danger)] bg-[var(--erp-danger-soft)] text-[var(--erp-danger)]'
                    : 'border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)] text-[var(--erp-ink)]',
                )}
              >
                Overdue Only ({dashboard.overdueInstallmentsCount})
              </button>
            </div>
          </div>

          <DataTable
            rows={pendingInstallments}
            getRowId={(r) => r.id}
            columns={pendingColumns}
            loading={loading}
            pageSize={8}
            searchPlaceholder="Search student, admission # or phone..."
            searchPredicate={(r, q) =>
              `${r.admission.studentName} ${r.admission.admissionNumber} ${r.admission.phone} ${r.title}`
                .toLowerCase()
                .includes(q.toLowerCase())
            }
            emptyTitle="No pending installments"
            emptyDescription="All scheduled student fee installments are currently settled."
          />
        </SurfaceCard>
      ) : activeTab === 'payments' ? (
        <SurfaceCard elevation="pop" className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
              Recorded Payments (Immutable History)
            </h3>
            <span className="text-xs text-[var(--erp-ink-muted)]">
              Mistakes are corrected via approved Reversal entries only.
            </span>
          </div>

          {payments.length === 0 ? (
            <EmptyState
              title="No fee payments recorded yet"
              description="Collect an installment from the Pending & Overdue tab to generate receipts and ledger credits."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)] uppercase">
                    <th className="px-3 py-2.5">Date & Student</th>
                    <th className="px-3 py-2.5">Installment</th>
                    <th className="px-3 py-2.5">Method & Ref</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                    <th className="px-3 py-2.5">Status / Receipt</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-[var(--erp-ink)]">
                          {p.admission.studentName}
                        </p>
                        <p className="text-[11px] text-[var(--erp-ink-muted)]">
                          {formatDate(p.paymentDate)} •{' '}
                          {p.admission.admissionNumber} • By{' '}
                          {p.recordedBy.fullName}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">{p.installment.title}</td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold">{p.paymentMethod}</p>
                        <p className="text-[11px] text-[var(--erp-ink-muted)]">
                          {p.transactionReference ?? 'Cash Drawer'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-extrabold">
                        {formatRupees(p.amountRupees)}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          variant={
                            p.receipt?.isReversed
                              ? 'coral'
                              : p.approvalStatus === 'APPROVED'
                                ? 'success'
                                : p.approvalStatus === 'PENDING_APPROVAL'
                                  ? 'warning'
                                  : 'coral'
                          }
                        >
                          {p.receipt?.isReversed
                            ? 'REVERSED'
                            : p.approvalStatus}
                        </Badge>
                        {p.receipt ? (
                          <p className="mt-0.5 text-[11px] font-semibold text-[var(--g700)]">
                            {p.receipt.receiptNumber}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {canWriteFees &&
                        p.approvalStatus === 'APPROVED' &&
                        !p.receipt?.isReversed ? (
                          <DimensionalButton
                            variant="cream"
                            size="sm"
                            onClick={() => {
                              setReversalTargetPayment(p);
                              setReversalReason('');
                            }}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Request Reversal
                          </DimensionalButton>
                        ) : p.approvalStatus === 'PENDING_APPROVAL' &&
                          isApprover ? (
                          <div className="flex justify-end gap-1.5">
                            <DimensionalButton
                              variant="purple"
                              size="sm"
                              onClick={() =>
                                void handlePaymentDecision(p.id, 'APPROVED')
                              }
                            >
                              Approve
                            </DimensionalButton>
                            <DimensionalButton
                              variant="coral"
                              size="sm"
                              onClick={() =>
                                void handlePaymentDecision(p.id, 'REJECTED')
                              }
                            >
                              Reject
                            </DimensionalButton>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SurfaceCard>
      ) : activeTab === 'receipts' ? (
        <div className="space-y-6">
          <SurfaceCard elevation="pop" className="space-y-4">
            <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
              Branch & Financial-Year Receipts
            </h3>
            <DataTable
              rows={receipts}
              getRowId={(r) => r.id}
              columns={receiptColumns}
              loading={loading}
              pageSize={6}
              searchPlaceholder="Search receipt #, student or admission #..."
              searchPredicate={(r, q) =>
                `${r.receiptNumber} ${r.admission.studentName} ${r.admission.admissionNumber}`
                  .toLowerCase()
                  .includes(q.toLowerCase())
              }
              emptyTitle="No receipts issued yet"
              emptyDescription="Receipts are automatically generated when payments are approved."
            />
          </SurfaceCard>

          <SurfaceCard elevation="pop" className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[var(--g700)]" />
                <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                  Append-Only Fee Ledger ({ledger.length})
                </h3>
              </div>
              <Badge variant="success">Database Trigger Protected</Badge>
            </div>

            {ledger.length === 0 ? (
              <EmptyState
                title="No ledger entries yet"
                description="Ledger entries are appended automatically on admissions, discounts, payments, and reversals."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)] uppercase">
                      <th className="px-3 py-2">Timestamp</th>
                      <th className="px-3 py-2">Student & Ref</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Description</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2 text-right">Running Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                    {ledger.map((l) => (
                      <tr key={l.id}>
                        <td className="px-3 py-2 text-[var(--erp-ink-muted)]">
                          {formatDate(l.createdAt)}
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-bold text-[var(--erp-ink)]">
                            {l.admission.studentName}
                          </p>
                          <p className="text-[11px] text-[var(--erp-ink-muted)]">
                            {l.referenceCode ?? l.admission.admissionNumber}
                          </p>
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant={
                              l.direction === 'CREDIT' ? 'success' : 'warning'
                            }
                          >
                            {l.entryType} ({l.direction})
                          </Badge>
                        </td>
                        <td className="px-3 py-2">{l.description}</td>
                        <td className="px-3 py-2 text-right font-bold">
                          {l.direction === 'CREDIT' ? '-' : '+'}
                          {formatRupees(l.amountRupees)}
                        </td>
                        <td className="px-3 py-2 text-right font-extrabold text-[var(--erp-ink)]">
                          {formatRupees(l.runningBalanceRupees)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SurfaceCard>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Payment Reversals Queue */}
          <SurfaceCard elevation="pop" className="space-y-4">
            <div className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-[var(--erp-danger)]" />
              <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                Payment Reversal Approvals ({reversals.length})
              </h3>
            </div>

            {reversals.length === 0 ? (
              <EmptyState
                title="No reversal requests"
                description="Completed payments cannot be edited; reversals require reason and manager/owner approval."
              />
            ) : (
              <div className="space-y-3">
                {reversals.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[var(--erp-ink)]">
                          {rev.admission.studentName} •{' '}
                          {formatRupees(rev.amountRupees)}
                        </p>
                        <p className="text-[11px] text-[var(--erp-ink-muted)]">
                          Receipt:{' '}
                          {rev.payment.receipt?.receiptNumber ?? 'N/A'} •
                          Requested by {rev.requestedBy.fullName}
                        </p>
                      </div>
                      <Badge
                        variant={
                          rev.status === 'APPROVED'
                            ? 'success'
                            : rev.status === 'REJECTED'
                              ? 'coral'
                              : 'warning'
                        }
                      >
                        {rev.status}
                      </Badge>
                    </div>
                    <p className="mt-2 text-xs text-[var(--erp-ink)]">
                      Reason: {rev.reason}
                    </p>
                    {rev.status === 'PENDING' && isApprover ? (
                      <div className="mt-3 flex gap-2">
                        <DimensionalButton
                          variant="purple"
                          size="sm"
                          onClick={() =>
                            void handleReversalDecision(rev.id, 'APPROVED')
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve Reversal
                        </DimensionalButton>
                        <DimensionalButton
                          variant="coral"
                          size="sm"
                          onClick={() =>
                            void handleReversalDecision(rev.id, 'REJECTED')
                          }
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </DimensionalButton>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          {/* Student Discount Approval Workflow */}
          <SurfaceCard elevation="pop" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[var(--gold)]" />
                <h3 className="text-sm font-extrabold text-[var(--erp-ink)]">
                  Discount Approval Workflow ({discounts.length})
                </h3>
              </div>
              {canWriteFees && admissions.length > 0 ? (
                <DimensionalButton
                  variant="cream"
                  size="sm"
                  onClick={() => {
                    setDiscountAdmissionId(admissions[0]?.id ?? '');
                    setDiscountModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Request
                </DimensionalButton>
              ) : null}
            </div>

            {discounts.length === 0 ? (
              <EmptyState
                title="No discount requests"
                description="Staff can request student-specific fee discounts; only Super Admin can approve them."
              />
            ) : (
              <div className="space-y-3">
                {discounts.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)]/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[var(--erp-ink)]">
                          {d.admission.studentName} •{' '}
                          {formatRupees(d.amountRupees)}
                        </p>
                        <p className="text-[11px] text-[var(--erp-ink-muted)]">
                          {d.admission.admissionNumber} • Requested by{' '}
                          {d.requestedBy.fullName}
                        </p>
                      </div>
                      <Badge
                        variant={
                          d.status === 'APPROVED'
                            ? 'success'
                            : d.status === 'REJECTED'
                              ? 'coral'
                              : 'warning'
                        }
                      >
                        {d.status}
                      </Badge>
                    </div>
                    <p className="mt-2 text-xs text-[var(--erp-ink)]">
                      Reason: {d.reason}
                    </p>
                    {d.status === 'PENDING' && isSuperAdmin ? (
                      <div className="mt-3 flex gap-2">
                        <DimensionalButton
                          variant="purple"
                          size="sm"
                          onClick={() =>
                            void handleDiscountDecision(d.id, 'APPROVED')
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve Discount
                        </DimensionalButton>
                        <DimensionalButton
                          variant="coral"
                          size="sm"
                          onClick={() =>
                            void handleDiscountDecision(d.id, 'REJECTED')
                          }
                        >
                          <XCircle className="h-3.5 w-3.5" />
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

      {/* Record Payment Modal */}
      {paymentModalOpen && selectedPendingRow ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-lg">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                  Record Approved Offline Payment
                </h3>
                <p className="text-xs text-[var(--erp-ink-muted)]">
                  {selectedPendingRow.admission.studentName} •{' '}
                  {selectedPendingRow.title} (Due{' '}
                  {formatRupees(selectedPendingRow.remainingRupees)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="rounded-xl p-1.5 text-[var(--erp-ink-muted)] hover:bg-[var(--erp-cream-surface)]"
                aria-label="Close payment modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Payment Method" id="pay-method" required>
                  <SelectInput
                    id="pay-method"
                    value={payMethod}
                    onChange={(e) =>
                      setPayMethod(e.target.value as PaymentMethod)
                    }
                  >
                    <option value="CASH">Cash (Instant Receipt)</option>
                    <option value="CHEQUE">Cheque (Requires Approval)</option>
                    <option value="BANK_TRANSFER">
                      Bank Transfer (Requires Approval)
                    </option>
                  </SelectInput>
                </FormField>

                <FormField label="Amount (₹)" id="pay-rupees" required>
                  <TextInput
                    id="pay-rupees"
                    type="number"
                    min="0.01"
                    max={selectedPendingRow.remainingRupees}
                    step="0.01"
                    value={payAmountRupees}
                    onChange={(e) => setPayAmountRupees(e.target.value)}
                    required
                  />
                </FormField>

                <FormField label="Payment Date" id="pay-date" required>
                  <TextInput
                    id="pay-date"
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    required
                  />
                </FormField>

                <FormField
                  label={
                    payMethod === 'CASH'
                      ? 'Receipt / Voucher Note (Optional)'
                      : 'Cheque # / Bank UTR Reference'
                  }
                  id="pay-ref"
                  required={payMethod !== 'CASH'}
                >
                  <TextInput
                    id="pay-ref"
                    value={payReference}
                    onChange={(e) => setPayReference(e.target.value)}
                    placeholder={
                      payMethod === 'CHEQUE'
                        ? 'e.g. CHQ-448921'
                        : payMethod === 'BANK_TRANSFER'
                          ? 'e.g. UTR98123456'
                          : 'Optional reference'
                    }
                    required={payMethod !== 'CASH'}
                  />
                </FormField>
              </div>

              {payMethod !== 'CASH' && isApprover ? (
                <label className="flex items-center gap-2 rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--erp-cream-surface)] p-3 text-xs font-semibold text-[var(--erp-ink)]">
                  <input
                    type="checkbox"
                    checked={payApproveImmediately}
                    onChange={(e) =>
                      setPayApproveImmediately(e.target.checked)
                    }
                    className="h-4 w-4 accent-[var(--g800)]"
                  />
                  Mark {payMethod} cleared & approved immediately (issues receipt
                  now)
                </label>
              ) : null}

              <FormField label="Notes" id="pay-notes">
                <TextareaInput
                  id="pay-notes"
                  rows={2}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                />
              </FormField>

              <div className="flex justify-end gap-2">
                <DimensionalButton
                  type="button"
                  variant="cream"
                  onClick={() => setPaymentModalOpen(false)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  loading={recordingPayment}
                >
                  Record Payment
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Reversal Request Modal */}
      {reversalTargetPayment ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-md">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2.5">
              <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                Request Payment Reversal
              </h3>
              <button
                type="button"
                onClick={() => setReversalTargetPayment(null)}
                className="rounded-xl p-1 text-[var(--erp-ink-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleRequestReversal} className="space-y-4">
              <p className="text-xs text-[var(--erp-ink-muted)]">
                Reversing{' '}
                <strong>
                  {formatRupees(reversalTargetPayment.amountRupees)}
                </strong>{' '}
                for{' '}
                <strong>{reversalTargetPayment.admission.studentName}</strong>.
                Completed history stays immutable; an append-only reversal debit
                will be posted once approved.
              </p>
              <FormField label="Mandatory Reversal Reason" id="rev-reason" required>
                <TextareaInput
                  id="rev-reason"
                  rows={3}
                  minLength={5}
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder="e.g. Cheque bounced / credited to wrong student"
                  required
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <DimensionalButton
                  type="button"
                  variant="cream"
                  onClick={() => setReversalTargetPayment(null)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  type="submit"
                  variant="coral"
                  loading={submittingReversal}
                >
                  Submit Reversal Request
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Discount Request Modal */}
      {discountModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-md">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2.5">
              <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                Request Student Fee Discount
              </h3>
              <button
                type="button"
                onClick={() => setDiscountModalOpen(false)}
                className="rounded-xl p-1 text-[var(--erp-ink-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleRequestDiscount} className="space-y-4">
              <FormField label="Student Admission" id="disc-adm" required>
                <SelectInput
                  id="disc-adm"
                  value={discountAdmissionId}
                  onChange={(e) => setDiscountAdmissionId(e.target.value)}
                  required
                >
                  {admissions.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.admissionNumber} — {a.studentName} (Due{' '}
                      {formatRupees(a.balanceDue)})
                    </option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField label="Discount Amount (₹)" id="disc-amt" required>
                <TextInput
                  id="disc-amt"
                  type="number"
                  min="1"
                  step="0.01"
                  value={discountAmountRupees}
                  onChange={(e) => setDiscountAmountRupees(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Justification" id="disc-reason" required>
                <TextareaInput
                  id="disc-reason"
                  rows={2}
                  minLength={5}
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  placeholder="Merit scholarship, sibling concession..."
                  required
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <DimensionalButton
                  type="button"
                  variant="cream"
                  onClick={() => setDiscountModalOpen(false)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  loading={submittingDiscount}
                >
                  Submit for Super Admin Approval
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Custom Installment Modal */}
      {customInstOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-md">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2.5">
              <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                Add Custom Fee Installment
              </h3>
              <button
                type="button"
                onClick={() => setCustomInstOpen(false)}
                className="rounded-xl p-1 text-[var(--erp-ink-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomInstallment} className="space-y-4">
              <FormField label="Admission" id="ci-adm" required>
                <SelectInput
                  id="ci-adm"
                  value={customInstAdmId}
                  onChange={(e) => setCustomInstAdmId(e.target.value)}
                  required
                >
                  {admissions.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.admissionNumber} — {a.studentName}
                    </option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField label="Installment Title" id="ci-title" required>
                <TextInput
                  id="ci-title"
                  value={customInstTitle}
                  onChange={(e) => setCustomInstTitle(e.target.value)}
                  placeholder="e.g. Exam & Certification Fee"
                  required
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Amount (₹)" id="ci-amt" required>
                  <TextInput
                    id="ci-amt"
                    type="number"
                    min="1"
                    step="0.01"
                    value={customInstRupees}
                    onChange={(e) => setCustomInstRupees(e.target.value)}
                    required
                  />
                </FormField>
                <FormField label="Due Date" id="ci-date" required>
                  <TextInput
                    id="ci-date"
                    type="date"
                    value={customInstDueDate}
                    onChange={(e) => setCustomInstDueDate(e.target.value)}
                    required
                  />
                </FormField>
              </div>
              <div className="flex justify-end gap-2">
                <DimensionalButton
                  type="button"
                  variant="cream"
                  onClick={() => setCustomInstOpen(false)}
                >
                  Cancel
                </DimensionalButton>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  loading={submittingCustomInst}
                >
                  Create Installment
                </DimensionalButton>
              </div>
            </form>
          </SurfaceCard>
        </div>
      ) : null}

      {/* Printable Receipt Preview Modal */}
      {previewReceipt ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <SurfaceCard elevation="pop" className="w-full max-w-xl">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-3">
                <div>
                  <p className="text-xs font-bold text-[var(--g700)] uppercase">
                    Official Fee Receipt Preview
                  </p>
                  <h3 className="text-lg font-extrabold text-[var(--erp-ink)]">
                    {previewReceipt.receiptNumber}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewReceipt(null)}
                  className="rounded-xl p-1.5 text-[var(--erp-ink-muted)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="rounded-2xl border border-[var(--erp-border-subtle)] bg-[#FBF8EF] p-5 text-[#0F3B2E]">
                <div className="flex items-start justify-between border-b border-[#0F3B2E]/15 pb-3">
                  <div>
                    <p className="text-base font-extrabold">
                      {session?.tenant.name}
                    </p>
                    <p className="text-xs opacity-75">
                      Branch: {previewReceipt.branch.name} (
                      {previewReceipt.branch.code})
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-extrabold">
                      FY {previewReceipt.financialYear}
                    </p>
                    <p>{formatDate(previewReceipt.issuedAt)}</p>
                  </div>
                </div>

                {previewReceipt.isReversed ? (
                  <div className="mt-3 rounded-lg bg-red-100 px-3 py-1.5 text-center text-xs font-extrabold text-red-700">
                    ** REVERSED / CANCELLED RECEIPT **
                  </div>
                ) : null}

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="opacity-65">Student Name</p>
                    <p className="font-bold">
                      {previewReceipt.admission.studentName}
                    </p>
                  </div>
                  <div>
                    <p className="opacity-65">Admission #</p>
                    <p className="font-bold">
                      {previewReceipt.admission.admissionNumber}
                    </p>
                  </div>
                  <div>
                    <p className="opacity-65">Course & Batch</p>
                    <p className="font-semibold">
                      {previewReceipt.admission.course.name} (
                      {previewReceipt.admission.batch.code})
                    </p>
                  </div>
                  <div>
                    <p className="opacity-65">Particulars</p>
                    <p className="font-semibold">
                      {previewReceipt.payment.installment.title}
                    </p>
                  </div>
                  <div>
                    <p className="opacity-65">Payment Mode</p>
                    <p className="font-semibold">
                      {previewReceipt.paymentMethod}
                      {previewReceipt.transactionReference
                        ? ` (${previewReceipt.transactionReference})`
                        : ''}
                    </p>
                  </div>
                  <div>
                    <p className="opacity-65">Issued By</p>
                    <p className="font-semibold">
                      {previewReceipt.issuedBy.fullName}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between rounded-xl bg-[#0F3B2E] px-4 py-3 text-white">
                  <span className="text-xs font-bold uppercase">
                    Total Received
                  </span>
                  <span className="text-lg font-extrabold">
                    {formatRupees(previewReceipt.amountRupees)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <DimensionalButton
                  variant="cream"
                  size="sm"
                  onClick={() => window.print()}
                >
                  <Printer className="h-4 w-4" />
                  Print
                </DimensionalButton>
                <DimensionalButton
                  variant="purple"
                  size="sm"
                  loading={downloadingPdfId === previewReceipt.id}
                  onClick={() =>
                    void handleDownloadReceiptPdf(
                      previewReceipt.id,
                      previewReceipt.receiptNumber,
                    )
                  }
                >
                  <Download className="h-4 w-4" />
                  Download PDF
                </DimensionalButton>
              </div>
            </div>
          </SurfaceCard>
        </div>
      ) : null}
    </div>
  );
}
