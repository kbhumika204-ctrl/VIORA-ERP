import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';

export const MAX_ASSIGNMENT_SUBMISSION_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_TEMPLATE_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const TEMPLATE_IMAGE_MIMES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

function matchesPngOrJpegMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return (
      buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
    );
  }
  return false;
}

/**
 * Validates an uploaded PNG or JPEG template/signature image for size,
 * magic-byte signature, and malware signatures.
 */
export function validateTemplateImageUpload(
  file: {
    buffer: Buffer;
    mimetype: string;
    originalname: string;
    size: number;
  },
  label: string,
): { ext: string; sanitizedName: string } {
  if (!file.buffer || file.size <= 0) {
    throw new BadRequestException(`${label} file is empty`);
  }
  if (file.size > MAX_TEMPLATE_IMAGE_BYTES) {
    throw new BadRequestException(`${label} exceeds maximum size of 5 MB`);
  }
  const ext = TEMPLATE_IMAGE_MIMES[file.mimetype];
  if (!ext) {
    throw new BadRequestException(`${label} must be a PNG or JPG image`);
  }
  if (!matchesPngOrJpegMagicBytes(file.buffer, file.mimetype)) {
    throw new BadRequestException(
      `${label} file signature does not match ${file.mimetype}`,
    );
  }
  scanBufferForMalware(file.buffer);
  const sanitizedName =
    file.originalname
      .replace(/[/\\]/g, '_')
      .replace(/[^a-zA-Z0-9._ -]/g, '_')
      .slice(0, 160) || `${label.toLowerCase()}.${ext}`;
  return { ext, sanitizedName };
}

const EICAR_SIGNATURE =
  'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

const SUBMISSION_ALLOWED_MIMES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'docx',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/json': 'json',
};

/**
 * Performs deterministic antivirus & malicious payload scanning on uploaded buffers:
 * - Detects EICAR standard AV test virus signature
 * - Rejects native executable headers (Windows PE MZ, Linux ELF, macOS Mach-O)
 * - Rejects embedded script/macro execution payloads in document/text streams
 */
export function scanBufferForMalware(buf: Buffer): void {
  if (!buf || buf.length === 0) {
    throw new BadRequestException('Uploaded file is empty');
  }

  // Binary executable headers
  if (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) {
    throw new BadRequestException(
      'Antivirus check failed: executable PE/MZ binary payload rejected',
    );
  }
  if (
    buf.length >= 4 &&
    buf[0] === 0x7f &&
    buf[1] === 0x45 &&
    buf[2] === 0x4c &&
    buf[3] === 0x46
  ) {
    throw new BadRequestException(
      'Antivirus check failed: executable ELF binary payload rejected',
    );
  }
  if (
    buf.length >= 4 &&
    ((buf[0] === 0xcf && buf[1] === 0xfa && buf[2] === 0xed && buf[3] === 0xfe) ||
      (buf[0] === 0xfe && buf[1] === 0xed && buf[2] === 0xfa && buf[3] === 0xce))
  ) {
    throw new BadRequestException(
      'Antivirus check failed: executable Mach-O binary payload rejected',
    );
  }

  // Scan first 512 KB as UTF-8/ASCII for EICAR & script/macro signatures
  const sample = buf.subarray(0, Math.min(buf.length, 512 * 1024)).toString('latin1');
  if (sample.includes(EICAR_SIGNATURE)) {
    throw new BadRequestException(
      'Antivirus check failed: EICAR malware signature detected and rejected',
    );
  }

  const lower = sample.toLowerCase();
  if (
    lower.includes('<script>') ||
    lower.includes('powershell -enc') ||
    lower.includes('wscript.shell')
  ) {
    throw new BadRequestException(
      'Antivirus check failed: suspicious script/macro payload rejected',
    );
  }
}

function matchesSubmissionMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (mimeType === 'application/pdf') {
    return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'image/png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return (
      buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (
    mimeType === 'application/zip' ||
    mimeType === 'application/x-zip-compressed' ||
    mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  }
  if (
    mimeType === 'text/plain' ||
    mimeType === 'text/csv' ||
    mimeType === 'application/json'
  ) {
    // Ensure plain text has no NUL bytes (binary spoofing)
    return !buf.subarray(0, Math.min(buf.length, 4096)).includes(0x00);
  }
  return false;
}

export function validateStudentSubmissionUpload(input: {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}): { ext: string; sanitizedName: string; sha256: string } {
  if (!input.buffer || input.size <= 0) {
    throw new BadRequestException('Uploaded submission is empty');
  }
  if (input.size > MAX_ASSIGNMENT_SUBMISSION_BYTES) {
    throw new BadRequestException(
      'Uploaded submission exceeds maximum allowed size of 10 MB',
    );
  }

  scanBufferForMalware(input.buffer);

  const ext = SUBMISSION_ALLOWED_MIMES[input.mimetype];
  if (!ext) {
    throw new BadRequestException(
      'Unsupported submission format. Allowed: PDF, DOCX, ZIP, PNG, JPG, WEBP, TXT, CSV, JSON',
    );
  }

  if (!matchesSubmissionMagicBytes(input.buffer, input.mimetype)) {
    throw new BadRequestException(
      'File content signature does not match declared file type',
    );
  }

  const sanitizedName =
    input.originalname
      .replace(/[/\\]/g, '_')
      .replace(/[^a-zA-Z0-9._ -]/g, '_')
      .slice(0, 180) || `submission.${ext}`;

  const sha256 = createHash('sha256').update(input.buffer).digest('hex');
  return { ext, sanitizedName, sha256 };
}

export interface SignedDownloadClaims {
  key: string;
  tenantId: string;
  userId: string;
  filename: string;
  mimeType: string;
  exp: number;
}

export function signPrivateDownloadToken(
  claims: Omit<SignedDownloadClaims, 'exp'>,
  secret: string,
  ttlSeconds = 300,
): string {
  const payload: SignedDownloadClaims = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyPrivateDownloadToken(
  token: string,
  secret: string,
): SignedDownloadClaims {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw new UnauthorizedException('Malformed signed download token');
  }
  const [encoded, sig] = parts;
  const expectedSig = createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new UnauthorizedException('Invalid signed download signature');
  }

  const parsed = JSON.parse(
    Buffer.from(encoded, 'base64url').toString('utf8'),
  ) as SignedDownloadClaims;
  if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
    throw new UnauthorizedException('Signed download URL has expired');
  }
  return parsed;
}
