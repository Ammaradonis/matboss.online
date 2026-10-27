import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test } from 'node:test';
import { createHash, randomUUID, scryptSync } from 'node:crypto';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';

Object.assign(process.env, {
  PAYPAL_MODE: 'live', PAYPAL_CLIENT_ID: 'fixture-client', PAYPAL_CLIENT_SECRET: 'fixture-secret',
  PAYPAL_WEBHOOK_ID: 'fixture-webhook', PAYPAL_SITE_URL: 'https://checkout.example.invalid',
  DATABASE_URL: 'postgres://fixture.invalid/unused', AUTH_SESSION_SECRET: 'fixture-session',
});
const db = new PGlite();
globalThis.__paypalTestDb = db;
let create, cardOrder, verify, webhook, renewals, auth, paymentLink;
const orders = new Map();
const captures = new Map();
const requestResults = new Map();
const calls = [];
let signatureValid, failProvider, captureOutcome, renewalOutcome, authResult, loseCaptureResponse, wrongCaptureAmount;
const password = 'fixture-original-password';
const hash = `scrypt:fixture:${scryptSync(password, 'fixture', 64).toString('hex')}`;
const userId = randomUUID();
const profile = { school_name: 'QA Academy', owner_name: 'QA Owner', email: 'owner@example.invalid', phone: '+15555550123', num_students: '80', current_software: 'None' };
const attempt = (plan = 'us') => ({ ...profile, password, plan, checkoutId: randomUUID(), checkoutToken: 'ab'.repeat(32) });
const credentials = body => ({ checkoutId: body.checkoutId, checkoutToken: body.checkoutToken });
const post = body => new Request('https://checkout.example.invalid/fixture', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const json = async response => response.json();
let sequence = 0;
const nextId = prefix => `${prefix}${String(++sequence).padStart(12, '0')}`;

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

function captureOrder(order, outcome) {
  const unit = order.body.purchase_units[0];
  const amount = wrongCaptureAmount ? { ...unit.amount, value: '1.00' } : { currency_code: unit.amount.currency_code, value: unit.amount.value };
  const capture = { id: nextId('CAP'), status: outcome === 'pending' ? 'PENDING' : outcome === 'declined-status' ? 'DECLINED' : 'COMPLETED', amount, custom_id: unit.custom_id };
  captures.set(capture.id, capture);
  Object.assign(order, {
    status: 'COMPLETED',
    purchase_units: [{ ...unit, payments: { captures: [capture] } }],
    payment_source: { card: { brand: 'VISA', last_digits: '4242', attributes: { vault: { id: 'VAULT-4242', status: 'VAULTED', customer: { id: 'CUST-1' } } } } },
  });
  return order;
}

before(async () => {
  mock.method(console, 'error', () => {});
  mock.method(console, 'warn', () => {});
  mock.method(console, 'log', () => {});
  create = (await load('netlify/functions/create-paypal-subscription.ts')).default;
  cardOrder = (await load('netlify/functions/paypal-card-order.ts')).default;
  verify = (await load('netlify/functions/verify-paypal-subscription.ts')).default;
  webhook = (await load('netlify/functions/paypal-webhook.ts')).default;
  renewals = (await load('netlify/functions/paypal-renewals.ts')).default;
  auth = (await load('netlify/functions/auth.ts')).default;
  paymentLink = (await load('netlify/functions/payment-link.ts')).default;
  await db.exec(`CREATE TABLE users (user_id UUID PRIMARY KEY, email TEXT UNIQUE, owner_name TEXT, phone TEXT,
    password_hash TEXT, email_verified_at TIMESTAMPTZ, status TEXT, created_at TIMESTAMPTZ DEFAULT NOW())`);
  mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://api-m.paypal.com', 'Unexpected external request');
    assert(!url.pathname.startsWith('/v1/billing'), 'PayPal billing plans/subscriptions must not be used');
    const method = options.method || 'GET';
    const body = options.body?.startsWith('{') ? JSON.parse(options.body) : options.body;
    const requestId = options.headers?.['PayPal-Request-Id'];
    calls.push({ method, path: url.pathname, body, requestId });
    if (failProvider) return Response.json({ name: 'INTERNAL_SERVER_ERROR', secret: 'fixture-secret' }, { status: 500 });
    if (url.pathname === '/v1/oauth2/token') return Response.json({ access_token: 'fixture-access-token', expires_in: 300 });
    if (url.pathname === '/v1/notifications/verify-webhook-signature') return Response.json({ verification_status: signatureValid ? 'SUCCESS' : 'FAILURE' });
    if (requestId && requestResults.has(requestId)) return Response.json(requestResults.get(requestId));

    if (url.pathname === '/v2/checkout/orders' && method === 'POST') {
      const card = body.payment_source.card;
      const order = { id: nextId('ORD'), status: 'CREATED', body, purchase_units: body.purchase_units };
      orders.set(order.id, order);
      if (card.vault_id) {
        if (renewalOutcome === 'transient') return Response.json({ name: 'INTERNAL_SERVER_ERROR' }, { status: 500 });
        if (renewalOutcome === 'decline') return Response.json({ name: 'UNPROCESSABLE_ENTITY', details: [{ issue: 'INSTRUMENT_DECLINED' }] }, { status: 422 });
        captureOrder(order, renewalOutcome);
      }
      if (requestId) requestResults.set(requestId, order);
      return Response.json(order);
    }
    const orderMatch = url.pathname.match(/^\/v2\/checkout\/orders\/([A-Z0-9]+)(\/capture)?$/);
    if (orderMatch) {
      const order = orders.get(orderMatch[1]);
      if (!order) return Response.json({ name: 'RESOURCE_NOT_FOUND' }, { status: 404 });
      if (!orderMatch[2]) return Response.json(authResult ? { ...order, payment_source: { card: { authentication_result: authResult } } } : order);
      if (order.status === 'COMPLETED') return Response.json({ name: 'UNPROCESSABLE_ENTITY', details: [{ issue: 'ORDER_ALREADY_CAPTURED' }] }, { status: 422 });
      if (captureOutcome === 'decline') return Response.json({ name: 'UNPROCESSABLE_ENTITY', details: [{ issue: 'INSTRUMENT_DECLINED' }] }, { status: 422 });
      captureOrder(order, captureOutcome);
      requestResults.set(requestId, order);
      if (loseCaptureResponse) { loseCaptureResponse = false; throw new Error('Simulated lost response'); }
      return Response.json(order);
    }
    const captureMatch = url.pathname.match(/^\/v2\/payments\/captures\/([A-Z0-9]+)$/);
    if (captureMatch) return Response.json(captures.get(captureMatch[1]));
    throw new Error(`Unexpected PayPal operation ${method} ${url.pathname}`);
  });
  // Initialize the real table DDL without exercising valid account creation.
  await create(post(attempt()), {});
});
beforeEach(async () => {
  await db.exec('TRUNCATE users CASCADE');
  await db.query(`INSERT INTO users (user_id, email, owner_name, phone, password_hash, email_verified_at, status)
    VALUES ($1,$2,$3,$4,$5,NOW(),'verified')`, [userId, profile.email, profile.owner_name, profile.phone, hash]);
  orders.clear(); captures.clear(); requestResults.clear(); calls.length = 0;
  signatureValid = true; failProvider = false; captureOutcome = 'complete'; renewalOutcome = 'complete';
  authResult = undefined; loseCaptureResponse = false; wrongCaptureAmount = false;
  delete globalThis.__paypalTestStripe;
  delete process.env.STRIPE_SECRET_KEY;
});
after(async () => { await db.close(); mock.restoreAll(); });

