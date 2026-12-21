export interface FaqItem {
  id: string;
  category:
    | 'General & Access'
    | 'Academics & Batches'
    | 'CRM & Admissions'
    | 'Finance & Receipts'
    | 'Attendance & Faculty';
  question: string;
  answer: string;
}

export const ERP_FAQS: readonly FaqItem[] = [
  {
    id: 'login-roles',
    category: 'General & Access',
    question: 'How do Students, Faculty, Counselors, and Accountants log in?',
    answer:
      'Every user logs in from the Opening Login Page using the institute slug, their registered email address, and password. Navigation items and permissions automatically adapt to their assigned role (Super Admin, Branch Admin, Counselor, Accountant, Faculty, or Student).',
  },
  {
    id: 'branch-scope',
    category: 'General & Access',
    question: 'Why do Branch Managers and Counselors only see their own branch?',
    answer:
      'Multi-branch data isolation is enforced at both the API layer and PostgreSQL Row-Level Security (RLS). Super Admins can switch across all branches, while branch staff only view and manage records within their assigned branch.',
  },
  {
    id: 'course-fees-global',
    category: 'Academics & Batches',
    question: 'Who can create branches or modify global course fee structures?',
    answer:
      'Only Super Admin can create or deactivate branches and modify global course fee structures. Branch Managers can manage batches, enrollments, and branch-level operations.',
  },
  {
    id: 'duplicate-inquiry',
    category: 'CRM & Admissions',
    question: 'Why was an inquiry rejected as a duplicate phone number?',
    answer:
      'To keep CRM leads clean, the system normalizes phone numbers and prevents duplicate inquiries with the same phone number inside the same branch. Leads with the same phone in a different branch are permitted.',
  },
  {
    id: 'convert-inquiry',
    category: 'CRM & Admissions',
    question: 'How do I convert a CRM inquiry into an admission?',
    answer:
      'Open CRM & Inquiries, click Convert on an open inquiry (New, Contacted, or Interested), and the Admissions form opens pre-filled with the student’s name, phone, email, and course. Selecting a batch automatically creates the student account (if new), batch enrollment, and installment schedule.',
  },
  {
    id: 'offline-payments',
    category: 'Finance & Receipts',
    question: 'Which payment methods are active, and how do Cheque/Bank Transfer approvals work?',
    answer:
      'Approved offline modes are Cash, Cheque, and Bank Transfer. Cash payments are approved immediately and issue a receipt right away. Cheque and Bank Transfer entries recorded by staff enter Pending Approval until a Branch Manager or Super Admin approves clearance.',
  },
  {
    id: 'reversals-ledger',
    category: 'Finance & Receipts',
    question: 'Can completed fee payments or receipts be edited or deleted?',
    answer:
      'No. The fee ledger is strictly append-only and protected at the database level. Mistakes are corrected by submitting a Payment Reversal request with a mandatory reason; once approved, a reversal debit entry is appended and the receipt is marked Reversed.',
  },
  {
    id: 'online-payments',
    category: 'Finance & Receipts',
    question: 'Why are online payments (Razorpay / Cashfree) disabled?',
    answer:
      'Online payment gateways remain inactive until client approval of the gateway provider, account ownership, and bank settlement configuration.',
  },
  {
    id: 'backdated-attendance',
    category: 'Attendance & Faculty',
    question: 'What happens when Faculty marks attendance for a past date?',
    answer:
      'Same-day attendance marked by Faculty is approved immediately. Backdated attendance submitted by Faculty is saved as Pending Approval and excluded from official attendance percentages until approved by a Branch Manager or Super Admin.',
  },
  {
    id: 'faculty-privacy',
    category: 'Attendance & Faculty',
    question: 'Can Faculty view student fee balances or batches assigned to other faculty?',
    answer:
      'No. Faculty can only access batches assigned to their faculty profile, cannot view any fee information, and cannot mark or grade students outside their assigned batches.',
  },
];
