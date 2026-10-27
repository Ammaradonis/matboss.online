import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test } from 'node:test';
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, randomUUID, verify } from 'node:crypto';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';

// Admin phone alerts against real PostgreSQL statements in memory. The fetch
// mock plays the browser's push service: it checks the VAPID signature and
// decrypts each payload the way the phone's browser would (RFC 8291/8292).
Object.assign(process.env, {
  PASSWORD: 'fixture-admin-password',
  DATABASE_URL: 'postgres://fixture.invalid/unused',
});
const db = new PGlite();
globalThis.__adminAlertsTestDb = db;
const password = process.env.PASSWORD;
const pushes = [];
const pushStatus = new Map();
let adminPush, adminSession, adminNotifications, bookSlot, getAvailability, alerts, holidays, model;

async function load(file, instance = '') {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false,
    plugins: [{ name: 'isolate-services', setup(b) {
      b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path.endsWith('/db')
        ? 'export default globalThis.__adminAlertsTestDb;' : '' }));
    } }],
  });
  // `instance` makes a distinct module (Node caches modules by URL), like a new function instance.
  const source = `${output.outputFiles[0].text}\n// ${instance}`;
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
}

const post = (body, headers = {}) => new Request('https://matboss.example.invalid/fixture', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
});
const admin = async (action, extra = {}) => adminPush(post({ password, action, ...extra }), {});
/** Saves notification settings through the admin endpoint, as the settings page does. */
async function saveSettings(patch) {
  const res = await adminNotifications(post({ password, action: 'save-settings', settings: patch }), {});
  assert.equal(res.status, 200, await res.clone().text());
}

/** A browser-side push subscription with the private half kept for decryption. */
function browserSubscription(id) {
  const ecdh = createECDH('prime256v1');
  const publicKey = ecdh.generateKeys();
  const authSecret = randomBytes(16);
  return {
    json: { endpoint: `https://push.example.invalid/send/${id}`, keys: { p256dh: publicKey.toString('base64url'), auth: authSecret.toString('base64url') } },
    ecdh, publicKey, authSecret,
  };
}
const browsers = new Map();
const subscribe = async (id) => {
  const browser = browserSubscription(id);
  browsers.set(browser.json.endpoint, browser);
  return admin('subscribe', { subscription: browser.json, label: `Fixture ${id}` });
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
  assert.equal(plain.at(-1), 2, 'single record must end with the last-record delimiter');
  return JSON.parse(plain.subarray(0, -1).toString('utf8'));
}

