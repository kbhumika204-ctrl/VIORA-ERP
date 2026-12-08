'use client';

import * as React from 'react';
import { TopRightWaveBackdrop } from '@/components/icons3d/ClayIllustrations';
import { BreadcrumbItem, Breadcrumbs } from './Breadcrumbs';
import { GlobalSearchModal } from './GlobalSearchModal';
import { ErpNavId } from './navigation-config';
import { Sidebar } from './Sidebar';
import { BranchOption, NotificationItem, TopNav } from './TopNav';

export interface ErpShellProps {
  activeNavId: ErpNavId;
  onSelectNav: (navId: ErpNavId) => void;
  breadcrumbs: BreadcrumbItem[];
  branches: BranchOption[];
  selectedBranchId: string;
  onSelectBranch: (branchId: string) => void;
  notifications?: NotificationItem[];
  children: React.ReactNode;
}

export function ErpShell({
  activeNavId,
  onSelectNav,
  breadcrumbs,
  branches,
  selectedBranchId,
  onSelectBranch,
  notifications,
  children,
}: ErpShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="relative flex min-h-screen overflow-x-hidden lg:gap-5 lg:px-4">
      <TopRightWaveBackdrop />

      <Sidebar
        activeNavId={activeNavId}
        onSelectNav={onSelectNav}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col px-4 py-4 sm:px-6 lg:px-2 lg:py-5">
        <div className="mx-auto w-full max-w-[1320px] space-y-5">
          <TopNav
            onOpenMobileSidebar={() => setMobileOpen(true)}
            onOpenSearch={() => setSearchOpen(true)}
            branches={branches}
            selectedBranchId={selectedBranchId}
            onSelectBranch={onSelectBranch}
            notifications={notifications}
          />

          <Breadcrumbs items={breadcrumbs} />

          <main className="space-y-5 pb-6">{children}</main>
        </div>
      </div>

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectNav={onSelectNav}
      />
    </div>
  );
}
