import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test } from 'node:test';
import { createDecipheriv, createECDH, hkdfSync, randomBytes, randomUUID } from 'node:crypto';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';

// The notification engine end to end, against real PostgreSQL statements in
// memory: routing rules, quiet hours, digests, thread updates, escalation,
// retries, email fallback, call and watch-window reminders, and the admin
// endpoints. The fetch mock plays the phone's push service (decrypting each
// payload) and the Resend API; nothing reaches a real service.
Object.assign(process.env, {
  PASSWORD: 'fixture-admin-password',
  DATABASE_URL: 'postgres://fixture.invalid/unused',
});
for (const name of ['ADMIN_ALERT_EMAIL', 'RESEND_API_KEY', 'RESEND_FROM', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']) delete process.env[name];
const db = new PGlite();
globalThis.__notificationEngineTestDb = db;
const password = process.env.PASSWORD;
const pushes = [];
const emails = [];
const pushStatus = new Map();
const browsers = new Map();
let lib, notifications, ack, model;

const isolate = { name: 'isolate-services', setup(b) {
  b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
  b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path.endsWith('/db')
    ? 'export default globalThis.__notificationEngineTestDb;' : '' }));
} };
async function importBundle(options) {
  const output = await build({ bundle: true, platform: 'node', format: 'esm', write: false, plugins: [isolate], ...options });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}
const load = (file) => importBundle({ entryPoints: [file] });

const post = (body, headers = {}) => new Request('https://matboss.example.invalid/fixture', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
});
const api = async (action, extra = {}) => {
  const res = await notifications(post({ password, action, ...extra }), {});
  return { status: res.status, body: await res.json() };
};

