import { useEffect, useState } from 'react';
import { adminRequest } from './adminSession';
import { isInstalledAdmin } from './installedAdmin';

// The installable admin app (scope /admin only): service worker, Chrome's
// install prompt, and push alerts from the notification engine.

const SW_URL = '/admin-sw.js';
const SW_SCOPE = '/admin';

export interface AdminDevice {
  endpoint: string;
  label: string;
  created_at: string;
  last_success_at: string | null;
  last_failure_at: string | null;
  last_status: number | null;
}

export interface AdminAlertRecord {
  id: string;
  alert_key: string;
  kind: 'booking' | 'payment' | 'renewal' | 'holiday' | 'test' | 'meeting' | 'monitor' | 'system' | 'digest';
  category: string;
  severity: string;
  title: string;
  body: string;
  created_at: string;
  delivered: number;
  failed: number;
  delivery: string;
}

/** A coming holiday from the holiday calendars in the notification settings, and its phone reminder. */
export interface HolidayReminderRecord {
  key: string;
  calendarId: string;
  calendarLabel: string;
  date: string; // YYYY-MM-DD
  name: string;
  localName: string;
  type: string;
  statutory: boolean;
  note: string | null;
  sourceUrl: string;
  remindOn: string; // YYYY-MM-DD
  sendAt: string; // HH:MM
  sunday: boolean;
  sentAt: string | null;
  delivered: number;
}

export interface AdminAlertsState {
  publicKey: string;
  devices: AdminDevice[];
  alerts: AdminAlertRecord[];
  holidays: HolidayReminderRecord[];
  result?: { devices: number; delivered: number; failed: number };
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function isInstalledApp(): boolean {
  return isInstalledAdmin();
}

// ─── Service worker + install prompt ─────────────────────────────────────────

let installPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
const announceInstall = () => installListeners.forEach((listener) => listener());

let registration: Promise<ServiceWorkerRegistration | null> | null = null;

export function registerAdminApp(): Promise<ServiceWorkerRegistration | null> {
  if (!registration) {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      installPrompt = event as BeforeInstallPromptEvent;
      announceInstall();
    });
    window.addEventListener('appinstalled', () => {
      installPrompt = null;
      announceInstall();
    });
    registration = 'serviceWorker' in navigator
      ? navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE }).catch(() => null)
      : Promise.resolve(null);
  }
  return registration;
}

/** Chrome's "Install app" prompt, once Chrome offers it for /admin. */
export function useInstallPrompt() {
  const [canInstall, setCanInstall] = useState(Boolean(installPrompt));
  useEffect(() => {
    const update = () => setCanInstall(Boolean(installPrompt));
    installListeners.add(update);
    update();
    return () => {
      installListeners.delete(update);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    announceInstall();
  };

  return { canInstall, install };
}

// ─── Push alerts ──────────────────────────────────────────────────────────────

export function adminAlertsRequest(
  action: 'status' | 'subscribe' | 'unsubscribe' | 'test',
  extra: Record<string, unknown> = {},
): Promise<AdminAlertsState> {
  return adminRequest<AdminAlertsState>('admin-push', { action, ...extra });
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function sameKey(current: ArrayBuffer | null, expected: Uint8Array): boolean {
  if (!current || current.byteLength !== expected.length) return false;
  const bytes = new Uint8Array(current);
  return bytes.every((byte, i) => byte === expected[i]);
}

async function deviceLabel(): Promise<string> {
  const uaData = (navigator as Navigator & {
    userAgentData?: { getHighEntropyValues(hints: string[]): Promise<{ model?: string; platform?: string }> };
  }).userAgentData;
  try {
    const { model, platform } = (await uaData?.getHighEntropyValues(['model', 'platform'])) ?? {};
    const parts = [platform, model, isInstalledApp() ? 'installed app' : 'browser'].filter(Boolean);
    if (parts.length > 1) return parts.join(' · ');
  } catch {
    // fall back to the user agent string
  }
  return navigator.userAgent.slice(0, 80);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await registerAdminApp();
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Subscribes this browser with the server's key and registers it, dropping a subscription made with an old key. */
async function registerDevice(publicKey: string): Promise<AdminAlertsState> {
  await registerAdminApp();
  const reg = await navigator.serviceWorker.ready;
  const key = keyBytes(publicKey);
  let subscription = await reg.pushManager.getSubscription();
  if (subscription && !sameKey(subscription.options.applicationServerKey, key)) {
    const stale = subscription.endpoint;
    await subscription.unsubscribe();
    await adminAlertsRequest('unsubscribe', { endpoint: stale });
    subscription = null;
  }
  subscription ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  return adminAlertsRequest('subscribe', { subscription: subscription.toJSON(), label: await deviceLabel() });
}

/**
 * Asks for notification permission (call from a tap) and registers this device.
 * Only offered inside the installed app: on Android an installed (WebAPK) app
 * has its own notification permission, so Chrome's can stay blocked.
 */
export async function enableAlerts(publicKey: string): Promise<AdminAlertsState> {
  const permission = await Notification.requestPermission();
  if (permission === 'denied') {
    throw new Error('Notifications are blocked. Allow them in Android Settings → Apps → MatBoss Admin → Notifications.');
  }
  if (permission !== 'granted') throw new Error('Notification permission was not granted.');
  return registerDevice(publicKey);
}

export async function disableAlerts(): Promise<AdminAlertsState> {
  const subscription = await currentSubscription();
  if (!subscription) return adminAlertsRequest('status');
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  return adminAlertsRequest('unsubscribe', { endpoint });
}

/**
 * Re-registers this device if alerts are on here but the server lost it (or
 * its key changed). Returns the fresh state, or null when nothing changed.
 */
export async function syncAlerts(state: AdminAlertsState): Promise<AdminAlertsState | null> {
  if (!pushSupported() || Notification.permission !== 'granted') return null;
  const existing = await currentSubscription();
  if (!existing) return null;
  const known = state.devices.some((device) => device.endpoint === existing.endpoint);
  if (known && sameKey(existing.options.applicationServerKey, keyBytes(state.publicKey))) return null;
  return registerDevice(state.publicKey);
}
