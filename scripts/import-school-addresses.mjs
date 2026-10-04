// Read-only Google research. Secrets and response bodies must never be logged.
// Outputs stay in an ignored local directory, outside the website bundle.
import fs from 'node:fs';
import path from 'node:path';
import { createSign } from 'node:crypto';
import { find } from 'geo-tz';

const output = path.resolve('spreadsheet-research.local');
const raw = fs.readFileSync(path.resolve('env.txt'), 'utf8');
const entries = raw.split(/\r?\n/).flatMap(line => {
  const match = line.match(/^\s*([A-Za-z_][\w]*)\s*[:=]\s*(.*)$/);
  return match ? [[match[1], match[2].trim().replace(/^['"]|['"]$/g, '')]] : [];
});
const setting = regex => entries.filter(([name]) => regex.test(name)).at(-1)?.[1];
let phase = 'credential discovery';

function serviceAccount() {
  const sources = [raw, ...entries.filter(([name]) => /google|gcp|service.?account/i.test(name)).map(([, value]) => value)];
  for (const source of sources) {
    try {
      const value = source.trim().startsWith('{') ? JSON.parse(source) : JSON.parse(fs.readFileSync(path.resolve(source), 'utf8'));
      if (value.type === 'service_account' && value.private_key && value.client_email) return value;
    } catch { /* Other credential formats are handled below. */ }
  }
  return null;
}

async function accessToken() {
  // A token supplied by the caller wins: `GOOGLE_BEARER="$(gcloud auth print-access-token)"`,
  // which is the same hook learn-locality-zones.mjs uses. Needs the Drive scope
  // (`gcloud auth login --enable-gdrive-access`). Never printed.
  const own = process.env.GOOGLE_BEARER?.trim();
  if (own) return own;
  const account = serviceAccount();
  const scopes = 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets.readonly';
  let body;
  if (account) {
    const now = Math.floor(Date.now() / 1000);
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: account.client_email, scope: scopes,
      aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url');
    body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` });
  } else {
    const access = setting(/^(GOOGLE|GCP).*ACCESS_TOKEN$/i);
    if (access) return access;
    const refresh = setting(/^(GOOGLE|GCP).*REFRESH_TOKEN$/i);
    const id = setting(/^GOOGLE.*CLIENT_ID$/i);
    const secret = setting(/^GOOGLE.*CLIENT_SECRET$/i);
    if (!refresh || !id || !secret) throw new Error('Authorized Google credentials are still missing.');
    body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh, client_id: id, client_secret: secret });
  }
  phase = 'Google authorization';
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Google authorization returned HTTP ${response.status}.`);
  const result = await response.json();
  if (!result.access_token) throw new Error('Google returned no access token.');
  return result.access_token;
}

try {
  const token = await accessToken();
  const get = async url => {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`Google read returned HTTP ${response.status}.`);
    return response.json();
  };
  fs.mkdirSync(output, { recursive: true });
  const summary = [];
  for (const name of ['U.S. Conquest', 'The Official UK']) {
    phase = `finding ${name}`;
    const query = new URL('https://www.googleapis.com/drive/v3/files');
    query.searchParams.set('q', `trashed = false and mimeType = 'application/vnd.google-apps.spreadsheet' and name = '${name}'`);
    query.searchParams.set('fields', 'files(id,name),nextPageToken');
    query.searchParams.set('pageSize', '100');
    const files = (await get(query)).files;
    if (files.length !== 1) throw new Error(`Expected one spreadsheet named ${name}; found ${files.length}.`);
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${files[0].id}`;
    const metadata = await get(`${base}?fields=sheets.properties`);
    const sheets = metadata.sheets.map(sheet => sheet.properties).filter(sheet => !sheet.sheetType || sheet.sheetType === 'GRID');
    const rows = [];
    const coverage = [];
    for (let offset = 0; offset < sheets.length; offset += 10) {
      const batch = sheets.slice(offset, offset + 10);
      const url = new URL(`${base}/values:batchGet`);
      for (const sheet of batch) url.searchParams.append('ranges', `'${sheet.title.replace(/'/g, "''")}'`);
      const data = await get(url);
      for (let index = 0; index < batch.length; index++) {
        const sheet = batch[index];
        phase = `reading ${name} sheet ${offset + index + 1}`;
        const values = data.valueRanges[index]?.values ?? [];
        const isAddress = value => /address/i.test(String(value)) && !/email|e-mail|web/i.test(String(value));
        const headerIndex = values.slice(0, 30).findIndex(row => row.some(isAddress));
        if (headerIndex < 0) { coverage.push({ sheet: sheet.title, addressFields: 0, addressRows: 0 }); continue; }
        const headers = values[headerIndex].map(String);
        const columns = headers.flatMap((header, col) => isAddress(header) ? [col] : []);
        let count = 0;
        for (let rowIndex = headerIndex + 1; rowIndex < values.length; rowIndex++) {
          const row = values[rowIndex];
          const addresses = columns.flatMap(col => row[col]?.trim() ? [{ field: headers[col], value: row[col].trim() }] : []);
          if (!addresses.length) continue;
          count++;
          const field = regex => row[headers.findIndex(header => regex.test(header))]?.trim() || null;
          const latitude = Number(field(/^(lat|latitude)$/i));
          const longitude = Number(field(/^(lng|lon|longitude)$/i));
          let zones = [];
          if (field(/^(lat|latitude)$/i) && field(/^(lng|lon|longitude)$/i)) {
            try { zones = find(latitude, longitude); } catch { /* Mark unresolved, never guess a state-wide zone. */ }
          }
          rows.push({ workbook: name, sheet: sheet.title, row: rowIndex + 1, addresses,
            school: field(/^(name|school|school name|business name|title)$/i),
            website: field(/^(website|website url|url|web)$/i),
            timezoneCandidates: zones,
            photoPermission: name === 'U.S. Conquest' && /^texas$/i.test(sheet.title) && rowIndex + 1 >= 12 && rowIndex + 1 <= 199
              || name === 'The Official UK' && /^england$/i.test(sheet.title) && rowIndex + 1 >= 19 && rowIndex + 1 <= 247,
          });
        }
        coverage.push({ sheet: sheet.title, addressFields: columns.length, addressRows: count });
      }
    }
    const slug = name === 'U.S. Conquest' ? 'us-conquest' : 'official-uk';
    fs.writeFileSync(path.join(output, `${slug}.json`), JSON.stringify({ importedAt: new Date().toISOString(), coverage, rows }, null, 2));
    summary.push({ workbook: name, sheets: sheets.length, addressRows: rows.length,
      addressFields: rows.reduce((count, row) => count + row.addresses.length, 0),
      withCoordinates: rows.filter(row => row.timezoneCandidates.length).length,
      approvedWebsiteRows: rows.filter(row => row.photoPermission && row.website).length,
      sheetsWithoutAddressFields: coverage.filter(sheet => !sheet.addressFields).length });
  }
  fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ complete: true, summary }));
} catch (error) {
  // Never print an exception from a network or crypto library: it may contain secrets.
  const safe = /^(Authorized Google credentials|Google authorization returned HTTP|Google read returned HTTP|Google returned no access|Expected one spreadsheet)/.test(error.message);
  console.log(JSON.stringify({ complete: false, phase, reason: safe ? error.message : 'The read failed; no credentials or response contents were logged.' }));
  process.exitCode = 1;
}
