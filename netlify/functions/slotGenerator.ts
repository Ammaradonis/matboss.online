import type { TimeSlot } from '../../src/types';
import { bookableRange, isScheduledStart, slotStartsBetween, type AvailabilityConfig } from '../../src/lib/availability';
import { decodeSlotId, SLOT_TIMEZONE, toWireSlot } from '../../src/lib/bookingRules';
import { getZonedParts, zonedTimeToDate } from '../../src/lib/zonedTime';

// Pages loaded before slots moved to UTC still send and expect Pacific slots.
export const LEGACY_SLOT_TIMEZONE = 'America/Los_Angeles';

export function wireZone(format: unknown): string {
  return format === 'utc' ? SLOT_TIMEZONE : LEGACY_SLOT_TIMEZONE;
}

/** Bookable slots (notice and window applied) starting in the given calendar month of the wire zone. */
export function bookableSlotsForMonth(
  config: AvailabilityConfig, year: number, month: number, zone: string, now = new Date(),
): TimeSlot[] {
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const policy = bookableRange(config, now);
  const from = new Date(Math.max(zonedTimeToDate(first, '00:00', zone).getTime(), policy.from.getTime()));
  const to = new Date(Math.min(zonedTimeToDate(next, '00:00', zone).getTime(), policy.to.getTime()));
  if (from >= to) return [];
  return slotStartsBetween(config, from, to).map((start) => toWireSlot(start, config.slot_duration_minutes, zone));
}

/** The slot an id refers to, if the id is well formed (it may not be on the schedule). */
export function slotInstantFromId(id: number, zone: string): Date | null {
  const decoded = decodeSlotId(id);
  if (!decoded) return null;
  const start = zonedTimeToDate(decoded.dateStr, decoded.startTime, zone);
  const actual = getZonedParts(start, zone);
  return actual.dateStr === decoded.dateStr && actual.time24 === decoded.startTime ? start : null;
}

/** The scheduled slot an id refers to, or null when the schedule has no such slot. */
export function findSlotById(config: AvailabilityConfig, id: number, zone: string): { start: Date; slot: TimeSlot } | null {
  const start = slotInstantFromId(id, zone);
  if (!start || !isScheduledStart(config, start)) return null;
  return { start, slot: toWireSlot(start, config.slot_duration_minutes, zone) };
}
