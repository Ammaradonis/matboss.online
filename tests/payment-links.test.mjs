import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test } from 'node:test';
import { createHash, randomUUID } from 'node:crypto';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';

// Exercises the shareable payment link end to end against the real handlers
// and real PostgreSQL statements. Stripe, dotenv loading, and outbound HTTP are
// isolated from real services.
Object.assign(process.env, {
  STRIPE_SECRET_KEY: 'sk_test_payment_link_fixture',
  STRIPE_MONTHLY_PRICE_ID: 'price_fixture',
  STRIPE_UK_MONTHLY_PRICE_ID: 'price_fixture_uk',
  DATABASE_URL: 'postgres://fixture.invalid/never-connected',
});

const db = new PGlite();
globalThis.__paymentLinkTestDb = { query: (sql, params) => db.query(sql, params) };

const intents = new Map();
let sequence = 0;
let stripeCalls = [];

globalThis.__paymentLinkTestStripe = {
  customers: {
    create: async params => {
      stripeCalls.push({ name: 'customer.create', params });
      return { id: `cus_${++sequence}` };
    },
  },
  paymentIntents: {
    create: async params => {
      stripeCalls.push({ name: 'intent.create', params });
      const intent = { id: `pi_${++sequence}`, client_secret: `pi_${sequence}_secret_fixture`, status: 'requires_payment_method' };
      intents.set(intent.id, intent);
      return intent;
    },
    retrieve: async id => {
      const intent = intents.get(id);
      if (!intent) throw new Error('No such payment intent');
      return { ...intent };
    },
  },
};

async function load(file) {
  const output = await build({
    entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false,
    plugins: [{ name: 'isolate-payment-link-services', setup(b) {
      b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader|stripe)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path.endsWith('/db')
        ? 'export default globalThis.__paymentLinkTestDb;'
        : a.path === 'stripe'
          ? 'export default class { constructor() { if (!globalThis.__paymentLinkTestStripe) throw new Error("Unexpected Stripe lookup"); return globalThis.__paymentLinkTestStripe; } }'
          : '' }));
    } }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}

let createSubscription, paymentLink;

before(async () => {
  mock.method(console, 'error', () => {});
  createSubscription = (await load('netlify/functions/create-subscription.ts')).default;
  paymentLink = (await load('netlify/functions/payment-link.ts')).default;
  await db.exec(`CREATE TABLE users (
    user_id UUID PRIMARY KEY,
    email TEXT UNIQUE,
    owner_name TEXT,
    phone TEXT,
    status TEXT,
    email_verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW())`);
});
beforeEach(async () => {
  await db.exec('TRUNCATE users CASCADE');
  intents.clear();
  stripeCalls = [];
  sequence = 0;
});
after(async () => { await db.close(); mock.restoreAll(); });

const profile = {
  school_name: 'QA Academy',
  owner_name: 'QA Owner',
  email: 'owner@example.invalid',
  phone: '+15555550123',
  num_students: '80',
  current_software: 'Zen Planner',
  monthly_trial_volume: '28',
  no_show_rate: '30',
  student_value: '3321',
  student_lifetime_months: '18',
};

const checkoutRequest = (overrides = {}) => new Request('http://localhost/checkout', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ ...profile, plan: 'us', ...overrides }),
});

async function seedAccount(verified = true) {
  const userId = randomUUID();
  await db.query(`INSERT INTO users (user_id, email, owner_name, phone, status, email_verified_at)
    VALUES ($1, $2, $3, $4, $5, $6)`,
  [userId, profile.email, profile.owner_name, profile.phone,
    verified ? 'verified' : 'pending_verification', verified ? new Date() : null]);
  return userId;
}

async function startCheckout(overrides) {
  const response = await createSubscription(checkoutRequest(overrides), {});
  assert.equal(response.status, 200);
  return response.json();
}

const linkRequest = (token, method = 'GET') => new Request(
  `http://localhost/.netlify/functions/payment-link${token === undefined ? '' : `?token=${encodeURIComponent(token)}`}`,
  { method },
);