function decrypt(body, browser) {
  const salt = body.subarray(0, 16);
  const idLength = body[20];
  const serverKey = body.subarray(21, 21 + idLength);
  const cipherText = body.subarray(21 + idLength);
  const shared = browser.ecdh.computeSecret(serverKey);
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), browser.publicKey, serverKey]);
  const ikm = Buffer.from(hkdfSync('sha256', shared, browser.authSecret, info, 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(cipherText.subarray(-16));
  const plain = Buffer.concat([decipher.update(cipherText.subarray(0, -16)), decipher.final()]);
  return JSON.parse(plain.subarray(0, -1).toString('utf8'));
}

async function subscribe(id) {
  const ecdh = createECDH('prime256v1');
  const publicKey = ecdh.generateKeys();
  const authSecret = randomBytes(16);
  const endpoint = `https://push.example.invalid/send/${id}`;
  browsers.set(endpoint, { ecdh, publicKey, authSecret });
  await lib.alerts.saveDevice({ endpoint, p256dh: publicKey.toString('base64url'), auth: authSecret.toString('base64url') }, `Fixture ${id}`);
}

async function saveSettings(patch) {
  const res = await api('save-settings', { settings: patch });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.settings;
}
const settings = async () => lib.settings.loadNotificationSettings();
const titles = () => pushes.map(p => p.payload.title);
const alertRow = async (where, params = []) => (await db.query(`SELECT * FROM admin_alerts WHERE ${where}`, params)).rows[0];
const at = (iso) => new Date(iso);
const minutes = (n) => n * 60_000;

before(async () => {
  mock.method(console, 'error', () => {});
  mock.method(console, 'log', () => {});
  lib = await importBundle({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
    export * as alerts from './netlify/functions/lib/admin-alerts.ts';
    export * as rules from './netlify/functions/lib/notify-rules.ts';
    export * as delivery from './netlify/functions/lib/notify-delivery.ts';
    export * as settings from './netlify/functions/lib/notify-settings.ts';
    export * as engine from './netlify/functions/lib/notify-engine.ts';
    export * as meetings from './netlify/functions/lib/meeting-reminders.ts';
    export * as watch from './netlify/functions/lib/watch-reminders.ts';
    export * as monitors from './netlify/functions/lib/monitor-store.ts';
    export * as runner from './netlify/functions/lib/monitor-runner.ts';
    export * as bookings from './netlify/functions/lib/booking-store.ts';
    export * as auth from './netlify/functions/lib/admin-auth.ts';
  ` } });
  notifications = (await load('netlify/functions/admin-notifications.ts')).default;
  ack = (await load('netlify/functions/notification-ack.ts')).default;
  model = await load('src/lib/notificationModel.ts');
  mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = String(input);
    if (url === 'https://api.resend.com/emails') {
      emails.push(JSON.parse(options.body));
      return Response.json({ id: 'email-fixture' });
    }
    const browser = browsers.get(url);
    assert(browser, `Unexpected outbound request to ${url}`);
    pushes.push({ endpoint: url, urgency: options.headers.Urgency, ttl: Number(options.headers.TTL), topic: options.headers.Topic,
      payload: decrypt(Buffer.from(options.body), browser) });
    return new Response(null, { status: pushStatus.get(url) ?? 201 });
  });
  await lib.alerts.ensureAdminAlertTables();
  await lib.bookings.ensureBookingTables();
  await lib.monitors.ensureMonitorTables();
  // No starter monitors: this suite never reaches real websites.
  await db.query(`INSERT INTO notification_jobs (name, last_success_at) VALUES ('monitor-presets', NOW())`);
});
beforeEach(async () => {
  await db.exec(`DELETE FROM admin_push_devices; DELETE FROM admin_alerts; DELETE FROM admin_alert_deliveries;
    DELETE FROM call_reserved_minutes; DELETE FROM call_reservations; DELETE FROM site_monitor_windows;`);
  if ((await db.query("SELECT to_regclass('notification_settings') AS name")).rows[0].name) await db.exec('DELETE FROM notification_settings;');
  for (const name of ['ADMIN_ALERT_EMAIL', 'RESEND_API_KEY']) delete process.env[name];
  pushes.length = 0;
  emails.length = 0;
  pushStatus.clear();
  browsers.clear();
  lib.engine.wakeEngine();
});
after(async () => { await db.close(); mock.restoreAll(); });

// ─── Rules ────────────────────────────────────────────────────────────────────

test('Quiet hours span midnight and end at the right instant across daylight-saving changes', () => {
  const s = { ...model.DEFAULT_NOTIFICATION_SETTINGS, quietHours: { enabled: true, start: '22:00', end: '07:00', allowCritical: true } };
  const end = (iso) => lib.rules.quietHoursEnd(at(iso), s)?.toISOString() ?? null;
  assert.equal(end('2026-11-02T20:59:00Z'), null, '21:59 CET');
  assert.equal(end('2026-11-02T21:00:00Z'), '2026-11-03T06:00:00.000Z', '22:00 CET until 07:00 CET');
  assert.equal(end('2026-11-03T02:00:00Z'), '2026-11-03T06:00:00.000Z', '03:00 CET');
  assert.equal(end('2026-11-03T06:00:00Z'), null, '07:00 CET: over');
  // The night clocks go forward (28 March 2027): quiet hours still end at 07:00 local, which is now 05:00 UTC.
  assert.equal(end('2027-03-27T22:30:00Z'), '2027-03-28T05:00:00.000Z');
  // And the night they go back (31 October 2027): 07:00 CET is 06:00 UTC.
  assert.equal(end('2027-10-31T00:30:00Z'), '2027-10-31T06:00:00.000Z');
  const daytime = { ...s, quietHours: { enabled: true, start: '13:00', end: '15:00', allowCritical: false } };
  assert.equal(lib.rules.quietHoursEnd(at('2026-11-02T12:30:00Z'), daytime).toISOString(), '2026-11-02T14:00:00.000Z');
  assert.equal(lib.rules.quietHoursEnd(at('2026-11-02T14:30:00Z'), daytime), null);
});

test('Routing follows category, severity, source overrides, cooldowns, rate limits and quiet hours', () => {
  const s = { ...model.DEFAULT_NOTIFICATION_SETTINGS, quietHours: { enabled: true, start: '22:00', end: '07:00', allowCritical: true } };
  const day = at('2026-11-02T10:00:00Z');
  const night = at('2026-11-02T23:00:00Z');
  const route = (input, now = day) => lib.rules.routeEvent({ category: 'preorder', severity: 'high', ...input }, s, now);
  assert.equal(route({}).action, 'push');
  assert.equal(route({ category: 'website_change', severity: 'normal' }).action, 'digest', 'website changes go to the digest');
  assert.equal(route({ category: 'website_change', severity: 'critical' }).action, 'push', 'critical skips the digest');
  assert.equal(route({ category: 'system', severity: 'normal' }).action, 'feed', 'below the system minimum');
  assert.equal(route({ category: 'payment', severity: 'low' }).action, 'feed', 'a low payment note stays in the app');
  assert.equal(route({ routing: { push: 'never' } }).action, 'feed');
  assert.equal(route({ category: 'system', severity: 'low', routing: { push: 'always' } }).action, 'push');
  assert.equal(route({ isUpdate: true, lastThreadPushAt: at('2026-11-02T09:30:00Z') }).action, 'feed', 'updated within the cooldown');
  assert.equal(route({ isUpdate: true, transition: true, lastThreadPushAt: at('2026-11-02T09:30:00Z') }).action, 'push', 'a state change is never held back');
  assert.equal(route({ isUpdate: true, lastThreadPushAt: at('2026-11-02T08:30:00Z') }).action, 'push', 'after the cooldown');
  assert.equal(route({ sourcePushesLastHour: 4 }).action, 'digest', 'over the hourly limit');
  assert.equal(route({ sourcePushesLastHour: 4, severity: 'critical' }).action, 'push');
  const held = route({}, night);
  assert.equal(held.action, 'hold');
  assert.equal(held.until.toISOString(), '2026-11-03T06:00:00.000Z');
  assert.equal(route({ severity: 'critical' }, night).action, 'push', 'critical breaks quiet hours');
  assert.equal(route({ routing: { quietBypass: true } }, night).action, 'push');
  assert.equal(lib.rules.effectiveSeverity('critical', 'unverified'), 'high', 'an unverified source is never critical by itself');
  assert.equal(lib.rules.effectiveSeverity('critical', 'unverified', true), 'critical', 'unless the admin chose it');
  assert.equal(lib.rules.effectiveSeverity('critical', 'detected'), 'critical');
});

test('Settings are validated before they are saved', async () => {
  for (const [patch, message] of [
    [{ timeZone: 'Mars/Olympus' }, /time zone/], [{ quietHours: { enabled: true, start: '22:00', end: '22:00' } }, /different times/],
    [{ meetingReminders: { offsets: [0] } }, /between 1 minute/], [{ holidays: [{ country: 'Austria' }] }, /pick a country/],
    [{ categories: { payment: { delivery: 'sms' } } }, /unknown delivery/], [{ shoppingRegion: 'FR' }, /supported shopping region/],
  ]) {
    const res = await api('save-settings', { settings: patch });
    assert.equal(res.status, 400);
    assert.match(res.body.error, message);
  }
  const saved = await saveSettings({ lockScreen: 'detailed', meetingReminders: { enabled: true, offsets: [15, 1440, 60, 60] } });
  assert.deepEqual(saved.meetingReminders.offsets, [1440, 60, 15], 'deduplicated, longest first');
  assert.equal(saved.lockScreen, 'detailed');
  assert.equal((await api('settings')).body.saved, true);
});

// ─── The pipeline ─────────────────────────────────────────────────────────────

const monitorAlert = (extra = {}) => ({
  key: `monitor:fixture:${randomUUID()}`, kind: 'monitor', category: 'preorder', severity: 'high',
  title: 'SAMSUNG (AT) — PREORDER NOW AVAILABLE', body: 'Fixture body', verification: 'detected',
  source: { id: 'source-1', name: 'Fixture source', url: 'https://www.samsung.example/at/' }, ...extra,
});

test('Quiet hours hold an alert and the engine sends it when they end; critical ones go straight through', async () => {
  await subscribe('phone');
  await saveSettings({ quietHours: { enabled: true, start: '22:00', end: '07:00', allowCritical: true } });
  const night = at('2026-11-02T23:00:00Z');
  assert.equal(await lib.alerts.notifyAdmin(monitorAlert({ key: 'held-one' }), night), true, 'handled: held, not failed');
  assert.equal(pushes.length, 0);
  const held = await alertRow(`alert_key = 'held-one'`);
  assert.equal(held.delivery, 'held');
  assert.equal(new Date(held.deliver_after).toISOString(), '2026-11-03T06:00:00.000Z');
  await lib.alerts.notifyAdmin(monitorAlert({ key: 'critical-one', severity: 'critical' }), night);
  assert.deepEqual(titles(), ['SAMSUNG (AT) — PREORDER NOW AVAILABLE']);
  assert.equal(pushes[0].payload.requireInteraction, true);

  const s = await settings();
  assert.deepEqual(await lib.delivery.releaseDueEvents(s, at('2026-11-03T05:59:00Z'), Date.now() + 10_000), { released: 0, retried: 0, expired: 0 });
  assert.deepEqual(await lib.delivery.releaseDueEvents(s, at('2026-11-03T06:00:30Z'), Date.now() + 10_000), { released: 1, retried: 0, expired: 0 });
  assert.equal(pushes.length, 2);
  assert.equal((await alertRow(`alert_key = 'held-one'`)).delivery, 'sent');
});

test('Website changes wait for the daily digest, which goes out once', async () => {
  await subscribe('phone');
  const morning = at('2026-11-02T06:30:00Z'); // 07:30 in Vienna, before the 08:00 digest
  for (const n of [1, 2, 3]) {
    await lib.alerts.notifyAdmin(monitorAlert({ key: `change-${n}`, category: 'website_change', severity: 'normal', title: `Change ${n}` }), morning);
  }
  assert.equal(pushes.length, 0);
  const s = await settings();
  const notify = (alert) => lib.alerts.notifyAdmin(alert, at('2026-11-02T07:05:00Z'));
  assert.deepEqual(await lib.delivery.sendDigestIfDue(s, morning, notify), { digest: 0 }, 'not before 08:00');
  assert.deepEqual(await lib.delivery.sendDigestIfDue(s, at('2026-11-02T07:05:00Z'), notify), { digest: 3 });
  assert.deepEqual(await lib.delivery.sendDigestIfDue(s, at('2026-11-02T09:00:00Z'), notify), { digest: 0 }, 'once a day');
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].payload.title, 'Daily digest: 3 updates');
  assert.match(pushes[0].payload.body, /^3 website changes\n• Change 3\n• Change 2\n• Change 1$/);
  const states = (await db.query(`SELECT delivery FROM admin_alerts WHERE alert_key LIKE 'change-%'`)).rows.map(r => r.delivery);
  assert.deepEqual(states, ['digested', 'digested', 'digested']);
});

test('A thread updates one entry: a repeat is ignored, a change within the cooldown stays in the app, a state change pushes', async () => {
  await subscribe('phone');
  const base = { thread: 'monitor:m1:availability:product:x', category: 'preorder', severity: 'high' };
  await lib.alerts.notifyAdmin(monitorAlert({ ...base, key: 'v1', fingerprint: 'coming_soon', title: 'Coming soon' }));
  await lib.alerts.notifyAdmin(monitorAlert({ ...base, key: 'v1-again', fingerprint: 'coming_soon', title: 'Coming soon' }));
  await lib.alerts.notifyAdmin(monitorAlert({ ...base, key: 'v2', fingerprint: 'price', title: 'Price note' }));
  await lib.alerts.notifyAdmin(monitorAlert({ ...base, key: 'v3', fingerprint: 'preorder', title: 'Preorder open', transition: true }));
  assert.deepEqual(titles(), ['Coming soon', 'Updated: Preorder open']);
  const rows = (await db.query(`SELECT version, title, history, read_at FROM admin_alerts WHERE thread_key = $1`, [base.thread])).rows;
  assert.equal(rows.length, 1, 'one entry per thread');
  assert.equal(rows[0].version, 3);
  assert.deepEqual(rows[0].history.map(h => h.title), ['Price note', 'Coming soon']);
  assert.equal(rows[0].read_at, null, 'an update is unread again');
});

test('An unacknowledged critical alert is repeated, at most twice, until it is acknowledged', async () => {
  await subscribe('phone');
  await lib.alerts.notifyAdmin(monitorAlert({ key: 'crit', severity: 'critical', title: 'Preorder open' }));
  const s = await settings();
  const later = (n) => new Date(Date.now() + minutes(n));
  assert.deepEqual(await lib.delivery.escalateDueEvents(s, later(10), Date.now() + 10_000), { escalated: 0 }, 'not before 30 minutes');
  assert.deepEqual(await lib.delivery.escalateDueEvents(s, later(31), Date.now() + 10_000), { escalated: 1 });
  assert.deepEqual(await lib.delivery.escalateDueEvents(s, later(62), Date.now() + 10_000), { escalated: 1 });
  assert.deepEqual(await lib.delivery.escalateDueEvents(s, later(93), Date.now() + 10_000), { escalated: 0 }, 'two repeats at most');
  assert.deepEqual(titles(), ['Preorder open', 'Reminder: Preorder open', 'Reminder: Preorder open']);
  assert(pushes.every(p => p.payload.renotify === (p.payload.title !== 'Preorder open')));

  await lib.alerts.notifyAdmin(monitorAlert({ key: 'crit-2', severity: 'critical', title: 'Second' }));
  const row = await alertRow(`alert_key = 'crit-2'`);
  const token = pushes.at(-1).payload.token;
  assert.equal((await ack(post({ id: row.id, token: 'forged' }), {})).status, 401);
  assert.equal((await ack(post({ id: randomUUID(), token }), {})).status, 401, 'a token works for its own alert only');
  assert.equal((await ack(post({ id: row.id, token }), {})).status, 200);
  assert((await alertRow(`alert_key = 'crit-2'`)).acknowledged_at);
  assert.deepEqual(await lib.delivery.escalateDueEvents(s, later(200), Date.now() + 10_000), { escalated: 0 });
});

test('A push that reached no device is retried by the engine, and the attempts are logged per device', async () => {
  await subscribe('phone');
  pushStatus.set('https://push.example.invalid/send/phone', 503);
  assert.equal(await lib.alerts.notifyAdmin(monitorAlert({ key: 'flaky' })), false, 'reported back as not delivered');
  const first = await alertRow(`alert_key = 'flaky'`);
  assert.equal(first.delivery, 'retry');
  pushStatus.clear();
  const s = await settings();
  assert.deepEqual(await lib.delivery.releaseDueEvents(s, new Date(Date.now() + minutes(2)), Date.now() + 10_000), { released: 0, retried: 1, expired: 0 });
  const second = await alertRow(`alert_key = 'flaky'`);
  assert.deepEqual([second.delivery, second.retry_count, second.delivered], ['sent', 1, 1]);
  const log = (await db.query(`SELECT outcome, status, target FROM admin_alert_deliveries WHERE alert_id = $1 ORDER BY id`, [first.id])).rows;
  assert.deepEqual(log, [
    { outcome: 'failed', status: 503, target: 'Fixture phone' },
    { outcome: 'accepted', status: 201, target: 'Fixture phone' },
  ]);
});

test('One source cannot flood the phone: past its hourly limit, alerts join the digest', async () => {
  await subscribe('phone');
  for (const n of [1, 2, 3, 4, 5]) await lib.alerts.notifyAdmin(monitorAlert({ key: `burst-${n}`, title: `Burst ${n}` }));
  assert.deepEqual(titles(), ['Burst 1', 'Burst 2', 'Burst 3', 'Burst 4']);
  assert.equal((await alertRow(`alert_key = 'burst-5'`)).delivery, 'digest');
});

test('Only web links are stored as an alert source, and only admin paths as its link', async () => {
  await lib.alerts.notifyAdmin(monitorAlert({ key: 'hostile', url: 'https://evil.example/', source: { url: 'javascript:alert(1)', routing: { push: 'never' } } }));
  const row = await alertRow(`alert_key = 'hostile'`);
  assert.equal(row.source_url, null);
  assert.equal(row.url, null);
});

test('Urgency, time to live and collapse topics follow the alert', async () => {
  await subscribe('phone');
  await lib.alerts.notifyAdmin(monitorAlert({ key: 'normal-one', thread: 'thread-a', fingerprint: 'a', severity: 'normal', category: 'preorder' }));
  await lib.alerts.notifyAdmin({ key: 'low-one', kind: 'system', category: 'system', severity: 'low', title: 'Low', body: 'Low',
    source: { routing: { push: 'always' } } });
  await lib.alerts.notifyAdmin({ key: 'soon', kind: 'meeting', title: 'Call in 15 minutes', body: '…', expiresAt: new Date(Date.now() + minutes(15)) });
  const [normal, low, soon] = pushes;
  assert.equal(normal.urgency, 'high');
  assert.equal(low.urgency, 'normal');
  assert.equal(low.ttl, 6 * 3600);
  assert(soon.ttl > 800 && soon.ttl <= 900, 'a reminder is useless after the call starts');
  assert.match(normal.topic, /^[A-Za-z0-9_-]{32}$/);
});

test('With email fallback on, an important alert that reached no phone is emailed once', async () => {
  Object.assign(process.env, { ADMIN_ALERT_EMAIL: 'admin@example.invalid', RESEND_API_KEY: 'fixture-resend-key' });
  await saveSettings({ email: { enabled: true, minSeverity: 'high' } });
  await lib.alerts.notifyAdmin(monitorAlert({ key: 'no-phone' }));
  await lib.alerts.notifyAdmin(monitorAlert({ key: 'no-phone-normal', severity: 'normal', title: 'Minor' }));
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to[0], 'admin@example.invalid');
  assert.equal(emails[0].subject, '[MatBoss Admin] SAMSUNG (AT) — PREORDER NOW AVAILABLE');
  assert.match(emails[0].text, /reached no phone/);
  const row = await alertRow(`alert_key = 'no-phone'`);
  assert.equal(row.delivery, 'no_devices');
  assert(row.emailed_at);
});

// ─── Call reminders ───────────────────────────────────────────────────────────

async function insertCall({ start, created, minutesLong = 30, owner = 'Quinn Owner', school = 'QA Dojo' }) {
  const id = randomUUID();
  const end = new Date(start.getTime() + minutes(minutesLong));
  await db.query(`INSERT INTO call_reservations (request_id, booking_id, starts_at, ends_at, created_at, email, school_name, owner_name, confirmation)
    VALUES ($1, $2, $3, $4, $5, 'owner@example.invalid', $6, $7, '{}'::jsonb)`,
  [id, `MAT-${id.slice(0, 6).toUpperCase()}`, start, end, created, school, owner]);
  await db.query(`INSERT INTO call_reserved_minutes (minute_at, request_id)
    SELECT generate_series($1::timestamptz, $2::timestamptz - interval '1 minute', interval '1 minute'), $3`, [start, end, id]);
  return id;
}

test('A booked call gets reminders a day, an hour and 15 minutes before, once each, across a clock change', async () => {
  await subscribe('phone');
  // 10:00 CEST on 28 March 2027, the morning the clocks go forward in Vienna.
  const start = at('2027-03-28T08:00:00Z');
  await insertCall({ start, created: at('2027-03-20T12:00:00Z') });
  const s = await settings();
  const run = (iso) => lib.meetings.sendDueMeetingReminders(s, 'America/Los_Angeles', at(iso));
  assert.deepEqual(await run('2027-03-27T07:59:00Z'), { due: 0, retry: 0 });
  assert.deepEqual(await run('2027-03-27T08:00:00Z'), { due: 1, retry: 0 }, 'exactly 24 hours before, though the wall clock moves');
  assert.deepEqual(await run('2027-03-27T08:30:00Z'), { due: 1, retry: 0 }, 'still due, but already sent');
  await run('2027-03-28T07:00:00Z');
  await run('2027-03-28T07:46:00Z');
  await run('2027-03-28T08:00:00Z');
  assert.deepEqual(titles(), ['Call in 1 day', 'Call in 1 hour', 'Call in 14 minutes']);
  assert.match(pushes[2].payload.body, /^Sun, Mar 28, 10:00 AM GMT\+2 \(Sun, Mar 28, 1:00 AM PDT\)\nBooking MAT-/);
  assert.doesNotMatch(pushes[2].payload.body, /Quinn/, 'who booked stays off the lock screen');
});

test('A call booked at short notice skips reminders whose time had passed; a late engine sends only the closest one', async () => {
  await subscribe('phone');
  const s = await settings();
  const start = at('2026-11-10T10:00:00Z');
  await insertCall({ start, created: at('2026-11-10T09:30:00Z') }); // booked 30 minutes ahead
  await lib.meetings.sendDueMeetingReminders(s, 'Europe/Vienna', at('2026-11-10T09:31:00Z'));
  assert.deepEqual(titles(), []);
  await lib.meetings.sendDueMeetingReminders(s, 'Europe/Vienna', at('2026-11-10T09:45:00Z'));
  assert.deepEqual(titles(), ['Call in 15 minutes']);
  pushes.length = 0;
  const other = at('2026-11-12T10:00:00Z');
  await insertCall({ start: other, created: at('2026-11-01T09:00:00Z') });
  // The engine was down at the 1-hour mark: 20 minutes late the reminder still goes (with the real time left)…
  await lib.meetings.sendDueMeetingReminders(s, 'Europe/Vienna', at('2026-11-12T09:20:00Z'));
  assert.deepEqual(titles(), ['Call in 40 minutes']);
  // …but 40 minutes late it is stale and dropped; the 15-minute reminder follows as usual.
  pushes.length = 0;
  const third = at('2026-11-14T10:00:00Z');
  await insertCall({ start: third, created: at('2026-11-01T09:00:00Z') });
  await lib.meetings.sendDueMeetingReminders(s, 'Europe/Vienna', at('2026-11-14T09:40:00Z'));
  assert.deepEqual(titles(), []);
  await lib.meetings.sendDueMeetingReminders(s, 'Europe/Vienna', at('2026-11-14T09:45:00Z'));
  assert.deepEqual(titles(), ['Call in 15 minutes']);
});

test('Cancelling a call stops its reminders and frees its time; moving it reminds for the new time', async () => {
  await subscribe('phone');
  const s = await settings();
  const tomorrow = new Date(Math.ceil((Date.now() + 86_400_000) / 3_600_000) * 3_600_000 + 26 * 3_600_000);
  const cancelled = await insertCall({ start: tomorrow, created: new Date(Date.now() - 86_400_000) });
  const moving = await insertCall({ start: new Date(tomorrow.getTime() + 3_600_000), created: new Date(Date.now() - 86_400_000) });
  const blocker = await insertCall({ start: new Date(tomorrow.getTime() + 3 * 3_600_000), created: new Date(Date.now() - 86_400_000) });

  const calls = (await api('calls')).body;
  assert.equal(calls.calls.length, 3);
  assert.deepEqual(calls.calls[0].reminders.map(r => r.minutes), [1440, 60, 15]);

  assert.equal((await api('cancel-call', { requestId: cancelled })).status, 200);
  assert.equal((await api('cancel-call', { requestId: cancelled })).status, 409, 'already cancelled');
  const freed = (await db.query('SELECT COUNT(*)::int AS n FROM call_reserved_minutes WHERE request_id = $1', [cancelled])).rows[0].n;
  assert.equal(freed, 0, 'its time is open again');

  const clash = await api('reschedule-call', { requestId: moving, start: new Date(tomorrow.getTime() + 3 * 3_600_000 + minutes(15)).toISOString() });
  assert.equal(clash.status, 409);
  assert.match(clash.body.error, /overlaps another booked call/);
  // A 15-minute shift keeps half of its own minutes: no clash with itself.
  const newStart = new Date(tomorrow.getTime() + 3_600_000 + minutes(15));
  assert.equal((await api('reschedule-call', { requestId: moving, start: newStart.toISOString() })).status, 200);
  const minutesHeld = (await db.query('SELECT MIN(minute_at) AS first, COUNT(*)::int AS n FROM call_reserved_minutes WHERE request_id = $1', [moving])).rows[0];
  assert.equal(new Date(minutesHeld.first).toISOString(), newStart.toISOString());
  assert.equal(minutesHeld.n, 30);

  const meetingTitles = () => pushes.filter(p => p.payload.kind === 'meeting').map(p => p.payload.title);
  // A day before the cancelled call, and a day before the moved call's old time: silence.
  await lib.meetings.sendDueMeetingReminders(s, 'Europe/Vienna', new Date(tomorrow.getTime() - 86_400_000 + minutes(1)));
  await lib.meetings.sendDueMeetingReminders(s, 'Europe/Vienna', new Date(tomorrow.getTime() + 3_600_000 - 86_400_000 + minutes(1)));
  assert.deepEqual(meetingTitles(), []);
  // A day before the new time, the reminder goes out.
  await lib.meetings.sendDueMeetingReminders(s, 'Europe/Vienna', new Date(newStart.getTime() - 86_400_000 + minutes(1)));
  assert.deepEqual(meetingTitles(), ['Call in 1 day']);
  // Cancelling and moving are logged in the app without pinging the phone.
  const logged = (await db.query(`SELECT title, delivery FROM admin_alerts WHERE kind = 'booking' ORDER BY created_at`)).rows;
  assert.deepEqual(logged, [{ title: 'Call cancelled', delivery: 'feed' }, { title: 'Call moved', delivery: 'feed' }]);
  void blocker;
});

// ─── Watch windows ────────────────────────────────────────────────────────────

test('A confirmed watch window sends reminders and speeds up the matching monitors', async () => {
  await subscribe('phone');
  const starts = new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000 + 2 * 86_400_000);
  const window = await lib.monitors.suggestWindow({ brand: 'samsung', region: 'AT', title: 'Samsung (AT): preorders Fri, Jan 15', startsAt: starts,
    timeKnown: true, sourceUrl: 'https://news.samsung.example/at/x', monitorId: null, evidence: 'Vorbestellungen ab …', dedupeKey: 'fixture-window' });
  assert(await lib.monitors.suggestWindow({ brand: 'samsung', region: 'AT', title: 'again', startsAt: starts, timeKnown: true,
    sourceUrl: null, monitorId: null, evidence: '', dedupeKey: 'fixture-window' }) === null, 'suggested once');
  const s = await settings();
  await lib.watch.sendDueWindowReminders(s, new Date(starts.getTime() - minutes(15)));
  assert.equal(pushes.length, 0, 'a suggestion sends nothing until confirmed');
  await lib.monitors.setWindowStatus(window.id, 'confirmed');
  await lib.watch.sendDueWindowReminders(s, new Date(starts.getTime() - minutes(14)));
  assert.deepEqual(titles(), ['SAMSUNG — WATCH WINDOW IN 14 MIN']);
  assert.match(pushes[0].payload.body, /From an official announcement you confirmed/);

  const monitor = { brand: 'samsung', region: 'AT', interval_minutes: 60, adaptive: true };
  const windows = await lib.monitors.activeWindows(new Date(starts.getTime() - minutes(20)), 30);
  const during = lib.runner.nextCheckAt(monitor, { ok: true, failures: 0, unchanged: 0, retryAfterSeconds: null }, windows, new Date(starts.getTime() - minutes(20)), () => 0.5);
  assert.equal(during.getTime() - (starts.getTime() - minutes(20)), minutes(5), 'every 5 minutes from 30 minutes before');
  const before = new Date(starts.getTime() - minutes(50));
  const lead = lib.runner.nextCheckAt(monitor, { ok: true, failures: 0, unchanged: 0, retryAfterSeconds: null },
    await lib.monitors.activeWindows(before, 90), before, () => 0.5);
  assert.equal(lead.toISOString(), new Date(starts.getTime() - minutes(30)).toISOString(), 'wakes up in time for the boost');
  const apple = lib.runner.nextCheckAt({ ...monitor, brand: 'apple' }, { ok: true, failures: 0, unchanged: 0, retryAfterSeconds: null },
    windows, new Date(starts.getTime() - minutes(20)), () => 0.5);
  assert.equal(apple.getTime() - (starts.getTime() - minutes(20)), minutes(60), 'other brands keep their pace');
});

test('Monitor scheduling backs off on failure, honours Retry-After and slows down on quiet pages', () => {
  const now = at('2026-11-02T10:00:00Z');
  const monitor = { brand: 'apple', region: 'AT', interval_minutes: 60, adaptive: true };
  const next = (result, row = monitor) => (lib.runner.nextCheckAt(row, { ok: true, failures: 0, unchanged: 0, retryAfterSeconds: null, ...result }, [], now, () => 0.5).getTime() - now.getTime()) / 60_000;
  assert.equal(next({}), 60);
  assert.equal(next({ ok: false, failures: 1 }), 60);
  assert.equal(next({ ok: false, failures: 3 }), 240);
  assert.equal(next({ ok: false, failures: 9 }), 1440, 'at most a day');
  assert.equal(next({ ok: false, failures: 1, retryAfterSeconds: 7200 }), 120);
  assert.equal(next({ unchanged: 24 }), 120);
  assert.equal(next({ unchanged: 96 }), 180);
  assert.equal(next({ unchanged: 96 }, { ...monitor, adaptive: false }), 60);
});

// ─── The notification center ──────────────────────────────────────────────────

test('The feed filters, searches and pages events, and inbox actions change their state', async () => {
  await lib.alerts.notifyAdmin(monitorAlert({ key: 'f-preorder', title: 'Galaxy preorder', source: { routing: { push: 'never' } } }));
  await lib.alerts.notifyAdmin(lib.alerts.paymentAlert({ key: 'stripe:pi_feed', amountMinor: 19700, currency: 'eur', owner_name: 'Quinn', school_name: 'QA Dojo' }));
  await lib.alerts.notifyAdmin({ key: 'f-system', kind: 'system', severity: 'low', title: 'Monitor recovered', body: 'ok' });
  const list = async (filter) => (await api('list', { filter })).body;
  const all = await list({});
  assert.equal(all.total, 3);
  assert.equal(all.metrics.unread, 3);
  assert.equal(all.metrics.paymentsLast7d, 1);
  assert.deepEqual((await list({ categories: ['payment'] })).events.map(e => e.title), ['Payment received: €197.00']);
  assert.deepEqual((await list({ severities: ['low'] })).events.map(e => e.title), ['Monitor recovered']);
  assert.deepEqual((await list({ search: 'galaxy' })).events.map(e => e.title), ['Galaxy preorder']);
  assert.equal((await list({ search: '100%_' })).total, 0, 'search wildcards are literal');
  assert.deepEqual((await list({ sort: 'severity' })).events.map(e => e.severity), ['high', 'high', 'low']);

  const preorder = all.events.find(e => e.title === 'Galaxy preorder');
  assert.equal((await api('mark', { ids: [preorder.id], mark: 'acknowledge' })).body.unread, 2);
  assert.deepEqual((await list({ status: 'acknowledged' })).events.map(e => e.title), ['Galaxy preorder']);
  await api('mark', { ids: [preorder.id], mark: 'archive' });
  assert.equal((await list({})).total, 2, 'archived leaves the inbox');
  assert.equal((await list({ status: 'archived' })).total, 1);
  await api('mark', { ids: [preorder.id], mark: 'restore' });
  assert.equal((await list({})).total, 3);
  assert.equal((await api('mark', { ids: ['not-a-uuid'], mark: 'read' })).status, 400);
  assert.equal((await api('mark', { ids: [preorder.id], mark: 'delete' })).status, 400);
  await api('mark-all-read');
  assert.equal((await api('summary')).body.unread, 0);

  const detail = (await api('get', { id: preorder.id })).body.event;
  assert.equal(detail.title, 'Galaxy preorder');
  assert.equal(detail.delivery, 'feed');
  assert.equal(detail.delivery_reason, 'Phone alerts are off for this source.');
  assert(Array.isArray(detail.deliveries));
  assert.equal((await api('get', { id: randomUUID() })).status, 404);
});

test('Health reports the engine, devices and pending deliveries', async () => {
  let health = (await api('health')).body.health;
  assert(health.warnings.some(w => /has not run yet/.test(w)));
  assert(health.warnings.some(w => /No device has alerts turned on/.test(w)));
  await subscribe('phone');
  const result = await lib.engine.runEngine(new Date(), { force: true, budgetMs: 5000 });
  assert.equal(result.skipped, false);
  assert.equal(result.error, undefined);
  health = (await api('health')).body.health;
  assert(!health.warnings.some(w => /has not run yet|No device/.test(w)), health.warnings.join(' | '));
  assert.equal(health.jobs.find(j => j.name === 'notification-engine').last_error, null);
});

test('Between due work the engine sleeps without touching the database', async () => {
  const first = await lib.engine.runEngine(new Date(), { budgetMs: 5000 });
  assert.equal(first.skipped, false);
  assert(Date.parse(first.nextRunAt) > Date.now(), 'nothing due right now');
  const realQuery = db.query.bind(db);
  let queries = 0;
  mock.method(db, 'query', async (...args) => { queries++; return realQuery(...args); });
  try {
    const second = await lib.engine.runEngine(new Date(), { budgetMs: 5000 });
    assert.equal(second.skipped, true);
    assert.equal(queries, 0);
    lib.engine.wakeEngine();
    assert.equal((await lib.engine.runEngine(new Date(), { budgetMs: 5000 })).skipped, false);
  } finally {
    db.query.mock.restore();
  }
});

test('Holiday calendars can be picked by country and region, and previewed before saving', async () => {
  const countries = (await api('holiday-countries')).body.countries;
  assert(countries.some(c => c.code === 'AT' && c.name === 'Austria'));
  const states = (await api('holiday-states', { country: 'AT' })).body.states;
  assert(states.some(s => s.code === '9' && /^(Wien|Vienna)$/.test(s.name)), JSON.stringify(states));
  const preview = (await api('holiday-preview', { calendar: { ...model.VIENNA_CALENDAR, until: null } })).body;
  assert.equal(preview.timeZone, 'Europe/Vienna');
  assert(preview.holidays.length > 5);
  assert.equal((await api('holiday-preview', { calendar: { country: '??' } })).status, 400);
});
