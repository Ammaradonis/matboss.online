import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test } from 'node:test';
import { randomUUID, scryptSync } from 'node:crypto';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';

Object.assign(process.env, {
  PAYPAL_MODE: 'sandbox', PAYPAL_CLIENT_ID: 'fixture-client', PAYPAL_CLIENT_SECRET: 'fixture-secret',
  PAYPAL_US_PLAN_ID: 'P-USFIXTURE', PAYPAL_UK_PLAN_ID: 'P-UKFIXTURE', PAYPAL_WEBHOOK_ID: 'fixture-webhook',
  PAYPAL_SITE_URL: 'https://checkout.example.invalid', DATABASE_URL: 'postgres://fixture.invalid/unused',
  AUTH_SESSION_SECRET: 'fixture-session',
});
const db = new PGlite();
globalThis.__paypalTestDb = db;
let create, verify, webhook, auth;
let api;
const subscriptions = new Map();
const requests = new Map();
const calls = [];
let signatureValid, loseCreateResponse, failProvider, badPlan;
const password = 'fixture-original-password';
const hash = `scrypt:fixture:${scryptSync(password, 'fixture', 64).toString('hex')}`;
const userId = randomUUID();
const profile = { school_name: 'QA Academy', owner_name: 'QA Owner', email: 'owner@example.invalid', phone: '+15555550123', num_students: '80', current_software: 'None' };
const attempt = (plan = 'us') => ({ ...profile, password, plan, checkoutId: randomUUID(), checkoutToken: 'ab'.repeat(32) });
const post = body => new Request('https://checkout.example.invalid/fixture', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const payment = (value, currency = 'USD', id = randomUUID(), status = 'COMPLETED') => ({ id, status, amount_with_breakdown: { gross_amount: { value, currency_code: currency } } });

async function load(file) {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false,
    plugins: [{ name: 'isolate-services', setup(b) {
      b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader|stripe)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path.endsWith('/db')
        ? 'export default globalThis.__paypalTestDb;' : a.path === 'stripe' ? 'export default class { constructor() { if (!globalThis.__paypalTestStripe) throw new Error("Unexpected Stripe lookup"); return globalThis.__paypalTestStripe; } }' : '' }));
    } }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}

