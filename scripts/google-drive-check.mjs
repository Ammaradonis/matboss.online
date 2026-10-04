// Status-only reachability check for the two source spreadsheets.
// Prints HTTP statuses and match counts. Never prints a token, key, or response body.
//
//   node scripts/google-drive-check.mjs [path-to-service-account.json]
//
import fs from 'node:fs';
import path from 'node:path';
import { createSign } from 'node:crypto';

const KEY_FILE = process.argv[2]
  ?? process.env.GOOGLE_SERVICE_ACCOUNT_FILE
  ?? path.resolve('gcp-creds.local.json');

function serviceAccount(file) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    throw new Error(`No readable service-account JSON at ${path.basename(file)}.`);
  }
  if (parsed.type !== 'service_account' || !parsed.private_key || !parsed.client_email) {
    throw new Error('That file is not a service_account key.');
  }
  return parsed;
}

async function accessToken(account) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url');
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const body = await response.json().catch(() => ({}));
  console.log(`TOKEN_HTTP=${response.status}${response.ok ? '' : ` REASON=${body.error ?? 'unknown'}`}`);
  if (!response.ok) return null;
  return body.access_token ?? null;
}

try {
  // A bearer token in the environment (e.g. `gcloud auth print-access-token`) is used
  // as-is, so this can check the signed-in user's own access. Never printed.
  const bearer = process.env.GOOGLE_BEARER?.trim();
  let token = bearer || null;
  if (bearer) {
    console.log('KEY=bearer_token (from GOOGLE_BEARER)');
  } else {
    const account = serviceAccount(KEY_FILE);
    console.log(`KEY=service_account PROJECT=${account.project_id ?? 'unknown'}`);
    token = await accessToken(account);
  }
  if (token) {
    for (const name of ['U.S. Conquest', 'The Official UK']) {
      const query = new URL('https://www.googleapis.com/drive/v3/files');
      query.searchParams.set('q', `name = '${name}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`);
      query.searchParams.set('fields', 'files(id,name)');
      const response = await fetch(query, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30000) });
      const body = await response.json().catch(() => ({}));
      const count = Array.isArray(body.files) ? body.files.length : 0;
      const reason = response.ok ? '' : ` REASON=${body.error?.status ?? 'error'}`;
      console.log(`${name}: HTTP=${response.status} MATCHES=${count}${reason}`);
    }
  }
} catch (error) {
  // Never echo a library exception: a crypto/fetch error can carry key material.
  console.log(`FAILED: ${/service-account|service_account key/.test(error.message) ? error.message : 'check did not complete'}`);
  process.exitCode = 1;
}
