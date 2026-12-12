'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { OpeningLoginPage } from '@/components/auth/OpeningLoginPage';
import {
  AttendanceOverviewCard,
  CalendarCard,
  CourseEnrollmentCard,
  KpiCard3D,
  MotivationBannerCard,
  QuickActionsCard,
  RecentActivitiesCard,
  type ActivityFeedItem,
} from '@/components/dashboard';
import {
  ClayDiplomaCapIcon,
  ClayStudentsGroupIcon,
  ClayWalletCoinsIcon,
} from '@/components/icons3d/ClayIllustrations';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import type { InquiryItem } from '@/components/phase4/types';
import {
  BranchOption,
  canAccessNavItem,
  ErpNavId,
  ErpShell,
  type NotificationItem,
} from '@/components/shell';
import { CardSkeleton, EmptyState } from '@/components/ui';
import { hasPermission } from '@/lib/utils';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';

const ModuleLoader = () => (
  <div className="grid gap-4 sm:grid-cols-2">
    <CardSkeleton />
    <CardSkeleton />
  </div>
);

const BranchesManagementPage = dynamic(
  () =>
    import('@/components/phase3/BranchesManagementPage').then(
      (m) => m.BranchesManagementPage,
    ),
  { loading: ModuleLoader },
);
const CoursesManagementPage = dynamic(
  () =>
    import('@/components/phase3/CoursesManagementPage').then(
      (m) => m.CoursesManagementPage,
    ),
  { loading: ModuleLoader },
);
const BatchesManagementPage = dynamic(
  () =>
    import('@/components/phase3/BatchesManagementPage').then(
      (m) => m.BatchesManagementPage,
    ),
  { loading: ModuleLoader },
);
const FacultyManagementPage = dynamic(
  () =>
    import('@/components/phase3/FacultyManagementPage').then(
      (m) => m.FacultyManagementPage,
    ),
  { loading: ModuleLoader },
);
const StudentsManagementPage = dynamic(
  () =>
    import('@/components/phase3/StudentsManagementPage').then(
      (m) => m.StudentsManagementPage,
    ),
  { loading: ModuleLoader },
);
const CrmInquiriesPage = dynamic(
  () =>
    import('@/components/phase4/CrmInquiriesPage').then(
      (m) => m.CrmInquiriesPage,
    ),
  { loading: ModuleLoader },
);
const AdmissionsManagementPage = dynamic(
  () =>
    import('@/components/phase4/AdmissionsManagementPage').then(
      (m) => m.AdmissionsManagementPage,
    ),
  { loading: ModuleLoader },
);
const FeesManagementPage = dynamic(
  () =>
    import('@/components/phase5/FeesManagementPage').then(
      (m) => m.FeesManagementPage,
    ),
  { loading: ModuleLoader },
);
const AttendanceFacultyPage = dynamic(
  () =>
    import('@/components/phase6/AttendanceFacultyPage').then(
      (m) => m.AttendanceFacultyPage,
    ),
  { loading: ModuleLoader },
);
const StudentPortalPage = dynamic(
  () =>
    import('@/components/phase7/StudentPortalPage').then(
      (m) => m.StudentPortalPage,
    ),
  { loading: ModuleLoader },
);
const ReportsBiPage = dynamic(
  () =>
    import('@/components/phase8/ReportsBiPage').then((m) => m.ReportsBiPage),
  { loading: ModuleLoader },
);
const NotificationsRemindersPage = dynamic(
  () =>
    import('@/components/phase9/NotificationsRemindersPage').then(
      (m) => m.NotificationsRemindersPage,
    ),
  { loading: ModuleLoader },
);
const CertificatesManagementPage = dynamic(
  () =>
    import('@/components/phase9/CertificatesManagementPage').then(
      (m) => m.CertificatesManagementPage,
    ),
  { loading: ModuleLoader },
);
const FaqsPage = dynamic(
  () => import('@/components/faq/FaqsPage').then((m) => m.FaqsPage),
  { loading: ModuleLoader },
);
const PhaseOneSettingsPanel = dynamic(
  () =>
    import('@/components/settings/PhaseOneSettingsPanel').then(
      (m) => m.PhaseOneSettingsPanel,
    ),
  { loading: ModuleLoader },
);

interface AuditApiResponse {
  items: Array<{
    id: string;
    action: string;
    resourceType: string;
    createdAt: string;
  }>;
}

