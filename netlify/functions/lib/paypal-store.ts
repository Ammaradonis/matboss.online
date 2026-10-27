import { createHash, timingSafeEqual } from 'crypto';
import pool from '../db';
import {
  addMonths, orderCapture, paypalRequest, PayPalError, PAYPAL_MONTHLY_MINOR, PAYPAL_MARKETS, PAYPAL_TOTAL_MINOR,
  RENEWAL_MAX_ATTEMPTS, RENEWAL_RETRY_DAYS, renewalOrderBody, type PayPalMarket,
} from './paypal';
import { notifyAdmin, paymentAlert, paymentIssueAlert } from './admin-alerts';

// Card subscriptions are billed by MatBoss, not by a PayPal billing plan:
// the first charge saves the card in PayPal's vault and the renewal job
// charges that saved card each month.
//
// status: OPEN (awaiting card) -> CAPTURING -> ACTIVE | PENDING | DECLINED
//         ACTIVE -> PAST_DUE (renewal declined, retrying) -> SUSPENDED
//         CANCELLED is set by an administrator and stops renewals.
export interface PayPalCheckout {
  checkout_id: string;
  token_hash: string;
  user_id: string;
  market: PayPalMarket;
  profile: Record<string, string>;
  status: string;
  created_at: Date | string;
  updated_at: Date | string;
  paid_at: Date | string | null;
  next_billing_time: Date | string | null;
  order_id: string | null;
  capture_id: string | null;
  vault_id: string | null;
  card_brand: string | null;
  card_last4: string | null;
  cycles_paid: number;
  renewal_attempts: number;
  retry_at: Date | string | null;
}

export const PAID_STATUSES = ['ACTIVE', 'PAST_DUE'];
const STOPPED_STATUSES = ['CANCELLED', 'SUSPENDED', 'EXPIRED'];

let tablesPromise: Promise<void> | undefined;
export function ensurePayPalTables(): Promise<void> {
  if (!tablesPromise) tablesPromise = (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS paypal_checkouts (
      checkout_id UUID PRIMARY KEY,
      token_hash TEXT NOT NULL,
      user_id UUID NOT NULL REFERENCES users(user_id),
      market TEXT NOT NULL CHECK (market IN ('us', 'uk')),
      plan_id TEXT,
      profile JSONB NOT NULL,
      subscription_id TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'OPEN',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      paid_at TIMESTAMPTZ,
      next_billing_time TIMESTAMPTZ
    )`);
    // Columns for card billing; the table predates it (PayPal-plan checkout).
    await pool.query(`ALTER TABLE paypal_checkouts
      ALTER COLUMN plan_id DROP NOT NULL,
      ADD COLUMN IF NOT EXISTS order_id TEXT,
      ADD COLUMN IF NOT EXISTS capture_id TEXT,
      ADD COLUMN IF NOT EXISTS vault_id TEXT,
      ADD COLUMN IF NOT EXISTS paypal_customer_id TEXT,
      ADD COLUMN IF NOT EXISTS card_brand TEXT,
      ADD COLUMN IF NOT EXISTS card_last4 TEXT,
      ADD COLUMN IF NOT EXISTS cycles_paid INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS renewal_attempts INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS retry_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS renewal_lock TIMESTAMPTZ`);
    await pool.query('CREATE INDEX IF NOT EXISTS paypal_checkouts_user_idx ON paypal_checkouts (user_id, market)');
    await pool.query(`CREATE TABLE IF NOT EXISTS paypal_charges (
      order_id TEXT PRIMARY KEY,
      checkout_id UUID NOT NULL REFERENCES paypal_checkouts(checkout_id),
      cycle INTEGER NOT NULL,
      capture_id TEXT UNIQUE,
      amount_minor INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  })().catch(error => { tablesPromise = undefined; throw error; });
  return tablesPromise;
}

export function validCheckoutCredentials(id: unknown, token: unknown): id is string {
  return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
    && typeof token === 'string' && /^[0-9a-f]{64}$/.test(token);
}
export const hashCheckoutToken = (token: string) => createHash('sha256').update(token).digest('hex');
export function tokenMatches(checkout: PayPalCheckout, token: string): boolean {
  const stored = Buffer.from(checkout.token_hash, 'hex');
  const supplied = Buffer.from(hashCheckoutToken(token), 'hex');
  return stored.length === supplied.length && timingSafeEqual(stored, supplied);
}
export async function getPayPalCheckout(id: string): Promise<PayPalCheckout | undefined> {
  return (await pool.query<PayPalCheckout>('SELECT * FROM paypal_checkouts WHERE checkout_id = $1', [id])).rows[0];
}
export const validOrderId = (id: unknown): id is string => typeof id === 'string' && /^[A-Z0-9]{10,40}$/.test(id);

