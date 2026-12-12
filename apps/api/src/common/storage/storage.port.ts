export const STORAGE_PORT = Symbol('STORAGE_PORT');

export interface UploadPrivateObjectInput {
  key: string;
  body: Buffer;
  contentType: string;
  metadata?: Record<string, string>;
}

export interface SignedUrlOptions {
  key: string;
  expiresInSeconds?: number;
}

/**
 * Contract for private S3-compatible object storage (MinIO/S3/R2).
 * Concrete adapter will be wired in the Admissions/LMS/Certificates phases.
 */
export interface StoragePort {
  uploadPrivateObject(input: UploadPrivateObjectInput): Promise<{ key: string }>;
  getSignedDownloadUrl(options: SignedUrlOptions): Promise<string>;
  deleteObject(key: string): Promise<void>;
}