function checkVapid(authorization, endpoint) {
  const match = authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  assert(match, 'VAPID authorization header');
  const [header, claims, signature] = match[1].split('.');
  const point = Buffer.from(match[2], 'base64url');
  const key = createPublicKey({ format: 'jwk', key: {
    kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url'),
  } });
  assert(verify('sha256', Buffer.from(`${header}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')),
    'VAPID signature must verify against the advertised key');
  const jwt = JSON.parse(Buffer.from(claims, 'base64url').toString());
  assert.equal(jwt.aud, new URL(endpoint).origin);
  assert.match(jwt.sub, /^https:\/\//);
  assert(jwt.exp > Date.now() / 1000 && jwt.exp <= Date.now() / 1000 + 24 * 3600);
  return match[2];
}

async function bookableSlot() {
  const now = new Date();
  for (let offset = 0; offset < 3; offset++) {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
    const res = await getAvailability(new Request(`https://matboss.example.invalid/?year=${month.getUTCFullYear()}&month=${month.getUTCMonth() + 1}&format=utc`), {});
    const { slots } = await res.json();
    if (slots.length) return slots.at(-1);
  }
  throw new Error('No bookable slot in the next three months');
}
const booking = (slot, extra = {}) => ({
  slot_id: slot.id, slot_format: 'utc', school_name: 'QA Dojo', owner_name: 'Quinn Owner', email: 'owner@example.invalid',
  phone: '5555550123', num_students: '80', current_software: 'None', timezone: 'Europe/London', ...extra,
});

before(async () => {
  mock.method(console, 'error', () => {});
  mock.method(console, 'log', () => {});
  adminPush = (await load('netlify/functions/admin-push.ts')).default;
  adminSession = (await load('netlify/functions/admin-session.ts')).default;
  adminNotifications = (await load('netlify/functions/admin-notifications.ts')).default;
  bookSlot = (await load('netlify/functions/book-slot.ts')).default;
  getAvailability = (await load('netlify/functions/get-availability.ts')).default;
  alerts = await load('netlify/functions/lib/admin-alerts.ts');
  holidays = await load('netlify/functions/lib/holidays.ts');
  model = await load('src/lib/notificationModel.ts');
  mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const endpoint = String(input);
    const browser = browsers.get(endpoint);
    assert(browser, `Unexpected outbound request to ${endpoint}`);
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['Content-Encoding'], 'aes128gcm');
    assert.equal(options.headers.Urgency, 'high');
    assert(Number(options.headers.TTL) > 0);
    const vapidKey = checkVapid(options.headers.Authorization, endpoint);
    pushes.push({ endpoint, vapidKey, payload: decrypt(Buffer.from(options.body), browser) });
    return new Response(null, { status: pushStatus.get(endpoint) ?? 201 });
  });
});
beforeEach(async () => {
  await alerts.ensureAdminAlertTables();
  await db.exec('DELETE FROM admin_push_devices; DELETE FROM admin_alerts; DELETE FROM admin_alert_deliveries;');
  if ((await db.query("SELECT to_regclass('call_reservations') AS name")).rows[0].name) {
    await db.exec('DELETE FROM call_reserved_minutes; DELETE FROM call_reservations;');
  }
  if ((await db.query("SELECT to_regclass('notification_settings') AS name")).rows[0].name) {
    await db.exec('DELETE FROM notification_settings;');
  }
  pushes.length = 0;
  pushStatus.clear();
  browsers.clear();
});
after(async () => { await db.close(); mock.restoreAll(); });

test('Every admin action requires the admin password or a valid session', async () => {
  for (const body of [{}, { password: 'wrong', action: 'status' }, { password: `${password} `, action: 'test' }]) {
    assert.equal((await adminPush(post(body), {})).status, 401);
  }
  assert.equal((await adminPush(post({ action: 'status' }, { Authorization: 'Bearer forged.token' }), {})).status, 401);
  assert.equal(pushes.length, 0);
});

test('Unlocking returns a session token that works until the password changes', async () => {
  assert.equal((await adminSession(post({ password: 'wrong' }), {})).status, 401);
  const { token, expiresAt } = await (await adminSession(post({ password }), {})).json();
  assert(Date.parse(expiresAt) > Date.now() + 11 * 3600 * 1000);
  const withToken = await adminPush(post({ action: 'status' }, { Authorization: `Bearer ${token}` }), {});
  assert.equal(withToken.status, 200);

  const [body] = token.split('.');
  const tampered = `${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 9e6 })).toString('base64url')}.${token.split('.')[1]}`;
  assert.notEqual(tampered.split('.')[0], body);
  assert.equal((await adminPush(post({ action: 'status' }, { Authorization: `Bearer ${tampered}` }), {})).status, 401);

  process.env.PASSWORD = 'rotated-password';
  try {
    assert.equal((await adminPush(post({ action: 'status' }, { Authorization: `Bearer ${token}` }), {})).status, 401);
  } finally {
    process.env.PASSWORD = password;
  }
});

test('The VAPID key pair is generated once and kept', async () => {
  const first = await (await admin('status')).json();
  const second = await (await admin('status')).json();
  assert.equal(Buffer.from(first.publicKey, 'base64url').length, 65);
  assert.equal(first.publicKey, second.publicKey);
  assert.deepEqual(first.devices, []);
});

