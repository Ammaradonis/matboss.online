import type { SlotFogState } from '../../lib/slotFog';

// Slot-state icons. Both are drawn in currentColor with a solid backing plate so
// the glyph keeps its contrast against the slot's own background - the owner asked
// for the icons not to cost readability, and a bare outline on a dark slot does.
//
// Locker  = taken (booked).   Eye = another visitor has it open (being viewed).

export function LockerIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden="true">
      <rect x="4" y="10" width="16" height="10" rx="2" fill="currentColor" fillOpacity="0.25" />
      <path strokeLinecap="round" d="M8 10V7a4 4 0 0 1 8 0v3" />
      <circle cx="12" cy="15" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function EyeIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" fill="currentColor" fillOpacity="0.35" />
    </svg>
  );
}

/**
 * The badge shown on a slot: a locker for taken, an eye for being viewed.
 * Rendered on its own line under the time so the time itself stays legible.
 */
export default function SlotStateBadge({ state, note }: { state: SlotFogState; note?: string | null }) {
  if (state === 'available') return null;
  const taken = state === 'booked';
  return (
    <span
      className={`mt-1 inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
        taken ? 'bg-black/45 text-amber-200' : 'bg-black/45 text-sky-200'
      }`}
    >
      {taken ? <LockerIcon className="h-3.5 w-3.5 text-amber-300" /> : <EyeIcon className="h-3.5 w-3.5 text-sky-300" />}
      <span>{note ?? (taken ? 'Taken' : 'Being viewed')}</span>
    </span>
  );
}
