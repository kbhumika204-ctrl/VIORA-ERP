import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { BadRequestException, Injectable } from '@nestjs/common';
import {
  SignedUrlOptions,
  StoragePort,
  UploadPrivateObjectInput,
} from './storage.port';

export interface S3StorageConfig {
  region: string;
  bucket: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  forcePathStyle?: boolean;
  defaultSignedUrlTtlSeconds?: number;
}

/**
 * Private S3-compatible object storage adapter (Amazon S3 / R2 / MinIO).
 * Uses the default AWS credential chain (e.g. ECS Fargate Task IAM Role)
 * when explicit accessKeyId/secretAccessKey are omitted.
 */
@Injectable()
export class S3PrivateStorageAdapter implements StoragePort {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly defaultTtlSeconds: number;

  constructor(config: S3StorageConfig) {
    const bucket = config.bucket?.trim();
    if (!bucket) {
      throw new Error(
        'STORAGE_BUCKET is required when STORAGE_DRIVER is set to "s3"',
      );
    }

    this.bucket = bucket;
    this.defaultTtlSeconds = config.defaultSignedUrlTtlSeconds ?? 300;

    const clientConfig: S3ClientConfig = {
      region: config.region?.trim() || 'ap-south-1',
      forcePathStyle: config.forcePathStyle ?? false,
    };

    if (config.endpoint?.trim()) {
      clientConfig.endpoint = config.endpoint.trim();
    }

    if (config.accessKeyId?.trim() && config.secretAccessKey?.trim()) {
      clientConfig.credentials = {
        accessKeyId: config.accessKeyId.trim(),
        secretAccessKey: config.secretAccessKey.trim(),
      };
    }

    this.client = new S3Client(clientConfig);
  }

  static fromEnv(env: NodeJS.ProcessEnv = process.env): S3PrivateStorageAdapter {
    const ttlRaw = Number.parseInt(env.STORAGE_SIGNED_URL_TTL_SECONDS ?? '300', 10);
    return new S3PrivateStorageAdapter({
      region: env.STORAGE_REGION || 'ap-south-1',
      bucket: env.STORAGE_BUCKET || '',
      endpoint: env.STORAGE_ENDPOINT,
      accessKeyId: env.STORAGE_ACCESS_KEY,
      secretAccessKey: env.STORAGE_SECRET_KEY,
      forcePathStyle: env.STORAGE_FORCE_PATH_STYLE === 'true',
      defaultSignedUrlTtlSeconds: Number.isFinite(ttlRaw) && ttlRaw > 0 ? ttlRaw : 300,
    });
  }

  sanitizeKey(key: string): string {
    const cleaned = key.replace(/\\/g, '/').replace(/^\/+/, '').trim();
    if (!cleaned || cleaned.includes('..') || cleaned.includes('\0')) {
      throw new BadRequestException('Invalid storage object key');
    }
    return cleaned;
  }

  async uploadPrivateObject(
    input: UploadPrivateObjectInput,
  ): Promise<{ key: string }> {
    const safeKey = this.sanitizeKey(input.key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
        Body: input.body,
        ContentType: input.contentType,
        Metadata: input.metadata,
        ServerSideEncryption: 'AES256',
      }),
    );
    return { key: safeKey };
  }

  async readPrivateObject(key: string): Promise<Buffer> {
    const safeKey = this.sanitizeKey(key);
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
      }),
    );
    if (!res.Body) {
      throw new BadRequestException('Stored object body is empty');
    }
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async getSignedDownloadUrl(options: SignedUrlOptions): Promise<string> {
    const safeKey = this.sanitizeKey(options.key);
    const expiresIn = options.expiresInSeconds ?? this.defaultTtlSeconds;
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
      }),
      { expiresIn },
    );
  }

  async deleteObject(key: string): Promise<void> {
    const safeKey = this.sanitizeKey(key);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
      }),
    );
  }
}
