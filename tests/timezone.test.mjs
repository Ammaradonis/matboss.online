import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { find } = require('geo-tz');

async function load(file) {
  const out = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false,
    plugins: [{ name: 'geo', setup(b) {
      b.onResolve({ filter: /^geo-tz$/ }, () => ({ path: 'geo', namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const find = globalThis.__findZone;' }));
    } }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
}
globalThis.__findZone = find;
const time = await load('src/lib/zonedTime.ts');
const handler = (await load('netlify/functions/visitor-timezone.ts')).default;

test('2026 UK and US autumn transitions use independent appointment-date offsets', () => {
  for (const [instant, london, ny] of [
    ['2026-10-24T12:00Z', '+01:00', '-04:00'],
    ['2026-10-25T12:00Z', '+00:00', '-04:00'],
    ['2026-11-01T12:00Z', '+00:00', '-05:00'],
  ]) {
    assert.equal(time.formatUtcOffset(new Date(instant), 'Europe/London'), london);
    assert.equal(time.formatUtcOffset(new Date(instant), 'America/New_York'), ny);
  }
  assert.equal(time.zonedTimeToDate('2026-10-25', '01:30', 'Europe/London').toISOString(), '2026-10-25T00:30:00.000Z');
  assert.equal(time.zonedTimeToDate('2026-11-01', '01:30', 'America/New_York').toISOString(), '2026-11-01T05:30:00.000Z');
});

test('Split-state locations use geographic boundaries, including Arizona exceptions', async () => {
  for (const [latitude, longitude, summer, winter] of [
    [31.7619, -106.485, '-06:00', '-07:00'], // El Paso, Texas
    [32.7767, -96.797, '-05:00', '-06:00'], // Dallas, Texas
    [30.4213, -87.2169, '-05:00', '-06:00'], // Pensacola, Florida
    [25.7617, -80.1918, '-04:00', '-05:00'], // Miami, Florida
    [41.5934, -87.3464, '-05:00', '-06:00'], // Gary, Indiana
    [39.7684, -86.1581, '-04:00', '-05:00'], // Indianapolis
    [33.4484, -112.074, '-07:00', '-07:00'], // Phoenix, Arizona
    [35.6806, -109.0526, '-06:00', '-07:00'], // Window Rock, Navajo Nation
    [21.3099, -157.8581, '-10:00', '-10:00'], // Honolulu
  ]) {
    const response = await handler(new Request('https://example.invalid'), { geo: { latitude, longitude } });
    const { timezone } = await response.json();
    assert(timezone);
    assert.equal(time.formatUtcOffset(new Date('2026-07-01T12:00Z'), timezone), summer);
    assert.equal(time.formatUtcOffset(new Date('2026-12-01T12:00Z'), timezone), winter);
    assert.equal(response.headers.get('cache-control'), 'private, no-store, max-age=0');
  }
});

test('IP zone wins; invalid or missing coordinates cannot invent a state timezone', async () => {
  const request = new Request('https://example.invalid');
  assert.equal((await (await handler(request, { geo: { timezone: 'America/Chicago', latitude: 31.7619, longitude: -106.485 } })).json()).timezone, 'America/Chicago');
  for (const geo of [{}, { timezone: 'nonsense' }, { latitude: null, longitude: null }, { latitude: '31', longitude: '-106' }, { latitude: 91, longitude: 0 }]) {
    assert.equal((await (await handler(request, { geo })).json()).timezone, null);
  }
});
