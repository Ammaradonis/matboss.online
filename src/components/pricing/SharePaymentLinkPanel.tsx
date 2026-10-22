import { useCallback, useEffect, useRef, useState } from 'react';

interface Props {
  url: string;
  expiresAt?: string;
  className?: string;
}

function legacyCopy(text: string): boolean {
  try {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.top = '-1000px';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(field);
    return copied;
  } catch {
    return false;
  }
}

function formatExpiry(expiresAt?: string): string | null {
  if (!expiresAt) return null;
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Shown the moment the payment form renders: the academy profile and account
// are already saved, so the link is all that has to be sent on.
export default function SharePaymentLinkPanel({ url, expiresAt, className = '' }: Props) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const copy = useCallback(async () => {
    const text = inputRef.current?.value || url;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (!legacyCopy(text)) {
        throw new Error('Clipboard unavailable');
      }
      setCopied(true);
      setCopyError(null);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // Selecting the field gives the user a one-keystroke fallback.
      inputRef.current?.focus();
      inputRef.current?.select();
      setCopyError('Copy is blocked in this browser. Select the link above and press Ctrl+C.');
    }
  }, [url]);

  const expiry = formatExpiry(expiresAt);

  return (
    <div className={`rounded-2xl border border-dojo-gold/25 bg-dojo-gold/5 p-4 sm:p-5 ${className}`}>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-mono uppercase tracking-widest text-dojo-gold">Share This Payment Link</p>
        <span className="rounded-full border border-green-500/30 bg-green-500/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest text-green-300">
          Account saved
        </span>
      </div>

      <p className="mb-3 text-sm leading-relaxed text-gray-400">
        Send this link to whoever completes the payment. The academy details and account are already
        saved, so they only enter payment information — no signup, no verification code, no form to
        refill.
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={inputRef}
          type="text"
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
          aria-label="Shareable payment link"
          className="w-full min-w-0 rounded-xl border border-white/10 bg-dojo-carbon px-3 py-3 font-mono text-xs text-gray-300 outline-none transition-colors focus:border-dojo-gold"
        />
        <button
          type="button"
          onClick={() => { void copy(); }}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-dojo-gold/40 bg-dojo-gold/15 px-4 py-3 text-sm font-heading tracking-wider text-white transition-colors hover:bg-dojo-gold/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-dojo-gold/60"
        >
          {copied ? (
            <>
              <svg className="h-4 w-4 text-green-300" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              Copied
            </>
          ) : (
            <>
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V5a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2h-2M6 9h8a2 2 0 012 2v8a2 2 0 01-2 2H6a2 2 0 01-2-2v-8a2 2 0 012-2z" />
              </svg>
              Copy link
            </>
          )}
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] leading-relaxed text-gray-500">
          Anyone with this link can pay once. The card details are still entered on MatBoss, not shared with you.
        </p>
        {expiry && (
          <span className="text-[11px] font-mono uppercase tracking-widest text-gray-500">Expires {expiry}</span>
        )}
      </div>

      {copyError && <p className="mt-2 text-[11px] leading-relaxed text-red-300">{copyError}</p>}
    </div>
  );
}