async function startCheckout(plan = 'us') {
  const body = attempt(plan);
  const opened = await json(await create(post(body), {}));
  return { body, opened };
}
async function orderFor(body) {
  const response = await cardOrder(post({ ...credentials(body), action: 'create' }), {});
  assert.equal(response.status, 200);
  return (await json(response)).orderId;
}
const capture = (body, orderId) => cardOrder(post({ ...credentials(body), action: 'capture', orderId }), {});
async function paidCheckout(plan = 'us') {
  const { body } = await startCheckout(plan);
  const result = await json(await capture(body, await orderFor(body)));
  assert.equal(result.status, 'succeeded');
  return body;
}
const row = async body => (await db.query('SELECT * FROM paypal_checkouts WHERE checkout_id = $1', [body.checkoutId])).rows[0];

for (const [market, currency, symbolValue] of [['us', 'USD', '316.00'], ['uk', 'GBP', '316.00']]) {
  test(`${market}: card order uses server pricing and saves the card, with no PayPal login or plan`, async () => {
    const { body, opened } = await startCheckout(market);
    assert.equal(opened.status, 'payment_required'); assert.equal(opened.currency, currency);
    const orderId = await (async () => {
      const response = await cardOrder(post({ ...credentials(body), action: 'create', amount: '1.00', currency: 'EUR' }), {});
      return (await json(response)).orderId;
    })();
    const request = calls.find(c => c.path === '/v2/checkout/orders' && c.method === 'POST').body;
    const unit = request.purchase_units[0];
    assert.equal(unit.amount.value, symbolValue); assert.equal(unit.amount.currency_code, currency);
    assert.deepEqual(unit.items.map(item => item.unit_amount.value), ['119.00', '197.00']);
    assert.equal(unit.custom_id, body.checkoutId);
    assert.deepEqual(request.payment_source.card.attributes, { vault: { store_in_vault: 'ON_SUCCESS' }, verification: { method: 'SCA_WHEN_REQUIRED' } });
    assert(!('paypal' in request.payment_source), 'No PayPal wallet payment source');
    const result = await json(await capture(body, orderId));
    assert.equal(result.status, 'succeeded'); assert.equal(result.profile.email, profile.email);
    assert.deepEqual(result.card, { brand: 'VISA', last4: '4242' });
    const saved = await row(body);
    assert.equal(saved.vault_id, 'VAULT-4242'); assert.equal(saved.cycles_paid, 1); assert.equal(saved.status, 'ACTIVE');
    const nextBilling = new Date(saved.next_billing_time), paidAt = new Date(saved.paid_at);
    assert.equal((nextBilling.getUTCMonth() - paidAt.getUTCMonth() + 12) % 12, 1);
    assert(!JSON.stringify(saved).includes(password)); assert.notEqual(saved.token_hash, body.checkoutToken);
    assert(!JSON.stringify(result).includes('fixture-secret'));
  });
}
test('Wrong password, unverified accounts, invalid markets, and malformed request bodies are rejected', async () => {
  assert.equal((await create(post({ ...attempt(), password: 'wrong-password' }), {})).status, 401);
  assert.equal((await create(post({ ...attempt(), plan: 'eu' }), {})).status, 400);
  assert.equal((await create(post(null), {})).status, 400);
  assert.equal((await create(new Request('https://checkout.example.invalid'), {})).status, 405);
  assert.equal((await cardOrder(post({ checkoutId: randomUUID(), checkoutToken: 'ab'.repeat(32), action: 'create' }), {})).status, 403);
  await db.query('UPDATE users SET email_verified_at = NULL, status = $1', ['pending_verification']);
  assert.equal((await create(post(attempt()), {})).status, 403);
  assert.equal(orders.size, 0);
});
test('A declined card can be retried with another card on a fresh order', async () => {
  const { body } = await startCheckout();
  captureOutcome = 'decline';
  const declined = await capture(body, await orderFor(body));
  assert.equal(declined.status, 402); assert.match((await json(declined)).error, /declined/);
  assert.equal((await json(await verify(post(credentials(body)), {}))).status, 'payment_required');
  captureOutcome = 'complete';
  assert.equal((await json(await capture(body, await orderFor(body)))).status, 'succeeded');
});
test('Failed 3-D Secure authentication is not captured', async () => {
  const { body } = await startCheckout('uk');
  authResult = { liability_shift: 'NO', three_d_secure: { enrollment_status: 'Y', authentication_status: 'N' } };
  const response = await capture(body, await orderFor(body));
  assert.equal(response.status, 402);
  assert.equal(calls.filter(c => c.path.endsWith('/capture')).length, 0);
  authResult = { liability_shift: 'POSSIBLE', three_d_secure: { enrollment_status: 'Y', authentication_status: 'Y' } };
  assert.equal((await json(await capture(body, await orderFor(body)))).status, 'succeeded');
});
test('Only the latest order of the owning checkout can be captured, and only once', async () => {
  const { body } = await startCheckout();
  const stale = await orderFor(body);
  const latest = await orderFor(body);
  assert.equal((await json(await capture(body, stale))).status, 'payment_required');
  assert.equal(calls.filter(c => c.path.endsWith('/capture')).length, 0);
  assert.equal((await capture({ ...body, checkoutToken: 'cd'.repeat(32) }, latest)).status, 403);
  const other = (await startCheckout()).body;
  assert.equal((await json(await capture(other, latest))).status, 'payment_required');
  assert.equal((await json(await capture(body, latest))).status, 'succeeded');
  assert.equal((await json(await capture(body, latest))).status, 'succeeded');
  assert.equal(calls.filter(c => c.path.endsWith('/capture')).length, 1);
  assert.equal((await cardOrder(post({ ...credentials(body), action: 'create' }), {})).status, 409);
  assert.equal((await create(post(attempt()), {})).status, 409, 'A second subscription for the same plan is refused');
});
test('A lost capture response is reconciled without charging again', async () => {
  const { body } = await startCheckout();
  const orderId = await orderFor(body);
  loseCaptureResponse = true;
  assert.equal((await capture(body, orderId)).status, 503);
  assert.equal((await row(body)).status, 'CAPTURING');
  const result = await json(await verify(post(credentials(body)), {}));
  assert.equal(result.status, 'succeeded');
  assert.equal(calls.filter(c => c.path.endsWith('/capture')).length, 1);
});
test('A pending card payment grants onboarding only after it completes', async () => {
  const { body } = await startCheckout();
  captureOutcome = 'pending';
  const pending = await json(await capture(body, await orderFor(body)));
  assert.equal(pending.status, 'processing'); assert.equal(pending.profile, undefined);
  assert.equal((await json(await verify(post(credentials(body)), {}))).status, 'processing');
  const saved = await row(body);
  captures.get(saved.capture_id).status = 'COMPLETED';
  const done = await json(await verify(post(credentials(body)), {}));
  assert.equal(done.status, 'succeeded'); assert(done.paidAt);
  await verify(post(credentials(body)), {});
  // One phone alert for the payment, however many times it is reconciled.
  const alerts = (await db.query(`SELECT title FROM admin_alerts WHERE alert_key = $1`, [`paypal:${body.checkoutId}`])).rows;
  assert.deepEqual(alerts, [{ title: 'Payment received: $316.00' }]);
});
test('A capture for the wrong amount never grants access', async () => {
  const { body } = await startCheckout();
  wrongCaptureAmount = true;
  assert.equal((await capture(body, await orderFor(body))).status, 503);
  const saved = await row(body);
  assert.equal(saved.paid_at, null);
});
test('Monthly renewal charges the saved card once per cycle as a merchant-initiated payment', async () => {
  const body = await paidCheckout('uk');
  const initial = await row(body);
  await renewals();
  assert.equal(calls.filter(c => c.body?.payment_source?.card?.vault_id).length, 0, 'Nothing is due yet');
  await db.query("UPDATE paypal_checkouts SET next_billing_time = NOW() - INTERVAL '1 minute' WHERE checkout_id = $1", [body.checkoutId]);
  await renewals();
  await renewals();
  const renewalsSent = calls.filter(c => c.body?.payment_source?.card?.vault_id);
  assert.equal(renewalsSent.length, 1);
  const request = renewalsSent[0].body;
  assert.equal(request.purchase_units[0].amount.value, '197.00'); assert.equal(request.purchase_units[0].amount.currency_code, 'GBP');
  assert.deepEqual(request.payment_source.card, { vault_id: 'VAULT-4242', stored_credential: {
    payment_initiator: 'MERCHANT', payment_type: 'RECURRING', usage: 'SUBSEQUENT', previous_transaction_reference: initial.capture_id } });
  const renewed = await row(body);
  assert.equal(renewed.cycles_paid, 2); assert.equal(renewed.status, 'ACTIVE');
  const months = (new Date(renewed.next_billing_time).getUTCFullYear() - new Date(renewed.paid_at).getUTCFullYear()) * 12
    + new Date(renewed.next_billing_time).getUTCMonth() - new Date(renewed.paid_at).getUTCMonth();
  assert.equal(months, 2);
  const alerts = (await db.query(`SELECT kind, title FROM admin_alerts WHERE alert_key = $1`, [`paypal:${body.checkoutId}:cycle-2`])).rows;
  assert.deepEqual(alerts, [{ kind: 'renewal', title: 'Renewal paid: £197.00' }]);
});
test('Declined renewals retry on a new request each attempt, then suspend', async () => {
  const body = await paidCheckout();
  renewalOutcome = 'decline';
  for (const expected of ['PAST_DUE', 'PAST_DUE', 'SUSPENDED']) {
    await db.query("UPDATE paypal_checkouts SET next_billing_time = NOW() - INTERVAL '1 minute', retry_at = NULL WHERE checkout_id = $1", [body.checkoutId]);
    await renewals();
    assert.equal((await row(body)).status, expected);
  }
  const ids = calls.filter(c => c.body?.payment_source?.card?.vault_id).map(c => c.requestId);
  assert.equal(new Set(ids).size, 3);
  assert.equal((await json(await verify(post(credentials(body)), {}))).status, 'stopped');
});
test('Provider outages during renewal retry the same request without counting a decline', async () => {
  const body = await paidCheckout();
  await db.query("UPDATE paypal_checkouts SET next_billing_time = NOW() - INTERVAL '1 minute' WHERE checkout_id = $1", [body.checkoutId]);
  renewalOutcome = 'transient';
  await renewals();
  assert.equal((await row(body)).renewal_attempts, 0);
  renewalOutcome = 'complete';
  await renewals();
  const ids = calls.filter(c => c.body?.payment_source?.card?.vault_id).map(c => c.requestId);
  assert.equal(ids.length, 2); assert.equal(ids[0], ids[1]);
  assert.equal((await row(body)).cycles_paid, 2);
});
function webhookRequest(event, signed = true) {
  const req = post(event);
  if (signed) for (const field of ['AUTH-ALGO', 'CERT-URL', 'TRANSMISSION-ID', 'TRANSMISSION-SIG', 'TRANSMISSION-TIME']) req.headers.set(`PAYPAL-${field}`, 'fixture');
  return req;
}
test('Webhooks reject missing or invalid signatures before changing payment state', async () => {
  const event = { id: 'WH-FIXTURE', event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { id: 'CAPFIXTURE0001' } };
  assert.equal((await webhook(webhookRequest(event, false), {})).status, 400);
  signatureValid = false;
  assert.equal((await webhook(webhookRequest(event), {})).status, 400);
});
test('PayPal problems alert once each: declined renewals, suspension, refunds, chargebacks and disputes', async () => {
  const alerts = async (pattern) => (await db.query(`SELECT alert_key, title, severity, push_body FROM admin_alerts
    WHERE alert_key LIKE $1 ORDER BY created_at, alert_key`, [pattern])).rows;
  const body = await paidCheckout();
  renewalOutcome = 'decline';
  for (let attempt = 1; attempt <= 3; attempt++) {
    await db.query("UPDATE paypal_checkouts SET next_billing_time = NOW() - INTERVAL '1 minute', retry_at = NULL WHERE checkout_id = $1", [body.checkoutId]);
    await renewals();
  }
  assert.deepEqual((await alerts(`paypal:${body.checkoutId}:cycle-%`)).map(a => [a.title, a.severity]), [
    ['Renewal declined: $197.00', 'high'], ['Renewal declined: $197.00', 'high'], ['Card subscription suspended: $197.00', 'high'],
  ]);

  const captureId = (await row(body)).capture_id;
  captures.get(captureId).status = 'REFUNDED';
  const refund = { id: 'WH-REFUND', event_type: 'PAYMENT.CAPTURE.REFUNDED', resource: { id: 'REFUND00000001',
    links: [{ rel: 'up', href: `https://api-m.paypal.com/v2/payments/captures/${captureId}` }] } };
  assert.equal((await webhook(webhookRequest(refund), {})).status, 200);
  assert.equal((await webhook(webhookRequest(refund), {})).status, 200);
  captures.get(captureId).status = 'REVERSED';
  await webhook(webhookRequest({ id: 'WH-REVERSED', event_type: 'PAYMENT.CAPTURE.REVERSED', resource: { id: captureId } }), {});
  assert.deepEqual((await alerts(`paypal:capture:${captureId}:%`)).map(a => [a.title, a.severity]), [
    ['Refund completed: $316.00', 'normal'], ['Payment reversed (chargeback): $316.00', 'critical'],
  ]);

  const dispute = { id: 'WH-DISPUTE', event_type: 'CUSTOMER.DISPUTE.CREATED', resource: { dispute_id: 'PP-D-12345', status: 'OPEN',
    reason: 'MERCHANDISE_OR_SERVICE_NOT_RECEIVED', dispute_amount: { currency_code: 'USD', value: '316.00' } } };
  assert.equal((await webhook(webhookRequest(dispute), {})).status, 200);
  assert.equal((await webhook(webhookRequest(dispute), {})).status, 200);
  const disputes = await alerts('paypal:dispute:%');
  assert.deepEqual(disputes.map(a => [a.title, a.severity]), [['PayPal dispute opened: $316.00', 'critical']]);
  assert.equal(disputes[0].push_body, 'Reason: merchandise or service not received. Respond in the PayPal Resolution Center. · Ref …-12345');
  signatureValid = false;
  assert.equal((await webhook(webhookRequest({ ...dispute, id: 'WH-FORGED', resource: { ...dispute.resource, dispute_id: 'PP-D-FORGED' } }), {})).status, 400);
  assert.equal((await alerts('paypal:dispute:PP-D-FORGED%')).length, 0, 'an unsigned dispute changes nothing');
});
test('Verified webhooks apply current capture state and report retryable API failures', async () => {
  const { body } = await startCheckout();
  captureOutcome = 'pending';
  await capture(body, await orderFor(body));
  const { capture_id: captureId } = await row(body);
  // The event claims COMPLETED but PayPal still reports PENDING: stay pending.
  const event = { id: 'WH-FIXTURE', event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { id: captureId, status: 'COMPLETED' } };
  assert.equal((await webhook(webhookRequest(event), {})).status, 200);
  assert.equal((await row(body)).status, 'PENDING');
  captures.get(captureId).status = 'COMPLETED';
  assert.equal((await webhook(webhookRequest(event), {})).status, 200);
  assert.equal((await webhook(webhookRequest(event), {})).status, 200);
  assert.equal((await row(body)).status, 'ACTIVE');
  failProvider = true;
  const response = await webhook(webhookRequest(event), {});
  assert.equal(response.status, 503);
  const text = await response.text(); assert(!text.includes('fixture-secret')); assert(!text.includes('fixture-access-token'));
});
test('Dashboard membership recognizes a paid card subscription without calling Stripe', async () => {
  process.env.STRIPE_SECRET_KEY = 'fixture-stripe';
  const body = await paidCheckout();
  const saved = await row(body);
  const loggedIn = await json(await auth(post({ action: 'login', email: profile.email, password }), {}));
  const response = await auth(post({ action: 'me', token: loggedIn.token }), {});
  assert.equal(response.status, 200);
  const result = await json(response); assert.equal(result.membership.active, true); assert.match(result.membership.plan, /PayPal/);
  assert.equal(result.membership.current_period_end, new Date(saved.next_billing_time).toISOString());
});
test('A canceled card subscription does not hide an active Stripe membership', async () => {
  const body = await paidCheckout();
  await db.query("UPDATE paypal_checkouts SET status = 'CANCELLED' WHERE checkout_id = $1", [body.checkoutId]);
  process.env.STRIPE_SECRET_KEY = 'fixture-stripe';
  globalThis.__paypalTestStripe = {
    customers: { list: async () => ({ data: [{ id: 'cus_fixture' }] }) },
    subscriptions: { list: async () => ({ data: [{ status: 'active', current_period_end: 1793491200, items: { data: [{ price: { nickname: 'Stripe membership' } }] } }] }) },
  };
  const loggedIn = await json(await auth(post({ action: 'login', email: profile.email, password }), {}));
  const result = await json(await auth(post({ action: 'me', token: loggedIn.token }), {}));
  assert.equal(result.membership.active, true); assert.equal(result.membership.plan, 'Stripe membership');
  delete process.env.STRIPE_SECRET_KEY;
  const canceled = await json(await auth(post({ action: 'me', token: loggedIn.token }), {}));
  assert.equal(canceled.membership.active, false); assert.equal(canceled.membership.status, 'cancelled');
  await renewals();
  assert.equal(calls.filter(c => c.body?.payment_source?.card?.vault_id).length, 0, 'Canceled subscriptions are never charged');
});

