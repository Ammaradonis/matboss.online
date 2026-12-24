import { useEffect, useState } from 'react';
import type { ProofMessage } from '../lib/bookingProof';

const ROTATE_MS = 4000;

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

/** FOMO style: real booking activity, live viewers and scarcity, one line at a time. */
export default function FomoBanner({ messages }: { messages: ProofMessage[] }) {
  const pinned = messages.find((message) => message.id === 'next');
  const rotating = messages.filter((message) => message !== pinned);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const still = reducedMotion();

  useEffect(() => {
    if (still || paused || rotating.length < 2) return;
    const timer = window.setInterval(() => setIndex((i) => i + 1), ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [still, paused, rotating.length]);

  if (!messages.length) return null;
  const current = rotating.length ? rotating[index % rotating.length] : null;

  return (
    <aside
      aria-label="Live booking activity"
      className="mb-4 overflow-hidden rounded-2xl border border-dojo-red/30 bg-gradient-to-br from-dojo-red/15 via-dojo-dark/80 to-dojo-dark/80 shadow-[0_0_30px_rgb(var(--dojo-red)/0.12)]"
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
          <p className="text-[10px] font-mono text-gray-500" aria-hidden="true">{(index % rotating.length) + 1}/{rotating.length}</p>
        )}
      </div>
      <div className="space-y-2 px-4 py-3">
        {/* Screen readers get the whole list once instead of a line that keeps changing. */}
        <ul className="sr-only">
          {messages.map((message) => <li key={message.id}>{message.text}</li>)}
        </ul>
        <div aria-hidden="true" className="space-y-2">
          {still
            ? rotating.slice(0, 3).map((message) => <Line key={message.id} message={message} />)
            : current && <div key={current.id} className="fomo-line min-h-[1.25rem]"><Line message={current} /></div>}
          {pinned && <div className="border-t border-white/5 pt-2"><Line message={pinned} /></div>}
        </div>
      </div>
    </aside>
  );
}