async function saveCharge(checkout: PayPalCheckout, orderId: string, cycle: number, capture: { id: string; status: string } | null, amount: number, status: string) {
  await pool.query(`INSERT INTO paypal_charges (order_id, checkout_id, cycle, capture_id, amount_minor, currency, status)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (order_id) DO UPDATE SET capture_id = EXCLUDED.capture_id, status = EXCLUDED.status, updated_at = NOW()`,
  [orderId, checkout.checkout_id, cycle, capture?.id || null, amount, PAYPAL_MARKETS[checkout.market].currency, status]);
}

function renewalAlert(checkout: PayPalCheckout, cycle: number) {
  return paymentAlert({
    key: `paypal:${checkout.checkout_id}:cycle-${cycle}`,
    owner_name: checkout.profile?.owner_name,
    school_name: checkout.profile?.school_name,
    amountMinor: PAYPAL_MONTHLY_MINOR,
    currency: PAYPAL_MARKETS[checkout.market].currency,
    method: checkout.card_last4 ? `${checkout.card_brand || 'card'} •••• ${checkout.card_last4} (PayPal)` : 'card (PayPal)',
    renewal: true,
  });
}

// Problems and changes PayPal reports for a capture: each status alerts once per capture.
const CAPTURE_ISSUES: Record<string, { title: string; severity: 'critical' | 'high' | 'normal' | 'low'; detail: string }> = {
  DECLINED: { title: 'Card payment declined', severity: 'high', detail: 'PayPal declined the card payment.' },
  FAILED: { title: 'Card payment failed', severity: 'high', detail: 'PayPal reported the card payment as failed.' },
  PENDING: { title: 'Card payment pending', severity: 'low', detail: 'PayPal is still settling it; another alert follows when it completes.' },
  REFUNDED: { title: 'Refund completed', severity: 'normal', detail: 'The payment was refunded in full.' },
  PARTIALLY_REFUNDED: { title: 'Partial refund completed', severity: 'normal', detail: 'Part of the payment was refunded.' },
  REVERSED: { title: 'Payment reversed (chargeback)', severity: 'critical', detail: 'The card holder disputed the payment and it was reversed. Respond in PayPal.' },
};

function captureIssueAlert(checkout: PayPalCheckout, captureId: string, status: string, amountMinor: number, cycle: number) {
  const issue = CAPTURE_ISSUES[status];
  if (!issue) return null;
  return paymentIssueAlert({
    key: `paypal:capture:${captureId}:${status}`, provider: 'paypal', reference: captureId, status,
    title: cycle > 1 ? issue.title.replace('Card payment', 'Renewal') : issue.title, severity: issue.severity,
    detail: cycle > 1 ? `${issue.detail} (monthly renewal ${cycle})` : issue.detail,
    owner_name: checkout.profile?.owner_name, school_name: checkout.profile?.school_name,
    amountMinor, currency: PAYPAL_MARKETS[checkout.market].currency,
  });
}

async function alertCaptureIssue(checkout: PayPalCheckout, captureId: string, status: string, amountMinor: number, cycle: number) {
  const alert = captureIssueAlert(checkout, captureId, status, amountMinor, cycle);
  if (alert) await notifyAdmin(alert);
}

async function markPaid(checkoutId: string, captureId: string): Promise<PayPalCheckout> {
  const paidAt = new Date();
  const paid = (await pool.query<PayPalCheckout>(`UPDATE paypal_checkouts
    SET status = 'ACTIVE', paid_at = COALESCE(paid_at, $2), capture_id = $3, cycles_paid = GREATEST(cycles_paid, 1),
      next_billing_time = COALESCE(next_billing_time, $4), updated_at = NOW()
    WHERE checkout_id = $1 RETURNING *`, [checkoutId, paidAt, captureId, addMonths(paidAt, 1)])).rows[0];
  await notifyAdmin(paymentAlert({
    key: `paypal:${checkoutId}`,
    owner_name: paid.profile?.owner_name,
    school_name: paid.profile?.school_name,
    amountMinor: PAYPAL_TOTAL_MINOR,
    currency: PAYPAL_MARKETS[paid.market].currency,
    method: paid.card_last4 ? `${paid.card_brand || 'card'} •••• ${paid.card_last4} (PayPal)` : 'card (PayPal)',
  }));
  return paid;
}

