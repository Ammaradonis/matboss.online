export type PayPalMarket = 'us' | 'uk';

export const PAYPAL_MARKETS = {
  us: { currency: 'USD', path: '/paypal' },
  uk: { currency: 'GBP', path: '/uk-paypal' },
} as const;

export const PAYPAL_MONTHLY_MINOR = 19700;
export const PAYPAL_SETUP_MINOR = 11900;
export const PAYPAL_TOTAL_MINOR = PAYPAL_MONTHLY_MINOR + PAYPAL_SETUP_MINOR;
// Declined renewals are retried RENEWAL_RETRY_DAYS apart; after
// RENEWAL_MAX_ATTEMPTS declines in a row the subscription is suspended.
export const RENEWAL_MAX_ATTEMPTS = 3;
export const RENEWAL_RETRY_DAYS = 3;

export class PayPalError extends Error {
  constructor(public status: number, public code: string) {
    // Never include PayPal response bodies, request headers, credentials or PII.
    super(`PayPal request failed (${status}, ${code})`);
  }
}

export function paypalConfig() {
  const mode = process.env.PAYPAL_MODE?.trim();
  const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
  const secret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (mode !== 'live' || !clientId || !secret) {
    throw new PayPalError(503, 'LIVE_CONFIGURATION_REQUIRED');
  }
  return { mode: 'live' as const, clientId, secret, baseUrl: 'https://api-m.paypal.com' };
}

let tokenCache: { identity: string; token: string; expires: number } | undefined;
async function accessToken() {
  const config = paypalConfig();
  const identity = `${config.mode}:${config.clientId}:${config.secret}`;
  if (tokenCache?.identity === identity && tokenCache.expires > Date.now()) return tokenCache.token;
  const response = await fetch(`${config.baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.secret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.access_token !== 'string') throw new PayPalError(response.status, 'AUTHENTICATION_FAILED');
  tokenCache = { identity, token: data.access_token, expires: Date.now() + Math.max(0, Number(data.expires_in) - 60) * 1000 };
  return data.access_token;
}

export async function paypalRequest<T = any>(path: string, options: { method?: string; body?: unknown; requestId?: string } = {}): Promise<T> {
  if (!/^\/v[123]\//.test(path)) throw new PayPalError(400, 'INVALID_PATH');
  const config = paypalConfig();
  const response = await fetch(`${config.baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options.requestId ? { 'PayPal-Request-Id': options.requestId } : {}),
    },
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    signal: AbortSignal.timeout(20000),
  });
  const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) tokenCache = undefined;
    // Card declines arrive as UNPROCESSABLE_ENTITY with the reason in details[0].issue.
    const issue = Array.isArray(data.details) ? data.details[0]?.issue : undefined;
    const name = typeof issue === 'string' ? issue : data.name;
    const code = typeof name === 'string' && /^[A-Z0-9_]+$/.test(name) ? name : 'API_ERROR';
    throw new PayPalError(response.status, code);
  }
  return data as T;
}

export function resolvePayPalMarket(value: unknown): PayPalMarket | null {
  return value === 'us' || value === 'uk' ? value : null;
}

export function minorAmount(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(amount) ? amount : null;
}

const money = (minor: number, currency: string) => ({ currency_code: currency, value: (minor / 100).toFixed(2) });

// First charge (setup fee + first month) is paid through PayPal's hosted card
// fields. The card is saved to the PayPal vault only if that charge succeeds.
export function initialOrderBody(checkoutId: string, market: PayPalMarket) {
  const currency = PAYPAL_MARKETS[market].currency;
  return {
    intent: 'CAPTURE',
    purchase_units: [{
      reference_id: 'initial',
      custom_id: checkoutId,
      description: 'MatBoss Enrollment Engine - setup + first month',
      soft_descriptor: 'MATBOSS',
      amount: { ...money(PAYPAL_TOTAL_MINOR, currency), breakdown: { item_total: money(PAYPAL_TOTAL_MINOR, currency) } },
      items: [
        { name: 'MatBoss setup (one-time)', quantity: '1', category: 'DIGITAL_GOODS', unit_amount: money(PAYPAL_SETUP_MINOR, currency) },
        { name: 'MatBoss Enrollment Engine - first month', quantity: '1', category: 'DIGITAL_GOODS', unit_amount: money(PAYPAL_MONTHLY_MINOR, currency) },
      ],
    }],
    payment_source: {
      card: {
        attributes: {
          vault: { store_in_vault: 'ON_SUCCESS' },
          verification: { method: 'SCA_WHEN_REQUIRED' },
        },
      },
    },
  };
}

