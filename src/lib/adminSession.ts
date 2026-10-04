import { useEffect, useState } from 'react';

// Admin pages unlock once with the Netlify PASSWORD; the server returns a
// 12-hour session token kept in sessionStorage, so it ends with the tab or app.

const STORAGE_KEY = 'matboss_admin_session';
const API_BASE = '/.netlify/functions';

interface StoredSession {
  token: string;
  expiresAt: string;
}

export class AdminLockedError extends Error {}

let memory: StoredSession | null = null;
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
  const res = await fetch(`${API_BASE}/admin-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || typeof payload.token !== 'string') {
    throw new Error(typeof payload.error === 'string' ? payload.error : 'Admin access failed');
  }
  write({ token: payload.token, expiresAt: payload.expiresAt });
}

export function lockAdmin(): void {
  write(null);
}

/** POSTs to an admin function with the session token. A rejected session locks the admin pages. */
export async function adminRequest<T = Record<string, unknown>>(fn: string, body: Record<string, unknown> = {}): Promise<T> {
  const session = read();
  if (!session) {
    lockAdmin();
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
  const [unlocked, setUnlocked] = useState(isAdminUnlocked);
  useEffect(() => {
    listeners.add(setUnlocked);
    setUnlocked(isAdminUnlocked());
    return () => {
      listeners.delete(setUnlocked);
    };
  }, []);
  return unlocked;
}