// Record the result of the initial card charge. The amount, currency and
// checkout association are verified against the server's own values.
export async function recordInitialOrder(checkout: PayPalCheckout, order: any): Promise<PayPalCheckout> {
  const capture = orderCapture(order, checkout.checkout_id, checkout.market, PAYPAL_TOTAL_MINOR);
  if (!capture) throw new PayPalError(409, 'CAPTURE_MISSING');
  await saveCharge(checkout, order.id, 1, capture, PAYPAL_TOTAL_MINOR, capture.status);
  const card = order.payment_source?.card || {};
  const vault = card.attributes?.vault;
  const vaultId = typeof vault?.id === 'string' && ['VAULTED', 'APPROVED', 'CREATED'].includes(vault.status) ? vault.id : null;
  if (!vaultId) console.error('PayPal card was not saved for renewals', checkout.checkout_id);
  await pool.query(`UPDATE paypal_checkouts SET vault_id = COALESCE($2, vault_id), paypal_customer_id = COALESCE($3, paypal_customer_id),
      card_brand = $4, card_last4 = $5, capture_id = $6, updated_at = NOW() WHERE checkout_id = $1`,
  [checkout.checkout_id, vaultId, typeof vault?.customer?.id === 'string' ? vault.customer.id : null,
    typeof card.brand === 'string' ? card.brand : null, typeof card.last_digits === 'string' ? card.last_digits.slice(-4) : null, capture.id]);
  if (order.status === 'COMPLETED' && capture.status === 'COMPLETED') return markPaid(checkout.checkout_id, capture.id);
  const status = capture.status === 'PENDING' ? 'PENDING' : 'DECLINED';
  await alertCaptureIssue(checkout, capture.id, status, PAYPAL_TOTAL_MINOR, 1);
  return (await pool.query<PayPalCheckout>(`UPDATE paypal_checkouts SET status = $2, updated_at = NOW() WHERE checkout_id = $1 RETURNING *`,
    [checkout.checkout_id, status])).rows[0];
}