test('Installed-device refresh requires both the secure cookie and matching device key', async () => {
  const deviceKey = 'a'.repeat(64);
  const login = await adminSession(post({ password, remember: true, deviceKey }), {});
  assert.equal(login.status, 200);
  const setCookie = login.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly; Secure; SameSite=Strict; Max-Age=7776000/);
  const Cookie = setCookie.split(';')[0];
  const refreshToken = Cookie.slice(Cookie.indexOf('=') + 1);
  assert.equal((await adminPush(post({ action: 'status' }, { Authorization: `Bearer ${refreshToken}` }), {})).status, 401);
  assert.equal((await adminSession(post({ action: 'refresh', deviceKey }), {})).status, 401);
  assert.equal((await adminSession(post({ action: 'refresh', deviceKey: 'b'.repeat(64) }, { Cookie }), {})).status, 401);
  const refreshed = await adminSession(post({ action: 'refresh', deviceKey }, { Cookie }), {});
  assert.equal(refreshed.status, 200);
  const { token } = await refreshed.json();
  assert.equal((await adminPush(post({ action: 'status' }, { Authorization: `Bearer ${token}` }), {})).status, 200);
  assert.equal((await adminSession(post({ action: 'refresh', deviceKey }, { Cookie, Origin: 'https://evil.example.invalid' }), {})).status, 403);
  const logout = await adminSession(post({ action: 'logout' }, { Cookie }), {});
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
  process.env.PASSWORD = 'rotated-device-password';
  try { assert.equal((await adminSession(post({ action: 'refresh', deviceKey }, { Cookie }), {})).status, 401); }
  finally { process.env.PASSWORD = password; }
});

test('Malformed or non-HTTPS subscriptions are refused', async () => {
  const { json } = browserSubscription('bad');
  for (const subscription of [
    { ...json, endpoint: 'http://push.example.invalid/x' },
    { ...json, keys: { ...json.keys, p256dh: 'short' } },
    { ...json, keys: { ...json.keys, auth: randomBytes(8).toString('base64url') } },
    null,
  ]) {
    assert.equal((await admin('subscribe', { subscription })).status, 400);
  }
});

test('A test alert reaches every subscribed device, signed and decryptable', async () => {
  await subscribe('phone');
  const state = await (await subscribe('laptop')).json();
  assert.equal(state.devices.length, 2);
  const res = await (await admin('test')).json();
  assert.deepEqual(res.result, { devices: 2, delivered: 2, failed: 0 });
  assert.equal(pushes.length, 2);
  for (const push of pushes) {
    assert.equal(push.vapidKey, state.publicKey);
    assert.equal(push.payload.title, 'MatBoss alerts are on');
    assert.equal(push.payload.url, '/admin');
  }
  assert.equal(res.alerts[0].kind, 'test');
  assert.equal(res.alerts[0].delivered, 2);
});

test('A booked call alerts the admin with when it is; who booked stays off the lock screen', async () => {
  await subscribe('phone');
  const res = await bookSlot(post(booking(await bookableSlot())), {});
  assert.equal(res.status, 201);
  assert.equal((await res.json()).alerted, true);
  assert.equal(pushes.length, 1);
  const { title, body, kind, url, id } = pushes[0].payload;
  assert.equal(kind, 'booking');
  assert.equal(title, 'New call booked');
  assert.match(body, /^\w{3}, \w{3} \d{1,2}, \d{1,2}:\d{2} [AP]M P[DS]T\nOpen MatBoss Admin for who booked\.$/);
  assert.doesNotMatch(body, /Quinn|QA Dojo/);
  assert.equal(url, `/admin/notifications?event=${id}`);
  // The full details are in the admin app, behind the unlock.
  const { rows } = await db.query('SELECT body, category, severity FROM admin_alerts WHERE id = $1', [id]);
  assert.match(rows[0].body, /^Quinn Owner · QA Dojo\n\w{3}, \w{3} \d{1,2}, \d{1,2}:\d{2} [AP]M P[DS]T$/);
  assert.deepEqual([rows[0].category, rows[0].severity], ['booking', 'high']);
});

test('With detailed lock-screen alerts chosen, the push names who booked', async () => {
  await subscribe('phone');
  await saveSettings({ lockScreen: 'detailed' });
  await bookSlot(post(booking(await bookableSlot())), {});
  assert.match(pushes[0].payload.body, /^Quinn Owner · QA Dojo\n/);
});

