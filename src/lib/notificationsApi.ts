import { useCallback, useEffect, useState } from 'react';
import { adminRequest, useAdminUnlocked } from './adminSession';
import type { Category, HolidayCalendarConfig, NotificationSettings, Severity, Verification } from './notificationModel';
import type { MonitorInput } from './monitorModel';

// The admin notification center's client side: typed requests to the
// admin-notifications and admin-monitors functions, and the unread count the
// navigation and the app badge show.

export interface NotificationEvent {
  id: string;
  alert_key: string;
  kind: string;
  category: Category;
  severity: Severity;
  title: string;
  body: string;
  url: string | null;
  source_name: string | null;
  source_url: string | null;
  verification: Verification | null;
  confidence: 'high' | 'medium' | 'low' | null;
  created_at: string;
  updated_at: string;
  effective_at: string | null;
  version: number;
  delivery: string;
  delivery_reason: string | null;
  deliver_after: string | null;
  delivered: number;
  failed: number;
  push_count: number;
  last_push_at: string | null;
  escalations: number;
  read_at: string | null;
  acknowledged_at: string | null;
  archived_at: string | null;
  dismissed_at: string | null;
  emailed_at: string | null;
}

export interface NotificationDetail extends NotificationEvent {
  details: Record<string, any>;
  history: { version: number; at: string; title: string; body: string }[];
  routing: Record<string, unknown> | null;
  occurred_at: string | null;
  expires_at: string | null;
  retry_count: number;
  deliveries: { channel: string; target: string; status: number | null; outcome: string; detail: string | null; created_at: string }[];
}

export interface NotificationMetrics {
  newLast24h: number;
  unread: number;
  preorderOpportunities: number;
  paymentsLast7d: number;
  paymentIssuesLast7d: number;
  deliveryFailuresLast7d: number;
  activeMonitors: number;
  totalMonitors: number;
  failingMonitors: number;
  upcomingCalls: number;
  nextCallAt: string | null;
}

export interface JobRecord {
  name: string;
  last_started_at: string | null;
  last_finished_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
  last_error_at: string | null;
  last_summary: Record<string, unknown> | null;
  runs: number;
  failures: number;
}

export interface NotificationHealth {
  warnings: string[];
  jobs: JobRecord[];
  nextMonitorCheckAt: string | null;
  devices: { label: string; created_at: string; last_success_at: string | null; last_failure_at: string | null; last_status: number | null }[];
  monitors: { id: string; name: string; url: string; enabled: boolean; last_checked_at: string | null; last_success_at: string | null;
    next_check_at: string; last_outcome: string | null; last_error: string | null; consecutive_failures: number }[];
  deliveries: { held: number; retrying: number; digest: number; failed: number };
  email: { enabled: boolean; configured: boolean };
}

export type FeedStatus = 'inbox' | 'unread' | 'acknowledged' | 'archived' | 'all';
export type FeedAction = 'read' | 'unread' | 'acknowledge' | 'archive' | 'dismiss' | 'restore';

export interface FeedFilter {
  status: FeedStatus;
  categories: Category[];
  severities: Severity[];
  search: string;
  sort: 'newest' | 'oldest' | 'severity';
  offset: number;
}

export interface FeedPage {
  events: NotificationEvent[];
  total: number;
  offset: number;
  limit: number;
  metrics: NotificationMetrics | null;
}

export interface CallRecord {
  requestId: string;
  bookingId: string;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  ownerName: string;
  schoolName: string;
  email: string;
  cancelledAt: string | null;
  rescheduledAt: string | null;
  rescheduledFrom: string | null;
  reminders: { minutes: number; at: string; skipped: boolean }[];
}

export interface SettingsPayload {
  settings: NotificationSettings;
  saved: boolean;
  updatedAt: string | null;
  defaults: NotificationSettings;
  emailConfigured: boolean;
  holidayData: { name: string; version: string };
  canSave: boolean;
}

export interface HolidayPreview {
  timeZone: string;
  holidays: { date: string; name: string; localName: string; type: string; statutory: boolean; note: string | null; remindOn: string; sunday: boolean }[];
}

