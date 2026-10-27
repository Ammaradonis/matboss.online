import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test } from 'node:test';
import { createHash, scryptSync } from 'node:crypto';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';
import Stripe from 'stripe';

// Exercise the handlers and real PostgreSQL statements in memory. Stripe,
// email, dotenv loading, and outbound HTTP are isolated from real services.
for (const name of Object.keys(process.env)) {
  if (/^(RESEND_|SMTP_|POSTAL_SMTP_|MAIL_|OTP_EMAIL_WEBHOOK|PAYMENT_.*MAKE_WEBHOOK)/.test(name)) delete process.env[name];
}
Object.assign(process.env, {
  STRIPE_SECRET_KEY: 'sk_test_checkout_regression_fixture',
  STRIPE_WEBHOOK_SECRET: 'whsec_checkout_regression_fixture',
  DATABASE_URL: 'postgres://fixture.invalid/never-connected',
  AUTH_SESSION_SECRET: 'checkout-regression-session-fixture',
  SMTP_HOST: 'smtp.fixture.invalid', SMTP_USER: 'fixture', SMTP_PASS: 'fixture',
  PAYMENT_SUCCESSFUL_MAKE_WEBHOOK: 'https://automation.fixture.invalid/success',
});

const db = new PGlite();
const realStripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const calls = [];
const emails = [];
const notifications = [];
const subscriptions = [];
const subscriptionRequests = new Map();
const intentStatus = new Map();
let failingOperation;
let attachedCustomer;
let loseCreateResponse;
let account;
let auth;
let webhook;

globalThis.__checkoutRegressionDb = {
  query(sql, params) {
    // PGlite already supplies gen_random_uuid in core PostgreSQL, and does
    // not ship the pgcrypto extension. All application DML executes as-is.
    if (/^CREATE EXTENSION IF NOT EXISTS pgcrypto$/.test(sql.trim())) return { rows: [] };
    return db.query(sql, params);
  },
};
globalThis.__checkoutRegressionMailer = {
  createTransport: () => ({ sendMail: async message => { emails.push(message); return { accepted: [message.to] }; } }),
};
const operation = (name, fn) => async (...args) => {
  calls.push({ name, args: structuredClone(args) });
  if (name === failingOperation) throw new Error(`Simulated ${name} outage`);
  return fn(...args);
};
globalThis.__checkoutRegressionStripe = class {
  webhooks = realStripe.webhooks;
  paymentMethods = {
    retrieve: operation('method.retrieve', () => ({ id: 'pm_fixture', type: 'card', card: { brand: 'visa' }, customer: attachedCustomer })),
    attach: operation('method.attach', (_id, params) => { attachedCustomer = params.customer; return {}; }),
  };
  customers = { update: operation('customer.update', () => ({})) };
  paymentIntents = {
    retrieve: operation('intent.retrieve', (id) => ({ id, status: intentStatus.get(id) ?? 'requires_payment_method', metadata: { ...details } })),
  };
  subscriptions = {
    list: operation('subscription.list', ({ status }) => ({ data: subscriptions.filter(s => s.status === status) })),
    retrieve: operation('subscription.retrieve', (id) => ({ id, metadata: { ...details } })),
    create: async (params, options) => {
      calls.push({ name: 'subscription.create', args: structuredClone([params, options]) });
      // Stripe requires equal parameters when a retry reuses an idempotency key.
      const previous = subscriptionRequests.get(options.idempotencyKey);
      if (previous) assert.deepEqual(params, previous);
      subscriptionRequests.set(options.idempotencyKey, structuredClone(params));
      if (failingOperation === 'subscription.create') throw new Error('Simulated subscription.create outage');
      const subscription = { id: 'sub_fixture', status: 'trialing' };
      subscriptions.push(subscription);
      if (loseCreateResponse) throw new Error('Response lost after Stripe created the subscription');
      return subscription;
    },
  };
};

