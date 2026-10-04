import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { build } from 'esbuild';

// Winter/summer clock changes and multi-zone U.S. states.
//
// The site pins every slot to an exact instant and renders it through an IANA
// zone (Intl), so DST is arithmetic, not guesswork. These tests freeze the
// boundaries that break naive code: the 2026 U.S. transitions, the UK
// transitions, states split across two zones, and Arizona's missing DST.
// geo-tz is the same lookup visitor-timezone.ts uses when Netlify's zone field
// is empty, so these assertions cover production behavior, not a mock.

async function load(file) {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}

let zt, rules, availability, find;

before(async () => {
  zt = await load('src/lib/zonedTime.ts');
  rules = await load('src/lib/bookingRules.ts');
  availability = await load('src/lib/availability.ts');
  ({ find } = await import('geo-tz'));
});

const iso = (dateStr, time24, timeZone) => zt.zonedTimeToDate(dateStr, time24, timeZone).toISOString();

test('US spring forward 2026: 9 AM New York is 14:00 UTC before, 13:00 UTC after', () => {
  assert.equal(iso('2026-03-07', '09:00', 'America/New_York'), '2026-03-07T14:00:00.000Z');
  assert.equal(iso('2026-03-09', '09:00', 'America/New_York'), '2026-03-09T13:00:00.000Z');
});

test('A wall time inside the spring gap resolves deterministically to the hour before it', () => {
  // 2026-03-08 02:30 never happens in New York (02:00 EST jumps to 03:00 EDT).
  const resolved = zt.zonedTimeToDate('2026-03-08', '02:30', 'America/New_York');
  assert.equal(resolved.toISOString(), '2026-03-08T06:30:00.000Z');
  assert.equal(zt.getZonedParts(resolved, 'America/New_York').time24, '01:30');
});

test('A repeated fall-back wall time takes its earlier occurrence', () => {
  // 2026-11-01 01:30 happens twice in New York; the UTC instant must be the first (EDT).
  const resolved = zt.zonedTimeToDate('2026-11-01', '01:30', 'America/New_York');
  assert.equal(resolved.toISOString(), '2026-11-01T05:30:00.000Z');
  const second = new Date('2026-11-01T06:30:00.000Z');
  assert.equal(zt.getZonedParts(resolved, 'America/New_York').time24, '01:30');
  assert.equal(zt.getZonedParts(second, 'America/New_York').time24, '01:30', 'both occurrences read the same wall clock');
  assert.notEqual(resolved.getTime(), second.getTime());
});

test('UK 2026 transitions: 12:00 London is 12:00 UTC in GMT and 11:00 UTC in BST', () => {
  assert.equal(iso('2026-03-28', '12:00', 'Europe/London'), '2026-03-28T12:00:00.000Z');
  assert.equal(iso('2026-03-30', '12:00', 'Europe/London'), '2026-03-30T11:00:00.000Z');
  assert.equal(iso('2026-10-24', '12:00', 'Europe/London'), '2026-10-24T11:00:00.000Z');
  assert.equal(iso('2026-10-26', '12:00', 'Europe/London'), '2026-10-26T12:00:00.000Z');
});

test('The autumn fall-back day is 25 hours long and its repeated hour is bookable twice', () => {
  // 2026-11-01: 02:00 EDT falls back to 01:00 EST in New York, so the 01:00 hour
  // happens twice. A naive generator emits it once and the day silently loses an hour.
  const week = (blocks) => Object.fromEntries(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    .map((key) => [key, { enabled: key === 'sunday' || key === 'monday', blocks: key === 'sunday' || key === 'monday' ? blocks : [] }]));
  const schedule = (blocks) => ({
    timezone: 'America/New_York',
    slot_duration_minutes: 30,
    blackout_dates: [],
    booking_window_days: 1,
    min_notice_hours: 0,
    weekly_schedule: week(blocks),
  });

  // A window that brackets the whole local day, 00:00 EDT through 00:00 EST.
  const starts = availability.slotStartsBetween(
    schedule([{ start: '00:00', end: '24:00' }]),
    new Date('2026-11-01T00:00:00-04:00'),
    new Date('2026-11-02T00:00:00-05:00'),
  );

  // 25 local hours of 30-minute slots.
  assert.equal(starts.length, 50, 'a fall-back day has 25 hours of slots, not 24');
  assert.equal(new Set(starts.map((d) => d.getTime())).size, starts.length, 'every slot is a distinct instant');

  const oneThirty = starts.filter((d) => zt.getZonedParts(d, 'America/New_York').time24 === '01:30');
  assert.equal(oneThirty.length, 2, '01:30 happens twice');
  assert.equal(oneThirty[0].toISOString(), '2026-11-01T05:30:00.000Z', 'first occurrence is EDT');
  assert.equal(oneThirty[1].toISOString(), '2026-11-01T06:30:00.000Z', 'second occurrence is EST');
  assert.equal(oneThirty[1].getTime() - oneThirty[0].getTime(), 3_600_000, 'exactly an hour apart');

  // Both instants are genuinely part of the schedule, so both can be booked.
  const narrow = schedule([{ start: '01:00', end: '02:30' }]);
  for (const instant of oneThirty) {
    assert.equal(availability.isScheduledStart(narrow, instant), true, `${instant.toISOString()} is a scheduled start`);
  }
});

