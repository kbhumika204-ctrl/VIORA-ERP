export interface ReceiptPdfPayload {
  tenantName: string;
  branchName: string;
  branchCode: string;
  branchAddress?: string | null;
  receiptNumber: string;
  financialYear: string;
  issuedAt: Date;
  studentName: string;
  studentPhone: string;
  admissionNumber: string;
  courseName: string;
  batchName: string;
  installmentTitle: string;
  paymentMethod: string;
  transactionReference?: string | null;
  amountPaise: bigint;
  issuedByName: string;
  isReversed: boolean;
}

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function formatInrFromPaise(paise: bigint): string {
  const isNeg = paise < 0n;
  const abs = isNeg ? -paise : paise;
  const rupees = abs / 100n;
  const remPaise = abs % 100n;
  const rupeeStr = rupees.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const paiseStr = remPaise.toString().padStart(2, '0');
  return `${isNeg ? '-' : ''}INR ${rupeeStr}.${paiseStr}`;
}

/**
 * Generates a valid single-page A4 PDF-1.4 receipt document in memory
 * using only built-in Type1 Helvetica / Helvetica-Bold fonts.
 */
export function buildFeeReceiptPdf(data: ReceiptPdfPayload): Buffer {
  const lines: string[] = [];

  const textLine = (
    font: 'F1' | 'F2',
    size: number,
    x: number,
    y: number,
    value: string,
    rgb = '0.06 0.23 0.18',
  ) => {
    lines.push(
      `BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x} ${y} Tm (${escapePdfText(value)}) Tj ET`,
    );
  };

  // Header band & border
  lines.push('0.984 0.973 0.937 rg 36 730 523 76 re f');
  lines.push('0.059 0.231 0.180 RG 1.5 w 36 730 523 76 re S');

  textLine('F2', 18, 52, 778, data.tenantName.toUpperCase());
  textLine(
    'F1',
    10,
    52,
    760,
    `Branch: ${data.branchName} (${data.branchCode})${data.branchAddress ? ` | ${data.branchAddress}` : ''}`,
    '0.25 0.35 0.31',
  );
  textLine('F2', 12, 418, 778, 'FEE RECEIPT');
  textLine('F1', 10, 418, 760, `FY: ${data.financialYear}`, '0.25 0.35 0.31');

  if (data.isReversed) {
    textLine('F2', 20, 210, 695, '** REVERSED / CANCELLED **', '0.75 0.15 0.15');
  }

  // Metadata Box
  lines.push('0.85 0.87 0.84 RG 0.8 w 36 595 523 115 re S');
  textLine('F2', 10, 52, 686, 'Receipt Number:');
  textLine('F1', 10, 165, 686, data.receiptNumber);
  textLine('F2', 10, 345, 686, 'Issued Date:');
  textLine(
    'F1',
    10,
    430,
    686,
    data.issuedAt.toISOString().slice(0, 10),
  );

  textLine('F2', 10, 52, 664, 'Student Name:');
  textLine('F1', 10, 165, 664, data.studentName);
  textLine('F2', 10, 345, 664, 'Admission #:');
  textLine('F1', 10, 430, 664, data.admissionNumber);

  textLine('F2', 10, 52, 642, 'Phone:');
  textLine('F1', 10, 165, 642, data.studentPhone);
  textLine('F2', 10, 345, 642, 'Course:');
  textLine('F1', 10, 430, 642, data.courseName);

  textLine('F2', 10, 52, 620, 'Batch:');
  textLine('F1', 10, 165, 620, data.batchName);
  textLine('F2', 10, 345, 620, 'Recorded By:');
  textLine('F1', 10, 430, 620, data.issuedByName);

  // Payment Breakdown Table
  lines.push('0.059 0.231 0.180 rg 36 545 523 26 re f');
  textLine('F2', 10, 52, 554, 'PARTICULARS', '1 1 1');
  textLine('F2', 10, 270, 554, 'MODE & REFERENCE', '1 1 1');
  textLine('F2', 10, 455, 554, 'AMOUNT', '1 1 1');

  lines.push('0.85 0.87 0.84 RG 0.8 w 36 475 523 70 re S');
  textLine('F1', 10, 52, 520, data.installmentTitle);
  textLine(
    'F1',
    10,
    270,
    520,
    `${data.paymentMethod}${data.transactionReference ? ` (${data.transactionReference})` : ''}`,
  );
  textLine('F2', 11, 445, 520, formatInrFromPaise(data.amountPaise));

  // Total Row
  lines.push('0.984 0.973 0.937 rg 36 435 523 32 re f');
  lines.push('0.059 0.231 0.180 RG 1 w 36 435 523 32 re S');
  textLine('F2', 11, 52, 447, 'TOTAL RECEIVED');
  textLine('F2', 12, 445, 447, formatInrFromPaise(data.amountPaise));

  // Footer
  textLine(
    'F1',
    9,
    36,
    395,
    'This is a system-generated receipt from the append-only fee ledger. Completed receipts are immutable.',
    '0.35 0.42 0.39',
  );
  textLine(
    'F2',
    10,
    405,
    360,
    'Authorized Signatory',
    '0.06 0.23 0.18',
  );

  const streamContent = lines.join('\n');
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}
