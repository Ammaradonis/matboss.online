// Exports the raw rows of the two research workbooks for the locality-zone training
// run. This is the simple path: every grid tab, every cell, verbatim.
//
//   GOOGLE_BEARER="$(gcloud auth print-access-token)" node scripts/export-school-sheets.mjs
//
// Requires the Drive scope on the token (gcloud auth login --enable-gdrive-access).
// Writes spreadsheet-research.local/locality/{us-conquest,official-uk}.json, which is
// git-ignored and never shipped to the browser. The token is never printed, and a
// failure is reported by HTTP status alone so no response body can leak credentials.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const OUT_DIR = path.resolve('spreadsheet-research.local/locality');
const WORKBOOKS = [['U.S. Conquest', 'us-conquest'], ['The Official UK', 'official-uk']];

function bearer() {
  const own = process.env.GOOGLE_BEARER?.trim();
  if (own) return own;
  try {
    // Same fallback as learn-locality-zones.mjs; stderr is discarded, never re-echoed.
    return execSync('gcloud auth print-access-token', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    throw new Error('Run "gcloud auth login --enable-gdrive-access" (or set GOOGLE_BEARER).');
  }
}

const token = bearer();
if (!token) throw new Error('No access token available.');

const google = async (url) => {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60_000) });
  const body = await response.json().catch(() => ({}));
  // Status and Google's own reason field only.
  if (!response.ok) throw new Error(`${new URL(url).host} returned HTTP ${response.status} (${body.error?.status ?? 'error'}).`);
  return body;
};

fs.mkdirSync(OUT_DIR, { recursive: true });

for (const [name, slug] of WORKBOOKS) {
  const query = `name = '${name}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`;
  const { files } = await google(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=modifiedTime%20desc&fields=files(id)`);
  if (!files.length) throw new Error(`"${name}" is not visible to this Google account.`);
  if (files.length > 1) console.log(`note: ${files.length} spreadsheets named "${name}"; using the most recently modified.`);

  const id = files[0].id;
  const meta = await google(`https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets.properties(title,sheetType)`);
  const titles = meta.sheets
    .filter((sheet) => !sheet.properties.sheetType || sheet.properties.sheetType === 'GRID')
    .map((sheet) => sheet.properties.title);

  const sheets = {};
  let rows = 0;
  let cells = 0;
  for (let i = 0; i < titles.length; i += 20) {
    const batch = titles.slice(i, i + 20);
    const ranges = batch.map((title) => `ranges=${encodeURIComponent(`'${title.replace(/'/g, "''")}'`)}`).join('&');
    const data = await google(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchGet?${ranges}`);
    data.valueRanges.forEach((range, index) => {
      const values = range.values ?? [];
      sheets[batch[index]] = values;
      rows += values.length;
      cells += values.reduce((total, row) => total + row.length, 0);
    });
    console.log(`${name}: exported ${Math.min(i + 20, titles.length)}/${titles.length} tabs`);
  }

  fs.writeFileSync(path.join(OUT_DIR, `${slug}.json`), JSON.stringify({ sheets }));
  console.log(`${name}: ${titles.length} tabs, ${rows} rows, ${cells} cells -> spreadsheet-research.local/locality/${slug}.json`);
}
