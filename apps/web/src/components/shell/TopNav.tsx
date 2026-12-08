'use client';

import * as React from 'react';
import {
  Bell,
  Building2,
  CheckCheck,
  ChevronDown,
  Globe,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  UserCircle2,
} from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useErpTheme } from '@/providers/ThemeProvider';
import { cn } from '@/lib/utils';

export interface BranchOption {
  id: string;
  name: string;
  code: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  time: string;
  read: boolean;
}

export interface TopNavProps {
  onOpenMobileSidebar: () => void;
  onOpenSearch: () => void;
  branches: BranchOption[];
  selectedBranchId: string;
  onSelectBranch: (branchId: string) => void;
  notifications?: NotificationItem[];
}

export function TopNav({
  onOpenMobileSidebar,
  onOpenSearch,
  branches,
  selectedBranchId,
  onSelectBranch,
  notifications: initialNotifications = [],
}: TopNavProps) {
  const { session, logout } = useAuth();
  const { locale, t, toggleLocale } = useI18n();
  const { theme, toggleTheme } = useErpTheme();

  const [branchOpen, setBranchOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [notifFilter, setNotifFilter] = React.useState<'all' | 'unread'>('all');
  const [notifications, setNotifications] =
    React.useState<NotificationItem[]>(initialNotifications);
  const [profileOpen, setProfileOpen] = React.useState(false);

  const branchRef = React.useRef<HTMLDivElement>(null);
  const notifRef = React.useRef<HTMLDivElement>(null);
  const profileRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setNotifications(initialNotifications);
  }, [initialNotifications]);

  React.useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (branchRef.current && !branchRef.current.contains(e.target as Node)) {
        setBranchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (
        profileRef.current &&
        !profileRef.current.contains(e.target as Node)
      ) {
        setProfileOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBranchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const currentBranchLabel =
    selectedBranchId === 'ALL'
      ? branches[0]?.name ?? t.topbar.allBranches
      : branches.find((b) => b.id === selectedBranchId)?.name ??
        session?.branch?.name ??
        t.topbar.allBranches;

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visibleNotifs =
    notifFilter === 'unread'
      ? notifications.filter((n) => !n.read)
      : notifications;

  return (
    <header className="relative z-30 flex flex-wrap items-center justify-between gap-4 pb-2">
      {/* Left: Mobile Menu Button + "Welcome Back!" Display Title */}
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label={t.topbar.openMenu}
          className="mt-1 flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] text-[var(--erp-ink)] shadow-[var(--erp-shadow-btn-cream)] hover:text-[var(--erp-purple)] lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--erp-purple-deep)] dark:text-[var(--erp-ink)] sm:text-[32px] sm:leading-tight">
            {t.welcomeTitle}
          </h1>
          <p className="text-xs font-semibold tracking-wide text-[var(--erp-ink-muted)] sm:text-sm">
            {t.welcomeSubtitle}
          </p>
        </div>
      </div>

      {/* Right: Floating 3D Cream Pill Controls (matching reference image) */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Branch Pill Dropdown */}
        <div ref={branchRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setBranchOpen((v) => !v);
              setNotifOpen(false);
              setProfileOpen(false);
            }}
            className="inline-flex h-11 items-center gap-2 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] px-4 text-xs font-bold text-[var(--erp-ink)] shadow-[var(--erp-shadow-btn-cream)] transition-transform active:translate-y-[1px] sm:text-sm"
          >
            <Building2 className="h-4 w-4 text-[var(--erp-purple)]" aria-hidden="true" />
            <span>{currentBranchLabel}</span>
            <ChevronDown className="h-4 w-4 text-[var(--erp-ink-muted)]" aria-hidden="true" />
          </button>

          {branchOpen ? (
            <div className="erp-glass-card absolute right-0 mt-2 w-56 p-2">
              {branches.length > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    onSelectBranch('ALL');
                    setBranchOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold',
                    selectedBranchId === 'ALL'
                      ? 'bg-[var(--erp-purple)] text-white'
                      : 'text-[var(--erp-ink)] hover:bg-[var(--erp-purple-soft)]',
                  )}
                >
                  <span>{t.topbar.allBranches}</span>
                </button>
              ) : null}
              {branches.map((branch) => (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => {
                    onSelectBranch(branch.id);
                    setBranchOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold',
                    selectedBranchId === branch.id
                      ? 'bg-[var(--erp-purple)] text-white'
                      : 'text-[var(--erp-ink)] hover:bg-[var(--erp-purple-soft)]',
                  )}
                >
                  <span className="truncate">{branch.name}</span>
                  <span className="text-[10px] opacity-75">{branch.code}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Search Trigger Pill */}
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label={t.topbar.searchPlaceholder}
          title={`${t.topbar.searchPlaceholder} (${t.topbar.searchShortcut})`}
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] text-[var(--erp-ink)] shadow-[var(--erp-shadow-btn-cream)] hover:text-[var(--erp-purple)]"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Notification Bell Pill */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setBranchOpen(false);
              setProfileOpen(false);
            }}
            aria-expanded={notifOpen}
            aria-label={t.topbar.notifications}
            className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] text-[var(--erp-ink)] shadow-[var(--erp-shadow-btn-cream)] hover:text-[var(--erp-purple)]"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unreadCount > 0 ? (
              <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--lime)] px-1 text-[10px] font-extrabold text-[var(--g900)] shadow">
                {unreadCount}
              </span>
            ) : null}
          </button>

          {notifOpen ? (
            <div className="erp-glass-card absolute right-0 mt-2 w-80 p-4">
              <div className="flex items-center justify-between border-b border-[var(--erp-border-subtle)] pb-2.5">
                <h3 className="text-sm font-bold text-[var(--erp-ink)]">
                  {t.topbar.notifications}
                </h3>
                {notifications.length > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setNotifications((prev) =>
                        prev.map((n) => ({ ...n, read: true })),
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--erp-purple)] hover:underline"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.topbar.markAllRead}
                  </button>
                ) : null}
              </div>

              <div className="mt-2 flex gap-2">
                {(['all', 'unread'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setNotifFilter(tab)}
                    className={cn(
                      'rounded-lg px-2.5 py-1 text-xs font-semibold',
                      notifFilter === tab
                        ? 'bg-[var(--erp-purple)] text-white'
                        : 'bg-[var(--erp-surface-recessed)] text-[var(--erp-ink-muted)]',
                    )}
                  >
                    {tab === 'all' ? t.topbar.all : t.topbar.unread}
                  </button>
                ))}
              </div>

              <div className="mt-3 max-h-60 space-y-2 overflow-y-auto">
                {visibleNotifs.length === 0 ? (
                  <p className="py-5 text-center text-xs text-[var(--erp-ink-muted)]">
                    {t.topbar.noNotifications}
                  </p>
                ) : (
                  visibleNotifs.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() =>
                        setNotifications((prev) =>
                          prev.map((item) =>
                            item.id === n.id
                              ? { ...item, read: !item.read }
                              : item,
                          ),
                        )
                      }
                      className={cn(
                        'w-full rounded-xl border p-2.5 text-left text-xs',
                        n.read
                          ? 'border-[var(--erp-border-subtle)] opacity-75'
                          : 'border-[var(--erp-purple)]/25 bg-[var(--erp-purple-soft)]',
                      )}
                    >
                      <p className="font-semibold text-[var(--erp-ink)]">
                        {n.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--erp-ink-muted)]">
                        {n.time}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* User Profile Pill */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setBranchOpen(false);
              setNotifOpen(false);
            }}
            aria-expanded={profileOpen}
            className="flex h-11 items-center gap-2.5 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] px-3 text-left shadow-[var(--erp-shadow-btn-cream)]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[var(--g700)] to-[var(--g900)] text-white shadow-sm">
              <UserCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="hidden leading-tight sm:block">
              <span className="block text-xs font-extrabold text-[var(--erp-ink)]">
                {session?.user.fullName ?? 'Admin'}
              </span>
              <span className="block text-[10px] font-semibold text-[var(--erp-ink-muted)]">
                {session?.user.roleCode ?? 'SUPER_ADMIN'}
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--erp-ink-muted)]" aria-hidden="true" />
          </button>

          {profileOpen ? (
            <div className="erp-glass-card absolute right-0 mt-2 w-60 p-2.5">
              <div className="border-b border-[var(--erp-border-subtle)] px-2.5 pb-2">
                <p className="text-xs font-extrabold text-[var(--erp-ink)]">
                  {session?.user.fullName}
                </p>
                <p className="truncate text-[11px] text-[var(--erp-ink-muted)]">
                  {session?.user.email}
                </p>
                <p className="mt-0.5 text-[10px] font-bold text-[var(--erp-purple)]">
                  {session?.tenant.name} ({session?.tenant.slug})
                </p>
              </div>
              <div className="mt-2 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    toggleLocale();
                    setProfileOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[var(--erp-ink)] hover:bg-[var(--erp-purple-soft)]"
                >
                  <Globe className="h-3.5 w-3.5 text-[var(--erp-purple)]" aria-hidden="true" />
                  <span>
                    {t.topbar.languageLabel}:{' '}
                    {locale === 'en' ? 'हिन्दी' : 'English'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleTheme();
                    setProfileOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[var(--erp-ink)] hover:bg-[var(--erp-purple-soft)]"
                >
                  {theme === 'light' ? (
                    <Moon className="h-3.5 w-3.5 text-[var(--erp-purple)]" aria-hidden="true" />
                  ) : (
                    <Sun className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
                  )}
                  <span>
                    {theme === 'light' ? t.topbar.themeDark : t.topbar.themeLight}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    void logout();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[var(--erp-danger)] hover:bg-[var(--erp-danger-soft)]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.nav.logout}</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
