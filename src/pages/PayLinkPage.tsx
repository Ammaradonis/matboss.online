import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Elements } from '@stripe/react-stripe-js';
import SEO from '../components/SEO';
import Footer from '../components/Footer';
import StripePaymentForm from '../components/pricing/StripePaymentForm';
import PayPalPaymentForm from '../components/paypal/PayPalPaymentForm';
import { stripeAppearance, stripePromise } from '../lib/stripeClient';
import { fetchPaymentLink, type PaymentLinkState } from '../lib/paymentLink';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-dojo-black dojo-mat-bg">
      <SEO
        title="Complete Your MatBoss Payment"
        description="Secure MatBoss payment link for an academy whose account is already set up."
        noindex
      />
      <header className="border-b border-white/5 bg-dojo-dark/60">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <Link to="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-dojo-red font-heading text-sm text-white">
              M
            </div>
            <span className="font-heading text-lg tracking-wider text-white">MatBoss</span>
          </Link>
          <span className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-gray-500">
            <svg className="h-3.5 w-3.5 text-dojo-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            Secure payment
          </span>
        </div>
      </header>
      <main className="px-4 py-12 md:py-16">
        <div className="mx-auto max-w-3xl space-y-5">{children}</div>
      </main>
      <Footer />
    </div>
  );
}

function Detail({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-[10px] font-mono uppercase tracking-widest text-gray-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-gray-200">{value}</dd>
    </div>
  );
}

function SavedDetails({ state }: { state: PaymentLinkState }) {
  const profile = state.profile;
  return (
    <div className="rounded-2xl border border-white/5 bg-dojo-carbon/40 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Saved Account Details</p>
        <span className="rounded-full border border-green-500/30 bg-green-500/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest text-green-300">
          Already set up
        </span>
      </div>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Detail label="School" value={profile.school_name} />
        <Detail label="Owner" value={profile.owner_name} />
        <Detail label="Email" value={profile.email} />
        <Detail label="Phone" value={profile.phone} />
        <Detail label="Current students" value={profile.num_students} />
        <Detail label="Current software" value={profile.current_software} />
      </dl>
      <p className="mt-3 text-[11px] leading-relaxed text-gray-500">
        These details are on file from the account signup and email verification. There is nothing to fill in here
        except payment.
      </p>
    </div>
  );
}

function OrderSummary({ state }: { state: PaymentLinkState }) {
  const amount = state.amount;
  return (
    <div className="rounded-2xl border border-white/5 bg-dojo-dark/80 p-4 sm:p-5">
      <p className="mb-3 text-xs font-mono uppercase tracking-widest text-gray-500">Order Summary</p>
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-400">First month</span>
          <span className="font-mono text-white">{amount.monthlyDisplay}</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-400">Setup &amp; implementation</span>
          <span className="font-mono text-white">{amount.setupDisplay}</span>
        </div>
        <div className="flex items-center justify-between border-t border-white/5 pt-3">
          <span className="text-sm font-semibold text-white">Due today</span>
          <span className="font-heading text-xl text-dojo-red">{amount.totalDisplay}</span>
        </div>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-gray-500">
        After the first payment, {amount.monthlyDisplay}/month is charged to the same payment method until canceled.
      </p>
    </div>
  );
}