before(async () => {
  mock.method(console, 'error', () => {});
  api = await load('netlify/functions/lib/paypal.ts');
  create = (await load('netlify/functions/create-paypal-subscription.ts')).default;
  verify = (await load('netlify/functions/verify-paypal-subscription.ts')).default;
  webhook = (await load('netlify/functions/paypal-webhook.ts')).default;
  auth = (await load('netlify/functions/auth.ts')).default;
  await db.exec(`CREATE TABLE users (user_id UUID PRIMARY KEY, email TEXT UNIQUE, owner_name TEXT, phone TEXT,
    password_hash TEXT, email_verified_at TIMESTAMPTZ, status TEXT, created_at TIMESTAMPTZ DEFAULT NOW())`);
  mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://api-m.sandbox.paypal.com', 'Unexpected external request');
    const body = options.body?.startsWith('{') ? JSON.parse(options.body) : options.body;
    calls.push({ path: url.pathname, body, requestId: options.headers?.['PayPal-Request-Id'] });
    if (failProvider) return Response.json({ name: 'INTERNAL_SERVER_ERROR', secret: 'fixture-secret' }, { status: 500 });
    if (url.pathname === '/v1/oauth2/token') return Response.json({ access_token: 'fixture-access-token', expires_in: 300 });
    if (url.pathname.startsWith('/v1/billing/plans/')) {
      const market = url.pathname.endsWith('P-UKFIXTURE') ? 'uk' : 'us';
      const plan = api.paypalPlanBody('PROD-FIXTURE', market);
      if (badPlan) plan.payment_preferences.setup_fee.value = '1.00';
      return Response.json(plan);
    }
    if (url.pathname === '/v1/billing/subscriptions' && options.method === 'POST') {
      const requestId = options.headers['PayPal-Request-Id'];
      let subscription = requests.get(requestId);
      if (!subscription) {
        subscription = { id: `I-${String(subscriptions.size + 1).padStart(12, '0')}`, status: 'APPROVAL_PENDING',
          plan_id: body.plan_id, custom_id: body.custom_id, request: body, transactions: [] };
        subscriptions.set(subscription.id, subscription); requests.set(requestId, subscription);
      } else assert.deepEqual(body, subscription.request);
      if (loseCreateResponse) { loseCreateResponse = false; throw new Error('Simulated lost response'); }
      return Response.json(subscription);
    }
    if (url.pathname.startsWith('/v1/billing/subscriptions/')) {
      const id = url.pathname.split('/')[4];
      const subscription = subscriptions.get(id);
      assert(subscription, 'Unexpected subscription ID');
      return Response.json(url.pathname.endsWith('/transactions') ? { transactions: subscription.transactions } : subscription);
    }
    if (url.pathname === '/v1/notifications/verify-webhook-signature') return Response.json({ verification_status: signatureValid ? 'SUCCESS' : 'FAILURE' });
    throw new Error('Unexpected PayPal operation');
  });
  // Initialize the real table DDL without exercising valid account creation.
  await create(post(attempt()), {});
});
beforeEach(async () => {
  await db.exec('TRUNCATE users CASCADE');
  await db.query(`INSERT INTO users (user_id, email, owner_name, phone, password_hash, email_verified_at, status)
    VALUES ($1,$2,$3,$4,$5,NOW(),'verified')`, [userId, profile.email, profile.owner_name, profile.phone, hash]);
  subscriptions.clear(); requests.clear(); calls.length = 0;
  signatureValid = true; loseCreateResponse = false; failProvider = false; badPlan = false;
  delete globalThis.__paypalTestStripe;
  delete process.env.STRIPE_SECRET_KEY;
});
after(async () => { await db.close(); mock.restoreAll(); });

