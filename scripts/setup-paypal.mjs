import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { loadEnv } from 'vite';

// Credentials are read locally and never printed, including on failure.
const local = loadEnv('development', process.cwd(), '');
for (const [name, value] of Object.entries(local)) {
  if (name.startsWith('PAYPAL_') && !process.env[name]) process.env[name] = value;
}
const compiled = await build({ entryPoints: ['netlify/functions/lib/paypal.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const api = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
const save = (name, value) => {
  if (typeof value !== 'string' || /[\r\n]/.test(value)) throw new Error('Invalid configuration value');
  process.env[name] = value;
  let content = fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '';
  const pattern = new RegExp(`^${name}=.*$`, 'm');
  content = pattern.test(content) ? content.replace(pattern, () => `${name}=${value}`) : `${content.trimEnd()}\n${name}=${value}\n`;
  fs.writeFileSync('.env', content);
};

try {
  const config = api.paypalConfig();
  const requestId = scope => createHash('sha256').update(`${config.mode}:${config.clientId}:${scope}`).digest('hex').slice(0, 32);
  let productId = process.env.PAYPAL_PRODUCT_ID;
  if (!productId) {
    const product = await api.paypalRequest('/v1/catalogs/products', {
      method: 'POST', requestId: requestId('matboss-product-v1'),
      body: { name: 'MatBoss Enrollment Engine', description: 'Enrollment automation for martial arts schools', type: 'SERVICE', category: 'SOFTWARE', home_url: 'https://matboss.online' },
    });
    productId = product.id; save('PAYPAL_PRODUCT_ID', productId);
  }
  for (const market of ['us', 'uk']) {
    const key = api.PAYPAL_MARKETS[market].planEnv;
    let planId = process.env[key];
    if (!planId) {
      const plan = await api.paypalRequest('/v1/billing/plans', { method: 'POST', requestId: requestId(`matboss-plan-${market}-v1`), body: api.paypalPlanBody(productId, market) });
      planId = plan.id; save(key, planId);
    }
    api.validatePayPalPlan(await api.paypalRequest(`/v1/billing/plans/${planId}`), market);
    console.log(`PayPal ${market.toUpperCase()} plan configured and pricing verified.`);
  }
  if (process.argv.includes('--register-webhook')) {
    const url = `${api.paypalSiteOrigin()}/.netlify/functions/paypal-webhook`;
    const existing = await api.paypalRequest('/v1/notifications/webhooks');
    let webhook = existing.webhooks?.find(item => item.url === url);
    if (!webhook) webhook = await api.paypalRequest('/v1/notifications/webhooks', { method: 'POST', body: { url, event_types: [
      'BILLING.SUBSCRIPTION.ACTIVATED', 'BILLING.SUBSCRIPTION.CANCELLED', 'BILLING.SUBSCRIPTION.SUSPENDED',
      'BILLING.SUBSCRIPTION.EXPIRED', 'BILLING.SUBSCRIPTION.PAYMENT.FAILED', 'PAYMENT.SALE.COMPLETED',
    ].map(name => ({ name })) } });
    save('PAYPAL_WEBHOOK_ID', webhook.id);
    console.log('PayPal webhook registered. Deploy the endpoint before accepting subscriptions.');
  }
  console.log(`PayPal ${config.mode} setup complete. Configuration saved only to the ignored local environment file.`);
} catch (error) {
  console.error('PayPal setup failed:', error instanceof api.PayPalError ? error.code : 'SETUP_ERROR');
  process.exitCode = 1;
}