test('The spring-forward gap emits no slot, so a 23-hour day has 23 hours of slots', () => {
  const empty = Object.fromEntries(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    .map((key) => [key, { enabled: false, blocks: [] }]));
  const config = {
    timezone: 'America/New_York',
    slot_duration_minutes: 30,
    blackout_dates: [],
    booking_window_days: 1,
    min_notice_hours: 0,
    weekly_schedule: { ...empty, sunday: { enabled: true, blocks: [{ start: '00:00', end: '24:00' }] } },
  };
  const starts = availability.slotStartsBetween(
    config,
    new Date('2026-03-08T00:00:00-05:00'),
    new Date('2026-03-09T00:00:00-04:00'),
  );
  assert.equal(starts.length, 46, 'a spring-forward day has 23 hours of slots');
  const times = starts.map((d) => zt.getZonedParts(d, 'America/New_York').time24);
  assert.equal(times.includes('02:00'), false, '02:00 never happens');
  assert.equal(times.includes('02:30'), false, '02:30 never happens');
  assert.equal(times.includes('01:30'), true);
  assert.equal(times.includes('03:00'), true);
  // No wall time repeats on a spring day, and every slot is its own instant.
  assert.equal(new Set(times).size, times.length, 'no wall time is emitted twice on a spring day');
  assert.equal(new Set(starts.map((d) => d.getTime())).size, starts.length, 'every slot is a distinct instant');
});

test('Arizona stays at -07:00 all year; Denver moves, so their gap flips between 0 and 1 hour', () => {
  const jan = new Date('2026-01-15T12:00:00Z');
  const jul = new Date('2026-07-15T12:00:00Z');
  assert.equal(zt.formatUtcOffset(jan, 'America/Phoenix'), '-07:00');
  assert.equal(zt.formatUtcOffset(jul, 'America/Phoenix'), '-07:00');
  assert.equal(zt.formatUtcOffset(jan, 'America/Denver'), '-07:00');
  assert.equal(zt.formatUtcOffset(jul, 'America/Denver'), '-06:00');

  const gap = (dateStr) =>
    zt.zonedTimeToDate(dateStr, '09:00', 'America/Denver').getTime()
    - zt.zonedTimeToDate(dateStr, '09:00', 'America/Phoenix').getTime();
  assert.equal(gap('2026-01-15'), 0, 'same offset in winter');
  // Denver's wall clock is west of Phoenix's by one zone in summer, so its 09:00
  // is the earlier UTC instant; compare magnitudes.
  assert.equal(Math.abs(gap('2026-07-15')), 3_600_000, 'one hour apart in summer');
});

test('States split across zones resolve by coordinates, never by state name alone', () => {
  const zoneOf = (lat, lng) => {
    const zones = find(lat, lng);
    assert.equal(zones.length, 1, `expected one zone at ${lat},${lng}`);
    return zones[0];
  };
  // Texas: Dallas is Central, El Paso is Mountain.
  assert.equal(zoneOf(32.7767, -96.7970), 'America/Chicago');
  assert.equal(zoneOf(31.7619, -106.4850), 'America/Denver');
  // Florida: Miami is Eastern, Pensacola is Central.
  assert.equal(zoneOf(25.7617, -80.1918), 'America/New_York');
  assert.equal(zoneOf(30.4213, -87.2169), 'America/Chicago');
  // Idaho: Boise is Mountain, Coeur d'Alene is Pacific.
  assert.equal(zoneOf(43.6150, -116.2023), 'America/Boise');
  assert.equal(zoneOf(47.6777, -116.7805), 'America/Los_Angeles');
  // Arizona: Phoenix has no DST at all.
  assert.equal(zoneOf(33.4484, -112.0740), 'America/Phoenix');
});

test('The UTC wire format survives the transition night: slots round-trip to the same instant', () => {
  const before = new Date('2026-03-08T06:30:00.000Z'); // 01:30 EST
  const after = new Date('2026-03-08T07:30:00.000Z'); // 03:30 EDT
  for (const instant of [before, after, new Date('2026-11-01T05:30:00.000Z'), new Date('2026-11-01T06:30:00.000Z')]) {
    const wire = rules.toWireSlot(instant, 30);
    assert.equal(rules.slotStartsAt(wire).getTime(), instant.getTime());
    assert.equal(rules.slotEndsAt(wire).getTime(), instant.getTime() + 30 * 60_000);
  }
  // The two instants on either side of the spring gap are exactly one hour apart in UTC
  // but only an hour minus nothing apart on the local clock: 01:30 -> 03:30.
  assert.equal(zt.getZonedParts(before, 'America/New_York').time24, '01:30');
  assert.equal(zt.getZonedParts(after, 'America/New_York').time24, '03:30');
});
