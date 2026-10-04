import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { build } from 'esbuild';

// The US time zone index learned from the 'U.S. Conquest' school coordinates, checked
// against real school locations in the 14 states whose schools span more than one zone.
const output = await build({ entryPoints: ['netlify/functions/lib/locality-zone.ts'], bundle: true, platform: 'node', format: 'esm', write: false });
const { localityZone, stateZones } = await import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
const fixture = JSON.parse(fs.readFileSync('tests/fixtures/us-multizone-places.json', 'utf8'));

// Runtimes write a zero offset as either "GMT" or "GMT+00:00"; normalize to the latter.
const offset = (zone, iso) => new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
  .formatToParts(new Date(iso)).find((part) => part.type === 'timeZoneName').value.replace(/^GMT$/, 'GMT+00:00');
// Zones with different names (America/Indiana/Indianapolis vs America/New_York) are the same clock if every offset matches.
const SAMPLE_DAYS = ['2026-10-24T12:00Z', '2026-10-31T12:00Z', '2026-11-02T12:00Z', '2027-01-15T12:00Z', '2027-03-15T12:00Z', '2027-07-01T12:00Z'];
const sameClock = (a, b) => SAMPLE_DAYS.every((day) => offset(a, day) === offset(b, day));

test('Real school locations in multi-zone states resolve to their own zone by ZIP', () => {
  const states = new Set(fixture.map((p) => p.state));
  assert.equal(states.size, 14);
  const wrong = fixture.filter((p) => !sameClock(localityZone({ country: 'US', region: p.state, postalCode: p.zip }).zone, p.zone));
  // ZIPs that straddle a zone line (e.g. 36856 by Phenix City, AL) fall back to the state's main zone.
  assert(wrong.length <= 2, `${wrong.length} of ${fixture.length} wrong: ${JSON.stringify(wrong)}`);
});

test('Cities on the far side of a state line get their real zone', () => {
  const cases = [
    ['TX', 'El Paso', 'America/Denver'], ['FL', 'Pensacola', 'America/Chicago'], ['TN', 'Knoxville', 'America/New_York'],
    ['SD', 'Rapid City', 'America/Denver'], ['IN', 'Gary', 'America/Chicago'], ['KY', 'Bowling Green', 'America/Chicago'],
    ['OR', 'Ontario', 'America/Boise'], ['ID', "Coeur d'Alene", 'America/Los_Angeles'], ['NE', 'Scottsbluff', 'America/Denver'],
    ['ND', 'Dickinson', 'America/Denver'], ['MI', 'Menominee', 'America/Menominee'], ['AL', 'Phenix City', 'America/New_York'],
  ];
  for (const [region, city, zone] of cases) {
    assert.deepEqual(localityZone({ country: 'US', region: `US-${region}`, city }), { zone, precise: true }, `${city}, ${region}`);
  }
});

test('A state alone settles the zone only when the state has one', () => {
  assert.deepEqual(localityZone({ country: 'US', region: 'CO' }), { zone: 'America/Denver', precise: true });
  assert.deepEqual(localityZone({ country: 'US', region: 'TX' }), { zone: 'America/Chicago', precise: false });
  assert.deepEqual(stateZones('TX'), ['America/Chicago', 'America/Denver']);
  assert.deepEqual(stateZones('CO'), []);
  assert.equal(localityZone({ country: 'GB', region: 'ENG', city: 'London' }), null);
  assert.equal(localityZone({ country: 'US', region: 'ZZ' }), null);
});

test('visitor-timezone uses the index when the IP lookup has no zone, and never trusts a country-only US guess', async () => {
  const { createRequire } = await import('node:module');
  globalThis.__findZone = createRequire(import.meta.url)('geo-tz').find;
  const built = await build({ entryPoints: ['netlify/functions/visitor-timezone.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
    plugins: [{ name: 'geo', setup(b) {
      b.onResolve({ filter: /^geo-tz$/ }, () => ({ path: 'geo', namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const find = globalThis.__findZone;' }));
    } }] });
  const handler = (await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`)).default;
  const lookup = async (geo) => (await handler(new Request('https://example.invalid'), { geo })).json();
  const us = (extra) => ({ country: { code: 'US' }, ...extra });

  // Country-only US record: Netlify's default point (Kansas, Central time) is ignored; the device decides.
  assert.equal((await lookup(us({ timezone: 'America/Chicago', latitude: 37.751, longitude: -97.822 }))).timezone, null);
  // State-only records: enough in a one-zone state, not in a split state (its zones go to the browser).
  assert.equal((await lookup(us({ subdivision: { code: 'CO' } }))).timezone, 'America/Denver');
  const texas = await lookup(us({ subdivision: { code: 'TX' } }));
  assert.equal(texas.timezone, null);
  assert.deepEqual(texas.stateZones, ['America/Chicago', 'America/Denver']);
  // City or ZIP known but no zone from Netlify: the learned index fills it in.
  assert.equal((await lookup(us({ subdivision: { code: 'TX' }, city: 'El Paso' }))).timezone, 'America/Denver');
  assert.equal((await lookup(us({ subdivision: { code: 'IN' }, city: 'Gary' }))).timezone, 'America/Chicago');
  // Netlify's own city-level zone still wins.
  assert.equal((await lookup(us({ subdivision: { code: 'TX' }, city: 'Dallas', timezone: 'America/Chicago' }))).timezone, 'America/Chicago');
  // A single-zone country can use a country-level zone.
  assert.equal((await lookup({ country: { code: 'GB' }, timezone: 'Europe/London' })).timezone, 'Europe/London');
});

test('The runtime knows the 2026 clock changes, so slots after them shift by the right hour', () => {
  // UK: BST ends Sunday 25 October 2026. US: DST ends Sunday 1 November 2026.
  assert.equal(offset('Europe/London', '2026-10-24T12:00Z'), 'GMT+01:00');
  assert.equal(offset('Europe/London', '2026-10-26T12:00Z'), 'GMT+00:00');
  for (const [zone, summer, winter] of [
    ['America/New_York', 'GMT-04:00', 'GMT-05:00'], ['America/Indiana/Indianapolis', 'GMT-04:00', 'GMT-05:00'],
    ['America/Chicago', 'GMT-05:00', 'GMT-06:00'], ['America/Denver', 'GMT-06:00', 'GMT-07:00'],
    ['America/Boise', 'GMT-06:00', 'GMT-07:00'], ['America/Los_Angeles', 'GMT-07:00', 'GMT-08:00'],
    ['America/Phoenix', 'GMT-07:00', 'GMT-07:00'], ['Pacific/Honolulu', 'GMT-10:00', 'GMT-10:00'],
  ]) {
    assert.equal(offset(zone, '2026-10-31T12:00Z'), summer, `${zone} before 1 Nov`);
    assert.equal(offset(zone, '2026-11-02T12:00Z'), winter, `${zone} after 1 Nov`);
  }
  // Between the UK and US changes, London is 7 hours ahead of Los Angeles instead of 8.
  assert.equal(offset('Europe/London', '2026-10-28T12:00Z'), 'GMT+00:00');
  assert.equal(offset('America/Los_Angeles', '2026-10-28T12:00Z'), 'GMT-07:00');
});