// Bring a checkout up to date with PayPal when a payment is still settling
// or an earlier capture request lost its response.
export async function syncPayPalCheckout(checkout: PayPalCheckout): Promise<PayPalCheckout> {
  if (checkout.status === 'PENDING' && checkout.capture_id) {
    const capture = await paypalRequest(`/v2/payments/captures/${encodeURIComponent(checkout.capture_id)}`);
    return applyInitialCaptureStatus(checkout, String(capture.status));
  }
  if (checkout.status === 'CAPTURING' && checkout.order_id) {
    const order = await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(checkout.order_id)}`);
    if (order.purchase_units?.[0]?.payments?.captures?.length) return recordInitialOrder(checkout, order);
    if (Date.now() - new Date(checkout.updated_at).getTime() > 120000) {
      return (await pool.query<PayPalCheckout>(`UPDATE paypal_checkouts SET status = 'OPEN', updated_at = NOW()
        WHERE checkout_id = $1 AND status = 'CAPTURING' RETURNING *`, [checkout.checkout_id])).rows[0] || checkout;
    }
  }
  return checkout;
}

async function applyInitialCaptureStatus(checkout: PayPalCheckout, status: string): Promise<PayPalCheckout> {
  if (checkout.capture_id) {
    await pool.query('UPDATE paypal_charges SET status = $2, updated_at = NOW() WHERE capture_id = $1', [checkout.capture_id, status]);
    // Refunds and chargebacks can come long after the checkout settled.
    if (['REFUNDED', 'PARTIALLY_REFUNDED', 'REVERSED'].includes(status)) {
      await alertCaptureIssue(checkout, checkout.capture_id, status, PAYPAL_TOTAL_MINOR, 1);
    }
  }
  if (checkout.status !== 'PENDING') return checkout;
  if (status === 'COMPLETED') return markPaid(checkout.checkout_id, checkout.capture_id!);
  if (['DECLINED', 'FAILED'].includes(status)) {
    await alertCaptureIssue(checkout, checkout.capture_id!, status, PAYPAL_TOTAL_MINOR, 1);
    return (await pool.query<PayPalCheckout>(`UPDATE paypal_checkouts SET status = 'DECLINED', updated_at = NOW()
      WHERE checkout_id = $1 RETURNING *`, [checkout.checkout_id])).rows[0];
  }
  return checkout;
}

// Apply a capture status reported by PayPal (webhook), after re-reading it.
export async function applyCaptureUpdate(captureId: string, status: string): Promise<void> {
  const charge = (await pool.query('SELECT * FROM paypal_charges WHERE capture_id = $1', [captureId])).rows[0];
  if (!charge) return;
  const checkout = (await getPayPalCheckout(charge.checkout_id))!;
  if (charge.cycle === 1) { await applyInitialCaptureStatus({ ...checkout, capture_id: captureId }, status); return; }
  await pool.query('UPDATE paypal_charges SET status = $2, updated_at = NOW() WHERE capture_id = $1', [captureId, status]);
  if (status === 'COMPLETED') await notifyAdmin(renewalAlert(checkout, charge.cycle));
  else await alertCaptureIssue(checkout, captureId, status, charge.amount_minor, charge.cycle);
  if (['DECLINED', 'FAILED'].includes(status) && checkout.cycles_paid === charge.cycle && checkout.paid_at) {
    // A renewal that looked settled was refused afterwards: bill that cycle again.
    await renewalFailed(checkout, charge.cycle, checkout.renewal_attempts + 1, 'CAPTURE_DECLINED', {
      cycles_paid: charge.cycle - 1, next_billing_time: addMonths(new Date(checkout.paid_at), charge.cycle - 1),
    });
  }
}

async function renewalFailed(checkout: PayPalCheckout, cycle: number, attempt: number, code: string,
  rollback?: { cycles_paid: number; next_billing_time: Date }) {
  const suspended = attempt >= RENEWAL_MAX_ATTEMPTS || code === 'NO_SAVED_CARD';
  console.error('PayPal renewal declined', checkout.checkout_id, `cycle ${cycle}`, code);
  await pool.query(`UPDATE paypal_checkouts SET status = $2, renewal_attempts = $3,
      retry_at = NOW() + make_interval(days => $4::int), renewal_lock = NULL,
      cycles_paid = COALESCE($5, cycles_paid), next_billing_time = COALESCE($6, next_billing_time), updated_at = NOW()
    WHERE checkout_id = $1`,
  [checkout.checkout_id, suspended ? 'SUSPENDED' : 'PAST_DUE', attempt, RENEWAL_RETRY_DAYS,
    rollback?.cycles_paid ?? null, rollback?.next_billing_time ?? null]);
  await notifyAdmin(paymentIssueAlert({
    key: `paypal:${checkout.checkout_id}:cycle-${cycle}:attempt-${attempt}`, provider: 'paypal', reference: checkout.checkout_id,
    status: suspended ? 'SUSPENDED' : 'PAST_DUE', severity: 'high',
    title: suspended ? 'Card subscription suspended' : 'Renewal declined',
    detail: suspended
      ? (code === 'NO_SAVED_CARD' ? 'No saved card to charge, so renewals stopped.' : `Renewal ${cycle} was declined ${attempt} times, so renewals stopped.`)
      : `Renewal ${cycle} was declined (${code}); it is retried in ${RENEWAL_RETRY_DAYS} days.`,
    owner_name: checkout.profile?.owner_name, school_name: checkout.profile?.school_name,
    amountMinor: PAYPAL_MONTHLY_MINOR, currency: PAYPAL_MARKETS[checkout.market].currency,
  }));
}

/** A PayPal dispute (chargeback claim) opened or settled on one of the site's captures. */
export async function alertPayPalDispute(event: { id: string; event_type: string; resource: any }): Promise<void> {
  const dispute = event.resource ?? {};
  const id = typeof dispute.dispute_id === 'string' ? dispute.dispute_id : event.id;
  const opened = event.event_type === 'CUSTOMER.DISPUTE.CREATED';
  const amount = dispute.dispute_amount;
  const minor = amount?.value ? Math.round(Number(amount.value) * 100) : null;
  const reason = typeof dispute.reason === 'string' ? dispute.reason.replace(/_/g, ' ').toLowerCase() : 'not given';
  await notifyAdmin(paymentIssueAlert({
    key: `paypal:dispute:${id}:${event.event_type}`, provider: 'paypal', reference: id,
    status: String(dispute.status ?? event.event_type), severity: opened ? 'critical' : 'normal',
    title: opened ? 'PayPal dispute opened' : event.event_type === 'CUSTOMER.DISPUTE.RESOLVED' ? 'PayPal dispute resolved' : 'PayPal dispute updated',
    detail: `Reason: ${reason}.${opened ? ' Respond in the PayPal Resolution Center.' : ''}`,
    amountMinor: Number.isFinite(minor) ? minor : null, currency: typeof amount?.currency_code === 'string' ? amount.currency_code : null,
  }));
}

export function isTransient(error: unknown): boolean {
  return !(error instanceof PayPalError) || error.status >= 500 || error.status === 429 || error.status === 401;
}

// Charge one due monthly renewal against the vaulted card. The caller holds
// the row's renewal_lock. Request IDs are stable per cycle and attempt, so a
// lost response is retried against the same PayPal order instead of charging twice.
export async function chargeRenewal(checkout: PayPalCheckout): Promise<'paid' | 'declined' | 'retry'> {
  const cycle = checkout.cycles_paid + 1;
  const attempt = checkout.renewal_attempts + 1;
  if (!checkout.vault_id) { await renewalFailed(checkout, cycle, attempt, 'NO_SAVED_CARD'); return 'declined'; }
  const requestId = `${checkout.checkout_id}-c${cycle}-a${attempt}`;
  try {
    let order = await paypalRequest('/v2/checkout/orders', {
      method: 'POST', requestId,
      body: renewalOrderBody(checkout.checkout_id, checkout.market, cycle, attempt, checkout.vault_id, checkout.capture_id),
    });
    if (order.status === 'APPROVED') {
      order = await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(order.id)}/capture`, { method: 'POST', requestId: `${requestId}-capture` });
    }
    const capture = orderCapture(order, checkout.checkout_id, checkout.market, PAYPAL_MONTHLY_MINOR);
    await saveCharge(checkout, order.id, cycle, capture, PAYPAL_MONTHLY_MINOR, capture?.status || String(order.status));
    if (!capture || !['COMPLETED', 'PENDING'].includes(capture.status)) {
      await renewalFailed(checkout, cycle, attempt, capture ? `CAPTURE_${capture.status}` : `ORDER_${order.status}`);
      return 'declined';
    }
    await pool.query(`UPDATE paypal_checkouts SET status = 'ACTIVE', cycles_paid = $2, capture_id = $3,
        next_billing_time = $4, renewal_attempts = 0, retry_at = NULL, renewal_lock = NULL, updated_at = NOW()
      WHERE checkout_id = $1`,
    [checkout.checkout_id, cycle, capture.id, addMonths(new Date(checkout.paid_at!), cycle)]);
    // A pending capture alerts when PayPal reports it completed (applyCaptureUpdate).
    if (capture.status === 'COMPLETED') await notifyAdmin(renewalAlert(checkout, cycle));
    return 'paid';
  } catch (error) {
    if (isTransient(error)) {
      await pool.query('UPDATE paypal_checkouts SET renewal_lock = NULL WHERE checkout_id = $1', [checkout.checkout_id]);
      console.error('PayPal renewal will retry', checkout.checkout_id, error instanceof PayPalError ? error.code : 'SERVICE_ERROR');
      return 'retry';
    }
    await renewalFailed(checkout, cycle, attempt, error instanceof PayPalError ? error.code : 'SERVICE_ERROR');
    return 'declined';
  }
}

export function checkoutPublicState(checkout: PayPalCheckout) {
  const succeeded = PAID_STATUSES.includes(checkout.status) && Boolean(checkout.paid_at);
  return {
    subscriptionId: checkout.checkout_id,
    status: succeeded ? 'succeeded' : STOPPED_STATUSES.includes(checkout.status) ? 'stopped'
      : ['PENDING', 'CAPTURING'].includes(checkout.status) ? 'processing' : 'payment_required',
    ...(checkout.card_last4 ? { card: { brand: checkout.card_brand, last4: checkout.card_last4 } } : {}),
    ...(succeeded ? { profile: checkout.profile, paidAt: new Date(checkout.paid_at!).toISOString() } : {}),
  };
}
