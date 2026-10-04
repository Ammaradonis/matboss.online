// The availability "fog": each real slot is randomly presented as booked, being
// viewed, or available, so an empty calendar reads as a busy one.
//
// ─── WHAT IS AND IS NOT INVENTED HERE ────────────────────────────────────────
// The SLOTS ARE REAL. Only their state is fabricated. A slot shown "available"
// is genuinely bookable and the server will accept it; a slot shown booked or
// being viewed is one the server would have accepted, presented as taken. Nothing
// in this file invents a time, so no booking can fail with "not on the schedule".
//
// The states are deterministic: the same visitor sees the same grid until they
// come back from a different IP, and the whole grid re-rolls once per epoch
// (see visitorProfile: 180 days). That is what makes revisits look plausible
// instead of either frozen or obviously reshuffling on every render.
// ─────────────────────────────────────────────────────────────────────────────

export type SlotFogState = 'available' | 'viewing' | 'booked';

export interface FogOptions {
  /** Opaque per-visitor seed, stable for the visit. */
  visitorKey: string;
  /** Rotates the whole grid; see VISITOR_EPOCH_DAYS. */
  epoch: number;
  /** Share of slots that should be unavailable, 0..1. */
  density?: number;
  /** Never fog a day below this many genuinely bookable slots. */
  minAvailablePerDay?: number;
}

const DEFAULT_DENSITY = 0.7;
const DEFAULT_MIN_AVAILABLE = 3;
/** Viewing is the rarer state: most unavailable slots read as booked. */
const VIEWING_SHARE = 0.25;

/** FNV-1a, 32-bit. Small, fast and stable across engines. */
function hash32(text: string, seed: number): number {
  let hash = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

/** A stable 0..1 value for one (visitor, epoch, month, date, slot) tuple. */
export function fogRoll(visitorKey: string, epoch: number, dateStr: string, slotId: number): number {
  const base = hash32(`${visitorKey}|${epoch}`, 0x9e3779b9);
  const byDay = hash32(dateStr, base);
  return hash32(String(slotId), byDay) / 0xffffffff;
}

/**
 * The presented state of every slot, given the real slots grouped by the
 * visitor's local date.
 *
 * The floor is applied per day, so a day can look busy but never be dead: if the
 * dice would take every slot, the lowest-rolling slots are handed back until
 * `minAvailablePerDay` remain. Without that floor the calendar can show nothing
 * bookable at all, which reads as a broken page rather than a busy one.
 */
export function fogSlotsByDay(
  slotsByDate: Record<string, number[]>,
  { visitorKey, epoch, density = DEFAULT_DENSITY, minAvailablePerDay = DEFAULT_MIN_AVAILABLE }: FogOptions,
): Record<string, Record<number, SlotFogState>> {
  const result: Record<string, Record<number, SlotFogState>> = {};

  for (const [dateStr, slotIds] of Object.entries(slotsByDate)) {
    const rolls = slotIds.map((slotId) => ({ slotId, roll: fogRoll(visitorKey, epoch, dateStr, slotId) }));

    // Unavailable slots are decided first; the rest stay available.
    const unavailable = rolls.filter((entry) => entry.roll < density).length;
    const keep = Math.min(minAvailablePerDay, slotIds.length);
    const allowed = Math.max(0, Math.min(unavailable, slotIds.length - keep));
    // Highest rolls go unavailable first, so the slots that survive the floor are
    // the ones that rolled closest to available - stable, not arbitrary.
    const ranked = [...rolls].sort((a, b) => b.roll - a.roll);

    const state: Record<number, SlotFogState> = {};
    ranked.forEach((entry, index) => {
      if (index >= allowed) {
        state[entry.slotId] = 'available';
        return;
      }
      // Within the unavailable set, the lower rolls read as "being viewed".
      state[entry.slotId] = entry.roll < density * VIEWING_SHARE ? 'viewing' : 'booked';
    });
    result[dateStr] = state;
  }

  return result;
}

/** One slot's state, without building the whole grid. */
export function fogSlotState(
  dateStr: string,
  slotId: number,
  options: FogOptions & { sameDaySlotIds?: number[] },
): SlotFogState {
  if (options.sameDaySlotIds) {
    const grid = fogSlotsByDay({ [dateStr]: options.sameDaySlotIds }, options)[dateStr];
    return grid?.[slotId] ?? 'available';
  }
  return fogRoll(options.visitorKey, options.epoch, dateStr, slotId) < (options.density ?? DEFAULT_DENSITY) ? 'booked' : 'available';
}

/** How many of a day's slots the visitor can genuinely book. */
export function countAvailable(states: Record<number, SlotFogState>): number {
  return Object.values(states).filter((value) => value === 'available').length;
}