for (const [market, currency] of [['us', 'USD'], ['uk', 'GBP']]) {
  test(`${market}: server owns subscription pricing, currency, and return route`, async () => {
    const body = { ...attempt(market), amount: '1.00', plan_id: 'P-ATTACKER' };
    const response = await create(post(body), {});
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.currency, currency); assert.equal(data.status, 'approval_pending');
    const request = calls.find(c => c.path === '/v1/billing/subscriptions');
    assert.equal(request.body.plan_id, market === 'uk' ? 'P-UKFIXTURE' : 'P-USFIXTURE');
    assert.equal(request.body.custom_id, body.checkoutId);
    assert.equal(request.body.application_context.return_url, `https://checkout.example.invalid/${market === 'uk' ? 'uk-paypal' : 'paypal'}?paypal_return=1&checkout_id=${body.checkoutId}`);
    assert.equal(request.requestId, body.checkoutId);
    const saved = (await db.query('SELECT * FROM paypal_checkouts')).rows[0];
    assert(!JSON.stringify(saved).includes(password)); assert.notEqual(saved.token_hash, body.checkoutToken);
    assert(!JSON.stringify(data).includes('fixture-secret'));
  });
}
test('Wrong password, unverified accounts, invalid plans, and malformed request bodies are rejected', async () => {
  assert.equal((await create(post({ ...attempt(), password: 'wrong-password' }), {})).status, 401);
  assert.equal((await create(post({ ...attempt(), plan: 'eu' }), {})).status, 400);
  assert.equal((await create(post(null), {})).status, 400);
  assert.equal((await create(new Request('https://checkout.example.invalid'), {})).status, 405);
  await db.query('UPDATE users SET email_verified_at = NULL, status = $1', ['pending_verification']);
  assert.equal((await create(post(attempt()), {})).status, 403);
  assert.equal(subscriptions.size, 0);
});
test('A misconfigured PayPal plan cannot charge an amount different from the page', async () => {
  badPlan = true;
  assert.equal((await create(post(attempt()), {})).status, 503);
  assert.equal(subscriptions.size, 0);
});
test('Retry and reload resume one subscription without saving the account password', async () => {
  const body = attempt();
  const first = await (await create(post(body), {})).json();
  const second = await (await create(post({ ...body, password: undefined, email: 'changed@example.invalid' }), {})).json();
  assert.equal(first.subscriptionId, second.subscriptionId);
  assert.equal(subscriptions.size, 1);
  assert.equal(calls.filter(c => c.path === '/v1/billing/subscriptions').length, 1);
});
test('Lost creation responses retry the same PayPal request ID and body', async () => {
  const body = attempt(); loseCreateResponse = true;
  assert.equal((await create(post(body), {})).status, 503);
  assert.equal((await create(post(body), {})).status, 200);
  assert.equal(subscriptions.size, 1);
  const creates = calls.filter(c => c.path === '/v1/billing/subscriptions');
  assert.equal(creates.length, 2); assert.deepEqual(creates[0], creates[1]);
});
test('Checkout capabilities prevent another browser from claiming a payment', async () => {
  const body = attempt(); await create(post(body), {});
  const wrong = { ...body, checkoutToken: 'cd'.repeat(32) };
  assert.equal((await verify(post(wrong), {})).status, 403);
  assert.equal((await create(post(wrong), {})).status, 403);
  assert.equal((await create(post({ ...body, plan: 'uk' }), {})).status, 403);
});
test('Approval or activation does not grant onboarding without both settled initial payments', async () => {
  const body = attempt(); const data = await (await create(post(body), {})).json();
  const subscription = subscriptions.get(data.subscriptionId); subscription.status = 'ACTIVE';
  for (const transactions of [[], [payment('119.00')], [payment('197.00')], [payment('316.00', 'GBP')],
    [payment('316.00', 'USD', 'pending', 'PENDING')], [payment('315.00')]]) {
    subscription.transactions = transactions;
    const result = await (await verify(post(body), {})).json();
    assert.equal(result.status, 'processing'); assert.equal(result.profile, undefined);
  }
  subscription.transactions = [payment('119.00'), payment('197.00')];
  const result = await (await verify(post(body), {})).json();
  assert.equal(result.status, 'succeeded'); assert.equal(result.profile.email, profile.email); assert(result.paidAt);
});
test('Duplicate transaction IDs do not count twice toward the initial payment', async () => {
  const body = attempt(); const data = await (await create(post(body), {})).json();
  const subscription = subscriptions.get(data.subscriptionId); subscription.status = 'ACTIVE';
  const transaction = payment('197.00'); subscription.transactions = [transaction, transaction];
  assert.equal((await (await verify(post(body), {})).json()).status, 'processing');
});
test('A subscription with a mismatched plan or checkout association cannot grant access', async () => {
  const body = attempt(); const data = await (await create(post(body), {})).json();
  const subscription = subscriptions.get(data.subscriptionId); subscription.status = 'ACTIVE'; subscription.transactions = [payment('316.00')];
  subscription.custom_id = randomUUID();
  assert.equal((await verify(post(body), {})).status, 503);
  subscription.custom_id = body.checkoutId; subscription.plan_id = 'P-WRONG';
  assert.equal((await verify(post(body), {})).status, 503);
});
test('Expired unrecorded attempts and duplicate active subscriptions cannot create another subscription', async () => {
  const body = attempt(); loseCreateResponse = true; await create(post(body), {});
  await db.query("UPDATE paypal_checkouts SET created_at = NOW() - INTERVAL '3 days'");
  assert.equal((await create(post(body), {})).status, 409);
  await db.query("UPDATE paypal_checkouts SET status = 'ACTIVE'");
  assert.equal((await create(post(attempt()), {})).status, 409);
});
function webhookRequest(event, signed = true) {
  const req = post(event);
  if (signed) for (const field of ['AUTH-ALGO', 'CERT-URL', 'TRANSMISSION-ID', 'TRANSMISSION-SIG', 'TRANSMISSION-TIME']) req.headers.set(`PAYPAL-${field}`, 'fixture');
  return req;
}
test('Webhooks reject missing or invalid signatures before changing payment state', async () => {
  const event = { id: 'WH-FIXTURE', event_type: 'BILLING.SUBSCRIPTION.ACTIVATED', resource: { id: 'I-FIXTURE' } };
  assert.equal((await webhook(webhookRequest(event, false), {})).status, 400);
  signatureValid = false;
  assert.equal((await webhook(webhookRequest(event), {})).status, 400);
});
test('Verified webhook redelivery uses current provider state and reports retryable API failures', async () => {
  const body = attempt(); const data = await (await create(post(body), {})).json();
  const subscription = subscriptions.get(data.subscriptionId); subscription.status = 'CANCELLED';
  const event = { id: 'WH-FIXTURE', event_type: 'BILLING.SUBSCRIPTION.ACTIVATED', resource: { id: data.subscriptionId, status: 'ACTIVE' } };
  assert.equal((await webhook(webhookRequest(event), {})).status, 200);
  assert.equal((await webhook(webhookRequest(event), {})).status, 200);
  assert.equal((await (await verify(post(body), {})).json()).status, 'stopped');
  failProvider = true;
  const response = await webhook(webhookRequest(event), {});
  assert.equal(response.status, 503);
  const text = await response.text(); assert(!text.includes('fixture-secret')); assert(!text.includes('fixture-access-token'));
});
test('Dashboard membership recognizes a paid PayPal subscription without calling Stripe', async () => {
  process.env.STRIPE_SECRET_KEY = 'fixture-stripe';
  const body = attempt(); const data = await (await create(post(body), {})).json();
  const subscription = subscriptions.get(data.subscriptionId); subscription.status = 'ACTIVE'; subscription.transactions = [payment('316.00')];
  subscription.billing_info = { next_billing_time: '2026-11-01T00:00:00Z' };
  await verify(post(body), {});
  const loggedIn = await (await auth(post({ action: 'login', email: profile.email, password }), {})).json();
  const response = await auth(post({ action: 'me', token: loggedIn.token }), {});
  assert.equal(response.status, 200);
  const result = await response.json(); assert.equal(result.membership.active, true); assert.match(result.membership.plan, /PayPal/);
  assert.equal(result.membership.current_period_end, '2026-11-01T00:00:00.000Z');
});

