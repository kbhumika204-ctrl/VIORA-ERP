export type CertificateTemplateKey =
  | 'CLASSIC_FOREST'
  | 'ROYAL_GOLD'
  | 'MODERN_EMERALD';

export interface CertificatePdfPayload {
  tenantName: string;
  branchName: string;
  certificateNumber: string;
  studentName: string;
  courseName: string;
  courseDuration: string;
  batchCode: string;
  title: string;
  grade?: string | null;
  issuedAt: Date;
  issuedByName: string;
  templateKey?: string;
  status?: string;
  verificationUrl?: string;
  revocationReason?: string | null;
}

function escapePdfText(input: string): string {
  return String(input)
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Generates a single-page Landscape A4 PDF Certificate of Completion
 * supporting CLASSIC_FOREST, ROYAL_GOLD, and MODERN_EMERALD templates
 * with embedded QR verification link & revocation status badge.
 */
export function buildCertificatePdf(data: CertificatePdfPayload): Buffer {
  const ops: string[] = [];
  const text = (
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

  const tpl = data.templateKey ?? 'CLASSIC_FOREST';
  const primaryRgb =
    tpl === 'ROYAL_GOLD'
      ? '0.52 0.37 0.04'
      : tpl === 'MODERN_EMERALD'
        ? '0.08 0.32 0.24'
        : '0.059 0.231 0.180';
  const accentRgb =
    tpl === 'MODERN_EMERALD' ? '0.61 0.78 0.23' : '0.851 0.647 0.129';

  // Cream background & double border (Landscape A4: 842 x 595)
  ops.push('0.984 0.973 0.937 rg 24 24 794 547 re f');
  ops.push(`${primaryRgb} RG 4 w 24 24 794 547 re S`);
  ops.push(`${accentRgb} RG 1.5 w 36 36 770 523 re S`);

  text('F2', 14, 70, 505, data.tenantName.toUpperCase(), primaryRgb);
  text('F1', 10, 70, 487, `Campus: ${data.branchName}`, '0.30 0.36 0.33');
  text('F2', 10, 560, 505, `Certificate No: ${data.certificateNumber}`, accentRgb);
  text('F1', 8, 560, 489, `Template: ${tpl.replace('_', ' ')}`, '0.35 0.40 0.38');

  text('F2', 28, 210, 420, 'CERTIFICATE OF COMPLETION', primaryRgb);
  text('F1', 12, 315, 385, 'This is proudly presented to', '0.25 0.30 0.28');
  text('F2', 24, 240, 340, data.studentName, '0.078 0.318 0.239');

  text(
    'F1',
    12,
    170,
    295,
    `for successfully completing ${data.courseName} (${data.courseDuration})`,
    '0.18 0.22 0.20',
  );
  text(
    'F1',
    11,
    220,
    270,
    `Program Title: ${data.title}  |  Batch: ${data.batchCode}`,
    '0.28 0.33 0.30',
  );
  if (data.grade) {
    text('F2', 13, 355, 240, `Grade Achieved: ${data.grade}`, accentRgb);
  }

  if (data.status === 'REVOKED') {
    ops.push('0.75 0.12 0.12 RG 2 w 270 185 300 32 re S');
    text(
      'F2',
      13,
      290,
      197,
      `REVOKED: ${data.revocationReason ?? 'Invalidated by Institute'}`,
      '0.75 0.12 0.12',
    );
  }

  // Verification QR summary box
  if (data.verificationUrl) {
    ops.push(`${primaryRgb} RG 1 w 510 70 270 58 re S`);
    text('F2', 8, 520, 113, 'PUBLIC QR VERIFICATION', primaryRgb);
    text('F1', 7, 520, 99, data.verificationUrl.slice(0, 62), '0.25 0.30 0.28');
    if (data.verificationUrl.length > 62) {
      text('F1', 7, 520, 88, data.verificationUrl.slice(62, 124), '0.25 0.30 0.28');
    }
    text('F1', 7, 520, 76, `Verify ID: ${data.certificateNumber}`, accentRgb);
  }

  text(
    'F1',
    10,
    70,
    115,
    `Issued Date: ${data.issuedAt.toISOString().slice(0, 10)}`,
    '0.25 0.30 0.28',
  );
  text('F2', 10, 70, 95, `Authorized Signatory: ${data.issuedByName}`, primaryRgb);

  const stream = ops.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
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
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}