export function notificationsRequest<T>(action: string, extra: Record<string, unknown> = {}): Promise<T> {
  return adminRequest<T>('admin-notifications', { action, ...extra });
}

// ─── Monitors ─────────────────────────────────────────────────────────────────

export interface MonitorSummary {
  kind: 'page' | 'feed';
  title: string;
  items?: number;
  latest?: string | null;
  section?: string;
  availability?: string;
  products?: number;
  prices?: number;
  dates?: number;
  offers?: number;
  links?: number;
  preorderButtons?: number;
  buyButtons?: number;
}

export interface MonitorRecord {
  id: string;
  name: string;
  url: string;
  kind: string;
  brand: string;
  official: boolean;
  category: string;
  purpose: string;
  region: string | null;
  language: string | null;
  currency: string | null;
  time_zone: string | null;
  enabled: boolean;
  interval_minutes: number;
  adaptive: boolean;
  mode: string;
  selector: string | null;
  options: MonitorInput['options'];
  routing: MonitorInput['routing'];
  preset: string | null;
  created_at: string;
  updated_at: string;
  baseline_at: string | null;
  final_url: string | null;
  last_checked_at: string | null;
  last_success_at: string | null;
  last_changed_at: string | null;
  next_check_at: string;
  last_status: number | null;
  last_outcome: string | null;
  last_error: string | null;
  consecutive_failures: number;
  unchanged_checks: number;
  check_count: number;
  summary: MonitorSummary | null;
}

export interface WindowRecord {
  id: string;
  brand: string;
  region: string | null;
  title: string;
  starts_at: string;
  ends_at: string;
  status: 'suggested' | 'confirmed' | 'dismissed';
  verification: 'official' | 'manual';
  time_known: boolean;
  source_url: string | null;
  evidence: string | null;
}

export interface MonitorsPayload {
  monitors: MonitorRecord[];
  windows: WindowRecord[];
  regions: string[];
}

export function monitorsRequest<T = MonitorsPayload>(action: string, extra: Record<string, unknown> = {}): Promise<T> {
  return adminRequest<T>('admin-monitors', { action, ...extra });
}

/** Turns a stored monitor back into the form's input shape. */
export function monitorInput(record: MonitorRecord): MonitorInput {
  return {
    name: record.name, url: record.url, kind: record.kind as MonitorInput['kind'], brand: record.brand as MonitorInput['brand'],
    official: record.official, category: record.category as MonitorInput['category'], purpose: record.purpose,
    region: record.region, language: record.language, currency: record.currency, timeZone: record.time_zone,
    enabled: record.enabled, intervalMinutes: record.interval_minutes, adaptive: record.adaptive,
    mode: record.mode as MonitorInput['mode'], selector: record.selector, options: record.options, routing: record.routing,
  };
}

export type { HolidayCalendarConfig };

// ─── Unread count ─────────────────────────────────────────────────────────────

const unreadListeners = new Set<(count: number) => void>();

/** Lets every open view (navigation, badge) know the count changed. */
export function announceUnread(count: number): void {
  unreadListeners.forEach((listener) => listener(count));
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (count > 0) void nav.setAppBadge?.(count)?.catch(() => {});
    else void nav.clearAppBadge?.()?.catch(() => {});
  } catch {
    // badging unsupported
  }
}

/** The unread notification count, refreshed every minute and when an alert lands. */
export function useUnreadCount(): number | null {
  const unlocked = useAdminUnlocked();
  const [count, setCount] = useState<number | null>(null);
  const refresh = useCallback(() => {
    notificationsRequest<{ unread: number }>('summary')
      .then(({ unread }) => announceUnread(unread))
      .catch(() => {});
  }, []);

  useEffect(() => {
    unreadListeners.add(setCount);
    return () => {
      unreadListeners.delete(setCount);
    };
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'admin-alert') refresh();
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => {
      window.clearInterval(timer);
      navigator.serviceWorker?.removeEventListener('message', onMessage);
    };
  }, [unlocked, refresh]);

  return unlocked ? count : null;
}
