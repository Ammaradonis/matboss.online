import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';

// The visitor-profile Netlify function end to end: what the homepage actually gets
// back, and what reaches the database. This runs the real handler, so it covers the
// wiring that the store-level tests do not: the request, the response shape, and the
// exemptions applying before anything is written.

process.env.PASSWORD = 'fixture-admin-password';
const db = new PGlite();
globalThis.__vpDb = db;

async function load(file) {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false,
    plugins: [{ name: 'isolate-services', setup(b) {
      b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path.endsWith('/db') ? 'export default globalThis.__vpDb;' : '' }));
    } }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}

let handler, adminHandler;
before(async () => {
  mock.method(console, 'error', () => {});
  handler = (await load('netlify/functions/visitor-profile.ts')).default;
  adminHandler = (await load('netlify/functions/admin-visitors.ts')).default;
});
after(async () => { await db.close(); mock.restoreAll(); });

const request = (ip, { hour, country = 'US', region = 'NY', city = 'Brooklyn' } = {}) => {
  const headers = { 'x-nf-client-connection-ip': ip };
  if (hour !== undefined) headers['x-visitor-hour'] = String(hour);
  return new Request('https://matboss.online/.netlify/functions/visitor-profile', {
    method: 'GET',
    headers,
  });
};
const context = (ip, { country = 'US', region = 'NY', city = 'Brooklyn' } = {}) => ({
  ip, geo: { country: { code: country }, subdivision: { code: country === 'US' ? `US-${region}` : region }, city },
});
const countRows = async () => (await db.query('SELECT COUNT(*)::int AS n FROM visitor_profiles')).rows[0].n;

test('A tracked visitor gets a token, an epoch and their county', async () => {
  const res = await handler(request('198.51.100.11'), context('198.51.100.11'));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.tracked, true);
  assert.equal(typeof body.token, 'string');
  assert.ok(body.token.length > 8);
  assert.equal(body.epoch, 0);
  assert.equal(body.afterHours, false);
  // Brooklyn resolves to Kings County, which is what the after-hours line names.
  assert.equal(body.area?.name, 'Kings County');
  // The private cache header matters: this response is specific to one address.
  assert.match(res.headers.get('Cache-Control'), /no-store/);
  assert.equal(await countRows(), 1);
});

test('The exempt address is never stored and is told it is untracked', async () => {
  const before = await countRows();
  const res = await handler(request('46.125.137.115'), context('46.125.137.115'));
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.tracked, false);
  assert.equal(body.reason, 'exempt');
  assert.equal(body.token, null, 'an exempt visitor gets no identity to seed a grid with');
  assert.equal(await countRows(), before, 'nothing may be written for the exempt address');
});

test('An address the admin adds becomes exempt through the live endpoint', async () => {
  // Add it the way /admin does, then check the visitor function honours it.
  const add = await adminHandler(new Request('https://matboss.online/.netlify/functions/admin-visitors', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: process.env.PASSWORD, action: 'add', ip: '203.0.113.42', note: 'Office' }),
  }), {});
  assert.equal(add.status, 200);

  const before = await countRows();
  const body = await (await handler(request('203.0.113.42'), context('203.0.113.42'))).json();
  assert.equal(body.tracked, false);
  assert.equal(body.reason, 'exempt');
  assert.equal(await countRows(), before, 'an admin-exempted address is not stored either');

  // And removing it puts the address back in the pool.
  const remove = await adminHandler(new Request('https://matboss.online/.netlify/functions/admin-visitors', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: process.env.PASSWORD, action: 'remove', ip: '203.0.113.42' }),
  }), {});
  assert.equal(remove.status, 200);
  const after = await (await handler(request('203.0.113.42'), context('203.0.113.42'))).json();
  assert.equal(after.tracked, true);
});

test('The after-hours flag follows the visitor\'s own local hour', async () => {
  const at = async (hour) => (await (await handler(request('198.51.100.12', { hour }), context('198.51.100.12'))).json()).afterHours;
  // 23:00 through 05:59 is after hours; 06:00 through 22:59 is not.
  for (const hour of [23, 0, 3, 5]) assert.equal(await at(hour), true, `${hour}:00 should be after hours`);
  for (const hour of [6, 12, 18, 22]) assert.equal(await at(hour), false, `${hour}:00 should not be after hours`);
});

test('A UK visitor is resolved to their local authority, not a US county', async () => {
  const res = await handler(
    request('198.51.100.13', { country: 'GB', region: 'SCT', city: 'Glasgow' }),
    context('198.51.100.13', { country: 'GB', region: 'SCT', city: 'Glasgow' }),
  );
  const body = await res.json();
  assert.equal(body.tracked, true);
  assert.equal(body.area?.name, 'Glasgow City');
  assert.equal(body.area?.term, 'council area');
});

test('An unplaceable visitor still gets a working profile, with no invented area', async () => {
  const res = await handler(
    request('198.51.100.14', { country: 'DE', region: 'BY', city: 'Munich' }),
    context('198.51.100.14', { country: 'DE', region: 'BY', city: 'Munich' }),
  );
  const body = await res.json();
  assert.equal(body.tracked, true, 'they are still tracked and still get a grid');
  assert.equal(body.area, null, 'but no county is invented for them');
});

test('Nothing is written when the address is missing', async () => {
  const before = await countRows();
  const res = await handler(new Request('https://matboss.online/.netlify/functions/visitor-profile', { method: 'GET' }), { ip: null, geo: {} });
  const body = await res.json();
  assert.equal(body.tracked, false);
  assert.equal(body.reason, 'no_ip');
  assert.equal(await countRows(), before);
});

test('The admin endpoint refuses a bad password and a junk address', async () => {
  const call = async (payload) => adminHandler(new Request('https://matboss.online/.netlify/functions/admin-visitors', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), {});

  assert.equal((await call({ password: 'wrong', action: 'list' })).status, 401);
  assert.equal((await call({ password: `${process.env.PASSWORD} `, action: 'list' })).status, 401);
  assert.equal((await call({ action: 'list' })).status, 401);
  const junk = await call({ password: process.env.PASSWORD, action: 'add', ip: 'not-an-ip' });
  assert.equal(junk.status, 400);
  const builtIn = await call({ password: process.env.PASSWORD, action: 'remove', ip: '46.125.137.115' });
  assert.equal(builtIn.status, 400, 'the built-in exemption cannot be removed');
});

test('The admin list always includes the built-in exemption', async () => {
  const res = await adminHandler(new Request('https://matboss.online/.netlify/functions/admin-visitors', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: process.env.PASSWORD, action: 'list' }),
  }), {});
  const body = await res.json();
  const builtIn = body.exemptions.find((row) => row.ip === '46.125.137.115');
  assert.ok(builtIn, 'the built-in address must always be listed');
  assert.equal(builtIn.built_in, true);
  assert.equal(typeof body.summary.tracked, 'number');
});
