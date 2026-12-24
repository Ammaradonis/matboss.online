import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, mock, test } from 'node:test';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';

// The homepage's Christmas looks: saving them at /admin/christmas and what visitors receive.
Object.assign(process.env, { PASSWORD: 'fixture-admin-password', DATABASE_URL: 'postgres://fixture.invalid/unused' });
const password = process.env.PASSWORD;
const db = new PGlite();
let failing = false;
globalThis.__holidayTestDb = { query: (...args) => (failing ? Promise.reject(new Error('down')) : db.query(...args)) };
let admin, visitor, ids;

async function load(file) {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false,
    plugins: [{ name: 'isolate-services', setup(b) {
      b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path.endsWith('/db') ? 'export default globalThis.__holidayTestDb;' : '' }));
    } }] });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}
let offset = 0;
const realNow = Date.now;
const post = body => admin(new Request('https://matboss.example.invalid/', { method: 'POST', body: JSON.stringify(body) }), {});
// Visitor and admin functions are separate instances; step past the 5-second cache.
const seen = async () => { offset += 6_000; return visitor(new Request('https://matboss.example.invalid/'), {}); };

before(async () => {
  mock.method(console, 'error', () => {});
  mock.method(Date, 'now', () => realNow() + offset);
  admin = (await load('netlify/functions/admin-holiday.ts')).default;
  visitor = (await load('netlify/functions/holiday-looks.ts')).default;
  ids = (await load('src/lib/holidayLooks.ts')).HOLIDAY_LOOK_IDS;
});
after(() => db.close());

test('seven looks, all on until the first save', async () => {
  assert.equal(new Set(ids).size, 7);
  assert.deepEqual((await (await seen()).json()).looks, ids);
});

test('one look can be cancelled, then all of them, and they stay off', async () => {
  const without = ids.filter(id => id !== 'candy');
  assert.equal((await post({ password, action: 'save', looks: without })).status, 200);
  assert.deepEqual((await (await seen()).json()).looks, without);
  assert.equal((await post({ password, action: 'save', looks: [] })).status, 200);
  assert.deepEqual((await (await seen()).json()).looks, []);
  assert.deepEqual((await (await post({ password, action: 'get' })).json()).looks, []);
});

test('needs the admin password, and rejects unknown looks', async () => {
  assert.equal((await post({ password: 'wrong', action: 'save', looks: ids })).status, 401);
  assert.equal((await post({ password, action: 'save', looks: ['easter'] })).status, 400);
  assert.equal((await post({ password, action: 'save' })).status, 400);
  assert.deepEqual((await (await seen()).json()).looks, []);
});

test('a database outage reports an error instead of switching looks on', async () => {
  failing = true;
  assert.equal((await seen()).status, 503);
  failing = false;
});

test('every look keeps buttons and accent text readable', () => {
  const css = readFileSync('src/holiday.css', 'utf8');
  const luminance = rgb => rgb.map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const id of ids) {
    const block = css.split(`:root[data-look='${id}'] {`)[1].split('}')[0];
    const color = name => block.match(new RegExp(`--dojo-${name}: (\\d+) (\\d+) (\\d+)`)).slice(1).map(Number);
    const white = contrast(color('red'), [255, 255, 255]);
    const onPage = contrast(color('red'), color('black'));
    assert.ok(white >= 4.5, `${id}: white on accent ${white.toFixed(2)}`);
    assert.ok(onPage >= 3.9, `${id}: accent on page ${onPage.toFixed(2)}`); // the normal design is 4.1
    assert.ok(contrast(color('gold'), color('black')) >= 7, `${id}: gold on page`);
  }
});
