'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ClayGradCapIcon } from '@/components/icons3d/ClayIllustrations';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { cn } from '@/lib/utils';
import { ErpNavId, getVisibleNavItems } from './navigation-config';

export interface SidebarProps {
  activeNavId: ErpNavId;
  onSelectNav: (navId: ErpNavId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeNavId,
  onSelectNav,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { session } = useAuth();
  const { t } = useI18n();
  const visibleItems = React.useMemo(
    () => getVisibleNavItems(session?.user.roleCode),
    [session?.user.roleCode],
  );

  const renderContent = (isCollapsed: boolean) => (
    <div className="erp-sidebar-3d relative flex h-full flex-col justify-between overflow-hidden rounded-r-[28px] text-white lg:rounded-[30px]">
      {/* Subtle bottom-left gold & sage ribbon matching corporate reference */}
      <svg
        viewBox="0 0 220 90"
        className="pointer-events-none absolute bottom-0 left-0 z-0 h-20 w-full opacity-90"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0,90 L0,44 C55,62 115,38 175,90 Z"
          fill="rgba(217, 165, 33, 0.28)"
        />
        <path
          d="M0,90 L0,64 C48,74 96,58 145,90 Z"
          fill="#fbf8ef"
          fillOpacity="0.14"
        />
      </svg>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {/* Top 3D Graduation Cap + Brand */}
        <div
          className={cn(
            'relative flex shrink-0 flex-col items-center px-4 pt-5 pb-3 text-center',
            isCollapsed && 'px-2 pt-4',
          )}
        >
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="absolute top-3 right-3 rounded-lg p-1.5 text-white/80 hover:bg-white/15 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>

          <ClayGradCapIcon className={isCollapsed ? 'h-10 w-10' : 'h-14 w-14'} />
          {!isCollapsed ? (
            <h2 className="mt-1.5 text-base leading-tight font-extrabold tracking-tight text-white drop-shadow-sm">
              {t.brandName}
            </h2>
          ) : null}
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Primary Sidebar Navigation"
          className="flex-1 overflow-y-auto px-3 py-2"
        >
          <ul className="space-y-1">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const active = activeNavId === item.id;
              const label = t.nav[item.id];
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    title={isCollapsed ? label : undefined}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      onSelectNav(item.id);
                      onCloseMobile();
                    }}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[13px] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-white',
                      isCollapsed && 'justify-center px-2',
                      active
                        ? 'bg-gradient-to-r from-[var(--lime2)] to-[var(--lime)] font-extrabold text-[var(--g900)] shadow-md'
                        : 'font-semibold text-white/90 hover:bg-white/10 hover:text-white',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!isCollapsed ? (
                      <span className="flex-1 truncate">{label}</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {/* Bottom Brand Motto + Gold/Green Corner Accent + Collapse Button */}
      <div className="relative z-10 flex flex-col items-center px-3 pb-3">
        {!isCollapsed ? (
          <div className="mb-3 select-none text-center font-serif italic leading-snug tracking-wide text-white/90">
            <p className="text-base font-semibold">Learn</p>
            <p className="text-base font-semibold text-[var(--gold2)]">Grow</p>
            <p className="text-base font-semibold text-[var(--lime2)]">Succeed</p>
          </div>
        ) : null}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={
            isCollapsed ? t.topbar.expandSidebar : t.topbar.collapseSidebar
          }
          className="mt-1 hidden w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/85 transition-colors hover:bg-white/20 lg:flex"
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <>
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.topbar.collapseSidebar}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={cn(
          'sticky top-4 hidden h-[calc(100vh-2rem)] shrink-0 transition-[width] duration-200 lg:block',
          collapsed ? 'w-20' : 'w-56',
        )}
      >
        {renderContent(collapsed)}
      </aside>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex bg-black/45 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
        >
          <aside
            className="h-full w-64"
            onClick={(e) => e.stopPropagation()}
          >
            {renderContent(false)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