test('A canceled PayPal subscription does not hide an active Stripe membership', async () => {
  const body = attempt(); const data = await (await create(post(body), {})).json();
  const subscription = subscriptions.get(data.subscriptionId); subscription.status = 'ACTIVE'; subscription.transactions = [payment('316.00')];
  await verify(post(body), {}); subscription.status = 'CANCELLED'; await verify(post(body), {});
  process.env.STRIPE_SECRET_KEY = 'fixture-stripe';
  globalThis.__paypalTestStripe = {
    customers: { list: async () => ({ data: [{ id: 'cus_fixture' }] }) },
    subscriptions: { list: async () => ({ data: [{ status: 'active', current_period_end: 1793491200, items: { data: [{ price: { nickname: 'Stripe membership' } }] } }] }) },
  };
  const loggedIn = await (await auth(post({ action: 'login', email: profile.email, password }), {})).json();
  const result = await (await auth(post({ action: 'me', token: loggedIn.token }), {})).json();
  assert.equal(result.membership.active, true); assert.equal(result.membership.plan, 'Stripe membership');
  delete process.env.STRIPE_SECRET_KEY;
  const canceled = await (await auth(post({ action: 'me', token: loggedIn.token }), {})).json();
  assert.equal(canceled.membership.active, false); assert.equal(canceled.membership.status, 'cancelled');
});
