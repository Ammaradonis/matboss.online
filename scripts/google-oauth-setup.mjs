// One-time Google sign-in for the Sheets imports (U.S. Conquest / The Official UK).
//
//   node scripts/google-oauth-setup.mjs --check   # report what env.txt is missing (no values printed)
//   node scripts/google-oauth-setup.mjs           # open the consent page, then write the refresh
//                                                 # token into env.txt and list the two spreadsheets
//
// Requires GOOGLE_CLOUD_CLIENT_ID and GOOGLE_CLOUD_CLIENT_SECRET in env.txt.
// If the OAuth client is a "Web application" type, add this redirect URI in the
// Google Cloud console first:  http://localhost:53682
// The token is written to env.txt (which .gitignore already excludes) and is
// never printed. Scope: drive.readonly, enough to list and read both files.

import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENV_PATH = join(root, 'env.txt');
const PORT = 53682;
const REDIRECT = `http://localhost:${PORT}`;
const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const WANTED = ['U.S. Conquest', 'The Official UK'];

function readEnv(names) {
  const wanted = new Set(names);
  const out = {};
  for (const line of readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Za-z][A-Za-z0-9_.\-]*)\s*=\s*(.*)$/.exec(line);
    if (!match || !wanted.has(match[1])) continue;
    let value = match[2].trim();
    if (/^".*"$/.test(value) || /^'.*'$/.test(value)) value = value.slice(1, -1);
    out[match[1]] = value;
  }
  return out;
}

function saveRefreshToken(token) {
  const lines = readFileSync(ENV_PATH, 'utf8').split(/\r?\n/);
  const entry = `GOOGLE_OAUTH_REFRESH_TOKEN=${token}`;
  const index = lines.findIndex((line) => /^\s*GOOGLE_OAUTH_REFRESH_TOKEN\s*=/.test(line));
  if (index >= 0) lines[index] = entry;
  else lines.push(entry);
  writeFileSync(ENV_PATH, lines.join('\n'));
}

async function listSpreadsheets(accessToken) {
  const query = encodeURIComponent(WANTED.map((name) => `name = '${name}'`).join(' or '));
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${encodeURIComponent('files(id,name,mimeType)')}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.log(`DRIVE_ERROR=${data?.error?.status ?? res.status}`);
    return [];
  }
  return Array.isArray(data.files) ? data.files : [];
}

const env = readEnv(['GOOGLE_CLOUD_CLIENT_ID', 'GOOGLE_CLOUD_CLIENT_SECRET', 'GOOGLE_OAUTH_REFRESH_TOKEN']);
const missing = [];
if (!env.GOOGLE_CLOUD_CLIENT_ID) missing.push('GOOGLE_CLOUD_CLIENT_ID');
if (!env.GOOGLE_CLOUD_CLIENT_SECRET) missing.push('GOOGLE_CLOUD_CLIENT_SECRET');

if (process.argv.includes('--check')) {
  console.log(`OAUTH_CLIENT=${missing.length ? `missing ${missing.join(', ')}` : 'present'}`);
  console.log(`OAUTH_REFRESH_TOKEN=${env.GOOGLE_OAUTH_REFRESH_TOKEN ? 'present' : 'absent'}`);
  process.exit(missing.length ? 1 : 0);
}

if (missing.length) {
  console.error(`env.txt is missing: ${missing.join(', ')}`);
  process.exit(1);
}

const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
authUrl.searchParams.set('client_id', env.GOOGLE_CLOUD_CLIENT_ID);
authUrl.searchParams.set('redirect_uri', REDIRECT);
authUrl.searchParams.set('response_type', 'code');
authUrl.searchParams.set('scope', SCOPE);
authUrl.searchParams.set('access_type', 'offline');
authUrl.searchParams.set('prompt', 'consent');

const server = createServer(async (req, res) => {
  const code = new URL(req.url, REDIRECT).searchParams.get('code');
  if (!code) {
    res.writeHead(400).end('Waiting for the Google sign-in redirect…');
    return;
  }
  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLOUD_CLIENT_ID,
        client_secret: env.GOOGLE_CLOUD_CLIENT_SECRET,
        redirect_uri: REDIRECT,
        grant_type: 'authorization_code',
      }),
    });
    const tokens = await tokenRes.json();
    if (!tokenRes.ok || typeof tokens.refresh_token !== 'string') {
      res.writeHead(500).end('Token exchange failed. See the terminal for details.');
      console.log(`TOKEN_EXCHANGE=${tokens?.error ?? tokenRes.status}`);
      return;
    }
    saveRefreshToken(tokens.refresh_token);
    console.log('REFRESH_TOKEN=stored in env.txt');
    const files = await listSpreadsheets(tokens.access_token);
    for (const name of WANTED) {
      const file = files.find((f) => f.name === name);
      console.log(`${name}: ${file ? `found (${file.mimeType})` : 'not found — check that the signed-in account can open it'}`);
    }
    res.writeHead(200, { 'Content-Type': 'text/plain' }).end('Done. You can close this tab and return to the terminal.');
  } catch (error) {
    res.writeHead(500).end('Unexpected error. See the terminal.');
    console.log(`SETUP_ERROR=${error instanceof Error ? error.name : 'unknown'}`);
  } finally {
    server.close(() => process.exit(0));
  }
});

server.listen(PORT, () => {
  console.log('Open this URL in the browser and approve access (the link contains no secrets beyond your client id):');
  console.log(authUrl.toString());
  console.log(`Waiting for the redirect on ${REDIRECT} …`);
});
