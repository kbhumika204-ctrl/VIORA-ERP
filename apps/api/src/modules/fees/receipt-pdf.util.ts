import {
  assembleSinglePagePdfWithImages,
  escapePdfText,
  parseImageForPdf,
  type ParsedPdfImage,
  type PdfImageAsset,
} from '../../common/pdf/pdf-image.util';

export const DEFAULT_RECEIPT_TERMS = [
  '1. Fees once paid are non-refundable and non-transferable under any circumstances.',
  '2. Retain this official receipt for future installment verification and exam clearance.',
  '3. Cheques/UPI transfers are valid subject to bank realization and institute reconciliation.',
].join('\n');

export interface ReceiptHistoryEntry {
  receiptNumber: string;
  issuedAt: Date;
  paymentMethod: string;
  amountPaise: bigint;
  isReversed: boolean;
  isCurrent?: boolean;
}

export interface PendingInstallmentEntry {
  installmentNumber: number;
  title: string;
  dueDate: Date;
  remainingPaise: bigint;
}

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
  netFeePaise: bigint;
  totalPaidPaise: bigint;
  balanceDuePaise: bigint;
  issuedByName: string;
  isReversed: boolean;
  paymentHistory: ReceiptHistoryEntry[];
  pendingInstallments: PendingInstallmentEntry[];
  termsAndConditions?: string | null;
  signatoryName?: string | null;
  signatoryTitle?: string | null;
  templateImage?: PdfImageAsset | null;
  signatureImage?: PdfImageAsset | null;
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