test('Retries of the same booking request alert once', async () => {
  await subscribe('phone');
  const request = booking(await bookableSlot(), { request_id: randomUUID() });
  const first = await bookSlot(post(request), {});
  assert.equal(first.status, 201);
  const retried = await bookSlot(post(request), {});
  assert.equal(retried.status, 200);
  assert.equal((await retried.json()).booking_id, (await first.json()).booking_id);
  assert.equal((await bookSlot(post({ ...request, recovered: true }), {})).status, 202);
  assert.equal(pushes.length, 1);
});

test('A booking the server never saw is alerted when the browser re-sends it', async () => {
  await subscribe('phone');
  // Recovered bookings are alerted even if the slot has since closed: the visitor was already told it is booked.
  const res = await bookSlot(post(booking({ id: 202001060900 }, { request_id: randomUUID(), recovered: true, booking_id: 'MAT-20200106-1234' })), {});
  assert.equal(res.status, 202);
  assert.deepEqual(await res.json(), { recorded: true, alerted: true });
  assert.equal(pushes.length, 1);
  assert.match(pushes[0].payload.body, /\nAlert delayed by a site error\nOpen MatBoss Admin for who booked\.$/);
  assert.equal((await bookSlot(post(booking({ id: 12345 }, { recovered: true })), {})).status, 400);
});

test('An alert that could not be recorded is reported back, and the re-send delivers it once', async () => {
  await subscribe('phone');
  const request = booking(await bookableSlot(), { request_id: randomUUID() });
  const realQuery = db.query.bind(db);
  mock.method(db, 'query', async (sql, params) => {
    if (/admin_alerts/.test(sql)) throw new Error('Simulated database outage');
    return realQuery(sql, params);
  });
  try {
    const res = await bookSlot(post(request), {});
    assert.equal(res.status, 201, 'the booking itself still succeeds');
    assert.equal((await res.json()).alerted, false);
  } finally {
    db.query.mock.restore();
  }
  assert.equal(pushes.length, 0);
  const retried = await (await bookSlot(post({ ...request, recovered: true }), {})).json();
  assert.equal(retried.alerted, true);
  assert.equal((await bookSlot(post({ ...request, recovered: true }), {})).status, 202);
  assert.equal(pushes.length, 1);
});

test('An alert that reached no device is retried by the next report', async () => {
  await subscribe('phone');
  pushStatus.set('https://push.example.invalid/send/phone', 503);
  const request = booking(await bookableSlot(), { request_id: randomUUID() });
  assert.equal((await (await bookSlot(post(request), {})).json()).alerted, false);
  // Too soon: another attempt may still be in flight.
  assert.equal((await (await bookSlot(post({ ...request, recovered: true }), {})).json()).alerted, false);
  pushStatus.clear();
  await db.query(`UPDATE admin_alerts SET attempted_at = NOW() - INTERVAL '1 minute'`);
  assert.equal((await (await bookSlot(post({ ...request, recovered: true }), {})).json()).alerted, true);
  assert.equal((await (await bookSlot(post({ ...request, recovered: true }), {})).json()).alerted, true);
  assert.equal(pushes.length, 2, 'one failed attempt, then one delivery');
});

test('A payment reported twice (webhook retry) alerts once', async () => {
  await subscribe('phone');
  const payment = { key: 'stripe:pi_fixture', owner_name: 'Quinn Owner', school_name: 'QA Dojo', amountMinor: 19700, currency: 'gbp', method: 'Visa' };
  await alerts.notifyAdmin(alerts.paymentAlert(payment));
  await alerts.notifyAdmin(alerts.paymentAlert(payment));
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].payload.title, 'Payment received: £197.00');
  assert.equal(pushes[0].payload.body, 'Paid by Visa · Ref …ixture');
  const { rows } = await db.query(`SELECT body FROM admin_alerts WHERE alert_key = 'stripe:pi_fixture'`);
  assert.equal(rows[0].body, 'Quinn Owner · QA Dojo\nPaid by Visa');
});

