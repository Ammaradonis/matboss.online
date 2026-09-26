import { createHash, timingSafeEqual } from 'crypto';
import pool from '../db';
import { PAYPAL_MARKETS, PAYPAL_TOTAL_MINOR, minorAmount, paypalRequest, PayPalError, type PayPalMarket } from './paypal';

export interface PayPalCheckout {
  checkout_id: string;
  token_hash: string;
  user_id: string;
  market: PayPalMarket;
  plan_id: string;
  profile: Record<string, string>;
  subscription_id: string | null;
  status: string;
  created_at: Date | string;
  paid_at: Date | string | null;
  next_billing_time: Date | string | null;
}

let tablesPromise: Promise<void> | undefined;
export function ensurePayPalTables(): Promise<void> {
  if (!tablesPromise) tablesPromise = (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS paypal_checkouts (
      checkout_id UUID PRIMARY KEY,
      token_hash TEXT NOT NULL,
      user_id UUID NOT NULL REFERENCES users(user_id),
      market TEXT NOT NULL CHECK (market IN ('us', 'uk')),
      plan_id TEXT NOT NULL,
      profile JSONB NOT NULL,
      subscription_id TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'CREATING',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      paid_at TIMESTAMPTZ,
      next_billing_time TIMESTAMPTZ
    )`);
    await pool.query('CREATE INDEX IF NOT EXISTS paypal_checkouts_user_idx ON paypal_checkouts (user_id, market)');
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

export async function syncPayPalCheckout(checkout: PayPalCheckout): Promise<PayPalCheckout> {
  if (!checkout.subscription_id) return checkout;
  const subscription = await paypalRequest(`/v1/billing/subscriptions/${encodeURIComponent(checkout.subscription_id)}`);
  if (subscription.id !== checkout.subscription_id || subscription.plan_id !== checkout.plan_id
    || subscription.custom_id !== checkout.checkout_id || subscription.plan_overridden === true
    || (subscription.quantity && subscription.quantity !== '1')) throw new PayPalError(409, 'SUBSCRIPTION_MISMATCH');

  // Approval/activation alone is insufficient: require settled setup AND first
  // month payments. PayPal may report them as separate transactions.
  let paidAt = checkout.paid_at;
  if (!paidAt && subscription.status === 'ACTIVE') {
    const start = new Date(checkout.created_at).getTime() - 60000;
    const end = Math.min(Date.now() + 60000, start + 31 * 86400000);
    const params = new URLSearchParams({ start_time: new Date(start).toISOString(), end_time: new Date(end).toISOString() });
    const history = await paypalRequest(`/v1/billing/subscriptions/${encodeURIComponent(checkout.subscription_id)}/transactions?${params}`);
    const seen = new Set<string>();
    let received = 0;
    for (const transaction of history.transactions || []) {
      const amount = transaction.amount_with_breakdown?.gross_amount;
      if (!transaction.id || seen.has(transaction.id)) continue;
      seen.add(transaction.id);
      if (transaction.status === 'COMPLETED' && amount?.currency_code === PAYPAL_MARKETS[checkout.market].currency) {
        received += minorAmount(amount.value) || 0;
      }
    }
    if (received >= PAYPAL_TOTAL_MINOR) paidAt = new Date();
  }
  const result = await pool.query<PayPalCheckout>(`UPDATE paypal_checkouts
    SET status = $2, paid_at = COALESCE(paid_at, $3), next_billing_time = $4, updated_at = NOW()
    WHERE checkout_id = $1 RETURNING *`,
  [checkout.checkout_id, subscription.status, paidAt, subscription.billing_info?.next_billing_time || null]);
  return result.rows[0];
}

export function checkoutPublicState(checkout: PayPalCheckout) {
  const succeeded = checkout.status === 'ACTIVE' && Boolean(checkout.paid_at);
  return {
    subscriptionId: checkout.subscription_id,
    status: succeeded ? 'succeeded' : ['CANCELLED', 'EXPIRED', 'SUSPENDED'].includes(checkout.status) ? 'stopped'
      : checkout.status === 'APPROVAL_PENDING' || checkout.status === 'CREATING' ? 'approval_pending' : 'processing',
    ...(succeeded ? { profile: checkout.profile, paidAt: new Date(checkout.paid_at!).toISOString() } : {}),
  };
}
