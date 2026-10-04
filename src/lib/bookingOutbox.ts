// Bookings the visitor saw confirmed whose admin phone alert has not gone out
// yet: the booking request never reached the server, or the server could not
// send the alert. They are kept in this browser and re-sent to book-slot
// (marked `recovered`) until the server confirms the alert, for up to a week.
// The server alerts once per request_id, so re-sending is always safe.

const STORAGE_KEY = 'matboss_booking_alert_outbox';
const ENDPOINT = '/.netlify/functions/book-slot';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const RETRY_DELAYS_MS = [5_000, 20_000, 60_000, 3 * 60_000, 10 * 60_000];

interface OutboxEntry {
  body: Record<string, unknown> & { request_id: string };
  queued_at: number;
  attempts: number;
}

function read(): OutboxEntry[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((entry) => Date.now() - entry.queued_at < MAX_AGE_MS) : [];
  } catch {
    return [];
  }
}

function write(entries: OutboxEntry[]): void {
  try {
    if (entries.length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage unavailable: this page can still retry while it stays open
  }
}

// Mirrors storage, so this page keeps retrying even when storage is unavailable.
let memory: OutboxEntry[] = [];
let timer: number | undefined;
let flushing = false;

function pending(): OutboxEntry[] {
  const stored = read();
  const ids = new Set(stored.map((entry) => entry.body.request_id));
  const unsaved = memory.filter((entry) => !ids.has(entry.body.request_id) && Date.now() - entry.queued_at < MAX_AGE_MS);
  return [...stored, ...unsaved];
}

function schedule(attempts: number): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void flushBookingAlerts(), RETRY_DELAYS_MS[Math.min(attempts, RETRY_DELAYS_MS.length - 1)]);
}

export function enqueueBookingAlert(body: OutboxEntry['body']): void {
  const entry: OutboxEntry = { body, queued_at: Date.now(), attempts: 0 };
  memory = [...memory.filter((e) => e.body.request_id !== body.request_id), entry];
  write([...read().filter((e) => e.body.request_id !== body.request_id), entry]);
  schedule(0);
}

/** Re-sends every pending alert once. `keepalive` lets the requests finish while the page unloads. */
export async function flushBookingAlerts(keepalive = false): Promise<void> {
  if (flushing) return;
  const entries = pending();
  if (!entries.length) return;
  flushing = true;
  const done = new Set<string>();
  try {
    for (const entry of entries) {
      try {
        const res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...entry.body, recovered: true }),
          keepalive,
        });
        const result = res.ok ? await res.json().catch(() => ({})) : {};
        // A 4xx will never succeed (malformed entry); a 2xx is done once the alert went out.
        if ((res.ok && result.alerted !== false) || (res.status >= 400 && res.status < 500)) done.add(entry.body.request_id);
      } catch {
        // offline or unreachable: try again later
      }
    }
  } finally {
    flushing = false;
  }

  const attempted = new Set(entries.map((entry) => entry.body.request_id));
  const remaining = pending()
    .filter((entry) => !done.has(entry.body.request_id))
    .map((entry) => (attempted.has(entry.body.request_id) ? { ...entry, attempts: entry.attempts + 1 } : entry));
  memory = remaining;
  write(remaining);
  if (remaining.length) schedule(Math.max(...remaining.map((entry) => entry.attempts)));
}

/** Starts delivering alerts left over from earlier visits, and retries when the connection returns. */
export function startBookingOutbox(): void {
  window.addEventListener('online', () => void flushBookingAlerts());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushBookingAlerts(true);
  });
  if (pending().length) void flushBookingAlerts();
}
