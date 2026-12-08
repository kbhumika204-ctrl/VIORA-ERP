export * from './rbac';

export const ERP_MODULES = [
  'auth',
  'users',
  'roles',
  'branches',
  'academics',
  'crm',
  'admissions',
  'fees',
  'attendance',
  'faculty',
  'lms',
  'assessments',
  'certificates',
  'reports',
  'notifications',
  'audit',
] as const;

export type ErpModuleName = (typeof ERP_MODULES)[number];

export const QUEUE_NAMES = {
  NOTIFICATIONS: 'notifications',
  REPORTS: 'reports',
  CERTIFICATES: 'certificates',
} as const;

export interface HealthStatusResponse {
  status: 'ok' | 'degraded';
  service: string;
  phase: string;
  timestamp: string;
  modules: readonly ErpModuleName[];
}
