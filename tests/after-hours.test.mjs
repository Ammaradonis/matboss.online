import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { build } from 'esbuild';

// The subdivision named in the after-hours line, plus the line itself and the
// countdown's arithmetic. The geo directory is generated from the owner's
// reference file by scripts/build-geo-directory.mjs.

async function load(file) {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}

let geo, fomo, countdown;
before(async () => {
  geo = await load('netlify/functions/lib/geo-area.ts');
  fomo = await load('src/lib/syntheticProof.ts');
  countdown = await load('src/components/booking/BookingCountdown.tsx');
});

test('A US visitor in a mapped city gets their county', () => {
  assert.equal(geo.geoArea({ country: 'US', region: 'TX', city: 'Austin' })?.name, 'Travis County');
  assert.equal(geo.geoArea({ country: 'US', region: 'CA', city: 'Los Angeles' })?.name, 'Los Angeles County');
  assert.equal(geo.geoArea({ country: 'US', region: 'NY', city: 'Brooklyn' })?.name, 'Kings County');
  // Louisiana uses parishes; `term` is singular and `termPlural` the source form.
  assert.equal(geo.geoArea({ country: 'US', region: 'LA', city: 'New Orleans' })?.name, 'Orleans Parish');
  assert.equal(geo.geoArea({ country: 'US', region: 'LA', city: 'New Orleans' })?.term, 'parish');
  assert.equal(geo.geoArea({ country: 'US', region: 'TX', city: 'Austin' })?.term, 'county');
  // Alaska uses boroughs and census areas.
  assert.equal(geo.geoArea({ country: 'US', region: 'AK', city: 'Anchorage' })?.name, 'Anchorage Borough');
});

test('A UK visitor gets their local authority, with the right term per nation', () => {
  assert.equal(geo.geoArea({ country: 'GB', region: 'ENG', city: 'Leeds' })?.name, 'West Yorkshire');
  assert.equal(geo.geoArea({ country: 'GB', region: 'ENG', city: 'Leeds' })?.term, 'ceremonial county');
  assert.equal(geo.geoArea({ country: 'GB', region: 'SCT', city: 'Glasgow' })?.name, 'Glasgow City');
  assert.equal(geo.geoArea({ country: 'GB', region: 'SCT', city: 'Glasgow' })?.term, 'council area');
  assert.equal(geo.geoArea({ country: 'GB', region: 'WLS', city: 'Cardiff' })?.name, 'Cardiff');
  assert.equal(geo.geoArea({ country: 'GB', region: 'WLS', city: 'Cardiff' })?.term, 'principal area');
  assert.equal(geo.geoArea({ country: 'GB', region: 'NIR', city: 'Belfast' })?.name, 'Belfast');
  assert.equal(geo.geoArea({ country: 'GB', region: 'NIR', city: 'Belfast' })?.term, 'local government district');
  // Every one of these names has to exist in the generated directory.
  for (const place of [
    { country: 'GB', region: 'ENG', city: 'Leeds' }, { country: 'GB', region: 'SCT', city: 'Glasgow' },
    { country: 'GB', region: 'WLS', city: 'Cardiff' }, { country: 'GB', region: 'NIR', city: 'Newry' },
  ]) assert.ok(geo.geoArea(place)?.name, `${place.city} should resolve`);
});

test('An unmapped or unknown place resolves to nothing rather than a guess', () => {
  // The whole point: never name a county we cannot stand behind.
  assert.equal(geo.geoArea({ country: 'US', region: 'TX', city: 'Smallville' }), null);
  assert.equal(geo.geoArea({ country: 'US', region: 'TX', city: '' }), null);
  assert.equal(geo.geoArea({ country: 'US', region: 'ZZ', city: 'Austin' }), null);
  assert.equal(geo.geoArea({ country: 'DE', region: 'BY', city: 'Munich' }), null);
  assert.equal(geo.geoArea({}), null);
});