async function readLink(token) {
  const response = await paymentLink(linkRequest(token), {});
  return { response, body: await response.json() };
}

const tokenFromUrl = url => new URL(url).pathname.split('/').pop();
const hashOf = token => createHash('sha256').update(token).digest('hex');
const linkRow = async token => (await db.query('SELECT * FROM payment_links WHERE token_hash = $1', [hashOf(token)])).rows[0];
const linkCount = async () => (await db.query('SELECT * FROM payment_links').catch(() => ({ rows: [] }))).rows.length;

test('A verified account gets a shareable link when the payment form renders', async () => {
  const userId = await seedAccount();
  const payload = await startCheckout();

  assert.match(String(payload.clientSecret), /^pi_\d+_secret_fixture$/);
  assert.equal(typeof payload.paymentLink.url, 'string');
  assert.equal(typeof payload.paymentLink.expiresAt, 'string');
  const token = tokenFromUrl(payload.paymentLink.url);
  assert.match(token, /^[0-9a-f]{64}$/);
  assert.equal(new URL(payload.paymentLink.url).pathname, `/pay/${token}`);

  const row = await linkRow(token);
  assert.equal(row.user_id, userId);
  assert.equal(row.provider, 'stripe');
  assert.equal(row.plan, 'us');
  assert.equal(row.status, 'OPEN');
  assert.equal(row.stripe_payment_intent_id, [...intents.keys()][0]);
  assert.equal(row.profile.school_name, profile.school_name);
  assert.equal(row.profile.current_software, profile.current_software);
  assert.equal(row.amount.totalDisplay, '$316');
  assert.equal(row.amount.symbol, '$');
  // Only the hash is stored, and the raw token never comes back from the API.
  assert.equal(row.token_hash, hashOf(token));
  assert.notEqual(row.token_hash, token);
  assert(!JSON.stringify(row).includes(token));

  const { response, body } = await readLink(token);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(body.status, 'open');
  assert.equal(body.provider, 'stripe');
  assert.equal(body.plan, 'us');
  assert.equal(body.clientSecret, payload.clientSecret);
  assert.equal(body.returnPath, `/pay/${token}`);
  assert.equal(body.profile.school_name, profile.school_name);
  assert.equal(body.profile.email, profile.email);
  assert.equal(body.amount.totalDisplay, '$316');
  assert.equal(body.amount.firstMonthAmountMinor, 19700);
  assert.equal(body.amount.setupAmountMinor, 11900);
  assert(!JSON.stringify(body).includes('sk_test_payment_link_fixture'));
});

test('No account and no verified account both pay normally but mint no link', async () => {
  assert.equal(await linkCount(), 0);
  const anonymous = await startCheckout();
  assert.equal(typeof anonymous.clientSecret, 'string');
  assert.equal(anonymous.paymentLink, undefined);
  assert.equal(await linkCount(), 0);

  await seedAccount(false);
  const unverified = await startCheckout();
  assert.equal(typeof unverified.clientSecret, 'string');
  assert.equal(unverified.paymentLink, undefined);
  assert.equal(await linkCount(), 0);
  assert.equal(stripeCalls.filter(call => call.name === 'intent.create').length, 2);
});

test('Reopening the payment form retires the previous link so only one is payable', async () => {
  await seedAccount();
  const first = await startCheckout();
  const second = await startCheckout();
  const firstToken = tokenFromUrl(first.paymentLink.url);
  const secondToken = tokenFromUrl(second.paymentLink.url);
  assert.notEqual(firstToken, secondToken);

  assert.equal((await linkRow(firstToken)).status, 'REVOKED');
  assert.equal((await linkRow(secondToken)).status, 'OPEN');

  const retired = await readLink(firstToken);
  assert.equal(retired.response.status, 410);
  assert.match(retired.body.error, /replaced/i);

  const live = await readLink(secondToken);
  assert.equal(live.response.status, 200);
  assert.equal(live.body.status, 'open');
  assert.equal(live.body.clientSecret, second.clientSecret);
  assert.notEqual(live.body.clientSecret, first.clientSecret);
});

