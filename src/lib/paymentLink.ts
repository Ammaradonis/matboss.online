// Client-side contract for /.netlify/functions/payment-link. A payment link is
// created the moment the buyer's payment form renders: the account is already
// created and verified, so whoever opens the link only completes payment.

export interface PaymentLinkInfo {
  url: string;
  expiresAt: string;
}

export interface StoredPaymentLink extends PaymentLinkInfo {
  checkoutId: string;
}

export interface PaymentLinkAmount {
  symbol: string;
  monthlyDisplay: string;
  setupDisplay: string;
  totalDisplay: string;
  firstMonthAmountMinor: number;
  setupAmountMinor: number;
}

export interface PaymentLinkProfile {
  school_name: string;
  owner_name: string;
  email: string;
  phone: string;
  num_students: string;
  current_software: string;
  monthly_trial_volume?: string;
  no_show_rate?: string;
  student_value?: string;
  student_lifetime_months?: string;
}

export interface PayPalPaymentLink {
  checkoutId: string;
  clientId: string;
  currency: 'USD' | 'GBP';
  mode: 'live';
}

export interface PaymentLinkState {
  status: 'open' | 'paid' | 'processing';
  provider: 'stripe' | 'paypal';
  plan: string;
  profile: PaymentLinkProfile;
  amount: PaymentLinkAmount;
  expiresAt: string;
  paidAt?: string;
  clientSecret?: string;
  returnPath?: string;
  paypal?: PayPalPaymentLink;
}

export class PaymentLinkError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'PaymentLinkError';
  }
}

export async function fetchPaymentLink(token: string): Promise<PaymentLinkState> {
  const response = await fetch(`/.netlify/functions/payment-link?token=${encodeURIComponent(token)}`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new PaymentLinkError(
      typeof payload?.error === 'string' ? payload.error : 'This payment link could not be loaded.',
      response.status,
    );
  }
  return payload as PaymentLinkState;
}

// The buyer's browser remembers the link it minted so a reload on the PayPal
// page keeps showing the same URL. Only the checkout it belongs to accepts it.
export function readStoredPaymentLink(storageKey: string, checkoutId?: string | null): StoredPaymentLink | null {
  if (typeof window === 'undefined' || !checkoutId) return null;
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(storageKey) || 'null') as Partial<StoredPaymentLink> | null;
    if (!parsed || parsed.checkoutId !== checkoutId || typeof parsed.url !== 'string') return null;
    return { checkoutId: parsed.checkoutId, url: parsed.url, expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : '' };
  } catch {
    return null;
  }
}

export function writeStoredPaymentLink(storageKey: string, checkoutId: string, link: PaymentLinkInfo | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!link) {
      window.sessionStorage.removeItem(storageKey);
      return;
    }
    window.sessionStorage.setItem(storageKey, JSON.stringify({ checkoutId, ...link }));
  } catch {
    // The link still works for this session even when storage is unavailable.
  }
}
