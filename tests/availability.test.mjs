import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test } from 'node:test';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';

// The booking schedule edited at /admin/availability-config, the slots the
// homepage calendar receives, and booking against them, with real SQL in memory.
Object.assign(process.env, {
  PASSWORD: 'fixture-admin-password',
  DATABASE_URL: 'postgres://fixture.invalid/unused',
});
const db = new PGlite();
globalThis.__availabilityTestDb = db;
const password = process.env.PASSWORD;
let availability, getAvailability, bookSlot, adminAvailability;

async function load(file) {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false,
    plugins: [{ name: 'isolate-services', setup(b) {
      b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path.endsWith('/db')
        ? 'export default globalThis.__availabilityTestDb;' : '' }));
    } }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}

const post = body => new Request('https://matboss.example.invalid/fixture', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const closed = { enabled: false, blocks: [] };
const week = (blocks, days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']) =>
  Object.fromEntries(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    .map(day => [day, days.includes(day) ? { enabled: true, blocks } : closed]));
const schedule = (overrides = {}) => ({
  timezone: 'Europe/London', slot_duration_minutes: 30, booking_window_days: 365, min_notice_hours: 0,
  weekly_schedule: week([{ start: '09:00', end: '10:00' }], ['monday']), blackout_dates: [], ...overrides,
});
const iso = dates => dates.map(d => d.toISOString());

// Each function instance caches the schedule for 10 seconds; step past it after a save.
let clockOffset = 0;
const realNow = Date.now;
const advanceCache = () => { clockOffset += 11_000; };

async function slotsFor(year, month, format = 'utc') {
  const res = await getAvailability(new Request(`https://matboss.example.invalid/?year=${year}&month=${month}${format ? `&format=${format}` : ''}`), {});
  assert.equal(res.status, 200);
  return res.json();
}
async function save(config) {
  const res = await adminAvailability(post({ password, action: 'save', config }), {});
  advanceCache();
  return res;
}
const booking = (slot, extra = {}) => ({
  slot_id: slot.id, slot_format: 'utc', school_name: 'QA Dojo', owner_name: 'Quinn Owner', email: 'owner@example.invalid',
  phone: '5555550123', num_students: '80', current_software: 'None', ...extra,
});

before(async () => {
  mock.method(console, 'error', () => {});
  mock.method(Date, 'now', () => realNow() + clockOffset);
  availability = await load('src/lib/availability.ts');
  getAvailability = (await load('netlify/functions/get-availability.ts')).default;
  bookSlot = (await load('netlify/functions/book-slot.ts')).default;
  adminAvailability = (await load('netlify/functions/admin-availability.ts')).default;
});
beforeEach(async () => {
  if ((await db.query("SELECT to_regclass('call_reservations') AS name")).rows[0].name) {
    await db.exec('DELETE FROM call_reserved_minutes; DELETE FROM call_reservations;');
  }
  await db.exec(`CREATE TABLE IF NOT EXISTS availability_config (id SMALLINT PRIMARY KEY CHECK (id = 1), config JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()); DELETE FROM availability_config;`);
  advanceCache();
});
after(async () => { await db.close(); mock.restoreAll(); });

test('Weekly hours are read in the schedule zone and produce exact instants', () => {
  const config = availability.parseAvailabilityConfig(schedule()).config;
  // London is on GMT in January and BST in July: the same 09:00 is a different UTC hour.
  assert.deepEqual(iso(availability.slotStartsBetween(config, new Date('2027-01-04T00:00Z'), new Date('2027-01-05T00:00Z'))),
    ['2027-01-04T09:00:00.000Z', '2027-01-04T09:30:00.000Z']);
  assert.deepEqual(iso(availability.slotStartsBetween(config, new Date('2027-07-05T00:00Z'), new Date('2027-07-06T00:00Z'))),
    ['2027-07-05T08:00:00.000Z', '2027-07-05T08:30:00.000Z']);
});

test('Daylight-saving jumps skip missing times and keep both occurrences of a repeated one', () => {
  const config = availability.parseAvailabilityConfig(schedule({
    timezone: 'America/New_York', weekly_schedule: week([{ start: '01:00', end: '04:00' }], ['sunday']),
  })).config;
  const springForward = availability.slotStartsBetween(config, new Date('2027-03-14T00:00Z'), new Date('2027-03-15T00:00Z'));
  assert.deepEqual(iso(springForward), [
    '2027-03-14T06:00:00.000Z', '2027-03-14T06:30:00.000Z', // 01:00, 01:30 EST
    '2027-03-14T07:00:00.000Z', '2027-03-14T07:30:00.000Z', // 03:00, 03:30 EDT (02:xx does not exist)
  ]);

  // Fall-back: 02:00 EDT becomes 01:00 EST, so 01:00 and 01:30 each happen twice.
  // Both are real bookable slots an hour apart, not duplicates to be collapsed.
  const fallBack = availability.slotStartsBetween(config, new Date('2026-11-01T00:00Z'), new Date('2026-11-02T00:00Z'));
  assert.deepEqual(iso(fallBack), [
    '2026-11-01T05:00:00.000Z', '2026-11-01T05:30:00.000Z', // 01:00, 01:30 EDT
    '2026-11-01T06:00:00.000Z', '2026-11-01T06:30:00.000Z', // 01:00, 01:30 EST (the repeated hour)
    '2026-11-01T07:00:00.000Z', '2026-11-01T07:30:00.000Z', // 02:00, 02:30 EST
    '2026-11-01T08:00:00.000Z', '2026-11-01T08:30:00.000Z', // 03:00, 03:30 EST
  ]);
  assert.equal(new Set(iso(fallBack)).size, fallBack.length, 'no instant is emitted twice');
});

test('The fog settings default sensibly and survive a save', () => {
  // A schedule saved before these existed must keep the shipped behaviour.
  const legacy = availability.parseAvailabilityConfig(schedule({})).config;
  assert.equal(legacy.fog_density_percent, 70);
  assert.equal(legacy.fog_min_available, 3);
  assert.equal(legacy.synthetic_proof, true);

  const tuned = availability.parseAvailabilityConfig(schedule({ fog_density_percent: 85, fog_min_available: 2 })).config;
  assert.equal(tuned.fog_density_percent, 85);
  assert.equal(tuned.fog_min_available, 2);
});

test('Blackout dates close whole days in the schedule zone', () => {
  const config = availability.parseAvailabilityConfig(schedule({ blackout_dates: ['2027-01-04'] })).config;
  assert.deepEqual(availability.slotStartsBetween(config, new Date('2027-01-04T00:00Z'), new Date('2027-01-05T00:00Z')), []);
});

test('Switching the schedule zone can keep the real times, splitting blocks that cross midnight', () => {
  const la = availability.parseAvailabilityConfig(schedule({
    timezone: 'America/Los_Angeles', weekly_schedule: week([{ start: '07:00', end: '09:00' }, { start: '15:00', end: '18:00' }], ['monday']),
  })).config;
  const london = availability.convertSchedule(la, 'Europe/London', new Date('2027-01-06T12:00Z'));
  assert.equal(london.timezone, 'Europe/London');
  assert.deepEqual(london.weekly_schedule.monday, { enabled: true, blocks: [{ start: '15:00', end: '17:00' }, { start: '23:00', end: '24:00' }] });
  assert.deepEqual(london.weekly_schedule.tuesday, { enabled: true, blocks: [{ start: '00:00', end: '02:00' }] });
  const from = new Date('2027-01-11T00:00Z');
  const to = new Date('2027-01-13T00:00Z');
  assert.deepEqual(iso(availability.slotStartsBetween(london, from, to)), iso(availability.slotStartsBetween(la, from, to)),
    'the converted schedule opens exactly the same instants');
});

test('Invalid schedules are refused with a reason', () => {
  const cases = [
    [schedule({ timezone: 'Mars/Olympus' }), /time zone/],
    [schedule({ slot_duration_minutes: 0 }), /Slot length/],
    [schedule({ booking_window_days: 400 }), /Booking window/],
    [schedule({ weekly_schedule: week([{ start: '10:00', end: '09:00' }]) }), /end after it starts/],
    [schedule({ weekly_schedule: week([{ start: '09:00', end: '11:00' }, { start: '10:30', end: '12:00' }]) }), /overlaps/],
    [schedule({ weekly_schedule: week([{ start: '9am', end: '10:00' }]) }), /times like/],
    [schedule({ blackout_dates: ['2027-02-30'] }), /real dates/],
    // The fog bounds keep a typo from fogging a day to nothing or leaving it wide open.
    [schedule({ fog_density_percent: 10 }), /Fog density/],
    [schedule({ fog_density_percent: 100 }), /Fog density/],
    [schedule({ fog_min_available: 0 }), /Open slots per day/],
    [schedule({ fog_min_available: 40 }), /Open slots per day/],
  ];
  for (const [config, reason] of cases) {
    const parsed = availability.parseAvailabilityConfig(config);
    assert.equal(parsed.ok, false);
    assert.match(parsed.error, reason);
  }
});

test('Until the first save the homepage gets the default schedule, in UTC and for older pages in Pacific', async () => {
  const { config, saved } = await (await adminAvailability(post({ password, action: 'get' }), {})).json();
  assert.equal(saved, false);
  assert.equal(config.timezone, 'America/Los_Angeles');
  const target = new Date(Date.now() + 40 * 86_400_000);
  const year = target.getUTCFullYear();
  const month = target.getUTCMonth() + 1;
  const utc = await slotsFor(year, month);
  assert.equal(utc.timezone, 'UTC');
  assert.deepEqual(utc.policy, { min_notice_hours: 12, booking_window_days: 91 });
  const legacy = await slotsFor(year, month, null);
  assert.equal(legacy.timezone, 'America/Los_Angeles');
  // Older pages read Pacific wall-clock slots; those must be the default weekday hours.
  const weekdayTimes = new Set(legacy.slots.filter(s => new Date(`${s.slot_date}T12:00Z`).getUTCDay() === 3).map(s => s.start_time));
  assert.deepEqual([...weekdayTimes].sort(), ['07:00', '07:30', '08:00', '08:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30']);
  assert(utc.slots.every(s => s.id === Number(`${s.slot_date.replace(/-/g, '')}${s.start_time.replace(':', '')}`)));
});

test('Saved hours reach the homepage in UTC, and bookings validate against them', async () => {
  const res = await save(schedule());
  assert.equal(res.status, 200);
  const stored = await res.json();
  assert.equal(stored.saved, true);
  // Every Monday 09:00 and 09:30 London time, and nothing else.
  const { slots } = await slotsFor(2027, 1);
  assert(slots.length > 0);
  assert(slots.every(s => ['09:00', '09:30'].includes(s.start_time) && new Date(`${s.slot_date}T12:00Z`).getUTCDay() === 1));
  const summer = await slotsFor(2027, 7);
  assert(summer.slots.every(s => ['08:00', '08:30'].includes(s.start_time)), 'BST moves the UTC hour');

  const booked = await bookSlot(post(booking(slots[0])), {});
  assert.equal(booked.status, 201);
  const confirmation = await booked.json();
  assert.equal(confirmation.slot_date, slots[0].slot_date);
  assert.equal(confirmation.start_time, '09:00');
  assert.equal((await bookSlot(post(booking({ id: slots[0].id + 100 })), {})).status, 404, '10:00 is not on the schedule');
});

test('Booking endpoint accepts U.S./UK numbers and rejects invalid phone payloads before reserving a slot', async () => {
  await save(schedule());
  const { slots } = await slotsFor(2027, 1);
  for (const phone of ['123', '+4915123456789', '+44007700900123', '4155550123 ext 4', 4155550123]) {
    const response = await bookSlot(post(booking(slots[0], { phone })), {});
    assert.equal(response.status, 400, String(phone));
    assert.match((await response.json()).error, /complete U.S. or UK phone number/);
  }
  const formats = [
    { phone: '+447700900123' }, { phone: '+14155550123' },
    { phone: '+44 (0)7700 900123' }, { phone: '(415) 555-0123' },
    { phone: '07700 900123', phone_country: 'GB' },
  ];
  for (const [index, fields] of formats.entries()) {
    assert.equal((await bookSlot(post(booking(slots[index], fields)), {})).status, 201, fields.phone);
  }
});

test('Minimum notice and the booking window apply to the calendar and to booking', async () => {
  await save(schedule({ weekly_schedule: week([{ start: '00:00', end: '24:00' }]), slot_duration_minutes: 60, min_notice_hours: 48, booking_window_days: 3 }));
  const now = Date.now();
  const months = new Set([0, 1, 2, 3, 4].map(d => { const t = new Date(now + d * 86_400_000); return `${t.getUTCFullYear()}-${t.getUTCMonth() + 1}`; }));
  const slots = [];
  for (const key of months) {
    const [y, m] = key.split('-').map(Number);
    slots.push(...(await slotsFor(y, m)).slots);
  }
  const starts = slots.map(s => Date.parse(`${s.slot_date}T${s.start_time}:00Z`));
  assert(starts.length >= 20);
  assert(starts.every(t => t >= now + 48 * 3600_000 - 60_000 && t < now + 3 * 86_400_000 + 60_000));

  const soon = new Date(Math.ceil((now + 3600_000) / 3600_000) * 3600_000 + 3600_000);
  const id = Number(soon.toISOString().slice(0, 16).replace(/[-T:]/g, ''));
  const tooSoon = await bookSlot(post(booking({ id })), {});
  assert.equal(tooSoon.status, 409);
  assert.match((await tooSoon.json()).error, /48 hours in advance/);
});

test('Saving requires the admin password and a valid schedule', async () => {
  assert.equal((await adminAvailability(post({ action: 'get' }), {})).status, 401);
  assert.equal((await adminAvailability(post({ password: 'wrong', action: 'save', config: schedule() }), {})).status, 401);
  const bad = await adminAvailability(post({ password, action: 'save', config: schedule({ timezone: 'Nowhere' }) }), {});
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).error, /time zone/);
});

