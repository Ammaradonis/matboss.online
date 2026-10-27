import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';

const envPath = path.resolve('env.txt');
const localEnvPath = path.resolve('.env');

function readEnv(file) {
  const values = new Map();
  if (!fs.existsSync(file)) return values;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([^#=\s]+)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    values.set(match[1], value);
  }
  return values;
}

function writeEnv(file, name, value) {
  if (typeof value !== 'string' || /[\r\n]/.test(value)) throw new Error('INVALID_CONFIGURATION');
  const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/) : [];
  const keyPattern = new RegExp(`^[\\t ]*${name}[\\t ]*=`);
  const index = lines.findIndex(line => keyPattern.test(line));
  if (index >= 0) {
    lines[index] = `${name}=${value}`;
    // Remove duplicate entries for this key so dotenv consumers agree.
    for (let i = lines.length - 1; i > index; i--) {
      if (keyPattern.test(lines[i])) lines.splice(i, 1);
    }
  } else {
    lines.push(`${name}=${value}`);
  }
  fs.writeFileSync(file, `${lines.join('\n').replace(/\n*$/, '')}\n`);
}

function removeEnv(file, name) {
  if (fs.existsSync(file)) {
    const keyPattern = new RegExp(`^[\\t ]*${name}[\\t ]*=`);
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(line => !keyPattern.test(line));
    fs.writeFileSync(file, `${lines.join('\n').replace(/\n*$/, '')}\n`);
  }
}

const source = readEnv(envPath);
const clientId = source.get('PAYPAL_CLIENT_ID') || '';
const clientSecret = source.get('PAYPAL_CLIENT_SECRET') || source.get('PAYPAL_CLIENT_SECRECT') || '';
const hasLiveResourceIds = source.get('PAYPAL_MODE') === 'live';
if (!clientId || !clientSecret) {
  console.error('PayPal Live setup failed: LIVE_CREDENTIALS_MISSING');
  process.exit(1);
}

// Ignore the webhook ID until env.txt explicitly identifies it as Live. This
// prevents an old sandbox webhook ID from being reused.
process.env.PAYPAL_MODE = 'live';
process.env.PAYPAL_CLIENT_ID = clientId;
process.env.PAYPAL_CLIENT_SECRET = clientSecret;
process.env.PAYPAL_WEBHOOK_ID = hasLiveResourceIds ? source.get('PAYPAL_WEBHOOK_ID') || '' : '';
const local = readEnv(localEnvPath);
process.env.PAYPAL_SITE_URL = source.get('PAYPAL_SITE_URL') || local.get('PAYPAL_SITE_URL') || 'https://matboss.online';

const compiled = await build({ entryPoints: ['netlify/functions/lib/paypal.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const api = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
const requestId = scope => createHash('sha256').update(`live:${clientId}:${scope}`).digest('hex').slice(0, 32);
const save = (name, value) => {
  process.env[name] = value;
  writeEnv(envPath, name, value);
  writeEnv(localEnvPath, name, value);
};

// Card checkout needs capture events only; billing plans and PayPal
// subscriptions are no longer used (the renewal job charges the saved card).
const WEBHOOK_EVENTS = ['PAYMENT.CAPTURE.COMPLETED', 'PAYMENT.CAPTURE.DENIED', 'PAYMENT.CAPTURE.PENDING',
  'PAYMENT.CAPTURE.REFUNDED', 'PAYMENT.CAPTURE.REVERSED',
  // Disputes alert the admin's phone (see paypal-webhook).
  'CUSTOMER.DISPUTE.CREATED', 'CUSTOMER.DISPUTE.UPDATED', 'CUSTOMER.DISPUTE.RESOLVED'];

try {
  api.paypalConfig();
  // Confirm Live authentication before changing anything.
  await api.paypalRequest('/v1/notifications/webhooks-event-types');
  save('PAYPAL_MODE', 'live');
  save('PAYPAL_CLIENT_ID', clientId);
  save('PAYPAL_CLIENT_SECRET', clientSecret);
  removeEnv(envPath, 'PAYPAL_CLIENT_SECRECT');
  removeEnv(localEnvPath, 'PAYPAL_CLIENT_SECRECT');

  const webhookUrl = `${api.paypalSiteOrigin()}/.netlify/functions/paypal-webhook`;
  const existing = await api.paypalRequest('/v1/notifications/webhooks');
  let webhook = existing.webhooks?.find(item => item.url === webhookUrl);
  if (!webhook) {
    webhook = await api.paypalRequest('/v1/notifications/webhooks', {
      method: 'POST', requestId: requestId('matboss-webhook-card-v1'),
      body: { url: webhookUrl, event_types: WEBHOOK_EVENTS.map(name => ({ name })) },
    });
  } else {
    const current = new Set((webhook.event_types || []).map(event => event.name));
    if (WEBHOOK_EVENTS.some(name => !current.has(name)) || current.size !== WEBHOOK_EVENTS.length) {
      await api.paypalRequest(`/v1/notifications/webhooks/${encodeURIComponent(webhook.id)}`, {
        method: 'PATCH', body: [{ op: 'replace', path: '/event_types', value: WEBHOOK_EVENTS.map(name => ({ name })) }],
      });
    }
  }
  save('PAYPAL_WEBHOOK_ID', webhook.id);
  console.log('PayPal Live webhook registered for card capture events and saved.');
  console.log('PayPal Live setup complete. Configuration saved to ignored env.txt and .env.');
  console.log('Card checkout also requires Advanced Credit and Debit Card Payments (with card vaulting) enabled on the PayPal business account.');
} catch (error) {
  console.error('PayPal Live setup failed:', error instanceof api.PayPalError ? error.code : 'SETUP_ERROR');
  process.exitCode = 1;
}
