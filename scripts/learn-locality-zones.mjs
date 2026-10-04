// Relearns the US locality → time zone index from the 'U.S. Conquest' spreadsheet.
//
//   GOOGLE_BEARER="$(gcloud auth print-access-token)" node scripts/learn-locality-zones.mjs
//
// The token needs Drive access (`gcloud auth login --enable-gdrive-access`). Every
// school's Google Maps coordinates are labelled with their real zone (geo-tz
// boundaries); ZIP5/city/ZIP3 overrides are learned for states whose schools span
// more than one zone, and accuracy is measured on held-out schools (5-fold).
// Raw sheet exports stay in spreadsheet-research.local/ (git-ignored); only the
// aggregate index and a coordinates-only test fixture are written to the repo.
import fs from 'node:fs';
import path from 'node:path';
import { find } from 'geo-tz';

const SPREADSHEET = 'U.S. Conquest';
const RAW_DIR = path.resolve('spreadsheet-research.local/locality');
const INDEX_FILE = path.resolve('netlify/functions/lib/us-locality-zones.json');
const FIXTURE_FILE = path.resolve('tests/fixtures/us-multizone-places.json');

// ── Export (or reuse one: `node scripts/learn-locality-zones.mjs <export.json>`) ──
async function exportSheets() {
  const token = process.env.GOOGLE_BEARER?.trim();
  if (!token) throw new Error('Set GOOGLE_BEARER to a Drive-scoped token (gcloud auth print-access-token), or pass an export file.');
  const google = async (url) => {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60_000) });
    const body = await res.json();
    if (!res.ok) throw new Error(`${new URL(url).host} returned HTTP ${res.status}: ${body.error?.message ?? ''}`);
    return body;
  };
  const q = `name = '${SPREADSHEET}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`;
  const { files } = await google(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&orderBy=modifiedTime%20desc&fields=files(id)`);
  if (!files.length) throw new Error(`"${SPREADSHEET}" is not visible to this Google account.`);
  const meta = await google(`https://sheets.googleapis.com/v4/spreadsheets/${files[0].id}?fields=sheets(properties(title))`);
  const titles = meta.sheets.map((sheet) => sheet.properties.title);
  const exported = {};
  for (let i = 0; i < titles.length; i += 20) {
    const batch = titles.slice(i, i + 20);
    const ranges = batch.map((t) => `ranges=${encodeURIComponent(`'${t.replace(/'/g, "''")}'`)}`).join('&');
    const data = await google(`https://sheets.googleapis.com/v4/spreadsheets/${files[0].id}/values:batchGet?${ranges}`);
    data.valueRanges.forEach((range, j) => { exported[batch[j]] = range.values || []; });
  }
  fs.mkdirSync(RAW_DIR, { recursive: true });
  fs.writeFileSync(path.join(RAW_DIR, 'us-conquest.json'), JSON.stringify(exported));
  return exported;
}
const source = process.argv[2];
const loaded = source ? JSON.parse(fs.readFileSync(source, 'utf8')) : await exportSheets();
const sheets = loaded.sheets ?? loaded; // { tab: rows } or { sheets: { tab: rows } }

// ── Label every school with its zone ───────────────────────────────────────
const offsetCache = new Map();
function offsets(zone) {
  if (!offsetCache.has(zone)) {
    const fmt = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' });
    const start = Date.now();
    offsetCache.set(zone, Array.from({ length: 400 }, (_, d) => fmt.formatToParts(new Date(start + d * 86_400_000))
      .find((p) => p.type === 'timeZoneName').value).join('|'));
  }
  return offsetCache.get(zone);
}
// Different names, same clock (America/Indiana/Indianapolis vs America/New_York) count as equal.
const same = (a, b) => a === b || offsets(a) === offsets(b);

const schools = [];
for (const rows of Object.values(sheets)) {
  if (!rows.length) continue;
  const header = rows[0].map((h) => String(h).trim());
  const ia = header.indexOf('address');
  const ip = header.indexOf('placeUrl');
  for (const row of rows.slice(1)) {
    const place = String(row[ip] || '');
    const c = place.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || place.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    const a = [...String(row[ia] || '').matchAll(/([^,]+),\s*([A-Z]{2})\s+(\d{5})(?:-\d{4})?/g)].pop();
    if (!c || !a) continue;
    const zones = find(Number(c[1]), Number(c[2]));
    if (zones.length) schools.push({ city: a[1].trim().toLowerCase(), state: a[2], zip: a[3], lat: Number(c[1]), lng: Number(c[2]), zone: zones[0] });
  }
}

const byState = new Map();
for (const s of schools) {
  const counts = byState.get(s.state) ?? new Map();
  counts.set(s.zone, (counts.get(s.zone) ?? 0) + 1);
  byState.set(s.state, counts);
}
const ranked = (counts) => [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([zone]) => zone);
const stateMajority = new Map([...byState].map(([state, counts]) => [state, ranked(counts)[0]]));
const multiZone = [...byState].filter(([, counts]) => ranked(counts).some((z, _, all) => !same(z, all[0]))).map(([s]) => s).sort();

