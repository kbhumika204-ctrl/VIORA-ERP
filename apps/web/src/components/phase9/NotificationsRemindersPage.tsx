'use client';

import * as React from 'react';
import {
  Bell,
  CheckCheck,
  Clock,
  Lock,
  Mail,
  Play,
  RefreshCw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import type { ErpNavId } from '@/components/shell';
import { Badge, ErrorState } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import type {
  NotificationDeliveryRecord,
  NotificationPreferenceRecord,
  NotificationsListResponse,
  ReminderScanResult,
} from './types';

function deliveryStatusVariant(
  status: NotificationDeliveryRecord['status'],
): 'success' | 'warning' | 'coral' | 'cream' {
  if (status === 'SENT') return 'success';
  if (status === 'QUEUED' || status === 'PROCESSING') return 'warning';
  if (status === 'FAILED') return 'coral';
  return 'cream';
}

export function NotificationsRemindersPage({
  onNavigate,
  onNotificationsUpdated,
}: {
  onNavigate?: (nav: ErpNavId) => void;
  onNotificationsUpdated?: () => void;
}) {
  const { session, apiFetch } = useAuth();
  const { pushToast } = useToast();

  const [tab, setTab] = React.useState<
    'center' | 'reminders' | 'deliveries' | 'preferences'
  >('center');

  const [inbox, setInbox] = React.useState<NotificationsListResponse | null>(
    null,
  );
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [deliveries, setDeliveries] = React.useState<
    NotificationDeliveryRecord[]
  >([]);
  const [prefs, setPrefs] = React.useState<NotificationPreferenceRecord | null>(
    null,
  );
  const [scanResult, setScanResult] = React.useState<ReminderScanResult | null>(
    null,
  );
  const [loading, setLoading] = React.useState(true);
  const [scanning, setScanning] = React.useState(false);
  const [savingPrefs, setSavingPrefs] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const canScanReminders = [
    'SUPER_ADMIN',
    'BRANCH_ADMIN',
    'COUNSELOR',
    'ACCOUNTANT',
  ].includes(session?.user.roleCode ?? '');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [inboxRes, deliveriesRes, prefsRes] = await Promise.all([
        apiFetch<NotificationsListResponse>(
          `/notifications?pageSize=25${unreadOnly ? '&unreadOnly=true' : ''}`,
        ),
        apiFetch<{ items: NotificationDeliveryRecord[] }>(
          '/notifications/deliveries?pageSize=25',
        ),
        apiFetch<NotificationPreferenceRecord>('/notifications/preferences'),
      ]);
      setInbox(inboxRes);
      setDeliveries(deliveriesRes.items);
      setPrefs(prefsRes);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load notifications.',
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, unreadOnly]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleMarkRead = async (id: string) => {
    try {
      await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
      await loadAll();
      onNotificationsUpdated?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' });
      pushToast({
        variant: 'success',
        title: 'All notifications marked read',
      });
      await loadAll();
      onNotificationsUpdated?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    }
  };

  const handleRunReminderScan = async () => {
    setScanning(true);
    try {
      const res = await apiFetch<ReminderScanResult>(
        '/notifications/reminders/scan',
        { method: 'POST' },
      );
      setScanResult(res);
      pushToast({
        variant: 'success',
        title: 'Reminder scan completed',
        description: `Follow-ups: ${res.followUpsDispatched}, Fee dues: ${res.feeDuesDispatched}, Academic: ${res.academicAlertsDispatched} (${res.deduplicatedSkipped} deduplicated).`,
      });
      await loadAll();
      onNotificationsUpdated?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Scan failed',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    } finally {
      setScanning(false);
    }
  };

  const handleRetryDelivery = async (id: string) => {
    try {
      await apiFetch(`/notifications/deliveries/${id}/retry`, {
        method: 'POST',
      });
      pushToast({
        variant: 'info',
        title: 'Retry scheduled',
        description: 'Email delivery re-queued with exponential backoff.',
      });
      setTimeout(() => void loadAll(), 400);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Retry failed',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    }
  };

  const handleTogglePref = async (
    key: keyof NotificationPreferenceRecord,
    value: boolean,
  ) => {
    if (!prefs) return;
    setSavingPrefs(true);
    try {
      const updated = await apiFetch<NotificationPreferenceRecord>(
        '/notifications/preferences',
        {
          method: 'PATCH',
          body: JSON.stringify({ [key]: value }),
        },
      );
      setPrefs(updated);
      pushToast({
        variant: 'success',
        title: 'Preferences saved',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Could not save preferences',
        description: err instanceof Error ? err.message : 'Request failed.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Phase 9 • Event-Driven Notification Engine & Reminders"
        title="Notification Center & Reminders"
        description="Manage in-app alerts, automated follow-up & fee due reminders, email delivery logs, and channel consent preferences."
        actions={
          <div className="flex flex-wrap gap-2">
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => void loadAll()}
              disabled={loading}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </DimensionalButton>
            {canScanReminders ? (
              <DimensionalButton
                variant="purple"
                size="sm"
                onClick={() => void handleRunReminderScan()}
                disabled={scanning}
              >
                <Play className="h-3.5 w-3.5" />
                {scanning ? 'Scanning...' : 'Run Reminder Scan'}
              </DimensionalButton>
            ) : null}
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          {
            id: 'center' as const,
            label: `Notification Center (${inbox?.unreadCount ?? 0})`,
            icon: Bell,
          },
          { id: 'reminders' as const, label: 'Reminder Management', icon: Clock },
          { id: 'deliveries' as const, label: 'Delivery History', icon: Mail },
          {
            id: 'preferences' as const,
            label: 'Preferences & Consent',
            icon: Sliders,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-[var(--g900)] text-white shadow-sm'
                  : 'border border-[var(--erp-border-subtle)] bg-white text-[var(--erp-ink)] hover:bg-[var(--cream)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {error ? (
        <ErrorState
          title="Could not load notifications"
          description={error}
          onRetry={() => void loadAll()}
        />
      ) : null}

      {/* TAB 1: Notification Center */}
      {tab === 'center' ? (
        <SurfaceCard elevation="pop" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUnreadOnly(false)}
                className={`rounded-lg px-3 py-1 text-xs font-bold ${
                  !unreadOnly
                    ? 'bg-[var(--g900)] text-white'
                    : 'bg-[var(--cream)] text-[var(--erp-ink-muted)]'
                }`}
              >
                All ({inbox?.total ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setUnreadOnly(true)}
                className={`rounded-lg px-3 py-1 text-xs font-bold ${
                  unreadOnly
                    ? 'bg-[var(--g900)] text-white'
                    : 'bg-[var(--cream)] text-[var(--erp-ink-muted)]'
                }`}
              >
                Unread ({inbox?.unreadCount ?? 0})
              </button>
            </div>

            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => void handleMarkAllRead()}
              disabled={!inbox || inbox.unreadCount === 0}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Read
            </DimensionalButton>
          </div>

          {!inbox || inbox.items.length === 0 ? (
            <p className="rounded-xl bg-[var(--cream)] p-6 text-center text-xs font-medium text-[var(--erp-ink-muted)]">
              No notifications in your inbox yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {inbox.items.map((n) => (
                <div
                  key={n.id}
                  className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3.5 ${
                    n.isRead
                      ? 'border-[var(--erp-border-subtle)] bg-white'
                      : 'border-[var(--gold)]/50 bg-[var(--cream)]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={n.isRead ? 'cream' : 'success'}>
                        {n.type.replace(/_/g, ' ')}
                      </Badge>
                      <span className="text-[11px] text-[var(--erp-ink-muted)]">
                        {new Date(n.createdAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[var(--g900)]">
                      {n.title}
                    </p>
                    <p className="text-xs text-[var(--erp-ink-muted)]">
                      {n.message}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {n.actionNav && onNavigate ? (
                      <DimensionalButton
                        variant="cream"
                        size="sm"
                        onClick={() => onNavigate(n.actionNav as ErpNavId)}
                      >
                        Open
                      </DimensionalButton>
                    ) : null}
                    {!n.isRead ? (
                      <DimensionalButton
                        variant="purple"
                        size="sm"
                        onClick={() => void handleMarkRead(n.id)}
                      >
                        Mark Read
                      </DimensionalButton>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      ) : null}

      {/* TAB 2: Reminder Management */}
      {tab === 'reminders' ? (
        <SurfaceCard elevation="pop" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[var(--g900)]">
                Automated Reminder Rules
              </h3>
              <p className="text-xs text-[var(--erp-ink-muted)]">
                Deduplicated daily scans for CRM follow-ups, fee installments
                due within 3 days, assignments, and tests.
              </p>
            </div>
            {canScanReminders ? (
              <DimensionalButton
                variant="purple"
                size="sm"
                onClick={() => void handleRunReminderScan()}
                disabled={scanning}
              >
                <Play className="h-3.5 w-3.5" />
                {scanning ? 'Running Scan...' : 'Trigger Reminder Scan Now'}
              </DimensionalButton>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: 'Follow-Up Reminders',
                desc: 'Notifies assigned counselors for today/overdue CRM leads.',
                count: scanResult?.followUpsDispatched,
              },
              {
                title: 'Fee Due Reminders',
                desc: 'Notifies students with pending/overdue installments due ≤ 3 days.',
                count: scanResult?.feeDuesDispatched,
              },
              {
                title: 'Assignment & Test Alerts',
                desc: 'Notifies enrolled batch students of upcoming deadlines/tests.',
                count: scanResult?.academicAlertsDispatched,
              },
              {
                title: 'Duplicate Prevention',
                desc: 'Dedup keys prevent repeat alerts on the same day.',
                count: scanResult?.deduplicatedSkipped,
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--cream)]/60 p-4"
              >
                <p className="text-xs font-extrabold text-[var(--g900)]">
                  {card.title}
                </p>
                <p className="mt-1 text-[11px] text-[var(--erp-ink-muted)]">
                  {card.desc}
                </p>
                {typeof card.count === 'number' ? (
                  <p className="mt-2 text-lg font-extrabold text-[var(--g800)]">
                    {card.count}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </SurfaceCard>
      ) : null}

      {/* TAB 3: Delivery History & Failure Logs */}
      {tab === 'deliveries' ? (
        <SurfaceCard elevation="pop" className="space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-[var(--g900)]">
              Delivery History & Retry Logs
            </h3>
            <p className="text-xs text-[var(--erp-ink-muted)]">
              Tracks every IN-APP and EMAIL attempt, exponential backoff retries,
              and compliance/consent skips.
            </p>
          </div>

          {deliveries.length === 0 ? (
            <p className="rounded-xl bg-[var(--cream)] p-6 text-center text-xs text-[var(--erp-ink-muted)]">
              No delivery logs recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--erp-border-subtle)] text-[var(--erp-ink-muted)]">
                    <th className="py-2 pr-3 font-bold">Notification</th>
                    <th className="py-2 pr-3 font-bold">Recipient</th>
                    <th className="py-2 pr-3 font-bold">Channel</th>
                    <th className="py-2 pr-3 font-bold">Status</th>
                    <th className="py-2 pr-3 font-bold">Attempts</th>
                    <th className="py-2 font-bold">Error / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--erp-border-subtle)]">
                  {deliveries.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-bold text-[var(--erp-ink)]">
                          {d.notification.title}
                        </p>
                        <p className="text-[11px] text-[var(--erp-ink-muted)]">
                          {new Date(d.createdAt).toLocaleString('en-IN')}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold">{d.user.fullName}</p>
                        <p className="text-[11px] text-[var(--erp-ink-muted)]">
                          {d.recipientAddress ?? d.user.email}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="cream">{d.channel}</Badge>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={deliveryStatusVariant(d.status)}>
                          {d.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">
                        {d.attempts}/{d.maxAttempts}
                      </td>
                      <td className="py-2.5">
                        {d.lastError ? (
                          <p className="max-w-xs text-[11px] text-red-700">
                            {d.lastError}
                          </p>
                        ) : (
                          <span className="text-[11px] text-[var(--erp-ink-muted)]">
                            Delivered
                          </span>
                        )}
                        {d.status === 'FAILED' && d.channel === 'EMAIL' ? (
                          <button
                            type="button"
                            onClick={() => void handleRetryDelivery(d.id)}
                            className="mt-1 text-[11px] font-bold text-[var(--g800)] underline"
                          >
                            Retry Email
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SurfaceCard>
      ) : null}

      {/* TAB 4: Preferences & Consent */}
      {tab === 'preferences' && prefs ? (
        <SurfaceCard elevation="pop" className="space-y-5">
          <div className="flex items-start gap-3 rounded-xl border border-[var(--gold)]/40 bg-[var(--cream)] p-3.5 text-xs">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]" />
            <div>
              <p className="font-bold text-[var(--g900)]">
                SMS & WhatsApp Channels Disabled by Compliance Policy
              </p>
              <p className="text-[var(--erp-ink-muted)]">
                {prefs.lockReason ??
                  'SMS and WhatsApp alerts remain disabled until client approval, provider configuration, and explicit user consent.'}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                key: 'inAppEnabled' as const,
                label: 'In-App Notifications',
                desc: 'Show real-time alerts in Notification Center and Topbar bell.',
              },
              {
                key: 'emailEnabled' as const,
                label: 'Email Notifications',
                desc: 'Allow automated email delivery when SMTP provider is active.',
              },
              {
                key: 'emailConsentGranted' as const,
                label: 'Email Consent Granted',
                desc: 'Explicit user opt-in required before dispatching emails.',
              },
              {
                key: 'followUpReminders' as const,
                label: 'Follow-Up Reminders',
                desc: 'CRM lead and counseling follow-up due notifications.',
              },
              {
                key: 'feeDueReminders' as const,
                label: 'Fee Due Reminders',
                desc: 'Installment due date and overdue payment alerts.',
              },
              {
                key: 'assignmentAlerts' as const,
                label: 'Assignment Alerts',
                desc: 'Upcoming assignment deadline reminders.',
              },
              {
                key: 'testAlerts' as const,
                label: 'Test & Exam Alerts',
                desc: 'Upcoming test schedule notifications.',
              },
              {
                key: 'certificateAlerts' as const,
                label: 'Certificate Notifications',
                desc: 'Alerts when completion certificates are approved and issued.',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--erp-border-subtle)] bg-white p-3.5"
              >
                <div>
                  <p className="text-xs font-bold text-[var(--g900)]">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-[var(--erp-ink-muted)]">
                    {item.desc}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(prefs[item.key])}
                  disabled={savingPrefs}
                  onChange={(e) =>
                    void handleTogglePref(item.key, e.target.checked)
                  }
                  className="h-4 w-4 accent-[var(--g900)]"
                />
              </label>
            ))}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[var(--erp-ink-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--g700)]" />
            <span>
              Preferences and consent timestamps are stored in PostgreSQL and
              verified before every dispatch.
            </span>
          </div>
        </SurfaceCard>
      ) : null}
    </div>
  );
}
