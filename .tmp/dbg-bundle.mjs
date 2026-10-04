import { build } from 'esbuild';
const out = await build({ entryPoints: ['netlify/functions/visitor-profile.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
  plugins: [{ name: 'i', setup(b) { b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'f' })); b.onLoad({ filter: /.*/, namespace: 'f' }, a => ({ contents: a.path.endsWith('/db') ? 'export default { query: async () => ({ rows: [] }) };' : '' })); } }] });
const code = out.outputFiles[0].text;
const i = code.indexOf('afterHours');
console.log('bundle around afterHours:', code.slice(Math.max(0,i-200), i+80).replace(/\n/g,' '));
