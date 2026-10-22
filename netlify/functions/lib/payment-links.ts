import { createHash, randomBytes, randomUUID } from 'crypto';
import pool from '../db';

// A payment link is a bearer capability minted once the buyer's account is
// created and verified and the payment form is about to render. Whoever opens
// the link sees the saved academy details (already on file) and only completes
// the payment, so the same PaymentIntent / PayPal checkout is used and the
// buyer is never asked to retype the account. Tokens are stored hashed and are
// only ever handed back to the browser that created them.
export type PaymentLinkProvider = 'stripe' | 'paypal';
export type PaymentLinkPlan = 'us' | 'uk' | 'au' | 'ca' | 'eu';
export type PaymentLinkStatus = 'OPEN' | 'PAID' | 'EXPIRED' | 'REVOKED';

export interface PaymentLinkAmount {
  symbol: string;
  monthlyDisplay: string;
  setupDisplay: string;
  totalDisplay: string;
  firstMonthAmountMinor: number;
  setupAmountMinor: number;
}

// The price snapshot is stored with the link so a later price change cannot
// make the page disagree with the amount that is actually charged.
export const PAYMENT_LINK_PLANS: Record<PaymentLinkPlan, PaymentLinkAmount> = {
  us: { symbol: '$', monthlyDisplay: '$197', setupDisplay: '$119', totalDisplay: '$316', firstMonthAmountMinor: 19700, setupAmountMinor: 11900 },
  uk: { symbol: '£', monthlyDisplay: '£197', setupDisplay: '£119', totalDisplay: '£316', firstMonthAmountMinor: 19700, setupAmountMinor: 11900 },
  au: { symbol: 'A$', monthlyDisplay: 'A$278', setupDisplay: 'A$268', totalDisplay: 'A$546', firstMonthAmountMinor: 27800, setupAmountMinor: 26800 },
  ca: { symbol: 'C$', monthlyDisplay: 'C$275', setupDisplay: 'C$166', totalDisplay: 'C$441', firstMonthAmountMinor: 27500, setupAmountMinor: 16600 },
  eu: { symbol: '€', monthlyDisplay: '€197', setupDisplay: '€119', totalDisplay: '€316', firstMonthAmountMinor: 19700, setupAmountMinor: 11900 },
};

export const PAYMENT_LINK_TTL_DAYS = 7;
export const PAYMENT_LINK_PATH_PREFIX = '/pay';

