import { useEffect, useRef, useState } from 'react';
import { loadPayPalSdk, paypalApi, type CardFieldsInstance, type PayPalCardAccess, type PayPalCheckoutState } from '../../lib/paypal';

interface Props {
  checkout: PayPalCheckoutState;
  checkoutId: string;
  /** Owner checkout token, or the shared payment link token for this checkout. */
  access: PayPalCardAccess;
  symbol: string;
  amounts?: { setupDisplay: string; monthlyDisplay: string; totalDisplay: string };
  onResult: (state: PayPalCheckoutState) => void;
}

// Inputs render inside PayPal-hosted iframes; these styles are applied there.
const fieldStyle = {
  input: {
    'font-size': '15px', 'font-family': 'ui-sans-serif, system-ui, sans-serif', color: '#ffffff',
    background: '#141414', padding: '12px 14px', border: '1px solid rgba(255,255,255,0.12)', 'border-radius': '12px',
    'box-shadow': 'none', outline: 'none',
  },
  'input::placeholder': { color: '#6b7280' },
  ':focus': { border: '1px solid #dc2626' },
  '.invalid': { color: '#fca5a5', border: '1px solid rgba(220,38,38,0.6)' },
};

const fieldLabels = { name: 'Name on card', number: 'Card number', expiry: 'Expiry', cvv: 'Security code' } as const;

export default function PayPalPaymentForm({ checkout, checkoutId, access, symbol, amounts, onResult }: Props) {
  const containers = useRef<Record<string, HTMLDivElement | null>>({});
  const fields = useRef<CardFieldsInstance | null>(null);
  const result = useRef(onResult);
  result.current = onResult;
  // The access object is rebuilt on every parent render; keep the latest one in
  // a ref and key the SDK effect on the credential itself.
  const accessRef = useRef(access);
  accessRef.current = access;
  const accessKey = 'linkToken' in access ? `link:${access.linkToken}` : `checkout:${access.checkoutToken}`;
  const failure = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const totals = amounts ?? { setupDisplay: `${symbol}119`, monthlyDisplay: `${symbol}197`, totalDisplay: `${symbol}316` };

  useEffect(() => {
    let disposed = false;
    fields.current = null;
    setLoading(true); setError(null);
    void (async () => {
      try {
        const paypal = await loadPayPalSdk(checkout.clientId, checkout.currency);
        if (disposed) return;
        const cardFields = paypal.CardFields({
          style: fieldStyle,
          createOrder: async () => {
            const { orderId } = await paypalApi<{ orderId: string }>('paypal-card-order', { ...accessRef.current, checkoutId, action: 'create' });
            return orderId;
          },
          onApprove: async ({ orderID }) => {
            try {
              result.current(await paypalApi('paypal-card-order', { ...accessRef.current, checkoutId, action: 'capture', orderId: orderID }));
            } catch (err) {
              failure.current = err instanceof Error ? err.message : 'Your card could not be charged. Please try again.';
              throw err;
            }
          },
          onError: () => {
            failure.current ??= 'Your card could not be processed. Check the details and try again, or use a different card.';
          },
        });
        if (!cardFields.isEligible()) {
          console.warn('PayPal card fields are not eligible: enable Advanced Credit and Debit Card Payments for this PayPal account.');
          throw new Error('ineligible');
        }
        const renderers = { name: cardFields.NameField({ placeholder: 'Full name' }), number: cardFields.NumberField({ placeholder: '1234 1234 1234 1234' }),
          expiry: cardFields.ExpiryField({ placeholder: 'MM / YY' }), cvv: cardFields.CVVField({ placeholder: 'CVC' }) };
        await Promise.all(Object.entries(renderers).map(([name, field]) => {
          const container = containers.current[name];
          if (!container) throw new Error('missing container');
          container.replaceChildren();
          return field.render(container);
        }));
        if (disposed) return;
        fields.current = cardFields;
        setLoading(false);
      } catch {
        if (!disposed) { setLoading(false); setError('The secure card form could not load. Reload it below, or contact support if this continues.'); }
      }
    })();
    return () => { disposed = true; };
  }, [checkout.clientId, checkout.currency, checkoutId, accessKey, retry]);

  const pay = async () => {
    const cardFields = fields.current;
    if (!cardFields || paying) return;
    setError(null); failure.current = null;
    const state = await cardFields.getState().catch(() => null);
    if (state && !state.isFormValid) { setError('Check the card details: name, card number, expiry and security code are all required.'); return; }
    setPaying(true);
    try {
      await cardFields.submit();
      if (failure.current) setError(failure.current);
    } catch {
      setError(failure.current || 'Your card could not be charged. Check the details and try again, or use a different card.');
    } finally { setPaying(false); }
  };

  const cardField = (name: keyof typeof fieldLabels) => (
    <div>
      <p className="mb-1.5 text-xs font-mono uppercase tracking-widest text-gray-500">{fieldLabels[name]}</p>
      <div ref={element => { containers.current[name] = element; }} className="min-h-[3.25rem]" />
    </div>
  );

  return (
    <div>
      {loading && <p role="status" className="mb-4 text-sm text-gray-400">Loading secure card form…</p>}
      <div className={`space-y-3 ${loading ? 'pointer-events-none opacity-40' : ''}`} aria-busy={loading}>
        {cardField('name')}
        {cardField('number')}
        <div className="grid grid-cols-2 gap-3">{cardField('expiry')}{cardField('cvv')}</div>
        <button type="button" onClick={() => { void pay(); }} disabled={paying || loading}
          className="mt-2 w-full rounded-xl bg-dojo-red py-3.5 text-lg font-heading tracking-wider text-white transition-all hover:bg-dojo-crimson disabled:opacity-50">
          {paying ? 'Processing payment…' : `Pay ${totals.totalDisplay} & Start Subscription`}
        </button>
      </div>
      {error && (
        <div role="alert" className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
          {!fields.current && <button type="button" onClick={() => setRetry(value => value + 1)} className="ml-2 underline">Reload card form</button>}
        </div>
      )}
      <p className="mt-4 text-[11px] leading-relaxed text-gray-500">
        Card details are entered in PayPal-secured fields and processed by PayPal. No PayPal account is needed.
        By paying you authorize a one-time {totals.setupDisplay} setup fee and the first {totals.monthlyDisplay} month ({totals.totalDisplay} today),
        then {totals.monthlyDisplay} charged to this card each month until canceled.
      </p>
    </div>
  );
}