test('A renewal charge alerts as a renewal', async () => {
  await subscribe('phone');
  await alerts.notifyAdmin(alerts.paymentAlert({ key: 'stripe:in_fixture', school_name: 'QA Dojo', amountMinor: 19700, currency: 'usd', renewal: true }));
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].payload.kind, 'renewal');
  assert.equal(pushes[0].payload.title, 'Renewal paid: $197.00');
});

test('Devices the push service reports as gone are removed; other failures are kept and counted', async () => {
  await subscribe('gone');
  await subscribe('flaky');
  await subscribe('ok');
  pushStatus.set('https://push.example.invalid/send/gone', 410);
  pushStatus.set('https://push.example.invalid/send/flaky', 500);
  const res = await (await admin('test')).json();
  assert.deepEqual(res.result, { devices: 3, delivered: 1, failed: 2 });
  assert.deepEqual(res.devices.map(d => d.label).sort(), ['Fixture flaky', 'Fixture ok']);
  assert.equal(res.devices.find(d => d.label === 'Fixture flaky').last_status, 500);
});

test('The alert log created by the first deployed version is upgraded in place', async () => {
  await db.exec(`DROP TABLE admin_alerts; CREATE TABLE admin_alerts (alert_key TEXT PRIMARY KEY, kind TEXT NOT NULL,
    title TEXT NOT NULL, body TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    delivered INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0);
    INSERT INTO admin_alerts (alert_key, kind, title, body, delivered) VALUES ('booking:old', 'booking', 'New call booked', 'Earlier', 1);`);
  const fresh = await load('netlify/functions/lib/admin-alerts.ts', 'upgraded'); // a new function instance runs the migration
  await subscribe('phone');
  assert.equal(await fresh.notifyAdmin(fresh.paymentAlert({ key: 'stripe:pi_upgrade', amountMinor: 100, currency: 'usd' })), true);
  assert.equal(pushes.length, 1);
  const { rows } = await db.query(`SELECT alert_key, needs_retry FROM admin_alerts ORDER BY alert_key`);
  assert.deepEqual(rows, [{ alert_key: 'booking:old', needs_retry: false }, { alert_key: 'stripe:pi_upgrade', needs_retry: false }]);
  // Alerts from before the notification center are filed by kind and count as already seen.
  const old = (await db.query(`SELECT category, severity, read_at, push_count FROM admin_alerts WHERE alert_key = 'booking:old'`)).rows[0];
  assert.deepEqual([old.category, old.severity, old.push_count], ['booking', 'high', 1]);
  assert(old.read_at);
});

test('Turning a device off stops its alerts', async () => {
  await subscribe('phone');
  const state = await (await admin('unsubscribe', { endpoint: 'https://push.example.invalid/send/phone' })).json();
  assert.deepEqual(state.devices, []);
  const res = await (await admin('test')).json();
  assert.equal(res.result.devices, 0);
  assert.equal(pushes.length, 0);
});

// ─── Vienna holiday reminders ─────────────────────────────────────────────────
// The default holiday calendar: Vienna until New Year's Day 2028, a week ahead at 9:00, skipping Sundays.

const settingsWith = (calendar = {}) => ({ ...model.DEFAULT_NOTIFICATION_SETTINGS, holidays: [{ ...model.VIENNA_CALENDAR, ...calendar }] });
const vienna = () => model.VIENNA_CALENDAR;

