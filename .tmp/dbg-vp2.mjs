import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
globalThis.__vpDb = db;
const out = await build({ entryPoints: ['netlify/functions/visitor-profile.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
  plugins: [{ name: 'i', setup(b) {
    b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'f' }));
    b.onLoad({ filter: /.*/, namespace: 'f' }, a => ({ contents: a.path.endsWith('/db') ? 'export default globalThis.__vpDb;' : '' }));
  } }] });
const handler = (await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`)).default;
const req = new Request('https://x/.netlify/functions/visitor-profile', { method: 'GET', headers: { 'x-nf-client-connection-ip': '203.0.113.9' } });
console.log('hour header:', req.headers.get('x-visitor-hour'));
const res = await handler(req, { ip: '203.0.113.9', geo: { country: { code: 'US' }, subdivision: { code: 'US-NY' }, city: 'Brooklyn' } });
console.log(await res.text());
await db.close();
