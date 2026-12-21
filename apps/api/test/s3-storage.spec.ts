import { afterEach, describe, expect, it } from 'vitest';
import { LocalPrivateStorageAdapter } from '../src/common/storage/local-private-storage.adapter';
import { S3PrivateStorageAdapter } from '../src/common/storage/s3-private-storage.adapter';

describe('Storage Adapters (Local & Amazon S3)', () => {
  const originalDriver = process.env.STORAGE_DRIVER;
  const originalBucket = process.env.STORAGE_BUCKET;

  afterEach(() => {
    if (originalDriver === undefined) delete process.env.STORAGE_DRIVER;
    else process.env.STORAGE_DRIVER = originalDriver;
    if (originalBucket === undefined) delete process.env.STORAGE_BUCKET;
    else process.env.STORAGE_BUCKET = originalBucket;
  });

  it('defaults to local private storage round-trip when STORAGE_DRIVER is local', async () => {
    process.env.STORAGE_DRIVER = 'local';
    const adapter = new LocalPrivateStorageAdapter();
    const key = `test-s3-fallback/check-${Date.now()}.txt`;
    const body = Buffer.from('viora-local-storage-ok', 'utf8');

    const uploaded = await adapter.uploadPrivateObject({
      key,
      body,
      contentType: 'text/plain',
    });
    expect(uploaded.key).toBe(key);

    const readBack = await adapter.readPrivateObject(key);
    expect(readBack.toString('utf8')).toBe('viora-local-storage-ok');

    const signedUrl = await adapter.getSignedDownloadUrl({ key });
    expect(signedUrl).toContain(encodeURIComponent(key));

    await adapter.deleteObject(key);
  });

  it('rejects empty STORAGE_BUCKET when initializing S3 adapter', () => {
    expect(
      () => new S3PrivateStorageAdapter({ region: 'ap-south-1', bucket: '' }),
    ).toThrow('STORAGE_BUCKET is required');
  });

  it('sanitizes valid keys and blocks path traversal keys on S3 adapter', () => {
    const adapter = new S3PrivateStorageAdapter({
      region: 'ap-south-1',
      bucket: 'viora-erp-private-test',
    });
    expect(adapter.sanitizeKey('/tenant-1\\photos/student.png')).toBe(
      'tenant-1/photos/student.png',
    );
    expect(() => adapter.sanitizeKey('../secret.env')).toThrow(
      'Invalid storage object key',
    );
    expect(() => adapter.sanitizeKey('')).toThrow('Invalid storage object key');
  });
});
