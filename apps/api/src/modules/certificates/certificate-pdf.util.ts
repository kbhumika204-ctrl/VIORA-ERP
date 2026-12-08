import { deflateSync, inflateSync } from 'node:zlib';

export type CertificateTemplateKey =
  | 'CLASSIC_FOREST'
  | 'ROYAL_GOLD'
  | 'MODERN_EMERALD'
  | 'CUSTOM_UPLOAD';

export interface CertificatePdfImageAsset {
  buffer: Buffer;
  mimeType: string;
}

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

interface ParsedPdfImage {
  width: number;
  height: number;
  colorSpace: 'DeviceRGB' | 'DeviceGray';
  bitsPerComponent: number;
  filter: 'DCTDecode' | 'FlateDecode';
  data: Buffer;
  alphaData?: Buffer;
}

function escapePdfText(input: string): string {
  return String(input)
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function parseJpegForPdf(buf: Buffer): ParsedPdfImage | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return null;
  }
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buf[offset + 1];
    // Skip padding 0xFF bytes or standalone markers
    if (marker === 0xff || marker === 0x00) {
      offset++;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) {
      break;
    }
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2 || offset + 2 + segLen > buf.length) {
      break;
    }
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      const precision = buf[offset + 4];
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      const components = buf[offset + 9];
      if (width > 0 && height > 0 && (components === 1 || components === 3)) {
        return {
          width,
          height,
          colorSpace: components === 1 ? 'DeviceGray' : 'DeviceRGB',
          bitsPerComponent: precision,
          filter: 'DCTDecode',
          data: buf,
        };
      }
      return null;
    }
    offset += 2 + segLen;
  }
  return null;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function parsePngForPdf(buf: Buffer): ParsedPdfImage | null {
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length < 33 || !pngSig.every((b, i) => buf[i] === b)) {
    return null;
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 2;
  let interlace = 0;
  const idatChunks: Buffer[] = [];
  let palette: Buffer | null = null;

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) break;

    if (type === 'IHDR' && length >= 13) {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
      interlace = buf[dataStart + 12];
    } else if (type === 'PLTE') {
      palette = buf.subarray(dataStart, dataEnd);
    } else if (type === 'IDAT') {
      idatChunks.push(buf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  // Only handle standard non-interlaced 8-bit PNGs (vast majority of exported PNGs)
  if (
    width <= 0 ||
    height <= 0 ||
    bitDepth !== 8 ||
    interlace !== 0 ||
    idatChunks.length === 0
  ) {
    return null;
  }

  const channels =
    colorType === 0
      ? 1
      : colorType === 2
        ? 3
        : colorType === 3
          ? 1
          : colorType === 4
            ? 2
            : colorType === 6
              ? 4
              : 0;
  if (channels === 0) return null;

  let inflated: Buffer;
  try {
    inflated = inflateSync(Buffer.concat(idatChunks));
  } catch {
    return null;
  }

  const stride = width * channels;
  if (inflated.length < height * (stride + 1)) {
    return null;
  }

  const raw = Buffer.alloc(height * stride);
  const bpp = channels;
  for (let row = 0; row < height; row++) {
    const filterType = inflated[row * (stride + 1)];
    const rowIn = row * (stride + 1) + 1;
    const rowOut = row * stride;
    for (let i = 0; i < stride; i++) {
      const x = inflated[rowIn + i];
      const a = i >= bpp ? raw[rowOut + i - bpp] : 0;
      const b = row > 0 ? raw[rowOut - stride + i] : 0;
      const c = row > 0 && i >= bpp ? raw[rowOut - stride + i - bpp] : 0;
      let val = x;
      if (filterType === 1) val = (x + a) & 0xff;
      else if (filterType === 2) val = (x + b) & 0xff;
      else if (filterType === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filterType === 4) val = (x + paethPredictor(a, b, c)) & 0xff;
      raw[rowOut + i] = val;
    }
  }

  const pixelCount = width * height;
  const rgb = Buffer.alloc(pixelCount * 3);
  const hasAlpha = colorType === 4 || colorType === 6;
  const alpha = hasAlpha ? Buffer.alloc(pixelCount) : undefined;

  for (let i = 0; i < pixelCount; i++) {
    if (colorType === 0) {
      const g = raw[i];
      rgb[i * 3] = g;
      rgb[i * 3 + 1] = g;
      rgb[i * 3 + 2] = g;
    } else if (colorType === 2) {
      rgb[i * 3] = raw[i * 3];
      rgb[i * 3 + 1] = raw[i * 3 + 1];
      rgb[i * 3 + 2] = raw[i * 3 + 2];
    } else if (colorType === 3 && palette) {
      const idx = raw[i] * 3;
      rgb[i * 3] = palette[idx] ?? 0;
      rgb[i * 3 + 1] = palette[idx + 1] ?? 0;
      rgb[i * 3 + 2] = palette[idx + 2] ?? 0;
    } else if (colorType === 4 && alpha) {
      const g = raw[i * 2];
      rgb[i * 3] = g;
      rgb[i * 3 + 1] = g;
      rgb[i * 3 + 2] = g;
      alpha[i] = raw[i * 2 + 1];
    } else if (colorType === 6 && alpha) {
      rgb[i * 3] = raw[i * 4];
      rgb[i * 3 + 1] = raw[i * 4 + 1];
      rgb[i * 3 + 2] = raw[i * 4 + 2];
      alpha[i] = raw[i * 4 + 3];
    }
  }

  return {
    width,
    height,
    colorSpace: 'DeviceRGB',
    bitsPerComponent: 8,
    filter: 'FlateDecode',
    data: deflateSync(rgb),
    alphaData: alpha ? deflateSync(alpha) : undefined,
  };
}

function parseImageForPdf(
  asset?: CertificatePdfImageAsset | null,
): ParsedPdfImage | null {
  if (!asset?.buffer || asset.buffer.length === 0) return null;
  if (asset.mimeType === 'image/jpeg') {
    return parseJpegForPdf(asset.buffer);
  }
  if (asset.mimeType === 'image/png') {
    return parsePngForPdf(asset.buffer);
  }
  return null;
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

  const objects: Buffer[] = [];
  const xObjectEntries: string[] = [];
  let nextObjId = 7;

  // Prepare image objects first to know xObjectEntries
  const imageObjects: Buffer[] = [];
  const collectImage = (name: string, img: ParsedPdfImage) => {
    const imgObjId = nextObjId++;
    let smaskRef = '';
    let smaskObjBuf: Buffer | null = null;
    if (img.alphaData) {
      const smaskId = nextObjId++;
      smaskRef = ` /SMask ${smaskId} 0 R`;
      smaskObjBuf = Buffer.concat([
        Buffer.from(
          `${smaskId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${img.alphaData.length} >>\nstream\n`,
          'utf8',
        ),
        img.alphaData,
        Buffer.from('\nendstream\nendobj\n', 'utf8'),
      ]);
    }
    imageObjects.push(
      Buffer.concat([
        Buffer.from(
          `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /${img.colorSpace} /BitsPerComponent ${img.bitsPerComponent} /Filter /${img.filter}${smaskRef} /Length ${img.data.length} >>\nstream\n`,
          'utf8',
        ),
        img.data,
        Buffer.from('\nendstream\nendobj\n', 'utf8'),
      ]),
    );
    if (smaskObjBuf) {
      imageObjects.push(smaskObjBuf);
    }
    xObjectEntries.push(`/${name} ${imgObjId} 0 R`);
  };

  if (parsedBg) collectImage('ImgBg', parsedBg);
  if (parsedSig) collectImage('ImgSig', parsedSig);

  const xObjectDict =
    xObjectEntries.length > 0
      ? ` /XObject << ${xObjectEntries.join(' ')} >>`
      : '';

  objects.push(
    Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'utf8'),
    Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n', 'utf8'),
    Buffer.from(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R /F2 5 0 R >>${xObjectDict} >> /Contents 6 0 R >>\nendobj\n`,
      'utf8',
    ),
    Buffer.from(
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
      'utf8',
    ),
    Buffer.from(
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
      'utf8',
    ),
    Buffer.concat([
      Buffer.from(`6 0 obj\n<< /Length ${stream.length} >>\nstream\n`, 'utf8'),
      stream,
      Buffer.from('\nendstream\nendobj\n', 'utf8'),
    ]),
    ...imageObjects,
  );

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n', 'utf8')];
  let bytePos = chunks[0].length;
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(bytePos);
    chunks.push(obj);
    bytePos += obj.length;
  }

  const xrefOffset = bytePos;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, 'utf8'));

  return Buffer.concat(chunks);
}
