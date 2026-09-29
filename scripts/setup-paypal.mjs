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

// Ignore resource IDs until env.txt explicitly identifies them as Live. This
// prevents old sandbox product, plan, and webhook IDs from being reused.
process.env.PAYPAL_MODE = 'live';
process.env.PAYPAL_CLIENT_ID = clientId;
process.env.PAYPAL_CLIENT_SECRET = clientSecret;
for (const key of ['PAYPAL_PRODUCT_ID', 'PAYPAL_US_PLAN_ID', 'PAYPAL_UK_PLAN_ID', 'PAYPAL_WEBHOOK_ID']) {
  process.env[key] = hasLiveResourceIds ? source.get(key) || '' : '';
}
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

try {
  const config = api.paypalConfig();
  // Confirm Live authentication and catalog access before creating anything.
  await api.paypalRequest('/v1/catalogs/products?page_size=1&page=1');
  if (!hasLiveResourceIds) {
    for (const key of ['PAYPAL_PRODUCT_ID', 'PAYPAL_US_PLAN_ID', 'PAYPAL_UK_PLAN_ID', 'PAYPAL_WEBHOOK_ID']) save(key, '');
  }
  save('PAYPAL_MODE', 'live');
  save('PAYPAL_CLIENT_ID', clientId);
  save('PAYPAL_CLIENT_SECRET', clientSecret);
  removeEnv(envPath, 'PAYPAL_CLIENT_SECRECT');
  removeEnv(localEnvPath, 'PAYPAL_CLIENT_SECRECT');

  let productId = process.env.PAYPAL_PRODUCT_ID;
  if (!productId) {
    const product = await api.paypalRequest('/v1/catalogs/products', {
      method: 'POST', requestId: requestId('matboss-product-v1'),
      body: { name: 'MatBoss Enrollment Engine', description: 'Enrollment automation for martial arts schools', type: 'SERVICE', category: 'SOFTWARE', home_url: 'https://matboss.online' },
    });
    productId = product.id;
    save('PAYPAL_PRODUCT_ID', productId);
  }

  for (const market of ['us', 'uk']) {
    const key = api.PAYPAL_MARKETS[market].planEnv;
    let planId = process.env[key];
    if (!planId) {
      const plan = await api.paypalRequest('/v1/billing/plans', {
        method: 'POST', requestId: requestId(`matboss-plan-${market}-v1`),
        body: api.paypalPlanBody(productId, market),
      });
      planId = plan.id;
      save(key, planId);
    }
    api.validatePayPalPlan(await api.paypalRequest(`/v1/billing/plans/${planId}`), market);
    console.log(`PayPal Live ${market.toUpperCase()} plan configured and pricing verified.`);
  }

  const webhookUrl = `${api.paypalSiteOrigin()}/.netlify/functions/paypal-webhook`;
  const existing = await api.paypalRequest('/v1/notifications/webhooks');
  let webhook = existing.webhooks?.find(item => item.url === webhookUrl);
  if (!webhook) {
    webhook = await api.paypalRequest('/v1/notifications/webhooks', {
      method: 'POST', requestId: requestId('matboss-webhook-v1'),
      body: { url: webhookUrl, event_types: [
        'BILLING.SUBSCRIPTION.ACTIVATED', 'BILLING.SUBSCRIPTION.CANCELLED', 'BILLING.SUBSCRIPTION.SUSPENDED',
        'BILLING.SUBSCRIPTION.EXPIRED', 'BILLING.SUBSCRIPTION.PAYMENT.FAILED', 'PAYMENT.SALE.COMPLETED',
      ].map(name => ({ name })) },
    });
  }
  save('PAYPAL_WEBHOOK_ID', webhook.id);
  console.log('PayPal Live webhook registered and saved.');
  console.log(`PayPal Live setup complete. Configuration saved to ignored env.txt and .env.`);
} catch (error) {
  console.error('PayPal Live setup failed:', error instanceof api.PayPalError ? error.code : 'SETUP_ERROR');
  process.exitCode = 1;
}
