import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';

// The per-visitor identity behind the FOMO layer: the exemption list, the 180-day
// rotation that makes a returning visitor see something different, and the fact
// that an exempt address is never stored at all.

process.env.PASSWORD = 'fixture-admin-password';
const db = new PGlite();
globalThis.__visitorTestDb = db;

async function load(file) {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false,
    plugins: [{ name: 'isolate-services', setup(b) {
      b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path.endsWith('/db') ? 'export default globalThis.__visitorTestDb;' : '' }));
    } }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}

let store;
before(async () => {
  mock.method(console, 'error', () => {});
  store = await load('netlify/functions/lib/visitor-store.ts');
});
after(async () => { await db.close(); mock.restoreAll(); });

const place = { country: 'US', region: 'TX', city: 'Austin' };

test('The built-in address is exempt and is never stored', async () => {
  assert.equal(await store.isExempt('46.125.137.115'), true);
  const profile = await store.rememberVisitor({ ip: '46.125.137.115', ...place });
  assert.equal(profile, null, 'an exempt visitor gets no identity');
  const rows = await db.query('SELECT COUNT(*)::int AS n FROM visitor_profiles');
  assert.equal(rows.rows[0].n, 0, 'nothing may be written for an exempt address');
});

test('An admin-added address becomes exempt, and can be removed again', async () => {
  assert.equal(await store.isExempt('203.0.113.77'), false);
  await store.addExemption('203.0.113.77', 'Office');
  assert.equal(await store.isExempt('203.0.113.77'), true);
  assert.equal(await store.rememberVisitor({ ip: '203.0.113.77', ...place }), null);

  const listed = await store.listExemptions();
  assert.ok(listed.some((row) => row.ip === '203.0.113.77' && row.note === 'Office'));

  await store.removeExemption('203.0.113.77');
  assert.equal(await store.isExempt('203.0.113.77'), false);
  // Now it is tracked like anyone else.
  const profile = await store.rememberVisitor({ ip: '203.0.113.77', ...place });
  assert.ok(profile && profile.token);
});

test('The built-in address cannot be removed', async () => {
  await assert.rejects(() => store.removeExemption('46.125.137.115'), /built in/);
});

test('A repeat visitor keeps one identity and its visit count grows', async () => {
  const first = await store.rememberVisitor({ ip: '198.51.100.5', ...place });
  const second = await store.rememberVisitor({ ip: '198.51.100.5', ...place });
  assert.equal(first.token, second.token, 'the same address keeps the same token');
  assert.equal(second.visits, 2);

  const rows = await db.query('SELECT COUNT(*)::int AS n FROM visitor_profiles');
  assert.equal(rows.rows[0].n, 2, 'one row per tracked address (the 203.0.113.77 added earlier)');
});

test('A different address gets a different identity', async () => {
  const a = await store.rememberVisitor({ ip: '198.51.100.9', ...place });
  const b = await store.rememberVisitor({ ip: '198.51.100.10', ...place });
  assert.notEqual(a.token, b.token);
});

test('The epoch advances after 180 days, so a returning visitor sees a re-roll', async () => {
  const ip = '198.51.100.200';
  // The row is stamped with the database's NOW(), so progress forwards from today
  // rather than trying to travel into the past.
  const DAY = 86_400_000;
  const today = Date.now();
  const start = await store.rememberVisitor({ ip, ...place });
  assert.equal(start.epoch, 0);

  const sameDay = await store.rememberVisitor({ ip, ...place, now: new Date(today + 3_600_000) });
  assert.equal(sameDay.epoch, 0, 'the epoch must not move within the window');

  const at179 = await store.rememberVisitor({ ip, ...place, now: new Date(today + 179 * DAY) });
  assert.equal(at179.epoch, 0, '179 days is still the same window');

  const past180 = await store.rememberVisitor({ ip, ...place, now: new Date(today + 181 * DAY) });
  assert.equal(past180.epoch, 1, 'past 180 days the epoch must advance');

  // The token stays the same - it is the identity - but the epoch re-rolls the grid.
  assert.equal(past180.token, start.token);

  // The epoch keeps climbing with real time, so a visitor who returns much later
  // has rolled more than once rather than being pinned at 1.
  const muchLater = await store.rememberVisitor({ ip, ...place, now: new Date(today + 400 * DAY) });
  assert.equal(muchLater.epoch, 2, 'two full windows have passed');
});

test('Forgetting a visitor drops the stored row', async () => {
  const ip = '198.51.100.31';
  await store.rememberVisitor({ ip, ...place });
  const found = await db.query('SELECT COUNT(*)::int AS n FROM visitor_profiles WHERE ip = $1', [ip]);
  assert.equal(found.rows[0].n, 1);
  await store.forgetVisitor(ip);
  const gone = await db.query('SELECT COUNT(*)::int AS n FROM visitor_profiles WHERE ip = $1', [ip]);
  assert.equal(gone.rows[0].n, 0);
});

test('Addresses are normalised so IPv4-mapped IPv6 is the same visitor', async () => {
  assert.equal(store.normaliseIp('::ffff:198.51.100.7'), '198.51.100.7');
  assert.equal(store.normaliseIp(' 198.51.100.7 '), '198.51.100.7');
  const a = await store.rememberVisitor({ ip: '198.51.100.7', ...place });
  const b = await store.rememberVisitor({ ip: '::ffff:198.51.100.7', ...place });
  assert.equal(a.token, b.token);
});

test('A junk exemption is refused', async () => {
  await assert.rejects(() => store.addExemption('not an ip', null), /does not look like an IP/);
  await assert.rejects(() => store.addExemption('', null), /does not look like an IP/);
});

test('The ephemeral profile needs no database and still rotates by day', () => {
  const one = store.ephemeralProfile('198.51.100.61', new Date('2026-02-01T00:00:00Z'));
  const two = store.ephemeralProfile('198.51.100.61', new Date('2026-02-01T23:00:00Z'));
  const other = store.ephemeralProfile('198.51.100.62', new Date('2026-02-01T00:00:00Z'));
  assert.equal(one.token, two.token);
  assert.notEqual(one.token, other.token);
});