function truncateText(value: string, maxLen: number): string {
  const clean = value.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 3))}...`;
}

function wrapTermsLines(rawTerms: string, maxCharsPerLine: number, maxLines: number): string[] {
  const paragraphs = rawTerms
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const wrapped: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxCharsPerLine) {
        current = candidate;
      } else {
        if (current) wrapped.push(current);
        current = word.slice(0, maxCharsPerLine);
      }
      if (wrapped.length >= maxLines) break;
    }
    if (current && wrapped.length < maxLines) {
      wrapped.push(current);
    }
    if (wrapped.length >= maxLines) break;
  }
  return wrapped.slice(0, maxLines);
}

/**
 * Generates a single-page A4 Portrait (595 x 842) PDF containing both
 * STUDENT COPY (top half) and CENTRE COPY (bottom half), auto-populated
 * with fee summary, previous payment history, pending installment schedule,
 * Terms & Conditions, Digital Signature, and optional center format image.
 */
export function buildFeeReceiptPdf(data: ReceiptPdfPayload): Buffer {
  const ops: string[] = [];
  const parsedBg = parseImageForPdf(data.templateImage);
  const parsedSig = parseImageForPdf(data.signatureImage);

  const textLine = (
    font: 'F1' | 'F2',
    size: number,
    x: number,
    y: number,
    value: string,
    rgb = '0.06 0.23 0.18',
  ) => {
    ops.push(
      `BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x} ${y} Tm (${escapePdfText(value)}) Tj ET`,
    );
  };

  const termsSource = data.termsAndConditions?.trim() || DEFAULT_RECEIPT_TERMS;
  const wrappedTerms = wrapTermsLines(termsSource, 74, 5);
  const signatoryRole = data.signatoryTitle?.trim() || 'Authorized Signatory';
  const signatoryName = data.signatoryName?.trim() || data.issuedByName;
  const issuedDateStr = data.issuedAt.toISOString().slice(0, 10);
  const issuedStampStr = `${data.issuedAt.toISOString().slice(0, 19)}Z`;

  const renderCopy = (copyLabel: 'STUDENT COPY' | 'CENTRE COPY', baseY: number) => {
    const copyW = 547;
    const copyH = 390;
    const x0 = 24;

    if (parsedBg) {
      ops.push(`q ${copyW} 0 0 ${copyH} ${x0} ${baseY} cm /ImgBg Do Q`);
    } else {
      ops.push(`1 1 1 rg ${x0} ${baseY} ${copyW} ${copyH} re f`);
    }

    // Outer border for the copy
    ops.push(`0.059 0.231 0.180 RG 1.1 w ${x0} ${baseY} ${copyW} ${copyH} re S`);

    // Header band
    if (!parsedBg) {
      ops.push(`0.984 0.973 0.937 rg ${x0} ${baseY + 344} ${copyW} 46 re f`);
    }
    ops.push(`0.059 0.231 0.180 RG 0.8 w ${x0} ${baseY + 344} ${copyW} 46 re S`);

    textLine('F2', 13, x0 + 12, baseY + 372, truncateText(data.tenantName.toUpperCase(), 38));
    textLine(
      'F1',
      8,
      x0 + 12,
      baseY + 357,
      truncateText(
        `Branch: ${data.branchName} (${data.branchCode})${data.branchAddress ? ` | ${data.branchAddress}` : ''}`,
        68,
      ),
      '0.25 0.35 0.31',
    );

    // Copy pill & Receipt label
    const pillColor = copyLabel === 'STUDENT COPY' ? '0.059 0.231 0.180' : '0.42 0.24 0.06';
    ops.push(`${pillColor} rg ${x0 + 445} ${baseY + 368} 92 16 re f`);
    textLine('F2', 8, x0 + 455, baseY + 373, copyLabel, '1 1 1');
    textLine('F2', 8.5, x0 + 445, baseY + 356, `FY ${data.financialYear} | ${issuedDateStr}`);

    if (data.isReversed) {
      ops.push(`0.99 0.90 0.90 rg ${x0 + 8} ${baseY + 328} ${copyW - 16} 14 re f`);
      textLine('F2', 8.5, x0 + 190, baseY + 331.5, '** REVERSED / CANCELLED **', '0.75 0.12 0.12');
    }

    // Student, Course & Fee Summary Grid
    ops.push(`0.82 0.85 0.82 RG 0.6 w ${x0 + 8} ${baseY + 266} ${copyW - 16} 62 re S`);
    textLine('F2', 8, x0 + 16, baseY + 316, 'Receipt No:');
    textLine('F1', 8, x0 + 76, baseY + 316, data.receiptNumber);
    textLine('F2', 8, x0 + 290, baseY + 316, 'Admission #:');
    textLine('F1', 8, x0 + 356, baseY + 316, data.admissionNumber);

    textLine('F2', 8, x0 + 16, baseY + 302, 'Student:');
    textLine('F1', 8, x0 + 76, baseY + 302, truncateText(data.studentName, 34));
    textLine('F2', 8, x0 + 290, baseY + 302, 'Phone:');
    textLine('F1', 8, x0 + 356, baseY + 302, data.studentPhone);

    textLine('F2', 8, x0 + 16, baseY + 288, 'Course:');
    textLine('F1', 8, x0 + 76, baseY + 288, truncateText(data.courseName, 34));
    textLine('F2', 8, x0 + 290, baseY + 288, 'Batch:');
    textLine('F1', 8, x0 + 356, baseY + 288, truncateText(data.batchName, 30));

    // Fee Summary Strip
    if (!parsedBg) {
      ops.push(`0.95 0.96 0.94 rg ${x0 + 8} ${baseY + 266} ${copyW - 16} 17 re f`);
    }
    ops.push(`0.82 0.85 0.82 RG 0.5 w ${x0 + 8} ${baseY + 283} m ${x0 + copyW - 8} ${baseY + 283} l S`);
    textLine('F2', 7.5, x0 + 14, baseY + 271, `Net Fee: ${formatInrFromPaise(data.netFeePaise)}`);
    textLine('F2', 7.5, x0 + 152, baseY + 271, `This Receipt: ${formatInrFromPaise(data.amountPaise)}`);
    textLine('F2', 7.5, x0 + 295, baseY + 271, `Total Paid: ${formatInrFromPaise(data.totalPaidPaise)}`);
    textLine(
      'F2',
      7.5,
      x0 + 428,
      baseY + 271,
      `Balance: ${formatInrFromPaise(data.balanceDuePaise)}`,
      data.balanceDuePaise > 0n ? '0.68 0.22 0.08' : '0.06 0.35 0.18',
    );

    // Current Payment Row
    ops.push(`0.059 0.231 0.180 rg ${x0 + 8} ${baseY + 245} ${copyW - 16} 16 re f`);
    textLine('F2', 7.5, x0 + 14, baseY + 250, 'PARTICULARS', '1 1 1');
    textLine('F2', 7.5, x0 + 185, baseY + 250, 'MODE & REFERENCE', '1 1 1');
    textLine('F2', 7.5, x0 + 365, baseY + 250, 'RECORDED BY', '1 1 1');
    textLine('F2', 7.5, x0 + 470, baseY + 250, 'AMOUNT', '1 1 1');

    ops.push(`0.82 0.85 0.82 RG 0.6 w ${x0 + 8} ${baseY + 225} ${copyW - 16} 20 re S`);
    textLine('F1', 7.5, x0 + 14, baseY + 232, truncateText(data.installmentTitle, 28));
    textLine(
      'F1',
      7.5,
      x0 + 185,
      baseY + 232,
      truncateText(
        `${data.paymentMethod}${data.transactionReference ? ` (${data.transactionReference})` : ''}`,
        28,
      ),
    );
    textLine('F1', 7.5, x0 + 365, baseY + 232, truncateText(data.issuedByName, 18));
    textLine('F2', 8, x0 + 462, baseY + 232, formatInrFromPaise(data.amountPaise));

    // Left Box: Previous Payment History
    const leftX = x0 + 8;
    const boxW = 262;
    const boxY = baseY + 114;
    const boxH = 105;
    ops.push(`0.82 0.85 0.82 RG 0.6 w ${leftX} ${boxY} ${boxW} ${boxH} re S`);
    if (!parsedBg) {
      ops.push(`0.94 0.96 0.93 rg ${leftX} ${boxY + 89} ${boxW} 16 re f`);
    }
    textLine('F2', 7.5, leftX + 6, boxY + 94, 'PREVIOUS PAYMENT HISTORY');
    textLine('F2', 6.8, leftX + 6, boxY + 79, 'Receipt #', '0.25 0.35 0.31');
    textLine('F2', 6.8, leftX + 114, boxY + 79, 'Date', '0.25 0.35 0.31');
    textLine('F2', 6.8, leftX + 158, boxY + 79, 'Mode', '0.25 0.35 0.31');
    textLine('F2', 6.8, leftX + 196, boxY + 79, 'Amount', '0.25 0.35 0.31');
    ops.push(`0.85 0.87 0.84 RG 0.5 w ${leftX} ${boxY + 75} m ${leftX + boxW} ${boxY + 75} l S`);

    if (data.paymentHistory.length === 0) {
      textLine('F1', 7, leftX + 8, boxY + 56, 'No prior payments recorded.', '0.35 0.42 0.39');
    } else {
      const visibleHistory = data.paymentHistory.slice(0, 5);
      visibleHistory.forEach((hist, idx) => {
        const rowY = boxY + 63 - idx * 12;
        const label = `${truncateText(hist.receiptNumber, 28)}${hist.isReversed ? '*' : ''}`;
        textLine(
          hist.isCurrent ? 'F2' : 'F1',
          6.0,
          leftX + 6,
          rowY,
          label,
          hist.isReversed ? '0.65 0.15 0.15' : '0.06 0.23 0.18',
        );
        textLine('F1', 6.2, leftX + 114, rowY, hist.issuedAt.toISOString().slice(0, 10));
        textLine('F1', 6.2, leftX + 158, rowY, truncateText(hist.paymentMethod, 8));
        textLine('F1', 6.2, leftX + 196, rowY, formatInrFromPaise(hist.amountPaise));
      });
      if (data.paymentHistory.length > 5) {
        textLine(
          'F1',
          6.3,
          leftX + 6,
          boxY + 4,
          `+${data.paymentHistory.length - 5} earlier payment(s) on file`,
          '0.35 0.42 0.39',
        );
      }
    }

    // Right Box: Pending Installment Schedule
    const rightX = leftX + boxW + 7;
    ops.push(`0.82 0.85 0.82 RG 0.6 w ${rightX} ${boxY} ${boxW} ${boxH} re S`);
    if (!parsedBg) {
      ops.push(`0.94 0.96 0.93 rg ${rightX} ${boxY + 89} ${boxW} 16 re f`);
    }
    textLine('F2', 7.5, rightX + 6, boxY + 94, 'PENDING INSTALLMENT SCHEDULE');
    textLine('F2', 6.8, rightX + 6, boxY + 79, 'Installment', '0.25 0.35 0.31');
    textLine('F2', 6.8, rightX + 132, boxY + 79, 'Due Date', '0.25 0.35 0.31');
    textLine('F2', 6.8, rightX + 192, boxY + 79, 'Balance Due', '0.25 0.35 0.31');
    ops.push(`0.85 0.87 0.84 RG 0.5 w ${rightX} ${boxY + 75} m ${rightX + boxW} ${boxY + 75} l S`);

    if (data.pendingInstallments.length === 0) {
      textLine('F2', 7, rightX + 8, boxY + 56, 'All scheduled installments paid in full.', '0.06 0.35 0.18');
    } else {
      const visiblePending = data.pendingInstallments.slice(0, 5);
      visiblePending.forEach((inst, idx) => {
        const rowY = boxY + 63 - idx * 12;
        textLine('F1', 6.5, rightX + 6, rowY, truncateText(inst.title, 22));
        textLine('F1', 6.5, rightX + 132, rowY, inst.dueDate.toISOString().slice(0, 10));
        textLine('F2', 6.5, rightX + 192, rowY, formatInrFromPaise(inst.remainingPaise), '0.68 0.22 0.08');
      });
      if (data.pendingInstallments.length > 5) {
        textLine(
          'F1',
          6.3,
          rightX + 6,
          boxY + 4,
          `+${data.pendingInstallments.length - 5} more upcoming installment(s)`,
          '0.35 0.42 0.39',
        );
      }
    }

    // Footer: Left = Terms & Conditions, Right = Digital Signature
    const footerY = baseY + 8;
    const termsW = 342;
    ops.push(`0.82 0.85 0.82 RG 0.6 w ${leftX} ${footerY} ${termsW} 98 re S`);
    textLine('F2', 7.5, leftX + 8, footerY + 85, 'TERMS & CONDITIONS');
    wrappedTerms.forEach((line, idx) => {
      textLine('F1', 6.7, leftX + 8, footerY + 71 - idx * 12, line, '0.25 0.32 0.29');
    });

    const sigX = leftX + termsW + 7;
    const sigBoxW = copyW - 16 - termsW - 7;
    ops.push(`0.82 0.85 0.82 RG 0.6 w ${sigX} ${footerY} ${sigBoxW} 98 re S`);
    textLine('F2', 7.2, sigX + 8, footerY + 85, 'DIGITAL SIGNATURE');

    if (parsedSig) {
      const maxW = 120;
      const maxH = 34;
      const scale = Math.min(maxW / parsedSig.width, maxH / parsedSig.height);
      const sigW = Math.max(10, Math.round(parsedSig.width * scale));
      const sigH = Math.max(8, Math.round(parsedSig.height * scale));
      ops.push(`q ${sigW} 0 0 ${sigH} ${sigX + 14} ${footerY + 44} cm /ImgSig Do Q`);
    } else {
      textLine('F1', 7, sigX + 10, footerY + 56, '[System Digitally Verified]', '0.25 0.35 0.31');
    }
    ops.push(`0.059 0.231 0.180 RG 0.7 w ${sigX + 8} ${footerY + 41} m ${sigX + sigBoxW - 8} ${footerY + 41} l S`);
    textLine('F2', 7.2, sigX + 8, footerY + 30, truncateText(signatoryName, 26));
    textLine('F1', 6.6, sigX + 8, footerY + 20, truncateText(signatoryRole, 28), '0.25 0.35 0.31');
    textLine('F1', 5.8, sigX + 8, footerY + 8, `Verified: ${data.receiptNumber} @ ${issuedStampStr}`, '0.35 0.42 0.39');
  };

  // Top half: STUDENT COPY
  renderCopy('STUDENT COPY', 434);

  // Center perforated cut line
  ops.push('q [4 3] 0 d 0.55 0.60 0.58 RG 0.8 w 24 421 m 255 421 l S 340 421 m 571 421 l S Q');
  textLine('F2', 7.5, 262, 418, '--- CUT HERE ---', '0.40 0.45 0.42');

  // Bottom half: CENTRE COPY
  renderCopy('CENTRE COPY', 18);

  const stream = Buffer.from(ops.join('\n'), 'utf8');
  const images: Array<{ name: string; image: ParsedPdfImage }> = [];
  if (parsedBg) images.push({ name: 'ImgBg', image: parsedBg });
  if (parsedSig) images.push({ name: 'ImgSig', image: parsedSig });

  return assembleSinglePagePdfWithImages({
    pageWidth: 595,
    pageHeight: 842,
    stream,
    images,
  });
}