async function loadHandler(file) {
  const result = await build({
    entryPoints: [file], bundle: true, write: false, platform: 'node', format: 'esm',
    plugins: [{ name: 'isolated-checkout-services', setup(b) {
      b.onResolve({ filter: /^(stripe|nodemailer|\.\/envLoader|\.\.?\/db)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: {
        stripe: 'export default globalThis.__checkoutRegressionStripe;',
        nodemailer: 'export const createTransport = globalThis.__checkoutRegressionMailer.createTransport;',
        './db': 'export default globalThis.__checkoutRegressionDb;',
        '../db': 'export default globalThis.__checkoutRegressionDb;',
        './envLoader': '',
      }[a.path] }));
    } }],
  });
  return (await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`)).default;
}
const request = body => new Request('http://localhost/fixture', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const details = { email: 'owner@example.invalid', owner_name: 'Original Owner', school_name: 'QA Academy', phone: '+15555550123' };
const originalPassword = 'original-fixture-password';
const storedHash = `scrypt:fixture-salt:${scryptSync(originalPassword, 'fixture-salt', 64).toString('hex')}`;
const signup = (overrides = {}) => account(request({ ...details, action: 'signup', password: originalPassword, ...overrides }), {});
const readUser = async () => (await db.query('SELECT * FROM users WHERE email = $1', [details.email])).rows[0];
const login = password => auth(request({ action: 'login', email: details.email, password }), {});

async function seedAccount(verified = true, passwordHash = storedHash) {
  await db.query(`INSERT INTO users (email, owner_name, phone, status, email_verified_at, password_hash)
    VALUES ($1, $2, $3, $4, $5, $6)`, [details.email, details.owner_name, details.phone,
    verified ? 'verified' : 'pending_verification', verified ? new Date('2026-01-01') : null, passwordHash]);
}

function successEvent(bank = false) {
  return { id: 'evt_fixture', created: Math.floor(Date.now() / 1000), type: 'payment_intent.succeeded', data: { object: {
    id: 'pi_fixture', customer: 'cus_fixture', payment_method: bank ? null : 'pm_fixture',
    amount: 19700, amount_received: 19700, currency: 'gbp',
    metadata: { ...details, price_id: 'price_fixture', checkout_plan: 'uk', currency: 'gbp', first_month: '19700',
      ...(bank ? { initial_payment_method: 'bank_transfer' } : {}),
    },
  } } };
}
async function deliver(event) {
  const payload = JSON.stringify(event);
  const signature = realStripe.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET });
  return webhook(new Request('http://localhost/fixture', { method: 'POST', body: payload, headers: { 'stripe-signature': signature } }), {});
}

before(async () => {
  mock.method(console, 'log', () => {});
  mock.method(console, 'error', () => {});
  mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, process.env.PAYMENT_SUCCESSFUL_MAKE_WEBHOOK, 'Unexpected outbound request blocked');
    notifications.push(JSON.parse(options.body));
    return new Response('{}', { status: 200 });
  });
  account = await loadHandler('netlify/functions/account.ts');
  auth = await loadHandler('netlify/functions/auth.ts');
  webhook = await loadHandler('netlify/functions/stripe-webhook.ts');
  assert.equal((await signup()).status, 200); // Initialize the actual handler's schema.
});
beforeEach(async () => {
  await db.exec('TRUNCATE users CASCADE');
  calls.length = emails.length = notifications.length = subscriptions.length = 0;
  subscriptionRequests.clear();
  intentStatus.clear();
  failingOperation = undefined; attachedCustomer = null; loseCreateResponse = false;
});
after(async () => { await db.close(); mock.restoreAll(); });

for (const verified of [true, false]) {
  test(`Repeat signup cannot replace a ${verified ? 'verified' : 'pending'} account's password or profile`, async () => {
    await seedAccount(verified);
    const before = await readUser();
    const response = await signup({ password: 'attacker-fixture-password', owner_name: 'Changed Owner', phone: '+15555550999' });
    assert.equal(response.status, 401);
    assert.deepEqual(await readUser(), before);
    assert.equal(emails.length, 0);
    assert.equal((await db.query('SELECT * FROM otp_tokens')).rows.length, 0);
    assert.equal((await login(originalPassword)).status, 200);
    assert.equal((await login('attacker-fixture-password')).status, 401);
  });
}
test('An existing verified owner can continue checkout with the current password', async () => {
  await seedAccount();
  const before = await readUser();
  const response = await signup({ owner_name: 'Submitted Different Name' });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, 'verified');
  assert.deepEqual(await readUser(), before);
  assert.equal(emails.length, 0);
});
test('New signup, OTP verification, and login still work with the shared password format', async () => {
  const response = await signup();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).verificationRequired, true);
  assert.equal(emails.length, 1);
  const code = emails[0].text.match(/is (\d{6})\./)[1];
  const token = (await db.query('SELECT * FROM otp_tokens')).rows[0];
  assert.equal(token.token_hash, createHash('sha256').update(code).digest('hex'));
  assert.equal((await account(request({ action: 'verify', email: details.email, otp: code }), {})).status, 200);
  assert((await readUser()).email_verified_at);
  assert.equal((await login(originalPassword)).status, 200);
});
test('Concurrent signup attempts keep the first password and only create one account', async () => {
  const responses = await Promise.all([signup(), signup({ password: 'second-fixture-password' })]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 401]);
  assert.equal((await db.query('SELECT * FROM users')).rows.length, 1);
  assert.equal(emails.length, 1);
  const acceptedIndex = responses.findIndex(r => r.status === 200);
  const passwords = [originalPassword, 'second-fixture-password'];
  assert.equal((await login(passwords[acceptedIndex])).status, 200);
  assert.equal((await login(passwords[1 - acceptedIndex])).status, 401);
});
test('Resend requires the existing password and never replaces it', async () => {
  await seedAccount(false);
  const before = await readUser();
  for (const password of ['', 'replacement-fixture-password']) {
    assert.equal((await signup({ action: 'resend', password })).status, 401);
  }
  assert.equal(emails.length, 0);
  assert.equal((await signup({ action: 'resend' })).status, 200);
  assert.equal(emails.length, 1);
  assert.deepEqual(await readUser(), before);
});
test('Resend cannot create an account, and omitted signup actions still validate password length', async () => {
  assert.equal((await signup({ action: 'resend' })).status, 401);
  assert.equal((await signup({ action: undefined, password: 'short' })).status, 400);
  assert.equal((await db.query('SELECT * FROM users')).rows.length, 0);
});
test('An account with no stored password cannot be claimed by signup', async () => {
  await seedAccount(true, null);
  const before = await readUser();
  assert.equal((await signup()).status, 401);
  assert.deepEqual(await readUser(), before);
});

