import { deflateSync } from 'node:zlib';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../src/common/auth/auth.types';
import { buildCertificatePdf } from '../src/modules/certificates/certificate-pdf.util';
import { CertificatesService } from '../src/modules/certificates/certificates.service';

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makeTestPng(width: number, height: number, rgba: boolean): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = rgba ? 6 : 2; // 6=RGBA, 2=RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const channels = rgba ? 4 : 3;
  const raw = Buffer.alloc(height * (1 + width * channels));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * channels);
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * channels;
      raw[px] = 15;
      raw[px + 1] = 59;
      raw[px + 2] = 46;
      if (rgba) raw[px + 3] = 200;
    }
  }

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('Center Certificate Templates & Signatures', () => {
  it('embeds uploaded PNG certificate format and transparent RGBA signature into PDF', () => {
    const bgPng = makeTestPng(4, 3, false);
    const sigPng = makeTestPng(4, 2, true);

    const pdf = buildCertificatePdf({
      tenantName: 'VIORA Computer Institute',
      branchName: 'Main Center',
      certificateNumber: 'CERT-MAIN-001',
      studentName: 'Aarav Sharma',
      courseName: 'Full Stack Web',
      courseDuration: '6 Months',
      batchCode: 'FSW-01',
      title: 'Certificate of Completion - Full Stack Web',
      grade: 'A+',
      issuedAt: new Date('2026-12-08T00:00:00Z'),
      issuedByName: 'Admin User',
      signatoryName: 'Dr. Bhumika Kothari',
      signatoryTitle: 'Center Director',
      templateKey: 'CUSTOM_UPLOAD',
      verificationUrl: 'https://viora.example/verify/CERT-MAIN-001',
      templateImage: { buffer: bgPng, mimeType: 'image/png' },
      signatureImage: { buffer: sigPng, mimeType: 'image/png' },
    });

    const text = pdf.toString('latin1');
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('/ImgBg');
    expect(text).toContain('/ImgSig');
    expect(text).toContain('/SMask');
    expect(text).toContain('Center Director: Dr. Bhumika Kothari');
    expect(text).toContain('Format: Center Custom Format');
  });

  it('rejects non-image uploads and cross-branch template management', async () => {
    const service = new CertificatesService(
      {
        withRlsContext: vi.fn(),
        getClient: vi.fn(),
      } as never,
      { recordWithClient: vi.fn() } as never,
      { dispatchNotification: vi.fn() } as never,
      { get: vi.fn(() => 'http://localhost:3000') } as never,
      {
        uploadPrivateObject: vi.fn(),
        readPrivateObject: vi.fn(),
        deleteObject: vi.fn(),
      } as never,
    );

    const branchAdmin: AuthenticatedUser = {
      userId: '11111111-1111-1111-1111-111111111111',
      tenantId: '22222222-2222-2222-2222-222222222222',
      tenantSlug: 'demo-institute',
      branchId: '33333333-3333-3333-3333-333333333333',
      roleId: '55555555-5555-5555-5555-555555555555',
      roleCode: 'BRANCH_ADMIN',
      email: 'admin@center.test',
      fullName: 'Branch Admin',
      tokenVersion: 1,
      permissions: ['certificates:read', 'certificates:write'],
    };

    await expect(
      service.upsertTemplate(
        branchAdmin,
        {
          branchId: '44444444-4444-4444-4444-444444444444',
          name: 'Other Branch Format',
        },
        {},
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.upsertTemplate(
        branchAdmin,
        { name: 'Spoofed File' },
        {
          templateFile: [
            {
              buffer: Buffer.from('MZ\x90\x00not-a-png'),
              mimetype: 'image/png',
              originalname: 'fake.png',
              size: 16,
            },
          ],
        },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