test('Every Vienna public holiday until New Year 2028 gets a reminder a week ahead, except Sundays', () => {
  const rows = holidays.holidayReminders(vienna(), '2026-10-27').map(r => `${r.date} ${r.remindOn}${r.sunday ? ' sunday' : ''}`);
  assert.deepEqual(rows, [
    '2026-11-01 2026-10-25 sunday', '2026-11-15 2026-11-08 sunday', '2026-12-08 2026-12-01',
    '2026-12-25 2026-12-18', '2026-12-26 2026-12-19', '2027-01-01 2026-12-25', '2027-01-06 2026-12-30',
    '2027-03-29 2027-03-22', '2027-05-01 2027-04-24', '2027-05-06 2027-04-29', '2027-05-17 2027-05-10',
    '2027-05-27 2027-05-20', '2027-08-15 2027-08-08 sunday', '2027-10-26 2027-10-19', '2027-11-01 2027-10-25',
    '2027-11-15 2027-11-08', '2027-12-08 2027-12-01', '2027-12-25 2027-12-18', '2027-12-26 2027-12-19 sunday',
    '2028-01-01 2027-12-25',
  ]);
  const year = holidays.calendarHolidays(vienna(), 2027);
  assert.equal(year.filter(h => h.statutory).length, 13);
  assert.deepEqual(year.filter(h => !h.statutory).map(h => `${h.date} ${h.localName}`), ['2027-11-15 Leopolditag']);
  assert.deepEqual(year.map(h => h.localName), ['Neujahr', 'Heilige Drei Könige', 'Ostermontag', 'Staatsfeiertag',
    'Christi Himmelfahrt', 'Pfingstmontag', 'Fronleichnam', 'Mariä Himmelfahrt', 'Nationalfeiertag', 'Allerheiligen',
    'Leopolditag', 'Mariä Empfängnis', 'Christtag', 'Stefanitag']);
  assert.equal(holidays.calendarTimeZone(vienna()), 'Europe/Vienna');
});

test('A holiday reminder is due from 9:00 Vienna time, in winter and summer time, until the holiday begins', () => {
  const due = (iso) => holidays.dueHolidayReminders(vienna(), new Date(iso)).map(r => r.date);
  assert.deepEqual(due('2026-12-01T07:59:00Z'), [], '08:59 CET');
  assert.deepEqual(due('2026-12-01T08:00:00Z'), ['2026-12-08'], '09:00 CET');
  assert.deepEqual(due('2027-10-19T06:59:00Z'), [], '08:59 CEST');
  assert.deepEqual(due('2027-10-19T07:00:00Z'), ['2027-10-26'], '09:00 CEST');
  assert.deepEqual(due('2026-12-07T22:59:00Z'), ['2026-12-08'], 'a missed reminder stays due until the holiday');
  assert.deepEqual(due('2026-12-07T23:00:00Z'), [], 'midnight in Vienna: the holiday has begun');
  assert.deepEqual(due('2026-10-25T08:00:00Z'), [], "All Saints' Day 2026 is a Sunday");
  assert.deepEqual(due('2027-12-19T12:00:00Z'), [], 'nothing is sent on a Sunday, not even a late reminder');
  assert.deepEqual(due('2027-12-20T12:00:00Z'), ['2027-12-25']);
  assert.deepEqual(due('2027-12-25T08:00:00Z'), ['2028-01-01'], 'the last reminder');
  assert.deepEqual(due('2028-01-02T12:00:00Z'), [], "reminders end with New Year's Day 2028");
});

test('A due holiday reminder reaches the phone once, naming the holiday and its date', async () => {
  await subscribe('phone');
  const settings = settingsWith();
  assert.deepEqual(await holidays.sendDueHolidayReminders(settings, new Date('2026-12-01T07:59:00Z')), { due: 0, retry: 0 });
  assert.deepEqual(await holidays.sendDueHolidayReminders(settings, new Date('2026-12-01T08:00:00Z')), { due: 1, retry: 0 });
  assert.deepEqual(await holidays.sendDueHolidayReminders(settings, new Date('2026-12-01T09:00:00Z')), { due: 1, retry: 0 });
  assert.equal(pushes.length, 1, 'later runs do not repeat it');
  const { kind, category, tag, title, body } = pushes[0].payload;
  assert.deepEqual({ kind, category, tag, title, body }, {
    kind: 'holiday', category: 'holiday', tag: 'holiday:AT-9:2026-12-08:immaculate-conception', title: 'Public holiday in 7 days',
    body: 'Immaculate Conception (Mariä Empfängnis)\nTuesday, December 8, 2026',
  });
  const { rows } = await db.query(`SELECT source_url, verification, details FROM admin_alerts WHERE kind = 'holiday'`);
  assert.equal(rows[0].source_url, 'https://www.wien.gv.at/amtshelfer/feiertage/');
  assert.equal(rows[0].verification, 'scheduled');
  assert.match(rows[0].details.data, /^date-holidays \d+\.\d+\.\d+$/);
});

