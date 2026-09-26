import { useEffect, useRef, useState } from 'react';
import { loadPayPalSdk, type PayPalCheckoutState } from '../../lib/paypal';

interface Props {
  checkout: PayPalCheckoutState;
  symbol: string;
  onApproved: () => Promise<void>;
}

export default function PayPalPaymentForm({ checkout, symbol, onApproved }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const approved = useRef(onApproved);
  approved.current = onApproved;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let disposed = false;
    let buttons: { close(): Promise<void> } | undefined;
    setLoading(true); setError(null);
    void (async () => {
      try {
        const paypal = await loadPayPalSdk(checkout.clientId, checkout.currency);
        if (disposed || !container.current) return;
        const instance = paypal.Buttons({
          fundingSource: 'paypal',
          style: { layout: 'vertical', color: 'gold', shape: 'rect', label: 'subscribe', height: 48 },
          createSubscription: async () => {
            setError(null); setNotice(null);
            if (!checkout.subscriptionId) throw new Error('Checkout is not ready.');
            return checkout.subscriptionId;
          },
          onApprove: async data => {
            if (data.subscriptionID !== checkout.subscriptionId) {
              setError('PayPal returned a different subscription. Please check the payment status before trying again.');
              return;
            }
            try { await approved.current(); }
            catch { if (!disposed) setError('Payment status could not be checked. Use Check payment status below.'); }
          },
          onCancel: () => { if (!disposed) setNotice('PayPal checkout was closed. You can reopen it below.'); },
          onError: () => { if (!disposed) setError('PayPal could not complete checkout. You can retry or check your payment status.'); },
        });
        buttons = instance;
        await instance.render(container.current);
        if (!disposed) setLoading(false);
      } catch {
        if (!disposed) { setLoading(false); setError('PayPal could not load. Check your connection and try again.'); }
      }
    })();
    return () => { disposed = true; void buttons?.close().catch(() => {}); };
  }, [checkout.clientId, checkout.currency, checkout.subscriptionId, retry]);

  return (
    <div>
      {loading && <p role="status" className="mb-4 text-sm text-gray-400">Loading secure PayPal checkout…</p>}
      <div ref={container} className="min-h-12" />
      {notice && <p role="status" className="mt-3 text-sm text-gray-400">{notice}</p>}
      {error && (
        <div role="alert" className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
          <button type="button" onClick={() => setRetry(value => value + 1)} className="ml-2 underline">Reload PayPal</button>
        </div>
      )}
      <p className="mt-4 text-[11px] leading-relaxed text-gray-500">
        By approving this subscription in PayPal, you authorize a one-time {symbol}119 setup fee and
        the first {symbol}197 monthly payment ({symbol}316 total), then {symbol}197 each month until canceled.
        PayPal may process the setup and monthly payments separately.
      </p>
    </div>
  );
}