// Monthly renewal: merchant-initiated charge against the vaulted card.
export function renewalOrderBody(checkoutId: string, market: PayPalMarket, cycle: number, attempt: number, vaultId: string, previousCaptureId: string | null) {
  const currency = PAYPAL_MARKETS[market].currency;
  return {
    intent: 'CAPTURE',
    purchase_units: [{
      reference_id: `cycle-${cycle}`,
      custom_id: checkoutId,
      invoice_id: `MB-${checkoutId}-${cycle}-${attempt}`,
      description: 'MatBoss Enrollment Engine - monthly subscription',
      soft_descriptor: 'MATBOSS',
      amount: money(PAYPAL_MONTHLY_MINOR, currency),
    }],
    payment_source: {
      card: {
        vault_id: vaultId,
        stored_credential: {
          payment_initiator: 'MERCHANT', payment_type: 'RECURRING', usage: 'SUBSEQUENT',
          ...(previousCaptureId ? { previous_transaction_reference: previousCaptureId } : {}),
        },
      },
    },
  };
}

// The capture inside a captured order, checked against the checkout and the
// amount the server expects. Returns null when the order has no capture yet.
export function orderCapture(order: any, checkoutId: string, market: PayPalMarket, expectedMinor: number) {
  const unit = order?.purchase_units?.[0];
  const capture = unit?.payments?.captures?.[0];
  if (!capture || typeof capture.id !== 'string') return null;
  if ((capture.custom_id ?? unit.custom_id) !== checkoutId) throw new PayPalError(409, 'ORDER_MISMATCH');
  if (capture.amount?.currency_code !== PAYPAL_MARKETS[market].currency || minorAmount(capture.amount?.value) !== expectedMinor) {
    throw new PayPalError(409, 'AMOUNT_MISMATCH');
  }
  return { id: capture.id as string, status: String(capture.status) };
}

// 3-D Secure outcome for SCA_WHEN_REQUIRED, following PayPal's recommended
// actions: continue on YES/POSSIBLE or when the card is not enrolled; stop
// when an enrolled card failed authentication or the outcome is unknown.
export function authenticationAllowed(order: any): boolean {
  const result = order?.payment_source?.card?.authentication_result;
  if (!result) return true;
  const shift = result.liability_shift;
  if (shift === 'YES' || shift === 'POSSIBLE') return true;
  if (shift === 'UNKNOWN') return false;
  return result.three_d_secure?.enrollment_status !== 'Y';
}

// 422 responses that mean "the card was refused" rather than a request bug.
const DECLINE_CODES = new Set(['INSTRUMENT_DECLINED', 'TRANSACTION_REFUSED', 'CARD_EXPIRED', 'CARD_CLOSED',
  'PAYER_ACTION_REQUIRED', 'PAYER_CANNOT_PAY', 'PROCESSOR_DECLINED', 'CARD_TYPE_NOT_SUPPORTED',
  'MAX_NUMBER_OF_PAYMENT_ATTEMPTS_EXCEEDED', 'TRANSACTION_BLOCKED_BY_PAYEE', 'COMPLIANCE_VIOLATION']);
export function isCardDecline(error: unknown): boolean {
  return error instanceof PayPalError && error.status === 422 && DECLINE_CODES.has(error.code);
}

// Calendar-month step that keeps the billing day (clamped to month end).
export function addMonths(from: Date, months: number): Date {
  const date = new Date(from);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return date;
}

export function paypalSiteOrigin(): string {
  const url = new URL(process.env.PAYPAL_SITE_URL || process.env.URL || 'https://matboss.online');
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new PayPalError(503, 'INVALID_SITE_URL');
  return url.origin;
}

export const paypalHeaders = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
export const paypalJson = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: paypalHeaders });

export function paypalFailure(error: unknown): Response {
  // Only safe classifications are logged; no raw exception/request/response dumps.
  console.error('PayPal checkout failed', error instanceof PayPalError ? error.code : 'SERVICE_ERROR');
  return paypalJson(503, { error: 'Card checkout is temporarily unavailable. Please try again.' });
}