test("St. Leopold's Day is announced as Vienna's school holiday, and a late reminder counts the days left", async () => {
  await subscribe('phone');
  await holidays.sendDueHolidayReminders(settingsWith(), new Date('2027-11-08T08:00:00Z'));
  await holidays.sendDueHolidayReminders(settingsWith(), new Date('2027-12-06T12:00:00Z'));
  assert.deepEqual(pushes.map(p => [p.payload.title, p.payload.body]), [
    ['Vienna holiday in 7 days', "St. Leopold's Day (Leopolditag)\nMonday, November 15, 2027\nSchools close; not a statutory day off"],
    ['Public holiday in 2 days', 'Immaculate Conception (Mariä Empfängnis)\nWednesday, December 8, 2027'],
  ]);
});

test('Another region is a setting: Bavaria, three days ahead at 18:00, Sundays included, bank holidays added', () => {
  const bavaria = { ...model.VIENNA_CALENDAR, id: 'DE-BY', country: 'DE', region: 'BY', label: 'Bavaria, Germany',
    types: ['public', 'bank'], daysAhead: 3, sendAt: '18:00', skipSundays: false, until: null };
  const year = holidays.calendarHolidays(bavaria, 2027);
  assert(year.some(h => h.date === '2027-03-26' && h.name === 'Good Friday' && h.statutory), 'Good Friday is statutory in Germany');
  assert(year.some(h => h.date === '2027-12-24' && h.type === 'bank' && !h.statutory), 'Christmas Eve as a bank holiday');
  assert(!year.some(h => h.type === 'observance'));
  assert.equal(holidays.calendarTimeZone(bavaria), 'Europe/Berlin');
  const due = (iso) => holidays.dueHolidayReminders(bavaria, new Date(iso)).map(r => r.date);
  assert.deepEqual(due('2027-03-23T16:59:00Z'), [], '17:59 CET');
  assert.deepEqual(due('2027-03-23T17:00:00Z'), ['2027-03-26'], '18:00 CET, three days before Good Friday');
});

test('Recomputing the holiday data never sends a reminder twice', async () => {
  await subscribe('phone');
  const now = new Date('2026-12-01T08:00:00Z');
  await holidays.sendDueHolidayReminders(settingsWith(), now);
  await holidays.sendDueHolidayReminders(settingsWith({ label: 'Vienna (renamed)' }), now);
  assert.equal(pushes.length, 1);
});

test('The notification engine is scheduled every 5 minutes and runs cleanly', async () => {
  const engine = await load('netlify/functions/notification-engine.ts');
  assert.equal(engine.config.schedule, '*/5 * * * *');
  // No starter monitors here: this suite never reaches real websites.
  await db.query(`INSERT INTO notification_jobs (name, last_success_at) VALUES ('monitor-presets', NOW()) ON CONFLICT DO NOTHING`);
  assert.equal((await engine.default()).status, 204);
  const job = (await db.query(`SELECT runs, last_error FROM notification_jobs WHERE name = 'notification-engine'`)).rows[0];
  assert.equal(job.runs, 1);
  assert.equal(job.last_error, null);
});

test('The admin status lists the coming holidays and marks the reminders sent', async (t) => {
  await subscribe('phone');
  const coming = (await (await admin('status')).json()).holidays;
  for (const holiday of coming) {
    assert.equal(holiday.sunday, new Date(`${holiday.date}T00:00:00Z`).getUTCDay() === 0, holiday.date);
    assert.equal(holiday.sentAt, null);
  }
  const next = coming.find(h => !h.sunday);
  if (!next) return t.skip('Holiday reminders ended on 1 January 2028');
  await holidays.sendDueHolidayReminders(settingsWith(), new Date(`${next.remindOn}T12:00:00Z`));
  const sent = (await (await admin('status')).json()).holidays.find(h => h.date === next.date);
  assert.equal(sent.delivered, 1);
  assert(Date.parse(sent.sentAt) > 0);
});
