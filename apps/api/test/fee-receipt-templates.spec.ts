import { deflateSync } from 'node:zlib';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../src/common/auth/auth.types';
import { buildFeeReceiptPdf } from '../src/modules/fees/receipt-pdf.util';
import { FeesService } from '../src/modules/fees/fees.service';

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
  ihdr[8] = 8;
  ihdr[9] = rgba ? 6 : 2;

  const channels = rgba ? 4 : 3;
  const raw = Buffer.alloc(height * (1 + width * channels));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * channels);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * channels;
      raw[px] = 15;
      raw[px + 1] = 59;
      raw[px + 2] = 46;
      if (rgba) raw[px + 3] = 220;
    }
  }

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('Dual-Copy A4 Fee Receipts & Format Upload', () => {
  it('renders Student Copy and Centre Copy on single A4 with history, pending schedule, terms, and uploaded images', () => {
    const bgPng = makeTestPng(4, 3, false);
    const sigPng = makeTestPng(4, 2, true);

    const pdf = buildFeeReceiptPdf({
      tenantName: 'ICCA Computer Institute',
      branchName: 'Main Branch',
      branchCode: 'MAIN-01',
      branchAddress: 'Station Road, Umbergaon',
      receiptNumber: 'RCPT-MAIN-01-2026-27-0002',
      financialYear: '2026-27',
      issuedAt: new Date('2026-12-17T08:00:00Z'),
      studentName: 'Rutuja Patil',
      studentPhone: '+91-9876543210',
      admissionNumber: 'ADM-MAIN-001',
      courseName: 'Python & Data Science',
      batchName: 'Morning Batch 1',
      installmentTitle: 'Installment 2',
      paymentMethod: 'UPI',
      transactionReference: 'UTR-998877',
      amountPaise: 300000n,
      netFeePaise: 1200000n,
      totalPaidPaise: 600000n,
      balanceDuePaise: 600000n,
      issuedByName: 'Priya Accountant',
      isReversed: false,
      paymentHistory: [
        {
          receiptNumber: 'RCPT-MAIN-01-2026-27-0002',
          issuedAt: new Date('2026-12-17T08:00:00Z'),
          paymentMethod: 'UPI',
          amountPaise: 300000n,
          isReversed: false,
          isCurrent: true,
        },
        {
          receiptNumber: 'RCPT-MAIN-01-2026-27-0001',
          issuedAt: new Date('2026-11-17T08:00:00Z'),
          paymentMethod: 'CASH',
          amountPaise: 300000n,
          isReversed: false,
        },
      ],
      pendingInstallments: [
        {
          installmentNumber: 3,
          title: 'Installment 3',
          dueDate: new Date('2027-01-15T00:00:00Z'),
          remainingPaise: 300000n,
        },
        {
          installmentNumber: 4,
          title: 'Installment 4',
          dueDate: new Date('2027-02-15T00:00:00Z'),
          remainingPaise: 300000n,
        },
      ],
      termsAndConditions: '1. Fees non-refundable.\n2. Keep receipt safe.',
      signatoryName: 'Dr. Bhumika Kothari',
      signatoryTitle: 'Center Director',
      templateImage: { buffer: bgPng, mimeType: 'image/png' },
      signatureImage: { buffer: sigPng, mimeType: 'image/png' },
    });

    const text = pdf.toString('latin1');
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('/MediaBox [0 0 595 842]');
    expect(text).toContain('STUDENT COPY');
    expect(text).toContain('CENTRE COPY');
    expect(text).toContain('PREVIOUS PAYMENT HISTORY');
    expect(text).toContain('PENDING INSTALLMENT SCHEDULE');
    expect(text).toContain('TERMS & CONDITIONS');
    expect(text).toContain('DIGITAL SIGNATURE');
    expect(text).toContain('RCPT-MAIN-01-2026-27-0001');
    expect(text).toContain('RCPT-MAIN-01-2026-27-0002');
    expect(text).toContain('Installment 3');
    expect(text).toContain('Dr. Bhumika Kothari');
    expect(text).toContain('/ImgBg');
    expect(text).toContain('/ImgSig');
    expect(text).toContain('/SMask');
  });

  it('rejects non-admin uploads, cross-branch uploads, and non-image payloads', async () => {
    const service = new FeesService(
      { withRlsContext: vi.fn(), getClient: vi.fn() } as never,
      { recordWithClient: vi.fn() } as never,
      { get: vi.fn() } as never,
      {
        uploadPrivateObject: vi.fn(),
        readPrivateObject: vi.fn(),
        deleteObject: vi.fn(),
      } as never,
    );

    const accountant: AuthenticatedUser = {
      userId: '11111111-1111-1111-1111-111111111111',
      tenantId: '22222222-2222-2222-2222-222222222222',
      tenantSlug: 'icca',
      branchId: '33333333-3333-3333-3333-333333333333',
      roleId: '44444444-4444-4444-4444-444444444444',
      roleCode: 'ACCOUNTANT',
      email: 'acc@icca.test',
      fullName: 'Accountant',
      permissions: ['fees:read', 'fees:write'],
      tokenVersion: 0,
    };

    await expect(
      service.upsertReceiptTemplate(accountant, { name: 'Format' }, {}),
    ).rejects.toThrow(ForbiddenException);

    const branchAdmin: AuthenticatedUser = {
      ...accountant,
      roleCode: 'BRANCH_ADMIN',
    };

    await expect(
      service.upsertReceiptTemplate(
        branchAdmin,
        { branchId: '99999999-9999-9999-9999-999999999999', name: 'Format' },
        {},
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.upsertReceiptTemplate(
        branchAdmin,
        { name: 'Format' },
        {
          templateFile: [
            {
              buffer: Buffer.from('MZfake-exe'),
              mimetype: 'image/png',
              originalname: 'bad.png',
              size: 10,
            },
          ],
        },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
