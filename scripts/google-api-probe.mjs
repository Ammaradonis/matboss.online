// Status-only probe for the Google credentials kept in env.txt.
// It NEVER prints credential values: only HTTP statuses and Google status fields.
// Usage: node scripts/google-api-probe.mjs

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadEnvKeys(names) {
  const wanted = new Set(names);
  const out = {};
  let raw = '';
  try {
    raw = readFileSync(join(root, 'env.txt'), 'utf8');
  } catch {
    return out;
  }
  for (const line of raw.split(/\r?\n/)) {
    const match = /^\s*([A-Za-z][A-Za-z0-9_.\-]*)\s*=\s*(.*)$/.exec(line);
    if (!match || !wanted.has(match[1])) continue;
    let value = match[2].trim();
    if (/^".*"$/.test(value) || /^'.*'$/.test(value)) value = value.slice(1, -1);
    out[match[1]] = value;
  }
  return out;
}

function scrub(text) {
  let out = String(text ?? '');
  for (const secret of secrets) {
    if (secret && secret.length >= 8) out = out.split(secret).join('[redacted]');
  }
  return out;
}

const env = loadEnvKeys(['RESTRICTED_API_KEY', 'GOOGLE_CLOUD_CLIENT_ID']);
const secrets = Object.values(env);
const apiKey = env.RESTRICTED_API_KEY;

if (!apiKey) {
  console.log('RESTRICTED_API_KEY=absent');
} else {
  // 1. Google Maps Time Zone API (would let us turn lat/lng into an IANA zone).
  try {
    const res = await fetch(`https://maps.googleapis.com/maps/api/timezone/json?location=30.2672,-97.7431&timestamp=1700000000&key=${apiKey}`);
    const data = await res.json().catch(() => ({}));
    console.log(`TZ_API_HTTP=${res.status} TZ_API_STATUS=${scrub(data.status ?? 'unknown')}`);
  } catch (error) {
    console.log(`TZ_API_HTTP=network-error TZ_API_STATUS=${scrub(error.name)}`);
  }

  // 2. Drive file listing (would let us find the two spreadsheets by name).
  try {
    const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent("name = 'U.S. Conquest' or name = 'The Official UK'")}&fields=${encodeURIComponent('files(id,name)')}&key=${apiKey}`;
    const res = await fetch(url);
    const data = await res.json().catch(() => ({}));
    const files = Array.isArray(data.files) ? data.files : [];
    console.log(`DRIVE_LIST_HTTP=${res.status} DRIVE_EXACT_MATCHES=${files.length}`);
  } catch (error) {
    console.log(`DRIVE_LIST_HTTP=network-error DRIVE_LIST_STATUS=${scrub(error.name)}`);
  }
}

// 3. What the OAuth client alone can do: nothing until a refresh token exists.
console.log(env.GOOGLE_CLOUD_CLIENT_ID ? 'OAUTH_CLIENT=present OAUTH_REFRESH_TOKEN=absent' : 'OAUTH_CLIENT=absent');