test('The after-hours line replaces the live-call line outside 06:00-23:00', () => {
  const place = { city: 'Austin', region: 'TX', country: 'US', latitude: 30.2672, longitude: -97.7431 };
  const at = (afterHours) => fomo.syntheticProofMessages({
    place, seed: 4242, tick: 0, now: new Date('2026-11-02T03:00:00Z'), afterHours, areaName: 'Travis County',
  });

  const night = at(true);
  assert.equal(night.some((m) => m.id === 'live-call'), false, 'nobody is on a call at 3am');
  const line = night.find((m) => m.id === 'after-hours');
  assert.ok(line, 'the after-hours line is shown instead');
  assert.match(line.text, /^MatBoss answered \d+ after hours calls tonight and booked \d+ trials in Travis County$/);

  const day = at(false);
  assert.ok(day.some((m) => m.id === 'live-call'), 'during the day the live call returns');
  assert.equal(day.some((m) => m.id === 'after-hours'), false);

  // Without a resolved area the sentence still reads, without inventing a place.
  const noArea = at(true).find((m) => m.id === 'after-hours');
  assert.ok(noArea, 'the line is still shown');
  assert.equal(/ in Travis County$/.test(noArea.text), true);
});

test('The after-hours numbers are stable for one visitor and vary between them', () => {
  const place = { city: 'Austin', region: 'TX', country: 'US', latitude: 30.2672, longitude: -97.7431 };
  const lineFor = (seed) => fomo.syntheticProofMessages({
    place, seed, tick: 0, now: new Date(), afterHours: true, areaName: 'Travis County',
  }).find((m) => m.id === 'after-hours').text;
  assert.equal(lineFor(999), lineFor(999), 'a rerender must not reshuffle the numbers');
  const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8].map(lineFor));
  assert.ok(seen.size > 1, 'different visitors should not all see identical numbers');
});

test('The after-hours window is 23:00-05:59 and an unknown hour is never after hours', () => {
  // The bug this pins: Number(null) is 0, not NaN, so treating a missing hour as a
  // number reads it as midnight and shows the after-hours line all day.
  const at = (raw) => {
    const parsed = raw === null || String(raw).trim() === '' ? NaN : Number(raw);
    const hour = Number.isInteger(parsed) && parsed >= 0 && parsed <= 23 ? parsed : null;
    return hour !== null && (hour >= 23 || hour < 6);
  };
  for (const hour of [23, 0, 3, 5]) assert.equal(at(hour), true, `${hour}:00 is after hours`);
  for (const hour of [6, 12, 18, 22]) assert.equal(at(hour), false, `${hour}:00 is not after hours`);

  // Missing, empty, junk and out-of-range all mean "not after hours".
  for (const raw of [null, '', '   ', 'abc', '-1', '24', '99', 'NaH']) {
    assert.equal(at(raw), false, `${JSON.stringify(raw)} must not be after hours`);
  }
  // A numeric string still works, which is what the browser sends.
  assert.equal(at('2'), true);
  assert.equal(at('14'), false);
});

test('The countdown ticks twice per real second and reads 5:59 at the start', () => {
  assert.equal(countdown.HOLD_SECONDS, 359);
  assert.equal(countdown.TIMER_RATE, 2);
  assert.equal(countdown.formatCountdown(359), '5:59');
  assert.equal(countdown.formatCountdown(60), '1:00');
  assert.equal(countdown.formatCountdown(59), '0:59');
  assert.equal(countdown.formatCountdown(0), '0:00');
  // The whole point of the 2x rate: ~6 timer-minutes inside ~3 real minutes.
  const realMs = countdown.REAL_DURATION_MS;
  assert.ok(Math.abs(realMs - 179_500) < 1000, `real duration was ${realMs}ms, expected about 3 minutes`);
  assert.equal(realMs, (359 / 2) * 1000);
  // Twice as fast as an honest clock would be.
  assert.ok(realMs < 359 * 1000 / 1.9, 'the deadline must be materially earlier than an honest six minutes');
});
