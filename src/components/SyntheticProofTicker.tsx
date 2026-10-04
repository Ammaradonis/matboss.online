import { useEffect, useState } from 'react';
import type { ProofMessage } from '../lib/bookingProof';
import { SYNTHETIC_ROTATE_MS } from '../lib/syntheticProof';

// The synthetic FOMO banner. Every line it shows is invented in the browser; see
// the header of ../lib/syntheticProof.ts for what that means and how to turn it
// off. Rotation is 1.5s so the persona's name visibly changes while the visitor
// reads, while the town and state stay local to them.

const TONE: Record<ProofMessage['tone'], { text: string; icon: JSX.Element }> = {
  live: {
    text: 'text-white',
    icon: <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-dojo-red opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-dojo-red" /></span>,
  },
  booked: {
    text: 'text-gray-100',
    icon: <svg className="h-4 w-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>,
  },
  people: {
    text: 'text-gray-100',
    icon: <svg className="h-4 w-4 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" strokeWidth={2} /></svg>,
  },
  scarce: {
    text: 'text-amber-200',
    icon: <svg className="h-4 w-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8" strokeWidth={2} /><path strokeLinecap="round" strokeWidth={2} d="M12 9v4l2.5 2.5M9 2h6" /></svg>,
  },
};

function reducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function Line({ message }: { message: ProofMessage }) {
  const tone = TONE[message.tone];
  return (
    <p className={`flex items-center gap-2.5 text-xs leading-snug sm:text-sm ${tone.text}`}>
      <span className="flex h-4 w-4 shrink-0 items-center justify-center">{tone.icon}</span>
      <span>{message.text}</span>
    </p>
  );
}

/**
 * `live` lines rotate quickly with a changing name; `booked` lines are the slower
 * second column. Under prefers-reduced-motion nothing animates and a few lines
 * are simply listed, so the information still reads.
 */
export default function SyntheticProofTicker({ messages }: { messages: ProofMessage[] }) {
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const still = reducedMotion();

  const live = messages.filter((message) => message.tone === 'live');
  const rest = messages.filter((message) => message.tone !== 'live');
  const rotating = live.length ? live : rest;
  // One pinned line that does not rotate: the "N schools will meet Ammar" total.
  const pinned = rest[rest.length - 1];

  useEffect(() => {
    if (still || paused || rotating.length < 2) return;
    const timer = window.setInterval(() => setTick((value) => value + 1), SYNTHETIC_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [still, paused, rotating.length]);

  if (!messages.length) return null;
  const current = rotating[tick % rotating.length];

  return (
    <aside
      aria-label="Booking activity"
      className="mb-4 overflow-hidden rounded-2xl border border-dojo-red/30 bg-gradient-to-br from-dojo-red/15 via-dojo-dark/80 to-dojo-dark/80 shadow-[0_0_30px_rgba(220,38,38,0.12)]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-2">
        <p className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-dojo-red">
          <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-dojo-red opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-dojo-red" /></span>
          Live booking activity
        </p>
        {rotating.length > 1 && !still && (
          <p className="text-[10px] font-mono text-gray-500" aria-hidden="true">{(tick % rotating.length) + 1}/{rotating.length}</p>
        )}
      </div>
      <div className="space-y-2 px-4 py-3">
        {/* Screen readers get the whole list once instead of a line that keeps changing. */}
        <ul className="sr-only">
          {messages.map((message) => <li key={message.id}>{message.text}</li>)}
        </ul>
        <div aria-hidden="true" className="space-y-2">
          {still
            ? messages.slice(0, 4).map((message) => <Line key={message.id} message={message} />)
            // min-h reserves two lines: the longer lines wrap on a phone, and without
            // it the banner grows and shrinks every 1.5s as the line changes.
            : current && <div key={`${current.id}-${tick}`} className="fomo-line flex min-h-[2.5rem] items-center"><Line message={current} /></div>}
          {!still && pinned && pinned !== current && (
            <div className="border-t border-white/5 pt-2"><Line message={pinned} /></div>
          )}
        </div>
      </div>
    </aside>
  );
}
