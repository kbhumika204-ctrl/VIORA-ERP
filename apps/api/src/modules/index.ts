import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { RolesModule } from './roles/roles.module';
import { BranchesModule } from './branches/branches.module';
import { AcademicsModule } from './academics/academics.module';
import { CrmModule } from './crm/crm.module';
import { AdmissionsModule } from './admissions/admissions.module';
import { FeesModule } from './fees/fees.module';
import { AttendanceModule } from './attendance/attendance.module';
import { FacultyModule } from './faculty/faculty.module';
import { LmsModule } from './lms/lms.module';
import { AssessmentsModule } from './assessments/assessments.module';
import { CertificatesModule } from './certificates/certificates.module';
import { ReportsModule } from './reports/reports.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuditModule } from './audit/audit.module';

export const ERP_DOMAIN_MODULES = [
  AuthModule,
  UsersModule,
  RolesModule,
  BranchesModule,
  AcademicsModule,
  CrmModule,
  AdmissionsModule,
  FeesModule,
  AttendanceModule,
  FacultyModule,
  LmsModule,
  AssessmentsModule,
  CertificatesModule,
  ReportsModule,
  NotificationsModule,
  AuditModule,
] as const;

export {
  AuthModule,
  UsersModule,
  RolesModule,
  BranchesModule,
  AcademicsModule,
  CrmModule,
  AdmissionsModule,
  FeesModule,
  AttendanceModule,
  FacultyModule,
  LmsModule,
  AssessmentsModule,
  CertificatesModule,
  ReportsModule,
  NotificationsModule,
  AuditModule,
};