// ── Learn and evaluate ─────────────────────────────────────────────────────
function learn(points) {
  const tally = (key) => {
    const groups = new Map();
    for (const p of points) {
      const counts = groups.get(key(p)) ?? new Map();
      counts.set(p.zone, (counts.get(p.zone) ?? 0) + 1);
      groups.set(key(p), counts);
    }
    return new Map([...groups].map(([k, counts]) => {
      const zone = ranked(counts)[0];
      const total = [...counts.values()].reduce((a, b) => a + b, 0);
      const agreeing = [...counts].filter(([z]) => same(z, zone)).reduce((a, [, n]) => a + n, 0);
      return [k, { zone, total, share: agreeing / total }];
    }));
  };
  return { zip5: tally((p) => p.zip), zip3: tally((p) => p.zip.slice(0, 3)), city: tally((p) => `${p.state}|${p.city}`) };
}
function resolve(model, p) {
  const z5 = model.zip5.get(p.zip);
  if (z5?.share === 1) return z5.zone;
  const city = model.city.get(`${p.state}|${p.city}`);
  if (city?.share === 1) return city.zone;
  const z3 = model.zip3.get(p.zip.slice(0, 3));
  if (z3 && z3.total >= 3 && z3.share >= 0.95) return z3.zone;
  return stateMajority.get(p.state);
}
const order = schools.map((p, i) => ({ p, k: (i * 2654435761) % 1000003 })).sort((a, b) => a.k - b.k).map((x) => x.p);
let total = 0; let correct = 0; let multiTotal = 0; let multiCorrect = 0; let stateOnly = 0;
for (let fold = 0; fold < 5; fold++) {
  const model = learn(order.filter((_, i) => i % 5 !== fold));
  for (const p of order.filter((_, i) => i % 5 === fold)) {
    const ok = same(resolve(model, p), p.zone);
    total++; correct += ok;
    if (multiZone.includes(p.state)) { multiTotal++; multiCorrect += ok; stateOnly += same(stateMajority.get(p.state), p.zone); }
  }
}

// ── Write the compact index (multi-zone overrides only) and the fixture ────
const model = learn(schools);
const index = { generated: new Date().toISOString().slice(0, 10), source: `${SPREADSHEET} school coordinates + geo-tz`,
  stateDefaults: {}, stateZones: {}, zip3: {}, zip5: {}, city: {} };
for (const [state, counts] of byState) {
  index.stateDefaults[state] = stateMajority.get(state);
  if (multiZone.includes(state)) index.stateZones[state] = ranked(counts).filter((z, i, all) => all.findIndex((y) => same(y, z)) === i);
}
const stateOfZip3 = new Map(schools.map((p) => [p.zip.slice(0, 3), p.state]));
const stateOfZip5 = new Map(schools.map((p) => [p.zip, p.state]));
for (const [k, e] of model.zip3) {
  const state = stateOfZip3.get(k);
  if (multiZone.includes(state) && e.total >= 3 && e.share >= 0.95 && !same(e.zone, stateMajority.get(state))) index.zip3[k] = e.zone;
}
for (const [k, e] of model.zip5) {
  const state = stateOfZip5.get(k);
  if (multiZone.includes(state) && e.share === 1 && !same(e.zone, index.zip3[k.slice(0, 3)] ?? stateMajority.get(state))) index.zip5[k] = e.zone;
}
for (const [k, e] of model.city) {
  const state = k.split('|')[0];
  if (multiZone.includes(state) && e.share === 1 && !same(e.zone, stateMajority.get(state))) index.city[k] = e.zone;
}
fs.writeFileSync(INDEX_FILE, JSON.stringify(index));

const fixture = multiZone.flatMap((state) => {
  const pts = schools.filter((p) => p.state === state);
  const minority = pts.filter((p) => !same(p.zone, stateMajority.get(state))).slice(0, 15);
  const usual = pts.filter((p) => same(p.zone, stateMajority.get(state))).slice(0, 5);
  return [...minority, ...usual].map((p) => ({ state, zip: p.zip, lat: Number(p.lat.toFixed(4)), lng: Number(p.lng.toFixed(4)), zone: p.zone }));
});
fs.writeFileSync(FIXTURE_FILE, `${JSON.stringify(fixture, null, 1)}\n`);

console.log(`Schools labelled: ${schools.length}; multi-zone states: ${multiZone.join(', ')}`);
console.log(`Held-out accuracy: ${(100 * correct / total).toFixed(2)}% overall, ${(100 * multiCorrect / multiTotal).toFixed(2)}% in multi-zone states (state-only guess: ${(100 * stateOnly / multiTotal).toFixed(2)}%)`);
console.log(`Index: ${Object.keys(index.zip5).length} ZIP5, ${Object.keys(index.city).length} city, ${Object.keys(index.zip3).length} ZIP3 overrides → ${path.relative(process.cwd(), INDEX_FILE)}`);
