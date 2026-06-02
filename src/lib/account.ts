// Client-side helpers for the account login + dashboard.
// The session token is an opaque HMAC string issued by /.netlify/functions/auth.

const AUTH_ENDPOINT = '/.netlify/functions/auth';
const SESSION_STORAGE_KEY = 'matboss-account-session';

export interface AccountProfile {
  email: string;
  owner_name: string;
  phone: string | null;
  status: string;
  email_verified: boolean;
  created_at: string;
}

export interface MembershipInfo {
  active: boolean;
  status: string | null;
  plan: string | null;
  current_period_end: string | null;
}

export interface StoredSession {
  token: string;
  account: AccountProfile;
}

function readJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function getSession(): StoredSession | null {
  if (typeof window === 'undefined') return null;
  const session = readJson<StoredSession>(window.localStorage.getItem(SESSION_STORAGE_KEY));
  if (!session?.token || !session.account?.email) return null;
  return session;
}

function setSession(session: StoredSession): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
}

async function parseError(response: Response): Promise<string> {
  const payload = await response.json().catch(() => ({}));
  return typeof payload?.error === 'string' ? payload.error : 'Request failed';
}

export async function login(email: string, password: string): Promise<StoredSession> {
  const response = await fetch(AUTH_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'login', email, password }),
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  const payload = await response.json();
  const session: StoredSession = { token: payload.token, account: payload.account };
  setSession(session);
  return session;
}

export async function fetchAccount(): Promise<{ account: AccountProfile; membership: MembershipInfo | null }> {
  const session = getSession();
  if (!session) throw new Error('Not signed in');

  const response = await fetch(AUTH_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.token}`,
    },
    body: JSON.stringify({ action: 'me' }),
  });

  if (response.status === 401) {
    clearSession();
    throw new Error(await parseError(response));
  }
  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  const payload = await response.json();
  // Refresh the cached profile so the dashboard reflects the latest server state.
  setSession({ token: session.token, account: payload.account });
  return { account: payload.account, membership: payload.membership ?? null };
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const session = getSession();
  if (!session) throw new Error('Not signed in');

  const response = await fetch(AUTH_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.token}`,
    },
    body: JSON.stringify({
      action: 'change-password',
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });

  if (response.status === 401) {
    // 401 here means either the session expired or the current password was wrong.
    // The server message distinguishes them; only drop the session for an expired token.
    const message = await parseError(response);
    if (/session/i.test(message)) clearSession();
    throw new Error(message);
  }
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
}
