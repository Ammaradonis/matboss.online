import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';

// The booking calendar's FOMO style: its wording, and the live presence behind
// "N others are looking". Everything must come from real data; no data, no claim.
process.env.PASSWORD = 'fixture-admin-password';
const db = new PGlite();
globalThis.__proofTestDb = db;

async function load(file) {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false,
    plugins: [{ name: 'isolate-services', setup(b) {
      b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path.endsWith('/db') ? 'export default globalThis.__proofTestDb;' : '' }));
    } }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}

let proof, presence;
before(async () => {
  mock.method(console, 'error', () => {});
  proof = await load('src/lib/bookingProof.ts');
  presence = (await load('netlify/functions/calendar-presence.ts')).default;
});
after(async () => { await db.close(); mock.restoreAll(); });

const NOW = new Date('2026-10-04T12:00:00Z');
const formatStart = date => date.toISOString().slice(11, 16);

test('Styles come from the school name only when it states one', () => {
  for (const [name, style] of [
    ['Iron Circle BJJ', 'bjj'], ['Gracie Barra Austin', 'bjj'], ['Atos Jiu-Jitsu', 'bjj'], ['Tiger Kickboxing', 'kickboxing'],
    ['Elite Boxing Club', 'boxing'], ['Seoul TKD', 'taekwondo'], ['Phoenix Muay Thai & BJJ', 'muay_thai'],
    ['Kyokushin Dojo', 'karate'], ['Ronin MMA', 'mma'], ['Smith Academy', null], ['Dragon Martial Arts', null],
  ]) assert.equal(proof.inferDiscipline(name), style, name);
  assert.equal(proof.isDiscipline('karate'), true);
  assert.equal(proof.isDiscipline('__proto__'), false);
});

test('Phrases read naturally and never carry names', () => {
  assert.equal(proof.withArticle('MMA gym'), 'an MMA gym');
  assert.equal(proof.withArticle('BJJ academy'), 'a BJJ academy');
  assert.equal(proof.withArticle('Muay Thai gym'), 'a Muay Thai gym');
  assert.equal(proof.withArticle('100+ student judo club'), 'a 100+ student judo club');
  assert.equal(proof.countByDiscipline({ karate: 2, muay_thai: 3 }), '3 Muay Thai gyms and 2 karate schools');
  assert.equal(proof.countByDiscipline({ bjj: 1, unknown: 1, mma: 2 }), '2 MMA gyms, 1 BJJ academy and 1 martial arts school');
  assert.equal(proof.placeLabel({ city: 'Austin', region: 'TX', country: 'US' }), 'Austin, TX');
  assert.equal(proof.placeLabel({ city: 'Leeds', region: 'ENG', country: 'GB' }), 'Leeds, England');
  assert.equal(proof.placeLabel({ city: 'Toronto', region: 'ON', country: 'CA' }), 'Toronto, Canada');
  assert.equal(proof.placeLabel({ region: 'TX', country: 'US' }), 'Texas');
  assert.equal(proof.placeLabel({}), null);
  // Student counts are banded so one booking can't be traced to one school.
  assert.equal(proof.schoolPhrase({ discipline: 'bjj', students: 140, city: 'Austin', region: 'TX', country: 'US' }), 'a 100+ student BJJ academy from Austin, TX');
  assert.equal(proof.schoolPhrase({ discipline: null, students: 12 }), 'a martial arts school');
});

test('With no bookings, viewers or open times there is nothing to say', () => {
  assert.deepEqual(proof.proofMessages({ activity: null, presence: null, visitor: {}, openStarts: [], bookedSoon: false, now: NOW, formatStart }), []);
  const empty = { schools_last_week: 0, calls_next_12_hours: 0, latest_booking_at: null, recent: [], upcoming_by_discipline: {},
    week_by_discipline: {}, week_by_region: {}, in_progress: null };
  const quiet = { viewers: 0, same_region: 0, slot_viewers: {}, slot_in_form: [] };
  assert.deepEqual(proof.proofMessages({ activity: empty, presence: quiet, visitor: { region: 'TX', country: 'US' }, openStarts: [], bookedSoon: false, now: NOW, formatStart }), []);
});