for (const operation of ['subscription.list', 'method.retrieve', 'method.attach', 'customer.update', 'subscription.create']) {
  test(`Webhook ${operation} failure returns 500, skips success automation, and recovers on retry`, async () => {
    const event = successEvent();
    failingOperation = operation;
    const failed = await deliver(event);
    assert.equal(failed.status, 500);
    assert.equal(subscriptions.length, 0);
    assert.equal(notifications.length, 0);
    assert.equal((await failed.json()).error, 'Subscription setup failed. Please retry this event.');
    failingOperation = undefined;
    assert.equal((await deliver(event)).status, 200);
    assert.equal(subscriptions.length, 1);
    assert.equal(notifications.length, 1);
  });
}
for (const bank of [false, true]) {
  test(`${bank ? 'Bank transfer' : 'Saved payment method'} retry preserves the billing date and idempotency parameters`, async () => {
    const event = successEvent(bank);
    failingOperation = 'subscription.create';
    assert.equal((await deliver(event)).status, 500);
    const first = calls.find(c => c.name === 'subscription.create');
    assert.equal(first.args[0].trial_end, event.created + 30 * 86400);
    assert.equal(first.args[1].idempotencyKey, 'sub-from-pi-pi_fixture');
    const later = Date.now() + 60000;
    const clock = mock.method(Date, 'now', () => later);
    try {
      failingOperation = undefined;
      assert.equal((await deliver(event)).status, 200);
      const creates = calls.filter(c => c.name === 'subscription.create');
      assert.equal(creates.length, 2);
      assert.deepEqual(creates[0].args, creates[1].args);
      assert.equal(subscriptions.length, 1);
    } finally { clock.mock.restore(); }
  });
}
test('A lost subscription response and repeated webhook delivery cannot create duplicate subscriptions', async () => {
  const event = successEvent();
  loseCreateResponse = true;
  assert.equal((await deliver(event)).status, 500);
  assert.equal(subscriptions.length, 1);
  assert.equal(notifications.length, 0);
  loseCreateResponse = false;
  assert.equal((await deliver(event)).status, 200);
  assert.equal((await deliver(event)).status, 200);
  assert.equal(subscriptions.length, 1);
  assert.equal(calls.filter(c => c.name === 'subscription.create').length, 1);
  // The admin's phone alert is sent once for the payment, not once per delivery.
  const { rows } = await db.query(`SELECT * FROM admin_alerts WHERE alert_key = 'stripe:pi_fixture'`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Payment received: £197.00');
});
test('A paid renewal invoice alerts the admin once; the $0 first invoice does not', async () => {
  const invoice = (id, amountPaid, reason) => ({ id: `evt_${id}_${Math.random()}`, created: Math.floor(Date.now() / 1000), type: 'invoice.paid',
    data: { object: { id, amount_paid: amountPaid, currency: 'gbp', billing_reason: reason,
      parent: { subscription_details: { subscription: 'sub_fixture' } } } } });
  assert.equal((await deliver(invoice('in_trial', 0, 'subscription_create'))).status, 200);
  assert.equal((await deliver(invoice('in_renewal', 19700, 'subscription_cycle'))).status, 200);
  assert.equal((await deliver(invoice('in_renewal', 19700, 'subscription_cycle'))).status, 200);
  const { rows } = await db.query(`SELECT alert_key, kind, title FROM admin_alerts WHERE alert_key LIKE 'stripe:in_%'`);
  assert.deepEqual(rows, [{ alert_key: 'stripe:in_renewal', kind: 'renewal', title: 'Renewal paid: £197.00' }]);
});
for (const field of ['customer', 'payment_method']) {
  test(`A paid subscription checkout missing ${field} is not acknowledged as fully processed`, async () => {
    const event = successEvent(); event.data.object[field] = null;
    assert.equal((await deliver(event)).status, 500);
    assert.equal(notifications.length, 0);
  });
}
test('Invalid webhook signatures are still rejected before any Stripe or automation calls', async () => {
  const req = request(successEvent()); req.headers.set('stripe-signature', 'invalid');
  assert.equal((await webhook(req, {})).status, 400);
  assert.equal(calls.length, 0); assert.equal(notifications.length, 0);
});

test('Payment problems alert once per Stripe event, without card details, and a stale failure is skipped', async () => {
  await db.query(`DELETE FROM admin_alerts WHERE alert_key LIKE 'stripe:evt_%'`).catch(() => {});
  const event = (id, type, object) => ({ id, created: Math.floor(Date.now() / 1000), type, data: { object } });
  const failure = (id, pi) => event(id, 'payment_intent.payment_failed', {
    id: pi, amount: 19700, currency: 'gbp', payment_method: null, metadata: { ...details },
    last_payment_error: { message: 'Your card was declined.', payment_method: { type: 'card', card: { brand: 'visa' } } },
  });
  assert.equal((await deliver(failure('evt_fail_1', 'pi_failing'))).status, 200);
  assert.equal((await deliver(failure('evt_fail_1', 'pi_failing'))).status, 200, 'Stripe redelivers the same event');
  intentStatus.set('pi_settled', 'succeeded');
  assert.equal((await deliver(failure('evt_fail_late', 'pi_settled'))).status, 200);
  await deliver(event('evt_refund', 'charge.refunded', { id: 'ch_1', amount: 19700, amount_refunded: 5000, currency: 'gbp', payment_intent: 'pi_refunded', metadata: {} }));
  await deliver(event('evt_dispute', 'charge.dispute.created', { id: 'dp_1', amount: 19700, currency: 'gbp', reason: 'fraudulent',
    status: 'needs_response', payment_intent: 'pi_disputed', evidence_details: { due_by: 1893456000 } }));
  await deliver(event('evt_cancel', 'customer.subscription.deleted', { id: 'sub_1', metadata: { ...details }, cancellation_details: { reason: 'payment_failed' } }));
  await deliver(event('evt_past_due', 'customer.subscription.updated', { id: 'sub_1', status: 'past_due', metadata: { ...details } }));
  const rows = (await db.query(`SELECT alert_key, title, severity, body, push_body, details FROM admin_alerts
    WHERE alert_key LIKE 'stripe:evt_%' ORDER BY created_at`)).rows;
  assert.deepEqual(rows.map(r => [r.alert_key, r.title, r.severity]), [
    ['stripe:evt_fail_1', 'Payment failed: £197.00', 'high'],
    ['stripe:evt_refund', 'Partial refund issued: £50.00', 'normal'],
    ['stripe:evt_dispute', 'Chargeback opened: £197.00', 'critical'],
    ['stripe:evt_cancel', 'Subscription cancelled', 'high'],
  ], 'the late failure for a settled payment is skipped');
  assert.equal(rows[0].body, 'Original Owner · QA Academy\nVisa card: Your card was declined.');
  assert.equal(rows[0].push_body, 'Visa card: Your card was declined. · Ref …ailing', 'the lock screen gets no name');
  assert.match(rows[2].body, /Reason: fraudulent\. Respond in the Stripe Dashboard by 2030-01-01\./);
  assert.equal(rows[2].details.outcome, 'issue');
  // The updated event carries no previous status, so it is not a status change: nothing to say.
  await deliver({ ...event('evt_past_due_2', 'customer.subscription.updated', { id: 'sub_1', status: 'past_due', metadata: { ...details } }),
    data: { object: { id: 'sub_1', status: 'past_due', metadata: { ...details } }, previous_attributes: { status: 'active' } } });
  const pastDue = (await db.query(`SELECT title, severity FROM admin_alerts WHERE alert_key = 'stripe:evt_past_due_2'`)).rows[0];
  assert.deepEqual(pastDue, { title: 'Subscription past due', severity: 'high' });
});
