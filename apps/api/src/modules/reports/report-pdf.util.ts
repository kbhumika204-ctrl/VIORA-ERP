import type { ReportsOverviewResponse } from './reports.types';

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function formatInr(rupees: number): string {
  return `INR ${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Generates a clean multi-page A4 PDF-1.4 Business Intelligence Executive Report
 * in memory using built-in Type1 Helvetica / Helvetica-Bold fonts.
 */
export function buildReportPdf(report: ReportsOverviewResponse): Buffer {
  const pages: string[][] = [[]];
  let currentY = 740;

  const currentPage = () => pages[pages.length - 1]!;

  const ensureSpace = (needed: number) => {
    if (currentY - needed < 56) {
      pages.push([]);
      currentY = 775;
    }
  };

  const textLine = (
    font: 'F1' | 'F2',
    size: number,
    x: number,
    y: number,
    value: string,
    rgb = '0.06 0.23 0.18',
  ) => {
    currentPage().push(
      `BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x} ${y} Tm (${escapePdfText(value)}) Tj ET`,
    );
  };

  const sectionHeading = (title: string) => {
    ensureSpace(34);
    currentPage().push(`0.98 0.97 0.94 rg 36 ${currentY - 6} 523 20 re f`);
    currentPage().push(`0.85 0.65 0.13 rg 36 ${currentY - 6} 4 20 re f`);
    textLine('F2', 11, 46, currentY, title, '0.06 0.23 0.18');
    currentY -= 26;
  };

  const kvLine = (label: string, value: string) => {
    ensureSpace(16);
    textLine('F2', 9, 44, currentY, label, '0.25 0.35 0.31');
    textLine('F1', 9, 230, currentY, value, '0.06 0.23 0.18');
    currentY -= 15;
  };

  // Cover banner on Page 1
  currentPage().push('0.06 0.23 0.18 rg 36 742 523 64 re f');
  currentPage().push('0.85 0.65 0.13 rg 36 742 523 3 re f');
  textLine('F2', 15, 50, 782, `${report.tenantName} — Executive BI Report`, '1 1 1');
  textLine(
    'F1',
    9,
    50,
    764,
    `Role: ${report.viewerRole} | Scope: ${report.scopeDescription}`,
    '0.96 0.84 0.48',
  );
  textLine(
    'F1',
    8,
    50,
    750,
    `Generated: ${report.generatedAt.slice(0, 19).replace('T', ' ')} UTC | Date Filter: ${report.filters.dateFrom ?? 'All'} to ${report.filters.dateTo ?? 'All'}`,
    '0.9 0.95 0.92',
  );
  currentY = 720;

  if (report.executiveOverview) {
    sectionHeading('0. Centralized Executive Overview');
    kvLine(
      'Branches & Students:',
      `${report.executiveOverview.totalBranches} branches | ${report.executiveOverview.totalStudents} active students`,
    );
    kvLine(
      'Enquiries & Admissions:',
      `${report.executiveOverview.totalEnquiries} enquiries | ${report.executiveOverview.totalAdmissions} admissions (${report.executiveOverview.overallConversionRatePct}% conversion)`,
    );
    kvLine(
      'Revenue & Pending:',
      `Revenue ${formatInr(report.executiveOverview.totalRevenueRupees)} | Pending ${formatInr(report.executiveOverview.pendingFeesRupees)}`,
    );
    kvLine(
      'Average Attendance:',
      `${report.executiveOverview.averageAttendancePct}%`,
    );
    currentY -= 6;
  }

  if (report.branchComparison.length > 0) {
    sectionHeading('0B. Branch-Wise Comparison');
    for (const b of report.branchComparison.slice(0, 10)) {
      kvLine(
        `  ${b.branchCode} — ${b.branchName}`,
        `Enq: ${b.enquiriesCount} | Adm: ${b.admissionsCount} (${b.conversionRatePct}%) | Rev: ${formatInr(b.revenueRupees)} | Att: ${b.attendanceRatePct}%`,
      );
    }
    currentY -= 6;
  }

  if (report.finance) {
    sectionHeading('1. Financial Collection & Pending Dues');
    kvLine('Total Collection:', formatInr(report.finance.totalCollectionRupees));
    kvLine('Today Collection:', formatInr(report.finance.todayCollectionRupees));
    kvLine('Monthly Collection:', formatInr(report.finance.monthlyCollectionRupees));
    kvLine('Pending Fees:', formatInr(report.finance.pendingFeesRupees));
    kvLine(
      'Overdue Fees:',
      `${formatInr(report.finance.overdueFeesRupees)} (${report.finance.overdueInstallmentsCount} installments)`,
    );

    if (report.finance.branchWiseCollection.length > 0) {
      currentY -= 6;
      ensureSpace(24);
      textLine('F2', 9, 44, currentY, 'Branch-Wise Collection:', '0.08 0.32 0.24');
      currentY -= 14;
      for (const b of report.finance.branchWiseCollection.slice(0, 10)) {
        kvLine(
          `  ${b.branchCode} — ${b.branchName}`,
          `Collected ${formatInr(b.totalRupees)} | Pending ${formatInr(b.pendingRupees)} (${b.paymentCount} txns)`,
        );
      }
    }

    if (report.finance.courseWiseCollection.length > 0) {
      currentY -= 6;
      ensureSpace(24);
      textLine('F2', 9, 44, currentY, 'Course-Wise Collection:', '0.08 0.32 0.24');
      currentY -= 14;
      for (const c of report.finance.courseWiseCollection.slice(0, 10)) {
        kvLine(
          `  ${c.courseCode} — ${c.courseName}`,
          `Collected ${formatInr(c.totalRupees)} | Pending ${formatInr(c.pendingRupees)} (${c.admissionCount} adm)`,
        );
      }
    }

    if (report.finance.pendingDues.items.length > 0) {
      currentY -= 6;
      ensureSpace(24);
      textLine('F2', 9, 44, currentY, 'Top Pending Dues (Current Page):', '0.08 0.32 0.24');
      currentY -= 14;
      for (const d of report.finance.pendingDues.items.slice(0, 10)) {
        kvLine(
          `  ${d.admissionNumber} (${d.studentName})`,
          `${formatInr(d.pendingRupees)} | ${d.courseName} | Overdue: ${d.overdueInstallments}`,
        );
      }
    }
  }

  if (report.admissions) {
    currentY -= 6;
    sectionHeading('2. Admissions, Inquiry Funnel & Student Distribution');
    kvLine(
      'Inquiries:',
      `${report.admissions.totalInquiries} total (${report.admissions.openInquiries} open, ${report.admissions.convertedInquiries} converted, ${report.admissions.lostInquiries} lost)`,
    );
    kvLine(
      'Conversion Ratio:',
      `${report.admissions.conversionRatioPct}%`,
    );
    kvLine(
      'Admissions:',
      `${report.admissions.totalAdmissions} total (${report.admissions.confirmedAdmissions} confirmed, ${report.admissions.pendingDocsAdmissions} pending docs, ${report.admissions.cancelledAdmissions} cancelled)`,
    );

    if (report.admissions.counselorWise.length > 0) {
      currentY -= 6;
      ensureSpace(24);
      textLine('F2', 9, 44, currentY, 'Counselor-Wise Performance:', '0.08 0.32 0.24');
      currentY -= 14;
      for (const c of report.admissions.counselorWise.slice(0, 10)) {
        kvLine(
          `  ${c.counselorName}`,
          `Inquiries: ${c.totalInquiries} | Converted: ${c.convertedInquiries} | Adm: ${c.admissionsCount} (${c.conversionRatePct}%)`,
        );
      }
    }
  }

  if (report.attendance) {
    currentY -= 6;
    sectionHeading('3. Attendance & Absenteeism Analytics');
    kvLine(
      'Overall Attendance:',
      `${report.attendance.overallAttendancePct}% (${report.attendance.totalSessions} sessions, ${report.attendance.totalMarkedRecords} marks)`,
    );
    kvLine(
      'Breakdown:',
      `Present: ${report.attendance.presentCount} | Absent: ${report.attendance.absentCount} | Leave: ${report.attendance.leaveCount}`,
    );

    if (report.attendance.batchWise.length > 0) {
      currentY -= 6;
      ensureSpace(24);
      textLine('F2', 9, 44, currentY, 'Batch-Wise Attendance:', '0.08 0.32 0.24');
      currentY -= 14;
      for (const b of report.attendance.batchWise.slice(0, 12)) {
        kvLine(
          `  ${b.batchCode} — ${b.batchName}`,
          `${b.attendanceRatePct}% (${b.presentCount}P / ${b.absentCount}A / ${b.leaveCount}L across ${b.sessionsCount} sessions)`,
        );
      }
    }

    if (report.attendance.studentAbsenteeism.items.length > 0) {
      currentY -= 6;
      ensureSpace(24);
      textLine('F2', 9, 44, currentY, 'Student Absenteeism (Current Page):', '0.08 0.32 0.24');
      currentY -= 14;
      for (const s of report.attendance.studentAbsenteeism.items.slice(0, 10)) {
        kvLine(
          `  ${s.studentName} (${s.batchCode})`,
          `${s.absenteeismRatePct}% absent (${s.absentCount}/${s.totalSessions} sessions)`,
        );
      }
    }
  }

  // Assemble multi-page PDF-1.4
  const objects: string[] = [];
  const pageObjectIds: number[] = [];

  // 1: Catalog, 2: Pages, 3: F1, 4: F2
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(''); // placeholder for Pages
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

  pages.forEach((streamLines, idx) => {
    streamLines.push(
      `BT /F1 8 Tf 0.45 0.5 0.48 rg 1 0 0 1 36 28 Tm (${escapePdfText(`Computer Institute ERP - Page ${idx + 1} of ${pages.length}`)}) Tj ET`,
    );
    const stream = streamLines.join('\n');
    const contentObjId = objects.length + 1;
    const pageObjId = objects.length + 2;
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
    );
    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );
    pageObjectIds.push(pageObjId);
  });

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjectIds.length} >>\nendobj\n`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}