export interface PaymentLinkRow {
  link_id: string;
  token_hash: string;
  provider: PaymentLinkProvider;
  plan: PaymentLinkPlan;
  user_id: string;
  profile: Record<string, string>;
  amount: PaymentLinkAmount;
  stripe_payment_intent_id: string | null;
  paypal_checkout_id: string | null;
  status: PaymentLinkStatus;
  expires_at: Date | string;
  paid_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export function newPaymentLinkToken(): string {
  return randomBytes(32).toString('hex');
}

export function validPaymentLinkToken(token: unknown): token is string {
  return typeof token === 'string' && /^[0-9a-f]{64}$/i.test(token);
}

export function hashPaymentLinkToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

let tablesPromise: Promise<void> | undefined;
export function ensurePaymentLinkTables(): Promise<void> {
  if (!tablesPromise) tablesPromise = (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS payment_links (
      link_id UUID PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      provider TEXT NOT NULL CHECK (provider IN ('stripe', 'paypal')),
      plan TEXT NOT NULL,
      user_id UUID NOT NULL REFERENCES users(user_id),
      profile JSONB NOT NULL,
      amount JSONB NOT NULL,
      stripe_payment_intent_id TEXT,
      paypal_checkout_id UUID,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PAID', 'EXPIRED', 'REVOKED')),
      expires_at TIMESTAMPTZ NOT NULL,
      paid_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await pool.query('CREATE INDEX IF NOT EXISTS payment_links_owner_idx ON payment_links (user_id, provider, plan)');
    await pool.query('CREATE INDEX IF NOT EXISTS payment_links_checkout_idx ON payment_links (paypal_checkout_id)');
  })().catch(error => { tablesPromise = undefined; throw error; });
  return tablesPromise;
}

// The origin that buyers are actually using, so links keep working on deploy
// previews as well as production.
export function paymentLinkOrigin(req: Request): string {
  try {
    const url = new URL(req.url);
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host;
    if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return 'https://matboss.online';
    const forwardedProto = (req.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')).toLowerCase();
    return `${forwardedProto === 'http' ? 'http' : 'https'}://${host}`;
  } catch {
    return 'https://matboss.online';
  }
}

export function paymentLinkUrl(req: Request, token: string): string {
  return `${paymentLinkOrigin(req)}${PAYMENT_LINK_PATH_PREFIX}/${token}`;
}

export interface PaymentLinkDetails {
  provider: PaymentLinkProvider;
  plan: PaymentLinkPlan;
  userId: string;
  profile: Record<string, string>;
  stripePaymentIntentId?: string | null;
  paypalCheckoutId?: string | null;
}

// Only one live link per account and plan: sharing a newer link (or opening the
// payment form again) retires the previous one so exactly one payable intent
// exists at a time.
export async function createPaymentLink(req: Request, details: PaymentLinkDetails): Promise<{ url: string; expiresAt: string }> {
  await ensurePaymentLinkTables();
  await pool.query(`UPDATE payment_links SET status = 'REVOKED', updated_at = NOW()
    WHERE user_id = $1 AND provider = $2 AND plan = $3 AND status = 'OPEN'`,
  [details.userId, details.provider, details.plan]);

  const token = newPaymentLinkToken();
  const expiresAt = new Date(Date.now() + PAYMENT_LINK_TTL_DAYS * 24 * 60 * 60 * 1000);
  await pool.query(`INSERT INTO payment_links
      (link_id, token_hash, provider, plan, user_id, profile, amount, stripe_payment_intent_id, paypal_checkout_id, expires_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
  [randomUUID(), hashPaymentLinkToken(token), details.provider, details.plan, details.userId,
    JSON.stringify(details.profile), JSON.stringify(PAYMENT_LINK_PLANS[details.plan]),
    details.stripePaymentIntentId || null, details.paypalCheckoutId || null, expiresAt]);

  return { url: paymentLinkUrl(req, token), expiresAt: expiresAt.toISOString() };
}

export async function getPaymentLink(token: string): Promise<PaymentLinkRow | undefined> {
  await ensurePaymentLinkTables();
  const { rows } = await pool.query<PaymentLinkRow>('SELECT * FROM payment_links WHERE token_hash = $1', [hashPaymentLinkToken(token)]);
  return rows[0];
}

export function paymentLinkExpired(link: Pick<PaymentLinkRow, 'status' | 'expires_at'>): boolean {
  return link.status === 'OPEN' && new Date(link.expires_at).getTime() <= Date.now();
}

export async function markPaymentLinkPaid(linkId: string): Promise<PaymentLinkRow | undefined> {
  const { rows } = await pool.query<PaymentLinkRow>(`UPDATE payment_links
    SET status = 'PAID', paid_at = COALESCE(paid_at, NOW()), updated_at = NOW()
    WHERE link_id = $1 AND status <> 'REVOKED' RETURNING *`, [linkId]);
  return rows[0];
}

export async function revokePaymentLink(linkId: string): Promise<void> {
  await pool.query(`UPDATE payment_links SET status = 'REVOKED', updated_at = NOW()
    WHERE link_id = $1 AND status = 'OPEN'`, [linkId]);
}

export async function expirePaymentLink(linkId: string): Promise<void> {
  await pool.query(`UPDATE payment_links SET status = 'EXPIRED', updated_at = NOW()
    WHERE link_id = $1 AND status = 'OPEN'`, [linkId]);
}
