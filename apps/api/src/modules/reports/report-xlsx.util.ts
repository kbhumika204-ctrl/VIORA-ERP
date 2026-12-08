import { deflateRawSync } from 'node:zlib';
import type { ReportsOverviewResponse } from './reports.types';

type CellValue = string | number;

interface SheetInput {
  name: string;
  rows: CellValue[][];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnLetter(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function buildWorksheetXml(rows: CellValue[][]): string {
  const rowXml = rows
    .map((row, rowIdx) => {
      const rNum = rowIdx + 1;
      const cellsXml = row
        .map((cell, colIdx) => {
          const ref = `${columnLetter(colIdx)}${rNum}`;
          const styleAttr = rowIdx === 0 ? ' s="1"' : '';
          if (typeof cell === 'number' && Number.isFinite(cell)) {
            return `<c r="${ref}"${styleAttr}><v>${cell}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${escapeXml(String(cell ?? ''))}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}">${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowXml}</sheetData>
</worksheet>`;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntry {
  name: string;
  data: Buffer;
}

function createZipBuffer(entries: ZipEntry[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const crc = crc32(entry.data);
    const compressed = deflateRawSync(entry.data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(entry.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(entry.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

function buildWorkbookBuffer(sheets: SheetInput[]): Buffer {
  const sanitized = sheets.map((s, i) => ({
    name: s.name.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || `Sheet${i + 1}`,
    rows: s.rows.length > 0 ? s.rows : [['No records']],
  }));

  const entries: ZipEntry[] = [
    {
      name: '[Content_Types].xml',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sanitized
    .map(
      (_, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('\n  ')}
</Types>`,
        'utf8',
      ),
    },
    {
      name: '_rels/.rels',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
        'utf8',
      ),
    },
    {
      name: 'xl/workbook.xml',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sanitized
      .map(
        (s, idx) =>
          `<sheet name="${escapeXml(s.name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`,
      )
      .join('\n    ')}
  </sheets>
</workbook>`,
        'utf8',
      ),
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sanitized
    .map(
      (_, idx) =>
        `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`,
    )
    .join('\n  ')}
  <Relationship Id="rId${sanitized.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
        'utf8',
      ),
    },
    {
      name: 'xl/styles.xml',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F3B2E"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`,
        'utf8',
      ),
    },
  ];

  sanitized.forEach((s, idx) => {
    entries.push({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      data: Buffer.from(buildWorksheetXml(s.rows), 'utf8'),
    });
  });

  return createZipBuffer(entries);
}

/**
 * Builds an authentic multi-sheet OOXML .xlsx workbook directly from
 * the server-computed BI overview payload so exported figures match UI figures.
 */
export function buildReportXlsx(report: ReportsOverviewResponse): Buffer {
  const sheets: SheetInput[] = [];

  const summaryRows: CellValue[][] = [
    ['Metric', 'Value', 'Notes'],
    ['Institute', report.tenantName, report.scopeDescription],
    ['Viewer Role', report.viewerRole, 'Authorized Role Scope'],
    ['Generated At', report.generatedAt, 'UTC Timestamp'],
    [
      'Date Range',
      `${report.filters.dateFrom ?? 'All'} to ${report.filters.dateTo ?? 'All'}`,
      'Applied Filter',
    ],
  ];

  if (report.finance) {
    summaryRows.push(
      ['Total Collection (INR)', report.finance.totalCollectionRupees, `${report.finance.totalCollectionPaise} paise`],
      ['Today Collection (INR)', report.finance.todayCollectionRupees, `${report.finance.todayCollectionPaise} paise`],
      ['Monthly Collection (INR)', report.finance.monthlyCollectionRupees, `${report.finance.monthlyCollectionPaise} paise`],
      ['Pending Fees (INR)', report.finance.pendingFeesRupees, `${report.finance.pendingFeesPaise} paise`],
      ['Overdue Fees (INR)', report.finance.overdueFeesRupees, `${report.finance.overdueInstallmentsCount} overdue installments`],
    );
  }

  if (report.admissions) {
    summaryRows.push(
      ['Total Inquiries', report.admissions.totalInquiries, `${report.admissions.openInquiries} open`],
      ['Converted Inquiries', report.admissions.convertedInquiries, `${report.admissions.conversionRatioPct}% conversion ratio`],
      ['Total Admissions', report.admissions.totalAdmissions, `${report.admissions.confirmedAdmissions} confirmed`],
    );
  }

  if (report.attendance) {
    summaryRows.push(
      ['Attendance Sessions', report.attendance.totalSessions, `${report.attendance.totalMarkedRecords} marked records`],
      ['Overall Attendance (%)', report.attendance.overallAttendancePct, `${report.attendance.presentCount} present / ${report.attendance.absentCount} absent / ${report.attendance.leaveCount} leave`],
    );
  }

  sheets.push({ name: 'Executive Summary', rows: summaryRows });

  if (report.finance) {
    const branchRows: CellValue[][] = [
      ['Branch Code', 'Branch Name', 'Collected (INR)', 'Pending Dues (INR)', 'Payments'],
      ...report.finance.branchWiseCollection.map((b) => [
        b.branchCode,
        b.branchName,
        b.totalRupees,
        b.pendingRupees,
        b.paymentCount,
      ]),
    ];
    sheets.push({ name: 'Branch Collection', rows: branchRows });

    const courseRows: CellValue[][] = [
      ['Course Code', 'Course Name', 'Collected (INR)', 'Pending Dues (INR)', 'Admissions'],
      ...report.finance.courseWiseCollection.map((c) => [
        c.courseCode,
        c.courseName,
        c.totalRupees,
        c.pendingRupees,
        c.admissionCount,
      ]),
    ];
    sheets.push({ name: 'Course Collection', rows: courseRows });

    const monthlyRows: CellValue[][] = [
      ['Month', 'Label', 'Collected (INR)', 'Payments'],
      ...report.finance.monthlyCollection.map((m) => [
        m.monthKey,
        m.label,
        m.totalRupees,
        m.paymentCount,
      ]),
    ];
    sheets.push({ name: 'Monthly Trends', rows: monthlyRows });

    const duesRows: CellValue[][] = [
      ['Admission #', 'Student', 'Phone', 'Branch', 'Course', 'Batch', 'Pending (INR)', 'Overdue Installments', 'Next Due'],
      ...report.finance.pendingDues.items.map((d) => [
        d.admissionNumber,
        d.studentName,
        d.phone,
        d.branchCode,
        d.courseName,
        d.batchCode,
        d.pendingRupees,
        d.overdueInstallments,
        d.nextDueDate ?? '-',
      ]),
    ];
    sheets.push({ name: 'Pending Dues', rows: duesRows });
  }

  if (report.branchComparison.length > 0) {
    sheets.push({
      name: 'Branch Comparison',
      rows: [
        [
          'Branch Code',
          'Branch Name',
          'Enquiries',
          'Admissions',
          'Conversion (%)',
          'Revenue (INR)',
          'Pending Fees (INR)',
          'Active Students',
          '30d Growth (%)',
          'Attendance (%)',
          'Attention Needed',
        ],
        ...report.branchComparison.map((b) => [
          b.branchCode,
          b.branchName,
          b.enquiriesCount,
          b.admissionsCount,
          b.conversionRatePct,
          b.revenueRupees,
          b.pendingFeesRupees,
          b.activeStudentsCount,
          b.growthPct,
          b.attendanceRatePct,
          b.attentionReason ?? 'Healthy',
        ]),
      ],
    });
  }

  if (report.admissions) {
    const counselorRows: CellValue[][] = [
      [
        'Counselor',
        'Total Inquiries',
        'Handled',
        'Follow-Ups Done',
        'Pending Follow-Ups',
        'Converted',
        'Admissions',
        'Conversion (%)',
        'Fees Collected (INR)',
        'Outstanding Fees (INR)',
      ],
      ...report.admissions.counselorWise.map((c) => [
        c.counselorName,
        c.totalInquiries,
        c.enquiriesHandled,
        c.followUpsCompleted,
        c.pendingFollowUps,
        c.convertedInquiries,
        c.admissionsCount,
        c.conversionRatePct,
        c.feesCollectedRupees,
        c.outstandingFeesRupees,
      ]),
    ];
    sheets.push({ name: 'Counselor Pipeline', rows: counselorRows });

    if (report.admissions.sourceAnalysis.length > 0) {
      sheets.push({
        name: 'Admission Sources',
        rows: [
          ['Source', 'Enquiries', 'Converted', 'Conversion (%)'],
          ...report.admissions.sourceAnalysis.map((s) => [
            s.label,
            s.enquiriesCount,
            s.convertedCount,
            s.conversionRatePct,
          ]),
        ],
      });
    }

    const distRows: CellValue[][] = [
      ['Course Code', 'Course Name', 'Active', 'Completed', 'Dropped', 'Total', 'Share (%)'],
      ...report.admissions.studentDistribution.map((d) => [
        d.courseCode,
        d.courseName,
        d.activeStudents,
        d.completedStudents,
        d.droppedStudents,
        d.totalStudents,
        d.sharePct,
      ]),
    ];
    sheets.push({ name: 'Student Distribution', rows: distRows });
  }

  if (report.attendance) {
    const batchRows: CellValue[][] = [
      ['Batch Code', 'Batch Name', 'Course', 'Branch', 'Faculty', 'Sessions', 'Present', 'Absent', 'Leave', 'Attendance (%)'],
      ...report.attendance.batchWise.map((b) => [
        b.batchCode,
        b.batchName,
        b.courseName,
        b.branchCode,
        b.facultyName,
        b.sessionsCount,
        b.presentCount,
        b.absentCount,
        b.leaveCount,
        b.attendanceRatePct,
      ]),
    ];
    sheets.push({ name: 'Batch Attendance', rows: batchRows });

    const absRows: CellValue[][] = [
      ['Student', 'Email', 'Batch', 'Branch', 'Present', 'Absent', 'Leave', 'Total Sessions', 'Absenteeism (%)'],
      ...report.attendance.studentAbsenteeism.items.map((s) => [
        s.studentName,
        s.email,
        s.batchCode,
        s.branchCode,
        s.presentCount,
        s.absentCount,
        s.leaveCount,
        s.totalSessions,
        s.absenteeismRatePct,
      ]),
    ];
    sheets.push({ name: 'Student Absenteeism', rows: absRows });
  }

  if (report.facultyAnalytics && report.facultyAnalytics.facultyWorkload.length > 0) {
    sheets.push({
      name: 'Faculty Workload',
      rows: [
        ['Faculty', 'Branch', 'Specialization', 'Batches', 'Active Students', 'Syllabus (%)', 'Attendance (%)', 'Hours Done/Planned'],
        ...report.facultyAnalytics.facultyWorkload.map((f) => [
          f.facultyName,
          f.branchCode,
          f.specialization,
          f.assignedBatchesCount,
          f.activeStudentsCount,
          f.avgSyllabusCompletionPct,
          f.avgAttendancePct,
          `${f.totalCompletedHours}/${f.totalPlannedHours}`,
        ]),
      ],
    });
  }

  if (report.studentProgress && report.studentProgress.batchProgress.length > 0) {
    sheets.push({
      name: 'Batch Progress',
      rows: [
        ['Batch Code', 'Batch Name', 'Course', 'Branch', 'Active Students', 'Modules Done/Total', 'Course Completion (%)', 'Attendance (%)'],
        ...report.studentProgress.batchProgress.map((b) => [
          b.batchCode,
          b.batchName,
          b.courseName,
          b.branchCode,
          b.activeStudents,
          `${b.syllabusModulesCompleted}/${b.syllabusModulesTotal}`,
          b.courseCompletionPct,
          b.attendanceRatePct,
        ]),
      ],
    });
  }

  return buildWorkbookBuffer(sheets);
}