test('Each market keeps its own live link and price snapshot', async () => {
  await seedAccount();
  const us = await startCheckout();
  const uk = await startCheckout({ plan: 'uk' });
  const usToken = tokenFromUrl(us.paymentLink.url);
  const ukToken = tokenFromUrl(uk.paymentLink.url);

  assert.equal((await linkRow(usToken)).status, 'OPEN');
  assert.equal((await linkRow(ukToken)).status, 'OPEN');

  const ukState = (await readLink(ukToken)).body;
  assert.equal(ukState.plan, 'uk');
  assert.equal(ukState.amount.totalDisplay, '£316');
  assert.equal(ukState.amount.symbol, '£');
  assert.equal((await readLink(usToken)).body.amount.totalDisplay, '$316');
});

test('A paid intent marks the link paid and stops handing out a payment secret', async () => {
  await seedAccount();
  const payload = await startCheckout();
  const token = tokenFromUrl(payload.paymentLink.url);
  const intent = [...intents.values()][0];
  intent.status = 'succeeded';

  const paid = await readLink(token);
  assert.equal(paid.response.status, 200);
  assert.equal(paid.body.status, 'paid');
  assert.equal(paid.body.clientSecret, undefined);
  assert.ok(paid.body.paidAt);
  assert.equal((await linkRow(token)).status, 'PAID');

  const again = await readLink(token);
  assert.equal(again.body.status, 'paid');
  // The intent is only read once paid: no further Stripe lookups are needed.
  assert.equal(stripeCalls.filter(call => call.name === 'intent.create').length, 1);
});

test('A processing intent keeps the link open without a payment form', async () => {
  await seedAccount();
  const payload = await startCheckout();
  const token = tokenFromUrl(payload.paymentLink.url);
  [...intents.values()][0].status = 'processing';

  const result = await readLink(token);
  assert.equal(result.response.status, 200);
  assert.equal(result.body.status, 'processing');
  assert.equal(result.body.clientSecret, undefined);
  assert.equal((await linkRow(token)).status, 'OPEN');
});

test('An expired link is refused once and marked expired', async () => {
  await seedAccount();
  const payload = await startCheckout();
  const token = tokenFromUrl(payload.paymentLink.url);
  await db.query("UPDATE payment_links SET expires_at = NOW() - INTERVAL '1 minute'");

  const result = await readLink(token);
  assert.equal(result.response.status, 410);
  assert.match(result.body.error, /expired/i);
  assert.equal((await linkRow(token)).status, 'EXPIRED');
});

test('Unknown, malformed, and missing tokens never resolve', async () => {
  assert.equal((await paymentLink(new Request('http://localhost/.netlify/functions/payment-link'), {})).status, 404);
  assert.equal((await paymentLink(linkRequest('not-a-token'), {})).status, 404);
  assert.equal((await paymentLink(linkRequest('ab'.repeat(32)), {})).status, 404);
  assert.equal((await paymentLink(new Request('http://localhost/.netlify/functions/payment-link?token=x', { method: 'POST' }), {})).status, 405);
});

test('A link whose payment intent disappeared is refused without crashing', async () => {
  await seedAccount();
  const payload = await startCheckout();
  const token = tokenFromUrl(payload.paymentLink.url);
  intents.clear();

  const result = await readLink(token);
  assert.equal(result.response.status, 409);
  assert.match(result.body.error, /no longer available/i);
});

test('A link never loads when the payment provider is not configured', async () => {
  await seedAccount();
  const payload = await startCheckout();
  const token = tokenFromUrl(payload.paymentLink.url);
  const secret = process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_SECRET_KEY;
  try {
    const result = await readLink(token);
    assert.equal(result.response.status, 503);
    assert(!JSON.stringify(result.body).includes(secret));
  } finally {
    process.env.STRIPE_SECRET_KEY = secret;
  }
  assert.equal((await readLink(token)).response.status, 200);
});
