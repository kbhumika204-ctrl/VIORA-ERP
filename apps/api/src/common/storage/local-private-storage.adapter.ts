import { createHash } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { BadRequestException, Injectable } from '@nestjs/common';
import { S3PrivateStorageAdapter } from './s3-private-storage.adapter';
import {
  SignedUrlOptions,
  StoragePort,
  UploadPrivateObjectInput,
} from './storage.port';

export const MAX_ADMISSION_DOC_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_MAP: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

function matchesMagicBytes(buf: Buffer, mimeType: string): boolean {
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
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function validateAdmissionUpload(input: {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}): { ext: string; sanitizedName: string; sha256: string } {
  if (!input.buffer || input.size <= 0) {
    throw new BadRequestException('Uploaded document is empty');
  }
  if (input.size > MAX_ADMISSION_DOC_BYTES) {
    throw new BadRequestException(
      'Uploaded document exceeds maximum allowed size of 5 MB',
    );
  }

  const ext = ALLOWED_MIME_MAP[input.mimetype];
  if (!ext) {
    throw new BadRequestException(
      'Unsupported file type. Allowed formats: PDF, PNG, JPG, WEBP',
    );
  }

  if (!matchesMagicBytes(input.buffer, input.mimetype)) {
    throw new BadRequestException(
      'File signature does not match the declared MIME type',
    );
  }

  const sanitizedName =
    input.originalname
      .replace(/[/\\]/g, '_')
      .replace(/[^a-zA-Z0-9._ -]/g, '_')
      .slice(0, 180) || `document.${ext}`;

  const sha256 = createHash('sha256').update(input.buffer).digest('hex');
  return { ext, sanitizedName, sha256 };
}

@Injectable()
export class LocalPrivateStorageAdapter implements StoragePort {
  private readonly rootDir = resolve(process.cwd(), '.private-storage');
  private s3Adapter: S3PrivateStorageAdapter | null = null;

  private getS3IfEnabled(): S3PrivateStorageAdapter | null {
    if (process.env.STORAGE_DRIVER !== 's3') {
      return null;
    }
    if (!this.s3Adapter) {
      this.s3Adapter = S3PrivateStorageAdapter.fromEnv(process.env);
    }
    return this.s3Adapter;
  }

  private resolveSafePath(key: string): string {
    const cleanKey = key.replace(/^\/+/, '');
    const target = resolve(this.rootDir, cleanKey);
    if (!target.startsWith(`${this.rootDir}${sep}`)) {
      throw new BadRequestException('Invalid storage object key');
    }
    return target;
  }

  async uploadPrivateObject(
    input: UploadPrivateObjectInput,
  ): Promise<{ key: string }> {
    const s3 = this.getS3IfEnabled();
    if (s3) {
      return s3.uploadPrivateObject(input);
    }
    const target = this.resolveSafePath(input.key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, input.body);
    return { key: input.key };
  }

  async readPrivateObject(key: string): Promise<Buffer> {
    const s3 = this.getS3IfEnabled();
    if (s3) {
      return s3.readPrivateObject(key);
    }
    const target = this.resolveSafePath(key);
    return readFile(target);
  }

  async getSignedDownloadUrl(options: SignedUrlOptions): Promise<string> {
    const s3 = this.getS3IfEnabled();
    if (s3) {
      return s3.getSignedDownloadUrl(options);
    }
    return `/api/v1/admissions/documents/stream?key=${encodeURIComponent(options.key)}`;
  }

  async deleteObject(key: string): Promise<void> {
    const s3 = this.getS3IfEnabled();
    if (s3) {
      return s3.deleteObject(key);
    }
    const target = this.resolveSafePath(key);
    await unlink(target).catch(() => undefined);
  }
}
