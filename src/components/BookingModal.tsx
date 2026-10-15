import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { BookingFormData, BookingConfirmation } from '../types';
import { bookSlot } from '../lib/api';
import { describeTimeZone, formatClock, formatDateLabel, type VisitorSlot } from '../lib/timezone';
import { DISCIPLINES } from '../lib/bookingProof';
import { fetchVisitorGeo } from '../lib/visitorGeo';
import { BOOKING_PHONE_ERROR, normalizeBookingPhone, phoneCountryForVisitor, phoneCountryFromInput, type BookingPhoneCountry } from '../lib/bookingPhone';

interface Props {
  active: boolean;
  slot: VisitorSlot;
  timezone: string;
  onClose: () => void;
  onComplete: (confirmation: BookingConfirmation) => void;
  /** FOMO style: live demand for this slot, shown under the header. */
  notice?: ReactNode;
}

export default function BookingModal({ active, slot, timezone, onClose, onComplete, notice }: Props) {
  const [form, setForm] = useState<BookingFormData>({
    school_name: '',
    discipline: '',
    owner_name: '',
    email: '',
    phone: '',
    num_students: 0,
    current_software: '',
    website: '',
    monthly_trial_volume: undefined,
    biggest_challenge: '',
    sms_opt_in: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [phoneCountry, setPhoneCountry] = useState<BookingPhoneCountry>('US');
  const [phoneError, setPhoneError] = useState('');
  const phoneEdited = useRef(false);
  const phoneRef = useRef<HTMLInputElement>(null);
  const schoolNameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchVisitorGeo().then((geo) => {
      if (!cancelled && !phoneEdited.current) setPhoneCountry(phoneCountryForVisitor(geo?.country));
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!active) return;
    const timeoutId = window.setTimeout(() => {
      schoolNameRef.current?.focus();
    }, 320);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [active]);

  function update(field: keyof BookingFormData, value: string | number | boolean) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function updatePhone(value: string) {
    phoneEdited.current = true;
    update('phone', value);
    setPhoneError('');
    const explicitCountry = phoneCountryFromInput(value);
    if (explicitCountry) setPhoneCountry(explicitCountry);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!form.school_name || !form.owner_name || !form.email || !form.phone || !form.num_students || !form.current_software) {
      setError('Please fill in all required fields.');
      return;
    }

    const phone = normalizeBookingPhone(form.phone, phoneCountry);
    if (!phone) {
      setPhoneError(BOOKING_PHONE_ERROR);
      phoneRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const confirmation = await bookSlot(slot, { ...form, phone }, timezone);
      onComplete(confirmation);
    } catch (err: any) {
      setError(err.message || 'Booking failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const dateDisplay = formatDateLabel(slot.localDate, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <section aria-label="Booking details">
      <div className="bg-dojo-dark border border-dojo-red/30 rounded-[1.75rem] w-full red-glow">
        {/* Header */}
        <div className="sticky top-0 z-10 border-b border-white/5 bg-dojo-dark/95 p-4 backdrop-blur-sm sm:p-5">
          <button type="button" disabled={submitting} onClick={onClose} className="mb-4 text-sm text-gray-300 hover:text-white disabled:opacity-50">
            <span aria-hidden="true">←</span> Back to calendar
          </button>
          <div className="mb-3 flex items-start justify-between gap-3">
            <h3 className="font-heading text-xl tracking-wider text-white">
              Book Your Leakage Diagnosis
            </h3>
            <button
              type="button"
              aria-label="Back to calendar"
              disabled={submitting}
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-full
                         text-gray-500 hover:text-white hover:bg-white/10 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          </div>
          <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
            <span className="px-3 py-1 rounded-full bg-dojo-red/20 text-dojo-red font-mono text-xs font-bold">
              {dateDisplay}
            </span>
            <span className="text-gray-400 font-mono">
              {formatClock(slot.localStart)} {describeTimeZone(timezone, slot.startsAt).shortName} – {formatClock(slot.localEnd)} {describeTimeZone(timezone, slot.endsAt).shortName}
            </span>
          </div>
        </div>

        {notice}

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 space-y-4 sm:p-5">
          <p className="text-[11px] leading-relaxed text-gray-500 sm:text-xs">
            This takes about two minutes. Once you submit, your slot is held and the Zoom details are emailed automatically.
          </p>

          {/* Required Fields */}
          <div>
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
              School Name <span className="text-dojo-red">*</span>
            </label>
            <input
              ref={schoolNameRef}
              type="text"
              value={form.school_name}
              onChange={(e) => update('school_name', e.target.value)}
              placeholder="e.g. Iron Circle BJJ"
              className="w-full bg-dojo-carbon border border-white/10 rounded-lg px-3 py-2.5
                         text-white text-sm placeholder:text-gray-600
                         focus:border-dojo-red/50 focus:outline-none focus:ring-1 focus:ring-dojo-red/30
                         transition-colors"
              required
            />
          </div>

          <div>
            <label htmlFor="booking-discipline" className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
              Main Style <span className="font-normal normal-case tracking-normal text-gray-600">(optional)</span>
            </label>
            <select
              id="booking-discipline"
              value={form.discipline}
              onChange={(e) => update('discipline', e.target.value)}
              className="w-full bg-dojo-carbon border border-white/10 rounded-lg px-3 py-2.5
                         text-white text-sm
                         focus:border-dojo-red/50 focus:outline-none focus:ring-1 focus:ring-dojo-red/30
                         transition-colors"
            >
              <option value="">Choose your main style</option>
              {Object.entries(DISCIPLINES).map(([key, words]) => <option key={key} value={key}>{words.option}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
              Owner Name <span className="text-dojo-red">*</span>
            </label>
            <input
              type="text"
              value={form.owner_name}
              onChange={(e) => update('owner_name', e.target.value)}
              placeholder="Your full name"
              className="w-full bg-dojo-carbon border border-white/10 rounded-lg px-3 py-2.5
                         text-white text-sm placeholder:text-gray-600
                         focus:border-dojo-red/50 focus:outline-none focus:ring-1 focus:ring-dojo-red/30
                         transition-colors"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                Email <span className="text-dojo-red">*</span>
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
                placeholder="you@dojo.com"
                className="w-full bg-dojo-carbon border border-white/10 rounded-lg px-3 py-2.5
                           text-white text-sm placeholder:text-gray-600
                           focus:border-dojo-red/50 focus:outline-none focus:ring-1 focus:ring-dojo-red/30
                           transition-colors"
                required
              />
            </div>
            <div>
              <label htmlFor="booking-phone" className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                Phone <span className="text-dojo-red">*</span>
              </label>
              <div className="flex gap-2">
                <select
                  aria-label="Phone country code"
                  autoComplete="tel-country-code"
                  value={phoneCountry}
                  onChange={(e) => {
                    phoneEdited.current = true;
                    const existingPhone = normalizeBookingPhone(form.phone, phoneCountry);
                    if (existingPhone && phoneCountryFromInput(form.phone)) {
                      update('phone', existingPhone.replace(/^\+(?:44|1)/, ''));
                    }
                    setPhoneCountry(e.target.value as BookingPhoneCountry);
                    setPhoneError('');
                  }}
                  className="shrink-0 bg-dojo-carbon border border-white/10 rounded-lg px-2 py-2.5 text-white text-sm
                             focus:border-dojo-red/50 focus:outline-none focus:ring-1 focus:ring-dojo-red/30"
                >
                  <option value="US">U.S. +1</option>
                  <option value="GB">UK +44</option>
                </select>
                <input
                  ref={phoneRef}
                  id="booking-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => updatePhone(e.target.value)}
                  placeholder={phoneCountry === 'GB' ? '07700 900123' : '(415) 555-0123'}
                  inputMode="tel"
                  autoComplete="tel"
                  aria-invalid={Boolean(phoneError)}
                  aria-describedby={phoneError ? 'phone-error' : 'phone-requirements'}
                  className="min-w-0 w-full bg-dojo-carbon border border-white/10 rounded-lg px-3 py-2.5
                             text-white text-sm placeholder:text-gray-600
                             focus:border-dojo-red/50 focus:outline-none focus:ring-1 focus:ring-dojo-red/30
                             transition-colors"
                  required
                />
              </div>
              <p id="phone-requirements" className="mt-1.5 text-[10px] leading-relaxed text-gray-500 sm:text-[11px]">
                {phoneCountry === 'GB' ? 'With or without the leading 0. Spaces and brackets are fine.' : 'Include your area code. Spaces, brackets and dashes are fine.'}
              </p>
              {phoneError && <p id="phone-error" role="alert" className="mt-1.5 text-xs text-dojo-red">{phoneError}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                Current Students <span className="text-dojo-red">*</span>
              </label>
              <input
                type="number"
                value={form.num_students || ''}
                onChange={(e) => update('num_students', parseInt(e.target.value) || 0)}
                placeholder="e.g. 85"
                min="1"
                className="w-full bg-dojo-carbon border border-white/10 rounded-lg px-3 py-2.5
                           text-white text-sm placeholder:text-gray-600
                           focus:border-dojo-red/50 focus:outline-none focus:ring-1 focus:ring-dojo-red/30
                           transition-colors"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                Booking Software <span className="text-dojo-red">*</span>
              </label>
              <input
                type="text"
                value={form.current_software}
                onChange={(e) => update('current_software', e.target.value)}
                placeholder="e.g. MindBody, Zen Planner"
                className="w-full bg-dojo-carbon border border-white/10 rounded-lg px-3 py-2.5
                           text-white text-sm placeholder:text-gray-600
                           focus:border-dojo-red/50 focus:outline-none focus:ring-1 focus:ring-dojo-red/30
                           transition-colors"
                required
              />
            </div>
          </div>

          {/* Optional Fields */}
          <div className="pt-2 border-t border-white/5">
            <p className="text-[10px] text-gray-600 uppercase tracking-widest mb-3">Optional</p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                  Website
                </label>
                <input
                  type="url"
                  value={form.website || ''}
                  onChange={(e) => update('website', e.target.value)}
                  placeholder="https://yourdojo.com"
                  className="w-full bg-dojo-carbon border border-white/10 rounded-lg px-3 py-2.5
                             text-white text-sm placeholder:text-gray-600
                             focus:border-dojo-red/50 focus:outline-none focus:ring-1 focus:ring-dojo-red/30
                             transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                  Monthly Trial Volume
                </label>
                <input
                  type="number"
                  value={form.monthly_trial_volume || ''}
                  onChange={(e) => update('monthly_trial_volume', parseInt(e.target.value) || 0)}
                  placeholder="How many trials per month?"
                  className="w-full bg-dojo-carbon border border-white/10 rounded-lg px-3 py-2.5
                             text-white text-sm placeholder:text-gray-600
                             focus:border-dojo-red/50 focus:outline-none focus:ring-1 focus:ring-dojo-red/30
                             transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                  Biggest Challenge
                </label>
                <textarea
                  value={form.biggest_challenge || ''}
                  onChange={(e) => update('biggest_challenge', e.target.value)}
                  placeholder="What's your #1 enrollment challenge right now?"
                  rows={2}
                  className="w-full bg-dojo-carbon border border-white/10 rounded-lg px-3 py-2.5
                             text-white text-sm placeholder:text-gray-600
                             focus:border-dojo-red/50 focus:outline-none focus:ring-1 focus:ring-dojo-red/30
                             transition-colors resize-none"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-dojo-carbon/60 p-3">
            <label className="flex items-start gap-3 text-xs leading-relaxed text-gray-400">
              <input
                type="checkbox"
                checked={form.sms_opt_in}
                onChange={(e) => update('sms_opt_in', e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-white/20 bg-dojo-dark text-dojo-red focus:ring-dojo-red/40"
              />
              <span>
                <span className="block font-semibold text-gray-300">
                  I agree to receive text messages from MatBoss for account notifications, customer care, and events (optional).
                </span>
                <span className="mt-1 block text-[10px] text-gray-500 sm:text-[11px]">
                  Consent is optional and not a condition of booking. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. View our <Link to="/privacy" target="_blank" className="text-dojo-red hover:underline">Privacy Policy</Link> and <Link to="/terms" target="_blank" className="text-dojo-red hover:underline">Terms of Service</Link>.
                </span>
              </span>
            </label>
          </div>

          {error && (
            <div className="px-3 py-2 rounded-lg bg-dojo-red/10 border border-dojo-red/30 text-sm text-dojo-red">
              {error}
            </div>
          )}

          <div className="sticky bottom-0 -mx-4 mt-6 border-t border-white/5 bg-dojo-dark/95 px-4 pb-4 pt-4 backdrop-blur sm:-mx-5 sm:px-5 sm:pb-5">
            <p className="mb-3 text-center text-[10px] leading-relaxed text-gray-500 sm:text-[11px]">
              Submitting books the call. Text messages are sent only if you select the optional opt-in above. Consent is optional and not required to complete booking.
            </p>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-dojo-red text-white font-heading text-lg tracking-wider
                         hover:bg-dojo-crimson transition-all duration-200 red-glow-hover
                         disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Securing Your Slot...
                </span>
              ) : (
                'Confirm Diagnosis Call'
              )}
            </button>

            <p className="mt-3 text-center text-[10px] text-gray-600 sm:text-[11px]">
              Free 30-minute call with Ammar Alkheder, Founder of MatBoss. No obligation. No sales pitch.
            </p>
            <button type="button" disabled={submitting} onClick={onClose} className="mt-4 w-full text-sm text-gray-400 hover:text-white disabled:opacity-50">
              <span aria-hidden="true">←</span> Back to calendar
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