export default function PayLinkPage() {
  const { token = '' } = useParams<{ token: string }>();
  const [state, setState] = useState<PaymentLinkState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const mounted = useRef(true);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    if (background) setChecking(true);
    try {
      const next = await fetchPaymentLink(token);
      if (!mounted.current) return;
      setState(next);
      setError(null);
    } catch (err) {
      if (!mounted.current) return;
      if (!background) setError(err instanceof Error ? err.message : 'This payment link could not be loaded.');
    } finally {
      if (mounted.current) {
        setLoading(false);
        setChecking(false);
      }
    }
  }, [token]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => { mounted.current = false; };
  }, [load]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  if (loading) {
    return (
      <Shell>
        <div className="rounded-[1.75rem] border border-white/5 bg-dojo-dark/80 p-8 text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-dojo-red" />
          <p role="status" className="text-sm text-gray-400">Loading secure payment link…</p>
        </div>
      </Shell>
    );
  }

  if (!state) {
    return (
      <Shell>
        <div className="rounded-[1.75rem] border border-red-500/20 bg-red-500/5 p-8 text-center">
          <h1 className="mb-2 font-heading text-2xl tracking-wide text-white">This link is not available</h1>
          <p role="alert" className="mx-auto max-w-md text-sm leading-relaxed text-gray-400">
            {error || 'This payment link could not be loaded.'}
          </p>
          <p className="mt-4 text-[11px] leading-relaxed text-gray-500">
            Questions about this payment? Email{' '}
            <a href="mailto:info@matboss.online" className="underline hover:text-white">info@matboss.online</a>.
          </p>
        </div>
      </Shell>
    );
  }

  if (state.status === 'paid') {
    return (
      <Shell>
        <div className="rounded-[1.75rem] border border-green-500/30 bg-green-500/5 p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border-2 border-green-500/40 bg-green-500/10">
            <svg className="h-7 w-7 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="mb-2 font-heading text-3xl tracking-wide text-white">Payment received</h1>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-gray-400">
            {state.profile.school_name
              ? `${state.profile.school_name}'s first payment is complete. `
              : 'The first payment is complete. '}
            MatBoss onboarding begins next and nothing else is needed from the person paying — the academy
            details are already on file.
          </p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/5 bg-dojo-carbon px-4 py-2 text-xs text-gray-300">
            <span className="font-mono uppercase tracking-widest text-gray-500">Paid</span>
            <span className="font-heading text-base text-dojo-red">{state.amount.totalDisplay}</span>
          </div>
        </div>
      </Shell>
    );
  }

  if (state.status === 'processing') {
    return (
      <Shell>
        <div className="rounded-[1.75rem] border border-dojo-gold/30 bg-dojo-gold/5 p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border-2 border-dojo-gold/40 bg-dojo-gold/10">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-dojo-gold/30 border-t-dojo-gold" />
          </div>
          <h1 className="mb-2 font-heading text-3xl tracking-wide text-white">Payment is being confirmed</h1>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-gray-400">
            The bank or payment provider is still settling this payment
            {state.profile.school_name ? ` for ${state.profile.school_name}` : ''}. Onboarding starts automatically
            as soon as it clears, and this page only needs to be refreshed.
          </p>
          <button
            type="button"
            onClick={() => { void load(true); }}
            disabled={checking}
            className="mt-5 rounded-xl border border-white/10 px-5 py-3 text-sm text-white transition-colors hover:bg-white/5 disabled:opacity-50"
          >
            {checking ? 'Checking…' : 'Check payment status'}
          </button>
        </div>
      </Shell>
    );
  }

  const profile = state.profile;

  return (
    <Shell>
      <div>
        <span className="mb-3 inline-block rounded-full border border-dojo-red/20 bg-dojo-red/10 px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-dojo-red">
          Secure Payment Link
        </span>
        <h1 className="font-heading text-3xl leading-tight tracking-wide text-white md:text-4xl">
          Complete the payment
          {profile.school_name ? <span className="text-dojo-red"> for {profile.school_name}</span> : null}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-gray-400 sm:text-base">
          {profile.owner_name
            ? `${profile.owner_name} already created and verified this account. `
            : 'This account is already created and verified. '}
          Everything except payment is saved — just choose how to pay.
        </p>
      </div>

      <SavedDetails state={state} />
      <OrderSummary state={state} />

      <div className="rounded-[1.75rem] border border-white/5 bg-dojo-dark/80 p-4 sm:p-6">
        <p className="mb-4 text-xs font-mono uppercase tracking-widest text-dojo-gold">Payment</p>

        {state.provider === 'stripe' && state.clientSecret ? (
          <Elements
            stripe={stripePromise}
            options={{ clientSecret: state.clientSecret, appearance: stripeAppearance }}
          >
            <StripePaymentForm
              onPaymentStateChange={() => { void load(true); }}
              formData={{
                school_name: profile.school_name,
                owner_name: profile.owner_name,
                email: profile.email,
              }}
              pricing={{
                firstMonthAmountMinor: state.amount.firstMonthAmountMinor,
                setupAmountMinor: state.amount.setupAmountMinor,
                monthlyDisplay: state.amount.monthlyDisplay,
                totalDisplay: state.amount.totalDisplay,
                returnPath: state.returnPath || `/pay/${token}`,
              }}
            />
          </Elements>
        ) : state.provider === 'paypal' && state.paypal ? (
          <PayPalPaymentForm
            checkout={{
              subscriptionId: state.paypal.checkoutId,
              status: 'payment_required',
              clientId: state.paypal.clientId,
              currency: state.paypal.currency,
              mode: state.paypal.mode,
            }}
            checkoutId={state.paypal.checkoutId}
            access={{ linkToken: token }}
            symbol={state.amount.symbol}
            amounts={{
              setupDisplay: state.amount.setupDisplay,
              monthlyDisplay: state.amount.monthlyDisplay,
              totalDisplay: state.amount.totalDisplay,
            }}
            onResult={(next) => { if (next.status === 'succeeded' || next.status === 'processing') void load(true); }}
          />
        ) : (
          <p role="alert" className="text-sm leading-relaxed text-red-300">
            The payment form could not be prepared from this link. Ask the account owner to send a new link.
          </p>
        )}
      </div>

      <p className="text-center text-[11px] leading-relaxed text-gray-500">
        This link pays the account above once and expires on{' '}
        {new Date(state.expiresAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.
        Questions? <a href="mailto:info@matboss.online" className="underline hover:text-white">info@matboss.online</a>
      </p>
    </Shell>
  );
}