const recordLink = token => db.query('SELECT * FROM payment_links WHERE token_hash = $1', [createHash('sha256').update(token).digest('hex')]);
const linkRequest = token => new Request(`https://checkout.example.invalid/.netlify/functions/payment-link?token=${token}`);

test('The card form mints one shareable link that pays the same checkout', async () => {
  const { body, opened } = await startCheckout();
  const token = new URL(opened.paymentLink.url).pathname.split('/').pop();
  assert.match(token, /^[0-9a-f]{64}$/);
  const link = (await recordLink(token)).rows[0];
  assert.equal(link.provider, 'paypal');
  assert.equal(link.paypal_checkout_id, body.checkoutId);
  assert.equal(link.status, 'OPEN');
  assert.equal(link.profile.email, profile.email);
  assert.notEqual(link.token_hash, token);

  const resolved = await json(await paymentLink(linkRequest(token), {}));
  assert.equal(resolved.status, 'open');
  assert.equal(resolved.paypal.checkoutId, body.checkoutId);
  assert.equal(resolved.paypal.currency, 'USD');
  assert.equal(resolved.amount.totalDisplay, '$316');
  assert.equal(resolved.profile.school_name, profile.school_name);
  assert(!JSON.stringify(resolved).includes(token));

  const orderId = (await json(await cardOrder(post({ checkoutId: body.checkoutId, linkToken: token, action: 'create' }), {}))).orderId;
  const captured = await json(await cardOrder(post({ checkoutId: body.checkoutId, linkToken: token, action: 'capture', orderId }), {}));
  assert.equal(captured.status, 'succeeded');
  assert.equal((await recordLink(token)).rows[0].status, 'PAID');

  // A paid link cannot open another charge, and it resolves as paid.
  assert.equal((await cardOrder(post({ checkoutId: body.checkoutId, linkToken: token, action: 'create' }), {})).status, 409);
  const settled = await json(await paymentLink(linkRequest(token), {}));
  assert.equal(settled.status, 'paid');
  assert.ok(settled.paidAt);
  assert.equal(settled.clientSecret, undefined);
});
test('A shareable link is bound to its checkout, expires, and rejects bad tokens', async () => {
  const { body, opened } = await startCheckout();
  const token = new URL(opened.paymentLink.url).pathname.split('/').pop();
  const other = (await startCheckout('uk')).body;

  assert.equal((await cardOrder(post({ checkoutId: other.checkoutId, linkToken: token, action: 'create' }), {})).status, 403);
  assert.equal((await cardOrder(post({ checkoutId: body.checkoutId, linkToken: 'not-a-token', action: 'create' }), {})).status, 400);

  await db.query("UPDATE payment_links SET expires_at = NOW() - INTERVAL '1 minute' WHERE token_hash = $1",
    [createHash('sha256').update(token).digest('hex')]);
  const before = calls.length;
  assert.equal((await cardOrder(post({ checkoutId: body.checkoutId, linkToken: token, action: 'create' }), {})).status, 410);
  assert.equal(calls.length, before, 'An expired link never calls PayPal');
  assert.equal((await paymentLink(linkRequest(token), {})).status, 410);
});

test('An account whose verification email failed still pays but gets no shareable link', async () => {
  await db.query("UPDATE users SET email_verified_at = NULL, status = 'email_delivery_failed'");
  const { opened } = await startCheckout();
  assert.equal(opened.status, 'payment_required');
  assert.equal(opened.paymentLink, undefined);
  const table = (await db.query(`SELECT 1 FROM information_schema.tables WHERE table_name = 'payment_links'`)).rows;
  if (table.length) assert.equal((await db.query('SELECT * FROM payment_links')).rows.length, 0);
});
