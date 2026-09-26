import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { grantOnboardingAccess, readLeadDiagnostic } from '../../lib/onboarding';
import { newPayPalAttempt, paypalApi, PAYPAL_PRICING, type PayPalAttempt, type PayPalCheckoutState, type PayPalMarket, type PayPalProfile } from '../../lib/paypal';
import PayPalPaymentForm from './PayPalPaymentForm';

const emptyProfile: PayPalProfile = {
  school_name: '', owner_name: '', email: '', phone: '', num_students: '', current_software: '',
  monthly_trial_volume: '', no_show_rate: '', student_value: '', student_lifetime_months: '',
};
function stored<T>(key: string): T | null {
  try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { return null; }
}
function initialProfile(key: string): PayPalProfile {
  const diagnostic = readLeadDiagnostic();
  return { ...emptyProfile, school_name: diagnostic?.school_name || '',
    monthly_trial_volume: diagnostic?.monthly_trial_volume || '', no_show_rate: diagnostic?.no_show_rate || '',
    student_value: diagnostic?.student_value || '', student_lifetime_months: diagnostic?.student_lifetime_months || '',
    ...stored<Partial<PayPalProfile>>(key),
  };
}

export default function PayPalCheckout({ market = 'us' }: { market?: PayPalMarket }) {
  const pricing = PAYPAL_PRICING[market];
  const attemptKey = `${pricing.storageKey}-attempt`;
  const navigate = useNavigate();
  const [profile, setProfile] = useState(() => initialProfile(pricing.storageKey));
  const [attempt, setAttempt] = useState<PayPalAttempt | null>(() => stored(attemptKey));
  const [checkout, setCheckout] = useState<PayPalCheckoutState | null>(null);
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [terms, setTerms] = useState(false);
  const [accountState, setAccountState] = useState<'idle' | 'otp' | 'ready'>('idle');
  const [errors, setErrors] = useState<Partial<Record<keyof PayPalProfile, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(Boolean(attempt));
  const [polling, setPolling] = useState(false);
  const inFlight = useRef(false);
  const navigated = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const pollCount = useRef(0);
  const locked = Boolean(checkout?.subscriptionId);

  useEffect(() => { try { sessionStorage.setItem(pricing.storageKey, JSON.stringify(profile)); } catch { /* Form remains usable without a draft. */ } }, [pricing.storageKey, profile]);

  const applyCheckout = useCallback((state: PayPalCheckoutState) => {
    if (state.currency !== pricing.currency) throw new Error('This checkout belongs to a different currency.');
    setCheckout(state);
    if (state.status === 'succeeded' && state.profile && !navigated.current) {
      navigated.current = true;
      grantOnboardingAccess({ ...state.profile, payment_status: 'success', payment_source: 'paypal',
        paypal_subscription_id: state.subscriptionId || undefined, payment_completed_at: state.paidAt });
      navigate('/onboarding?payment_status=success&source=paypal', { replace: true });
    }
    if (state.status === 'stopped') setNotice('This PayPal subscription is canceled, suspended, or expired. Contact support if you need help restoring it.');
    if (state.status === 'succeeded' || state.status === 'stopped') setPolling(false);
  }, [navigate, pricing.currency]);

  const checkStatus = useCallback(async () => {
    if (!attempt || inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(null);
    try {
      const result = await paypalApi('verify-paypal-subscription', attempt);
      applyCheckout(result);
      return result;
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to verify your payment. Please check again.'); }
    finally { inFlight.current = false; setBusy(false); setRestoring(false); }
  }, [attempt, applyCheckout]);

  useEffect(() => {
    if (!attempt) {
      if (new URLSearchParams(location.search).has('paypal_return')) setError('We could not restore this checkout. Return to the original browser tab to check your payment, or contact support.');
      return;
    }
    // Resume the same server-side subscription after reload or PayPal redirect.
    void checkStatus().then(result => {
      if (result?.status === 'processing' || (result?.status === 'approval_pending' && new URLSearchParams(location.search).has('paypal_return'))) {
        pollCount.current = 0; setPolling(true);
      }
    });
  }, [attempt, checkStatus]);

  useEffect(() => {
    if (!polling) return;
    const timer = window.setInterval(() => {
      if (++pollCount.current >= 12) setPolling(false);
      void checkStatus();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [polling, checkStatus]);

  const onApproved = useCallback(async () => {
    const result = await checkStatus();
    if (result?.status === 'processing' || result?.status === 'approval_pending') {
      setNotice('PayPal is confirming your subscription and first payments. We will continue once both payments have cleared.');
      pollCount.current = 0; setPolling(true);
    }
  }, [checkStatus]);

  const change = (name: keyof PayPalProfile, value: string) => {
    setProfile(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: undefined }));
    if (name === 'email') { setAccountState('idle'); setOtp(''); setNotice(null); }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (inFlight.current) return;
    const nextErrors: typeof errors = {};
    for (const field of ['school_name', 'owner_name', 'email', 'phone', 'num_students', 'current_software'] as const) {
      if (!profile[field].trim()) nextErrors[field] = 'Required';
    }
    if (profile.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) nextErrors.email = 'Invalid email';
    if (profile.num_students && !/^\d+$/.test(profile.num_students)) nextErrors.num_students = 'Enter a whole number of students';
    setErrors(nextErrors); setError(null);
    if (Object.keys(nextErrors).length) return;
    if (!terms) { setError('Accept the terms before creating the account.'); return; }
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    inFlight.current = true; setBusy(true);
    try {
      if (accountState !== 'ready') {
        const action = accountState === 'otp' ? 'verify' : 'signup';
        const response = await fetch('/.netlify/functions/account', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action === 'verify' ? { action, email: profile.email, otp } : { action, ...profile, password }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'Account verification failed.');
        if (payload.status !== 'verified' && !(payload.paymentAllowed && !payload.verificationRequired)) {
          if (!payload.emailSent) throw new Error('Verification email could not be sent. Please try again.');
          setAccountState('otp'); setNotice(`Verification code sent to ${profile.email}.`); return;
        }
        setAccountState('ready');
      }
      const current = attempt || newPayPalAttempt();
      // Save the capability before the request so a lost response can safely
      // resume the same subscription. Passwords are never stored in the browser.
      sessionStorage.setItem(attemptKey, JSON.stringify(current));
      setAttempt(current);
      const result = await paypalApi('create-paypal-subscription', { ...profile, ...current, plan: market, password });
      applyCheckout(result); setPassword('');
      setNotice('Your account is ready. Approve your subscription with PayPal below.');
      window.setTimeout(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    } catch (err) { setError(err instanceof Error ? err.message : 'Checkout could not be started. Please try again.'); }
    finally { inFlight.current = false; setBusy(false); setRestoring(false); }
  };

  const field = (name: keyof PayPalProfile, label: string, placeholder: string, type = 'text') => (
    <div key={name}>
      <label htmlFor={`paypal-${market}-${name}`} className="mb-1.5 block text-xs font-mono uppercase tracking-widest text-gray-500">{label}</label>
      <input id={`paypal-${market}-${name}`} name={name} type={type} value={profile[name]} onChange={event => change(name, event.target.value)}
        placeholder={placeholder} disabled={locked || busy} maxLength={250} min={type === 'number' ? 0 : undefined}
        className={`w-full rounded-xl border bg-dojo-carbon px-4 py-3 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-dojo-red ${errors[name] ? 'border-dojo-red/60' : 'border-white/10'}`} />
      {errors[name] && <p className="mt-1 text-[10px] text-dojo-red">{errors[name]}</p>}
    </div>
  );

  return (
    <section id="checkout" className="relative scroll-mt-32 overflow-hidden px-4 py-20 md:py-28">
      <div className="pointer-events-none absolute inset-0"><div className="absolute left-1/2 top-0 h-[500px] w-[700px] -translate-x-1/2 rounded-full bg-dojo-red/4 blur-[150px]" /></div>
      <div className="relative mx-auto max-w-5xl">
        <div className="mb-12 text-center">
          <span className="mb-4 inline-block rounded-full border border-dojo-red/20 bg-dojo-red/10 px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-dojo-red">{pricing.badge}</span>
          <h2 className="mx-auto mb-4 max-w-3xl font-heading text-3xl leading-tight tracking-wide text-white md:text-5xl">{pricing.heading}<span className="text-dojo-red">{pricing.accent}</span></h2>
          <p className="mx-auto max-w-2xl text-[15px] leading-relaxed text-gray-400 sm:text-base md:text-lg">{pricing.intro}</p>
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
          <div className="order-2 mx-auto w-full max-w-2xl lg:order-1 lg:max-w-none">
            <div className="overflow-hidden rounded-[1.75rem] border border-white/5 bg-dojo-dark/80">
              <div className="flex flex-col gap-4 border-b border-white/5 bg-dojo-carbon/50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="flex items-center gap-3"><div className="flex h-8 w-8 items-center justify-center rounded-lg bg-dojo-red font-heading text-sm text-white">M</div>
                  <div><h3 className="font-heading text-base tracking-wider text-white">MatBoss Enrollment Engine</h3><p className="text-[10px] text-gray-500">{pricing.subtitle}</p></div></div>
                <div className="flex items-center gap-3 rounded-2xl border border-dojo-red/20 bg-dojo-red/10 px-4 py-3">
                  <div><div className="text-[10px] font-mono uppercase tracking-widest text-gray-500">Due today</div><div className="font-heading text-xl text-dojo-red">{pricing.symbol}316</div></div>
                  <div className="h-10 w-px bg-white/5" /><div><div className="font-heading text-lg text-white">{pricing.symbol}197</div><div className="text-[10px] text-gray-500">monthly after setup</div></div>
                </div>
              </div>
              <form onSubmit={submit} className="space-y-4 px-4 py-5 sm:px-6 sm:py-6" noValidate>
                <div className="rounded-2xl border border-white/5 bg-dojo-carbon/35 p-4 text-xs leading-relaxed text-gray-400">Enter your academy details first, then approve your subscription securely with PayPal.</div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{field('school_name', 'School Name', pricing.schoolPlaceholder)}{field('owner_name', 'Owner Name', 'Full name')}</div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{field('email', 'Email', 'you@yourdojo.com', 'email')}{field('phone', 'Phone', pricing.phonePlaceholder, 'tel')}</div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{field('num_students', 'Current Students', 'e.g. 80', 'number')}{field('current_software', 'Current Software', pricing.softwarePlaceholder)}</div>
                <div className="rounded-2xl border border-dojo-gold/20 bg-dojo-gold/10 p-4">
                  <p className="mb-3 text-xs font-mono uppercase tracking-widest text-dojo-gold">Leakage Diagnosis Seed</p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{field('monthly_trial_volume', 'Monthly Trials', '28', 'number')}{field('no_show_rate', 'No-Show %', '30', 'number')}{field('student_value', 'Student Value', pricing.studentValue, 'number')}</div>
                </div>
                {!locked && (
                  <div className="rounded-2xl border border-white/5 bg-dojo-carbon/35 p-4">
                    <p className="mb-3 text-xs font-mono uppercase tracking-widest text-gray-500">Account Setup</p>
                    <label htmlFor={`paypal-${market}-password`} className="mb-1.5 block text-xs font-mono uppercase tracking-widest text-gray-500">Password</label>
                    <input id={`paypal-${market}-password`} type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Minimum 8 characters" disabled={busy} maxLength={256}
                      className="w-full rounded-xl border border-white/10 bg-dojo-carbon px-4 py-3 text-sm text-white outline-none focus:border-dojo-red" />
                    <p className="mt-2 text-[11px] text-gray-500">Already have an account? Enter your current password to continue.</p>
                    {accountState === 'otp' && <div className="mt-4"><label htmlFor={`paypal-${market}-otp`} className="mb-1.5 block text-xs font-mono uppercase tracking-widest text-gray-500">Verification Code</label>
                      <input id={`paypal-${market}-otp`} value={otp} onChange={event => setOtp(event.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6 digits" disabled={busy}
                        className="w-full rounded-xl border border-white/10 bg-dojo-carbon px-4 py-3 text-sm text-white outline-none focus:border-dojo-red" /></div>}
                    <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-gray-400"><input type="checkbox" checked={terms} onChange={event => setTerms(event.target.checked)} disabled={busy} className="mt-1 h-4 w-4 accent-dojo-red" />
                      <span>I agree to the <a href="/terms" target="_blank" rel="noreferrer" className="underline">MatBoss terms</a> and authorize account setup for this school.</span></label>
                  </div>
                )}
                {notice && <p role="status" className="text-sm text-gray-300">{notice}</p>}
                {error && <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
                {restoring && <p role="status" className="text-sm text-gray-400">Restoring your PayPal checkout…</p>}
                {!locked && <button type="submit" disabled={busy || restoring} className="w-full rounded-xl bg-dojo-red py-3.5 text-lg font-heading tracking-wider text-white transition-all hover:bg-dojo-crimson disabled:opacity-50">
                  {busy ? 'Preparing checkout…' : accountState === 'otp' ? 'Verify Email' : accountState === 'ready' ? 'Continue to PayPal' : 'Create Account'}</button>}
              </form>
              {checkout?.subscriptionId && <div ref={panel} className="px-4 pb-6 sm:px-6" id="paypal-payment">
                <div className="border-t border-white/5 pt-6"><p className="mb-4 text-xs font-mono uppercase tracking-widest text-dojo-gold">Secure PayPal Subscription</p>
                  {checkout.status === 'approval_pending' && <PayPalPaymentForm checkout={checkout} symbol={pricing.symbol} onApproved={onApproved} />}
                  {checkout.status === 'processing' && <div role="status" className="rounded-xl border border-dojo-gold/30 bg-dojo-gold/10 p-4 text-sm leading-relaxed text-gray-300">
                    PayPal is confirming your first payments. Your setup fee and first month must both clear before onboarding starts. You can check again here without starting another subscription.
                  </div>}
                  {checkout.status !== 'succeeded' && <button type="button" disabled={busy} onClick={() => { void checkStatus(); }} className="mt-4 w-full rounded-xl border border-white/10 px-4 py-3 text-sm text-white hover:bg-white/5 disabled:opacity-50">{busy ? 'Checking payment…' : 'Check payment status'}</button>}
                </div>
              </div>}
            </div>
          </div>
          <aside className="order-1 space-y-4 lg:order-2 lg:sticky lg:top-24">
            <div className="rounded-2xl border border-dojo-red/15 bg-dojo-dark/80 p-5"><p className="mb-3 text-xs font-mono uppercase tracking-widest text-dojo-gold">Smooth Deployment</p>
              <ul className="space-y-3 text-sm leading-relaxed text-gray-300">{['Complete the academy profile once.', 'Approve your subscription securely with PayPal.', 'We start mapping your enrollment leaks within 24 hours of payment clearing.'].map(step => <li key={step} className="flex gap-3"><span className="text-dojo-red">✓</span>{step}</li>)}</ul></div>
            <div className="rounded-2xl border border-white/5 bg-dojo-dark/80 p-5"><p className="mb-3 text-xs font-mono uppercase tracking-widest text-gray-500">Order Summary</p>
              <div className="mb-2 flex justify-between text-sm"><span className="text-gray-400">First month</span><span className="font-mono text-white">{pricing.symbol}197</span></div>
              <div className="mb-2 flex justify-between text-sm"><span className="text-gray-400">Setup</span><span className="font-mono text-white">{pricing.symbol}119</span></div>
              <div className="mt-3 border-t border-white/5 pt-3"><div className="flex items-center justify-between"><span className="text-sm font-semibold text-white">Due today</span><span className="font-heading text-xl text-dojo-red">{pricing.symbol}316</span></div>
                <p className="mt-2 text-[11px] leading-relaxed text-gray-500">After checkout, billing continues at {pricing.symbol}197/month through PayPal until canceled.</p></div></div>
            <div className="rounded-2xl border border-white/5 bg-dojo-dark/80 p-5"><div className="flex flex-wrap gap-2">{['Secure PayPal Checkout', 'No Long-Term Contracts', 'Live Within 72 Hours'].map(signal => <span key={signal} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-gray-400">{signal}</span>)}</div></div>
          </aside>
        </div>
      </div>
    </section>
  );
}
