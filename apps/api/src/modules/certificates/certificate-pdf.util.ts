import {
  assembleSinglePagePdfWithImages,
  escapePdfText,
  parseImageForPdf,
  type ParsedPdfImage,
  type PdfImageAsset,
} from '../../common/pdf/pdf-image.util';

export type CertificateTemplateKey =
  | 'CLASSIC_FOREST'
  | 'ROYAL_GOLD'
  | 'MODERN_EMERALD'
  | 'CUSTOM_UPLOAD';

export type CertificatePdfImageAsset = PdfImageAsset;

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
  signatoryName?: string | null;
  signatoryTitle?: string | null;
  templateKey?: string;
  status?: string;
  verificationUrl?: string;
  revocationReason?: string | null;
  templateImage?: CertificatePdfImageAsset | null;
  signatureImage?: CertificatePdfImageAsset | null;
}

/**
 * Generates a single-page Landscape A4 PDF Certificate of Completion
 * supporting built-in templates and center-uploaded custom format + signature images,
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

  const parsedBg = parseImageForPdf(data.templateImage);
  const parsedSig = parseImageForPdf(data.signatureImage);

  const tpl = data.templateKey ?? 'CLASSIC_FOREST';
  const primaryRgb =
    tpl === 'ROYAL_GOLD'
      ? '0.52 0.37 0.04'
      : tpl === 'MODERN_EMERALD'
        ? '0.08 0.32 0.24'
        : '0.059 0.231 0.180';
  const accentRgb =
    tpl === 'MODERN_EMERALD' ? '0.61 0.78 0.23' : '0.851 0.647 0.129';

  if (parsedBg) {
    // Full-bleed Landscape A4 (842 x 595) custom center format background
    ops.push('q 842 0 0 595 0 0 cm /ImgBg Do Q');
  } else {
    // Cream background & double border (Landscape A4: 842 x 595)
    ops.push('0.984 0.973 0.937 rg 24 24 794 547 re f');
    ops.push(`${primaryRgb} RG 4 w 24 24 794 547 re S`);
    ops.push(`${accentRgb} RG 1.5 w 36 36 770 523 re S`);
  }

  text('F2', 14, 70, 505, data.tenantName.toUpperCase(), primaryRgb);
  text('F1', 10, 70, 487, `Campus: ${data.branchName}`, '0.30 0.36 0.33');
  text('F2', 10, 560, 505, `Certificate No: ${data.certificateNumber}`, accentRgb);
  text(
    'F1',
    8,
    560,
    489,
    `Format: ${parsedBg ? 'Center Custom Format' : tpl.replace('_', ' ')}`,
    '0.35 0.40 0.38',
  );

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

  // Authorized Signature Image (if uploaded by center)
  if (parsedSig) {
    const maxW = 140;
    const maxH = 44;
    const scale = Math.min(maxW / parsedSig.width, maxH / parsedSig.height);
    const sigW = Math.max(10, Math.round(parsedSig.width * scale));
    const sigH = Math.max(8, Math.round(parsedSig.height * scale));
    ops.push(`q ${sigW} 0 0 ${sigH} 70 132 cm /ImgSig Do Q`);
    ops.push(`${primaryRgb} RG 0.8 w 70 128 m 225 128 l S`);
  }

  const signatoryLabel = data.signatoryName?.trim() || data.issuedByName;
  const signatoryRole = data.signatoryTitle?.trim() || 'Authorized Signatory';

  text(
    'F1',
    10,
    70,
    112,
    `Issued Date: ${data.issuedAt.toISOString().slice(0, 10)}`,
    '0.25 0.30 0.28',
  );
  text('F2', 10, 70, 96, `${signatoryRole}: ${signatoryLabel}`, primaryRgb);

  const stream = Buffer.from(ops.join('\n'), 'utf8');
  const images: Array<{ name: string; image: ParsedPdfImage }> = [];
  if (parsedBg) images.push({ name: 'ImgBg', image: parsedBg });
  if (parsedSig) images.push({ name: 'ImgSig', image: parsedSig });

  return assembleSinglePagePdfWithImages({
    pageWidth: 842,
    pageHeight: 595,
    stream,
    images,
  });
}
