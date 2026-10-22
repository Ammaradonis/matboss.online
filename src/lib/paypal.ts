export type PayPalMarket = 'us' | 'uk';
export interface PayPalProfile {
  school_name: string;
  owner_name: string;
  email: string;
  phone: string;
  num_students: string;
  current_software: string;
  monthly_trial_volume: string;
  no_show_rate: string;
  student_value: string;
  student_lifetime_months: string;
}
export interface PayPalAttempt { checkoutId: string; checkoutToken: string; }
// The card fields accept either the account owner's checkout token or the
// token from the shareable payment link that was minted for the same checkout.
export type PayPalCardAccess = { checkoutToken: string } | { linkToken: string };
export interface PayPalCheckoutState {
  subscriptionId: string | null;
  status: 'succeeded' | 'processing' | 'payment_required' | 'stopped';
  clientId: string;
  currency: 'USD' | 'GBP';
  mode: 'live';
  card?: { brand: string | null; last4: string };
  profile?: PayPalProfile;
  paidAt?: string;
  paymentLink?: { url: string; expiresAt: string };
}
export const PAYPAL_PRICING = {
  us: {
    currency: 'USD', symbol: '$', storageKey: 'matboss-paypal-us', path: '/paypal',
    badge: 'Deploy', heading: "Your Alameda Academy's Enrollment Engine", accent: ' Is One Form Away.',
    subtitle: 'Founding Rate - Alameda Exclusive', schoolPlaceholder: 'e.g. Alameda BJJ Academy',
    softwarePlaceholder: 'e.g. Zen Planner, MindBody', studentValue: '3321', phonePlaceholder: '(510) 000-0000',
    intro: 'Fill in your details below. Once confirmed, we begin system mapping within 24 hours. No contracts. No lock-in. Cancel any time.',
  },
  uk: {
    currency: 'GBP', symbol: '£', storageKey: 'matboss-paypal-uk', path: '/uk-paypal',
    badge: 'UK Pricing', heading: "Your UK Academy's Enrollment Engine", accent: ' Is Ready To Deploy.',
    subtitle: 'UK Rate - GBP Billing', schoolPlaceholder: 'e.g. London BJJ Academy',
    softwarePlaceholder: 'e.g. ClubRight, TeamUp, Mindbody', studentValue: '2400', phonePlaceholder: '+44 7700 900000',
    intro: 'Complete the secure checkout below. The first month is £197 and setup is a one-time £119 fee. No long-term contract.',
  },
} as const;

export async function paypalApi<T = PayPalCheckoutState>(endpoint: string, body: unknown): Promise<T> {
  const response = await fetch(`/.netlify/functions/${endpoint}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Card checkout is unavailable. Please try again.');
  return data;
}

export function newPayPalAttempt(): PayPalAttempt {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return { checkoutId: crypto.randomUUID(), checkoutToken: Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('') };
}

// PayPal's hosted card fields (Advanced Card Payments). Card numbers are
// typed into PayPal-hosted iframes and never reach MatBoss servers.
interface CardField { render(container: HTMLElement): Promise<void>; close?(): Promise<void>; }
export interface CardFieldsState {
  isFormValid: boolean;
  fields: Record<'cardNameField' | 'cardNumberField' | 'cardExpiryField' | 'cardCvvField', { isValid: boolean; isEmpty: boolean }>;
}
export interface CardFieldsInstance {
  isEligible(): boolean;
  NameField(options?: { placeholder?: string }): CardField;
  NumberField(options?: { placeholder?: string }): CardField;
  ExpiryField(options?: { placeholder?: string }): CardField;
  CVVField(options?: { placeholder?: string }): CardField;
  getState(): Promise<CardFieldsState>;
  submit(): Promise<void>;
}
export interface PayPalSdk {
  CardFields(options: {
    createOrder: () => Promise<string>;
    onApprove: (data: { orderID: string; liabilityShift?: string }) => Promise<void>;
    onError: (error: unknown) => void;
    style?: Record<string, Record<string, string>>;
  }): CardFieldsInstance;
}
const sdkPromises = new Map<string, Promise<PayPalSdk>>();
export function loadPayPalSdk(clientId: string, currency: 'USD' | 'GBP'): Promise<PayPalSdk> {
  const key = `${clientId}:${currency}`;
  const existing = sdkPromises.get(key);
  if (existing) return existing;
  const namespace = `matbossPayPal${currency}`;
  const promise = new Promise<PayPalSdk>((resolve, reject) => {
    const script = document.createElement('script');
    const params = new URLSearchParams({ 'client-id': clientId, currency, components: 'card-fields', intent: 'capture' });
    script.src = `https://www.paypal.com/sdk/js?${params}`;
    script.dataset.namespace = namespace;
    script.async = true;
    const fail = () => { window.clearTimeout(timeout); script.remove(); sdkPromises.delete(key); reject(new Error('The secure card form could not load. Check your connection and try again.')); };
    const timeout = window.setTimeout(fail, 20000);
    script.onerror = fail;
    script.onload = () => {
      window.clearTimeout(timeout);
      const sdk = (window as unknown as Record<string, PayPalSdk | undefined>)[namespace];
      if (sdk?.CardFields) resolve(sdk); else fail();
    };
    document.head.appendChild(script);
  });
  sdkPromises.set(key, promise);
  return promise;
}