test('Every banner line is traceable to a booking, a viewer count or the open schedule', () => {
  const activity = {
    schools_last_week: 3, calls_next_12_hours: 5, latest_booking_at: '2026-10-04T11:57:00Z',
    recent: [
      { discipline: 'taekwondo', city: 'Columbus', region: 'OH', country: 'US', students: 220, booked_at: '2026-10-04T11:57:00Z' },
      { discipline: 'karate', city: 'Austin', region: 'TX', country: 'US', students: null, booked_at: '2026-10-04T10:00:00Z' },
      { discipline: 'bjj', city: 'Austin', region: 'TX', country: 'US', students: 80, booked_at: '2026-09-01T10:00:00Z' }, // too old
    ],
    upcoming_by_discipline: { karate: 2, muay_thai: 3 },
    week_by_discipline: { bjj: 6 },
    week_by_region: { 'US-TX': 2 },
    in_progress: { discipline: 'mma', city: 'Denver', region: 'CO', country: 'US' },
  };
  const live = { viewers: 3, same_region: 1, slot_viewers: {}, slot_in_form: [] };
  const opens = [new Date('2026-10-04T15:00:00Z'), new Date('2026-10-06T15:00:00Z')];
  const lines = proof.proofMessages({ activity, presence: live, visitor: { region: 'TX', country: 'US' }, openStarts: opens, bookedSoon: true, now: NOW, formatStart })
    .map(message => message.text);
  assert.deepEqual(lines, [
    "Happening now: Ammar's scheduled call with an MMA gym from Denver, CO",
    '3 other people are looking at this calendar right now · 1 in Texas',
    'A 200+ student Taekwondo school from Columbus, OH booked a call · 3 minutes ago',
    'A karate school from Austin, TX booked a call · 2 hours ago',
    '3 Muay Thai gyms and 2 karate schools will meet Ammar in the next 12 hours',
    '2 schools in Texas booked a call this week',
    '6 BJJ academies booked in the last 7 days',
    'Next open time: 15:00 · starts in 3h',
    'Only 2 open times left in the next 7 days',
  ]);
  // "left" is only used once something in that window is actually booked.
  const unbooked = proof.proofMessages({ activity: null, presence: null, visitor: {}, openStarts: opens, bookedSoon: false, now: NOW, formatStart });
  assert.equal(unbooked.at(-1).text, 'Only 2 open times in the next 7 days');
});

test('Slot labels: live form first, then viewers, then scarcity; at most two', () => {
  const live = { viewers: 2, same_region: 0, slot_viewers: { 202610251500: 2 }, slot_in_form: [202610251500] };
  const base = { slotId: 202610251500, openThatDay: 1, bookedThatDay: 1, isSoonest: true, popularHour: 15, hour: 15, presence: live };
  assert.deepEqual(proof.slotLabels(base).map(l => l.text), ['Someone is booking this now', '2 others viewing']);
  assert.deepEqual(proof.slotLabels({ ...base, presence: null }).map(l => l.text), ['Last open time this day', 'Soonest available']);
  assert.deepEqual(proof.slotLabels({ ...base, presence: null, bookedThatDay: 0, isSoonest: false }).map(l => l.text), ['Only time this day', 'Often-booked hour']);
  assert.deepEqual(proof.slotLabels({ ...base, presence: null, openThatDay: 4, isSoonest: false, popularHour: null }), []);
});

// ─── presence ────────────────────────────────────────────────────────────────

const S1 = 202610251500, S2 = 202610251530;
const texas = { subdivision: { code: 'TX' }, country: { code: 'US' } };
async function beat(body, ip, geo = texas, headers = {}) {
  const res = await presence(new Request('https://matboss.example.invalid/.netlify/functions/calendar-presence', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  }), { ip, geo });
  return { status: res.status, body: await res.json() };
}

test('Presence counts each other network once, per slot, and forgets leavers and stale visits', async () => {
  assert.deepEqual((await beat({ visible: [S1, S2] }, '198.51.100.1')).body, { viewers: 0, same_region: 0, slot_viewers: {}, slot_in_form: [] });
  // Junk slot ids are dropped; B has S1 on screen and S2 open in the booking form (A can see both).
  const b = await beat({ visible: [S1, 123, 'x', 209999999999], form: S2 }, '198.51.100.2');
  assert.deepEqual(b.body, { viewers: 1, same_region: 1, slot_viewers: { [S1]: 1, [S2]: 1 }, slot_in_form: [] });
  const a = await beat({ visible: [S1, S2] }, '198.51.100.1');
  assert.deepEqual(a.body, { viewers: 1, same_region: 1, slot_viewers: { [S1]: 1 }, slot_in_form: [S2] });
  // A second tab on A's connection is still A, not a new viewer.
  assert.equal((await beat({ visible: [] }, '198.51.100.1')).body.viewers, 1);
  // A visitor elsewhere sees two viewers, none in their own region.
  const london = await beat({ visible: [S2] }, '203.0.113.9', { subdivision: { code: 'ENG' }, country: { code: 'GB' } });
  assert.deepEqual(london.body, { viewers: 2, same_region: 0, slot_viewers: {}, slot_in_form: [S2] });

  assert.equal((await beat({ leave: true }, '198.51.100.2')).status, 200);
  assert.deepEqual((await beat({ visible: [S1, S2] }, '198.51.100.1')).body, { viewers: 1, same_region: 0, slot_viewers: { [S2]: 1 }, slot_in_form: [] });
  await db.query("UPDATE calendar_presence SET last_seen = NOW() - interval '2 minutes'");
  assert.equal((await beat({ visible: [S1] }, '198.51.100.1')).body.viewers, 0);

  // Only keyed hashes are stored, never the address.
  const keys = (await db.query('SELECT visitor_key FROM calendar_presence')).rows.map(row => row.visitor_key);
  assert(keys.length >= 1 && keys.every(key => /^[\w-]{32}$/.test(key) && !key.includes('198.51')));
});

test('Presence refuses cross-site posts and does not count visits without an address', async () => {
  assert.equal((await beat({ visible: [S1] }, '198.51.100.7', texas, { Origin: 'https://evil.example' })).status, 403);
  const before = (await db.query('SELECT COUNT(*)::int AS n FROM calendar_presence')).rows[0].n;
  assert.deepEqual((await beat({ visible: [S1] }, undefined)).body, { viewers: 0, same_region: 0, slot_viewers: {}, slot_in_form: [] });
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM calendar_presence')).rows[0].n, before);
});
