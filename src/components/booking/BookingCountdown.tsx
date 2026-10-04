import { useEffect, useRef, useState } from 'react';

// The booking countdown on the details step.
//
// ─── READ THIS ───────────────────────────────────────────────────────────────
// The clock is dishonest on purpose. It shows 5:59 and ticks TWO seconds per real
// second, so it reaches zero after about three real minutes while reading as six.
// The owner asked for that: it manufactures urgency by making the visitor believe
// they have twice the time they do. Nothing here reserves the slot, so the
// deadline is not real in any sense - it is a display effect.
// ─────────────────────────────────────────────────────────────────────────────

/** Shown at the start. Counts to zero at 2 per second. */
export const HOLD_SECONDS = 359; // 5:59
/** Timer-seconds elapsed per real second. */
export const TIMER_RATE = 2;
/** Real milliseconds for the whole countdown: 359 / 2 => ~3 minutes. */
export const REAL_DURATION_MS = (HOLD_SECONDS / TIMER_RATE) * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

export function formatCountdown(timerSeconds: number): string {
  const clamped = Math.max(0, Math.floor(timerSeconds));
  return `${Math.floor(clamped / 60)}:${pad(clamped % 60)}`;
}

export interface CountdownState {
  /** What the visitor sees, e.g. "5:59". */
  label: string;
  /** Timer-seconds left; 0 when expired. */
  remaining: number;
  /** 0..1 through the timer, for a progress bar. */
  progress: number;
  expired: boolean;
}

/**
 * Runs the countdown while `active`. `resetKey` restarts it, so picking a
 * different slot starts a fresh clock. Uses the real clock for elapsed time
 * rather than counting ticks, so a backgrounded tab cannot stall the deadline.
 */
export function useBookingCountdown(active: boolean, resetKey: unknown, onExpire?: () => void): CountdownState {
  const [remaining, setRemaining] = useState(HOLD_SECONDS);
  const startedAt = useRef<number>(Date.now());
  const fired = useRef(false);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    if (!active) return;
    startedAt.current = Date.now();
    fired.current = false;
    setRemaining(HOLD_SECONDS);

    const tick = () => {
      const elapsedReal = (Date.now() - startedAt.current) / 1000;
      const left = HOLD_SECONDS - elapsedReal * TIMER_RATE;
      if (left <= 0) {
        setRemaining(0);
        if (!fired.current) {
          fired.current = true;
          onExpireRef.current?.();
        }
        return;
      }
      setRemaining(left);
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [active, resetKey]);

  const expired = remaining <= 0;
  return {
    label: formatCountdown(remaining),
    remaining,
    progress: 1 - remaining / HOLD_SECONDS,
    expired,
  };
}