test('Only one concurrent request can reserve a slot and booked availability is accurate', async () => {
  const now = new Date();
  const year = now.getUTCFullYear(), month = now.getUTCMonth() + 1;
  const initial = await slotsFor(year, month);
  const slot = initial.slots[0];
  assert(slot);
  const responses = await Promise.all([bookSlot(post(booking(slot)), {}), bookSlot(post(booking(slot)), {})]);
  assert.deepEqual(responses.map(r => r.status).sort(), [201, 409]);
  const confirmation = await responses.find(response => response.status === 201).json();
  assert(confirmation.booking_id.length <= 20, 'Compatible with the legacy booking ID column');
  const updated = await slotsFor(year, month);
  const reserved = updated.slots.find(s => s.id === slot.id);
  assert.equal(reserved.is_booked, true);
  assert(Number.isFinite(Date.parse(reserved.booked_at)));
  assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM call_reservations')).rows[0].count, 1);
  const activity = (await load('netlify/functions/booking-activity.ts')).default;
  const feed = await (await activity(new Request('https://example.invalid'), {})).json();
  assert.equal(feed.schools_last_week, 1);
  assert(feed.latest_booking_at);
  // The public feed is anonymous: no school, owner, email or phone ever leaves the store.
  assert.equal(feed.recent.length, 1);
  assert.deepEqual(feed.recent[0], { discipline: null, city: null, region: null, country: null, students: 80, booked_at: feed.recent[0].booked_at });
  for (const secret of ['QA Dojo', 'Quinn', 'owner@example', '5555550123']) assert(!JSON.stringify(feed).includes(secret), secret);
});

