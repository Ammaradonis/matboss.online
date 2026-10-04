import { useEffect, useState } from 'react';
import { isInstalledAdmin } from './installedAdmin';

// Browser tabs use a 12-hour session. The installed app can restore it using
// a secure HttpOnly cookie plus a device key; the password is never persisted.

const STORAGE_KEY = 'matboss_admin_session';
const DEVICE_KEY = 'matboss_admin_device';
const API_BASE = '/.netlify/functions';

interface StoredSession {
  token: string;
  expiresAt: string;
}

export class AdminLockedError extends Error {}

let memory: StoredSession | null = null;
let generation = 0;
const listeners = new Set<(unlocked: boolean) => void>();

function read(): StoredSession | null {
  let session = memory;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw) session = JSON.parse(raw);
  } catch {
    // storage unavailable: fall back to this page's copy
  }
  return session && Date.parse(session.expiresAt) > Date.now() ? session : null;
}

function write(session: StoredSession | null): void {
  memory = session;
  try {
    if (session) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage unavailable: the session lasts until this page closes
  }
  listeners.forEach((listener) => listener(Boolean(session)));
}

export function isAdminUnlocked(): boolean {
  return read() !== null;
}

export async function unlockAdmin(password: string): Promise<void> {
  const remember = isInstalledAdmin();
  const deviceKey = remember ? Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('') : undefined;
  // Confirm storage works before issuing a remembered-device cookie.
  if (deviceKey) window.localStorage.setItem(DEVICE_KEY, deviceKey);
  const res = await fetch(`${API_BASE}/admin-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, remember, deviceKey }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || typeof payload.token !== 'string') {
    throw new Error(typeof payload.error === 'string' ? payload.error : 'Admin access failed');
  }
  write({ token: payload.token, expiresAt: payload.expiresAt });
}

export function lockAdmin(): void {
  generation++;
  write(null);
  try { window.localStorage.removeItem(DEVICE_KEY); } catch { /* already locked in memory */ }
  void fetch(`${API_BASE}/admin-session`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'logout' }),
  }).catch(() => {});
}

let restoring: Promise<boolean> | null = null;
export function restoreAdmin(): Promise<boolean> {
  // A normal /admin browser tab never auto-unlocks using the installed app's device.
  if (!isInstalledAdmin()) return Promise.resolve(false);
  if (restoring) return restoring;
  const restoringGeneration = generation;
  restoring = (async () => {
    try {
      const deviceKey = window.localStorage.getItem(DEVICE_KEY);
      if (!deviceKey) return false;
      const res = await fetch(`${API_BASE}/admin-session`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'refresh', deviceKey }),
      });
      if (!res.ok) {
        if (res.status === 401) { window.localStorage.removeItem(DEVICE_KEY); write(null); }
        return false;
      }
      const data = await res.json();
      if (generation !== restoringGeneration) return false;
      if (typeof data.token !== 'string' || !(Date.parse(data.expiresAt) > Date.now())) return false;
      write({ token: data.token, expiresAt: data.expiresAt });
      return true;
    } catch { return false; }
  })().finally(() => { restoring = null; });
  return restoring;
}

/** POSTs to an admin function with the session token. A rejected session locks the admin pages. */
export async function adminRequest<T = Record<string, unknown>>(fn: string, body: Record<string, unknown> = {}): Promise<T> {
  if (!read()) await restoreAdmin();
  const session = read();
  if (!session) {
    write(null);
    throw new AdminLockedError('Unlock the admin pages first.');
  }
  const res = await fetch(`${API_BASE}/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
    body: JSON.stringify(body),
  });
  const payload = await res.json().catch(() => ({}));
  if (res.status === 401) {
    lockAdmin();
    throw new AdminLockedError('Your admin session ended. Unlock again.');
  }
  if (!res.ok) throw new Error(typeof payload.error === 'string' ? payload.error : 'Admin request failed');
  return payload as T;
}

export function useAdminUnlocked(): boolean {
  return useAdminSessionState() === 'unlocked';
}

export type AdminSessionState = 'checking' | 'locked' | 'unlocked';

/**
 * The admin session, after this device's remembered session has been tried.
 *
 * 'checking' only while restoreAdmin() is in flight. It matters because a phone
 * running the installed app has no session token in sessionStorage when it opens:
 * rendering on "not unlocked" before the refresh lands would flash the lock screen
 * and drop the visitor out of a page they are entitled to see. Wait for the
 * settled state before deciding.
 */
export function useAdminSessionState(): AdminSessionState {
  const [state, setState] = useState<AdminSessionState>(() => (isAdminUnlocked() ? 'unlocked' : 'checking'));

  useEffect(() => {
    let active = true;
    const settle = (unlocked: boolean) => { if (active) setState(unlocked ? 'unlocked' : 'locked'); };

    listeners.add(settle);
    if (isAdminUnlocked()) settle(true);
    else void restoreAdmin().then(settle, () => settle(false));

    const refresh = () => {
      if (isAdminUnlocked()) settle(true);
      else void restoreAdmin().then(settle, () => settle(false));
    };
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      active = false;
      listeners.delete(settle);
      window.removeEventListener('focus', refresh);
      window.clearInterval(timer);
    };
  }, []);

  return state;
}
