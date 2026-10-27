import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Helmet } from 'react-helmet-async';
import SEO from '../SEO';
import AdminNav from './AdminNav';
import AdminUnlockForm from './AdminUnlockForm';
import { registerAdminApp } from '../../lib/adminApp';
import { useAdminSessionState } from '../../lib/adminSession';
import {
  CATEGORY_LABELS, SEVERITY_LABELS, VERIFICATION_LABELS, type Category, type Severity, type Verification,
} from '../../lib/notificationModel';

// Shared pieces of the notification center, monitors and alert settings pages:
// the page frame, the house styles, chips for category / severity / source, and
// a confirmation dialog for destructive actions.

export const card = 'rounded-[1.75rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl sm:p-6';
export const kicker = 'text-[11px] font-mono uppercase tracking-[0.3em]';
export const field = 'w-full rounded-xl border border-white/10 bg-dojo-carbon px-3 py-2 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-dojo-red/60';
export const primaryButton = 'inline-flex items-center justify-center rounded-2xl border border-dojo-red/30 bg-dojo-red px-4 py-2.5 text-sm font-semibold text-white transition-all hover:border-dojo-red hover:bg-dojo-crimson focus-visible:outline focus-visible:outline-2 focus-visible:outline-dojo-gold disabled:cursor-not-allowed disabled:opacity-50';
export const secondaryButton = 'inline-flex items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm text-white transition-all hover:border-white/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-dojo-gold disabled:cursor-not-allowed disabled:opacity-50';
export const quietButton = 'inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs text-gray-200 transition-all hover:border-white/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-dojo-gold disabled:opacity-40';

const SEVERITY_STYLE: Record<Severity, string> = {
  critical: 'border-red-500/50 bg-red-500/15 text-red-200',
  high: 'border-amber-400/40 bg-amber-400/10 text-amber-200',
  normal: 'border-sky-400/30 bg-sky-400/10 text-sky-200',
  low: 'border-white/15 bg-white/[0.04] text-gray-300',
};

const CATEGORY_STYLE: Record<Category, string> = {
  product_launch: 'text-fuchsia-300',
  preorder: 'text-red-300',
  promotion: 'text-amber-300',
  website_change: 'text-sky-300',
  payment: 'text-green-300',
  booking: 'text-dojo-gold',
  holiday: 'text-violet-300',
  system: 'text-gray-300',
};

const chip = 'rounded-full border px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.15em]';

export function SeverityChip({ severity }: { severity: Severity }) {
  return <span className={`${chip} ${SEVERITY_STYLE[severity] ?? SEVERITY_STYLE.low}`}>{SEVERITY_LABELS[severity] ?? severity}</span>;
}

export function CategoryChip({ category }: { category: Category }) {
  return (
    <span className={`${chip} border-white/10 bg-black/30 ${CATEGORY_STYLE[category] ?? 'text-gray-300'}`}>
      {CATEGORY_LABELS[category] ?? category}
    </span>
  );
}

export function VerificationBadge({ verification }: { verification: Verification | null }) {
  if (!verification) return null;
  const tone = verification === 'unverified' ? 'text-red-300' : verification === 'detected' ? 'text-amber-200' : 'text-gray-400';
  return <span className={`text-[11px] ${tone}`}>{VERIFICATION_LABELS[verification]}</span>;
}

const dateTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

export function formatWhen(value: string | null | undefined): string {
  if (!value) return 'never';
  const time = Date.parse(value);
  return Number.isFinite(time) ? dateTime.format(time) : '—';
}

/** "3 min ago", "in 2 h", for timestamps near now. */
export function formatRelative(value: string | null | undefined, now = Date.now()): string {
  if (!value) return 'never';
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return '—';
  const minutes = Math.round((time - now) / 60_000);
  const abs = Math.abs(minutes);
  const text = abs < 1 ? 'now' : abs < 60 ? `${abs} min` : abs < 48 * 60 ? `${Math.round(abs / 60)} h` : `${Math.round(abs / 1440)} days`;
  if (text === 'now') return 'just now';
  return minutes < 0 ? `${text} ago` : `in ${text}`;
}

/** A button that asks before doing something that cannot be undone. */
export function ConfirmButton({ label, title, message, confirmLabel, onConfirm, disabled, className = quietButton }: {
  label: string; title: string; message: string; confirmLabel: string; onConfirm: () => void; disabled?: boolean; className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => dialog.current?.showModal()}>{label}</button>
      <dialog ref={dialog} aria-labelledby={titleId} className="w-[min(92vw,26rem)] rounded-3xl border border-white/10 bg-dojo-dark p-0 text-white backdrop:bg-black/70">
        <form method="dialog" className="p-5">
          <h2 id={titleId} className="font-heading text-2xl tracking-wide">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-300">{message}</p>
          <div className="mt-5 flex justify-end gap-2">
            <button value="cancel" className={secondaryButton}>Cancel</button>
            <button value="confirm" className={primaryButton} onClick={() => onConfirm()}>{confirmLabel}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** The frame every admin page shares: background, navigation, and the unlock form when locked. */
export function AdminShell({ title, description, canonical, children }: { title: string; description: string; canonical: string; children: (unlocked: boolean) => ReactNode }) {
  const session = useAdminSessionState();
  const unlocked = session === 'unlocked';
  useEffect(() => {
    void registerAdminApp();
  }, []);
  return (
    <div className="min-h-screen overflow-hidden bg-dojo-black text-white">
      <SEO title={title} description={description} canonical={canonical} noindex />
      <Helmet>
        <link rel="manifest" href="/admin.webmanifest" />
        <meta name="theme-color" content="#0a0a0a" />
      </Helmet>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(212,160,23,0.10),transparent_30%),radial-gradient(circle_at_top_right,rgba(220,38,38,0.14),transparent_28%)]" />
      <main className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <AdminNav />
        {unlocked ? children(true) : (
          <section className={card}>
            <p className={`${kicker} text-dojo-gold`}>MatBoss Admin</p>
            <h1 className="mt-2 font-heading text-4xl tracking-wide">Unlock to continue.</h1>
            <div className="mt-4 max-w-md"><AdminUnlockForm /></div>
          </section>
        )}
      </main>
    </div>
  );
}

/** A status line for the result of the last action. */
export function useNotice() {
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const view = (
    <div className="min-h-6 text-sm" role="status" aria-live="polite">
      {notice && <span className={notice.tone === 'ok' ? 'text-green-300' : 'text-red-300'}>{notice.text}</span>}
    </div>
  );
  return { notice, setNotice, view };
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}
