import { build } from 'esbuild';
const out = await build({ entryPoints: ['netlify/functions/visitor-profile.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
  plugins: [{ name: 'i', setup(b) { b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'f' })); b.onLoad({ filter: /.*/, namespace: 'f' }, a => ({ contents: a.path.endsWith('/db') ? 'export default { query: async () => ({ rows: [] }) };' : '' })); } }] });
const code = out.outputFiles[0].text;
const i = code.indexOf('isAfterHours');
console.log('definition:', code.slice(Math.max(0,i-120), i+160).replace(/\n/g,' '));
const m = code.match(/const isAfterHours[^;]*;/);
console.log('matched:', m && m[0]);