test('Bookings keep an anonymous profile (style, IP place, size) that slots and the activity feed show', async () => {
  const now = new Date();
  const next = now.getUTCMonth() === 11 ? [now.getUTCFullYear() + 1, 1] : [now.getUTCFullYear(), now.getUTCMonth() + 2];
  const open = [...(await slotsFor(now.getUTCFullYear(), now.getUTCMonth() + 1)).slots, ...(await slotsFor(...next)).slots];
  const [first, second, third] = open;
  const austin = { geo: { city: 'Austin', subdivision: { code: 'TX' }, country: { code: 'US' } } };
  const leeds = { geo: { city: 'Leeds', subdivision: { code: 'ENG' }, country: { code: 'GB' } } };
  // The style comes from the form, else from the school's own name; junk is ignored, never stored.
  assert.equal((await bookSlot(post(booking(first, { school_name: 'Iron Circle BJJ', email: 'a@example.invalid', num_students: 140 })), austin)).status, 201);
  assert.equal((await bookSlot(post(booking(second, { school_name: 'Smith Academy', discipline: 'karate', email: 'b@example.invalid' })), leeds)).status, 201);
  assert.equal((await bookSlot(post(booking(third, { school_name: 'Plain Gym', discipline: '<script>', email: 'c@example.invalid' })),
    { geo: { city: '<b>Evil</b>', subdivision: { code: 'not a region' }, country: { code: 'USA' } } })).status, 201);
  const stored = (await db.query('SELECT discipline, city, region, country, students FROM call_reservations ORDER BY school_name')).rows;
  assert.deepEqual(stored, [
    { discipline: 'bjj', city: 'Austin', region: 'TX', country: 'US', students: 140 },
    { discipline: null, city: null, region: null, country: null, students: 80 },
    { discipline: 'karate', city: 'Leeds', region: 'ENG', country: 'GB', students: 80 },
  ]);

  const month = Number(String(first.id).slice(4, 6));
  const booked = (await slotsFor(Math.floor(first.id / 1e8), month)).slots.find(s => s.id === first.id);
  assert.deepEqual(booked.booked_by, { discipline: 'bjj', city: 'Austin', region: 'TX', country: 'US' });

  // A call running right now is reported, without who it is with.
  await db.query(`INSERT INTO call_reservations (request_id, booking_id, starts_at, ends_at, email, school_name, owner_name, confirmation, discipline, city, region, country)
    VALUES ('00000000-0000-4000-8000-000000000001', 'MAT-LIVE-1', NOW() - interval '10 minutes', NOW() + interval '20 minutes',
      'd@example.invalid', 'Live MMA', 'Dana Live', '{}', 'mma', 'Denver', 'CO', 'US')`);
  const activity = (await load('netlify/functions/booking-activity.ts')).default;
  const feed = await (await activity(new Request('https://example.invalid'), {})).json();
  assert.equal(feed.recent.length, 4);
  assert.deepEqual(feed.week_by_discipline, { bjj: 1, karate: 1, mma: 1, unknown: 1 });
  assert.deepEqual(feed.week_by_region, { 'US-TX': 1, 'GB-ENG': 1, 'US-CO': 1 });
  assert.deepEqual(feed.in_progress, { discipline: 'mma', city: 'Denver', region: 'CO', country: 'US' });
  for (const secret of ['Iron Circle', 'Smith', 'Quinn', 'Dana', '@example', '5555550123']) assert(!JSON.stringify(feed).includes(secret), secret);
});
