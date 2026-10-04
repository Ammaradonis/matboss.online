import { build } from 'esbuild';
const out = await build({ entryPoints: ['netlify/functions/visitor-profile.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
  plugins: [{ name: 'i', setup(b) { b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'f' })); b.onLoad({ filter: /.*/, namespace: 'f' }, a => ({ contents: a.path.endsWith('/db') ? 'export default { query: async () => ({ rows: [] }) };' : '' })); } }] });
let code = out.outputFiles[0].text;
code = code.replace('const afterHours = isAfterHours(hour);',
  'const afterHours = isAfterHours(hour); console.log("DBG raw=" + JSON.stringify(req.headers.get("x-visitor-hour")) + " hourHeader=" + hourHeader + " hour=" + JSON.stringify(hour) + " afterHours=" + afterHours);');
const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const req = new Request('https://x/.netlify/functions/visitor-profile', { method: 'GET', headers: { 'x-nf-client-connection-ip': '203.0.113.9' } });
const res = await mod.default(req, { ip: '203.0.113.9', geo: { country: { code: 'US' }, subdivision: { code: 'US-NY' }, city: 'Brooklyn' } });
console.log('RESPONSE:', await res.text());
