export type PayPalMarket = 'us' | 'uk';

export const PAYPAL_MARKETS = {
  us: { currency: 'USD', path: '/paypal', planEnv: 'PAYPAL_US_PLAN_ID', locale: 'en-US' },
  uk: { currency: 'GBP', path: '/uk-paypal', planEnv: 'PAYPAL_UK_PLAN_ID', locale: 'en-GB' },
} as const;

export const PAYPAL_MONTHLY_MINOR = 19700;
export const PAYPAL_SETUP_MINOR = 11900;
export const PAYPAL_TOTAL_MINOR = PAYPAL_MONTHLY_MINOR + PAYPAL_SETUP_MINOR;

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
  if (!clientId || !secret || (mode !== 'sandbox' && mode !== 'live')) {
    throw new PayPalError(503, 'NOT_CONFIGURED');
  }
  return { mode, clientId, secret, baseUrl: mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com' };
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
  if (!path.startsWith('/v1/')) throw new PayPalError(400, 'INVALID_PATH');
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
    const code = typeof data.name === 'string' && /^[A-Z_]+$/.test(data.name) ? data.name : 'API_ERROR';
    throw new PayPalError(response.status, code);
  }
  return data as T;
}

export function resolvePayPalMarket(value: unknown): PayPalMarket | null {
  return value === 'us' || value === 'uk' ? value : null;
}

export function paypalPlanId(market: PayPalMarket): string {
  const id = process.env[PAYPAL_MARKETS[market].planEnv]?.trim();
  if (!id || !/^P-[A-Z0-9]+$/.test(id)) throw new PayPalError(503, 'PLAN_NOT_CONFIGURED');
  return id;
}

export function minorAmount(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(amount) ? amount : null;
}

export function paypalPlanBody(productId: string, market: PayPalMarket) {
  const currency = PAYPAL_MARKETS[market].currency;
  return {
    product_id: productId,
    name: `MatBoss ${market.toUpperCase()} - ${currency}197 monthly + ${currency}119 setup`,
    description: 'Enrollment Engine: 119 setup plus 197 first month; then 197 monthly until canceled.',
    status: 'ACTIVE',
    billing_cycles: [{
      frequency: { interval_unit: 'MONTH', interval_count: 1 },
      tenure_type: 'REGULAR', sequence: 1, total_cycles: 0,
      pricing_scheme: { fixed_price: { value: '197.00', currency_code: currency } },
    }],
    payment_preferences: {
      auto_bill_outstanding: true,
      setup_fee: { value: '119.00', currency_code: currency },
      setup_fee_failure_action: 'CANCEL',
      payment_failure_threshold: 3,
    },
    quantity_supported: false,
  };
}

export function validatePayPalPlan(plan: any, market: PayPalMarket): void {
  const currency = PAYPAL_MARKETS[market].currency;
  const cycles = plan.billing_cycles;
  const cycle = cycles?.[0];
  const fee = plan.payment_preferences?.setup_fee;
  if (plan.status !== 'ACTIVE' || cycles?.length !== 1 || cycle.tenure_type !== 'REGULAR'
    || cycle.frequency?.interval_unit !== 'MONTH' || cycle.frequency?.interval_count !== 1 || cycle.total_cycles !== 0
    || cycle.pricing_scheme?.fixed_price?.currency_code !== currency || minorAmount(cycle.pricing_scheme?.fixed_price?.value) !== PAYPAL_MONTHLY_MINOR
    || fee?.currency_code !== currency || minorAmount(fee?.value) !== PAYPAL_SETUP_MINOR
    || plan.payment_preferences?.setup_fee_failure_action !== 'CANCEL' || plan.quantity_supported === true
    || (plan.taxes && Number(plan.taxes.percentage) !== 0)) {
    throw new PayPalError(503, 'PLAN_PRICING_MISMATCH');
  }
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
  return paypalJson(503, { error: 'PayPal checkout is temporarily unavailable. Please try again.' });
}