interface AcademicSummaryResponse {
  totalStudents: number;
  totalEnrollments: number;
  feeCollectedTotal: number;
  feeAgreedTotal: number;
  activeCoursesCount: number;
  totalBatchesCount: number;
  activeBatchesCount: number;
  courseEnrollment: Array<{ code: string; count: number }>;
}

const EMPTY_SUMMARY: AcademicSummaryResponse = {
  totalStudents: 0,
  totalEnrollments: 0,
  feeCollectedTotal: 0,
  feeAgreedTotal: 0,
  activeCoursesCount: 0,
  totalBatchesCount: 0,
  activeBatchesCount: 0,
  courseEnrollment: [],
};

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 60_000),
  );
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function ErpWorkspace() {
  const { session, ready, logout, apiFetch } = useAuth();
  const { t } = useI18n();

  const [activeNav, setActiveNav] = React.useState<ErpNavId>('dashboard');
  const [selectedCourseFilter, setSelectedCourseFilter] =
    React.useState<string>('ALL');
  const [settingsTab, setSettingsTab] = React.useState<
    'users' | 'roles' | 'branches' | 'audit'
  >('users');
  const [pendingConversionInquiry, setPendingConversionInquiry] =
    React.useState<InquiryItem | null>(null);
  const [branches, setBranches] = React.useState<BranchOption[]>([]);
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>('ALL');
  const [recentActivities, setRecentActivities] = React.useState<
    ActivityFeedItem[]
  >([]);
  const [summary, setSummary] =
    React.useState<AcademicSummaryResponse>(EMPTY_SUMMARY);
  const [attendanceOverview, setAttendanceOverview] = React.useState<{
    presentCount: number;
    absentCount: number;
  }>({ presentCount: 0, absentCount: 0 });
  const [topNotifications, setTopNotifications] = React.useState<
    NotificationItem[]
  >([]);

  const canManageSettings = canAccessNavItem(
    'settings',
    session?.user.roleCode,
  );

  const loadWorkspaceMeta = React.useCallback(async () => {
    if (!session) return;
    try {
      const branchQuery =
        selectedBranchId !== 'ALL' ? `?branchId=${selectedBranchId}` : '';

      const canReadAtt = hasPermission(
        session.user.permissions,
        'attendance:read',
      );
      const canReadOwnAtt = hasPermission(
        session.user.permissions,
        'attendance:read:own',
      );

      const [bRes, sRes, aRes, attRes, notifRes] = await Promise.allSettled([
        apiFetch<BranchOption[]>('/branches'),
        apiFetch<AcademicSummaryResponse>(`/academics/summary${branchQuery}`),
        canManageSettings
          ? apiFetch<AuditApiResponse>('/audit?limit=4')
          : Promise.resolve(null),
        canReadAtt
          ? apiFetch<{ presentCount: number; absentCount: number }>(
              `/attendance/reports${branchQuery}`,
            )
          : canReadOwnAtt
            ? apiFetch<{ presentCount: number; absentCount: number }>(
                '/attendance/my-attendance',
              )
            : Promise.resolve(null),
        apiFetch<{
          items: Array<{
            id: string;
            title: string;
            createdAt: string;
            isRead: boolean;
          }>;
        }>('/notifications?pageSize=8'),
      ]);

      if (bRes.status === 'fulfilled' && Array.isArray(bRes.value)) {
        setBranches(bRes.value);
        if (bRes.value.length === 1 && bRes.value[0]) {
          setSelectedBranchId(bRes.value[0].id);
        }
      }

      if (sRes.status === 'fulfilled' && sRes.value) {
        setSummary(sRes.value);
      } else {
        setSummary(EMPTY_SUMMARY);
      }

      if (
        aRes.status === 'fulfilled' &&
        aRes.value &&
        'items' in aRes.value
      ) {
        setRecentActivities(
          aRes.value.items.map((item) => ({
            id: item.id,
            title: `${item.action} (${item.resourceType})`,
            timeAgo: formatRelativeTime(item.createdAt),
          })),
        );
      } else {
        setRecentActivities([]);
      }

      if (attRes.status === 'fulfilled' && attRes.value) {
        setAttendanceOverview({
          presentCount: attRes.value.presentCount ?? 0,
          absentCount: attRes.value.absentCount ?? 0,
        });
      } else {
        setAttendanceOverview({ presentCount: 0, absentCount: 0 });
      }

      if (
        notifRes.status === 'fulfilled' &&
        notifRes.value &&
        Array.isArray(notifRes.value.items)
      ) {
        setTopNotifications(
          notifRes.value.items.map((n) => ({
            id: n.id,
            title: n.title,
            time: formatRelativeTime(n.createdAt),
            read: n.isRead,
          })),
        );
      } else {
        setTopNotifications([]);
      }
    } catch {
      // Handled gracefully with empty states
    }
  }, [session, apiFetch, canManageSettings, selectedBranchId]);

  React.useEffect(() => {
    void loadWorkspaceMeta();
  }, [loadWorkspaceMeta]);

  const handleSelectNav = (navId: ErpNavId) => {
    if (navId === 'logout') {
      void logout();
      setActiveNav('dashboard');
      return;
    }
    if (navId === 'settings') {
      setSettingsTab('users');
    }
    if (navId === 'batches') {
      setSelectedCourseFilter('ALL');
    }
    setActiveNav(navId);
  };

  if (!ready) {
    return (
      <div className="mx-auto grid max-w-6xl gap-5 p-8 sm:grid-cols-3">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (!session) {
    return <OpeningLoginPage onAuthenticated={() => setActiveNav('dashboard')} />;
  }

  return (
    <ErpShell
      activeNavId={activeNav}
      onSelectNav={handleSelectNav}
      branches={branches}
      selectedBranchId={selectedBranchId}
      onSelectBranch={setSelectedBranchId}
      notifications={topNotifications}
      breadcrumbs={[
        {
          label: session.tenant.name,
          onClick: () => setActiveNav('dashboard'),
        },
        { label: t.nav[activeNav] },
      ]}
    >
      {activeNav === 'dashboard' && session.user.roleCode === 'STUDENT' ? (
        <StudentPortalPage key="student-dashboard" initialTab="overview" />
      ) : activeNav === 'student_portal' &&
        canAccessNavItem('student_portal', session.user.roleCode) ? (
        <StudentPortalPage key="student-portal" initialTab="assignments" />
      ) : activeNav === 'lms' &&
        canAccessNavItem('lms', session.user.roleCode) ? (
        <StudentPortalPage key="student-lms" initialTab="lms" />
      ) : activeNav === 'dashboard' ? (
        <div className="space-y-5">
          {/* Row 1: Three Signature 3D KPI Cards (Live Database Counts) */}
          <div className="grid gap-5 md:grid-cols-3">
            <KpiCard3D
              variant="cobalt"
              value={summary.totalStudents.toLocaleString()}
              label={t.dashboard.totalStudents}
              artwork={<ClayStudentsGroupIcon className="h-14 w-16" />}
              onAction={
                canAccessNavItem('batches', session.user.roleCode)
                  ? () => setActiveNav('batches')
                  : undefined
              }
            />
            <KpiCard3D
              variant="navy"
              value={summary.totalEnrollments.toLocaleString()}
              label={t.dashboard.totalAdmissions}
              artwork={<ClayDiplomaCapIcon className="h-14 w-16" />}
              onAction={
                canAccessNavItem('admissions', session.user.roleCode)
                  ? () => setActiveNav('admissions')
                  : canAccessNavItem('batches', session.user.roleCode)
                    ? () => setActiveNav('batches')
                    : undefined
              }
            />
            <KpiCard3D
              variant="white"
              value={`₹ ${summary.feeCollectedTotal.toLocaleString('en-IN')}`}
              label={t.dashboard.feeCollection}
              artwork={<ClayWalletCoinsIcon className="h-14 w-16" />}
              onAction={
                canAccessNavItem('fees', session.user.roleCode)
                  ? () => setActiveNav('fees')
                  : canAccessNavItem('branches', session.user.roleCode)
                    ? () => setActiveNav('branches')
                    : undefined
              }
            />
          </div>

          {/* Row 2: Attendance Overview + Quick Actions + Learn Today Lead Tomorrow */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <AttendanceOverviewCard
                presentCount={attendanceOverview.presentCount}
                absentCount={attendanceOverview.absentCount}
              />
            </div>
            <div className="lg:col-span-4">
              <QuickActionsCard onSelectAction={handleSelectNav} />
            </div>
            <div className="lg:col-span-3">
              <MotivationBannerCard />
            </div>
          </div>

          {/* Row 3: Course Enrollment (live) + Recent Activities (live Audit) + Calendar */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <CourseEnrollmentCard courses={summary.courseEnrollment} />
            </div>
            <div className="lg:col-span-4">
              <RecentActivitiesCard
                activities={recentActivities}
                onViewAll={
                  canManageSettings
                    ? () => {
                        setSettingsTab('audit');
                        setActiveNav('settings');
                      }
                    : undefined
                }
              />
            </div>
            <div className="lg:col-span-4">
              <CalendarCard />
            </div>
          </div>
        </div>
      ) : activeNav === 'branches' &&
        canAccessNavItem('branches', session.user.roleCode) ? (
        <BranchesManagementPage
          onBranchesChanged={() => void loadWorkspaceMeta()}
        />
      ) : activeNav === 'courses' ? (
        <CoursesManagementPage
          onOpenCourseBatches={
            canAccessNavItem('batches', session.user.roleCode)
              ? (courseId) => {
                  setSelectedCourseFilter(courseId);
                  setActiveNav('batches');
                }
              : undefined
          }
        />
      ) : activeNav === 'batches' &&
        canAccessNavItem('batches', session.user.roleCode) ? (
        <BatchesManagementPage initialCourseFilter={selectedCourseFilter} />
      ) : activeNav === 'faculty' &&
        canAccessNavItem('faculty', session.user.roleCode) ? (
        <FacultyManagementPage />
      ) : activeNav === 'inquiries' &&
        canAccessNavItem('inquiries', session.user.roleCode) ? (
        <CrmInquiriesPage
          onConvertToAdmission={(inq) => {
            setPendingConversionInquiry(inq);
            setActiveNav('admissions');
          }}
        />
      ) : activeNav === 'admissions' &&
        canAccessNavItem('admissions', session.user.roleCode) ? (
        <AdmissionsManagementPage
          initialInquiry={pendingConversionInquiry}
          onClearInitialInquiry={() => setPendingConversionInquiry(null)}
          onAdmissionChanged={() => void loadWorkspaceMeta()}
        />
      ) : activeNav === 'fees' &&
        canAccessNavItem('fees', session.user.roleCode) ? (
        <FeesManagementPage />
      ) : activeNav === 'attendance' &&
        canAccessNavItem('attendance', session.user.roleCode) ? (
        <AttendanceFacultyPage
          onAttendanceChanged={() => void loadWorkspaceMeta()}
        />
      ) : activeNav === 'reports' &&
        canAccessNavItem('reports', session.user.roleCode) ? (
        <ReportsBiPage />
      ) : activeNav === 'notifications' ? (
        <NotificationsRemindersPage
          onNavigate={handleSelectNav}
          onNotificationsUpdated={() => void loadWorkspaceMeta()}
        />
      ) : activeNav === 'certificates' &&
        canAccessNavItem('certificates', session.user.roleCode) ? (
        <CertificatesManagementPage />
      ) : activeNav === 'faqs' ? (
        <FaqsPage />
      ) : activeNav === 'settings' && canManageSettings ? (
        <PhaseOneSettingsPanel
          initialTab={settingsTab}
          onBranchesChanged={() => void loadWorkspaceMeta()}
        />
      ) : activeNav === 'students' ? (
        <StudentsManagementPage
          onOpenAdmissions={
            canAccessNavItem('admissions', session.user.roleCode)
              ? () => setActiveNav('admissions')
              : undefined
          }
          onOpenBatches={
            canAccessNavItem('batches', session.user.roleCode)
              ? () => {
                  setSelectedCourseFilter('ALL');
                  setActiveNav('batches');
                }
              : undefined
          }
          onStudentsChanged={() => void loadWorkspaceMeta()}
        />
      ) : (
        <SurfaceCard elevation="pop">
          <EmptyState
            title={t.nav[activeNav]}
            description={
              canManageSettings
                ? 'This module is scheduled for the upcoming phase. Phase 3 Branches, Courses, Batches, Faculty, Staff, Roles, and Audit Logs are live now.'
                : 'This module is scheduled for the upcoming feature release. Contact your institute administrator if you need immediate assistance.'
            }
            actionLabel={canManageSettings ? t.nav.branches : t.nav.dashboard}
            onAction={() =>
              setActiveNav(canManageSettings ? 'branches' : 'dashboard')
            }
          />
          {canManageSettings ? (
            <div className="mt-4 flex justify-center">
              <DimensionalButton
                variant="cream"
                size="sm"
                onClick={() => setActiveNav('dashboard')}
              >
                Back to {t.nav.dashboard}
              </DimensionalButton>
            </div>
          ) : null}
        </SurfaceCard>
      )}
    </ErpShell>
  );
}
