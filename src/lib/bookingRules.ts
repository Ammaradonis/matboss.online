import type { TimeSlot } from '../types';
import { isWithinPolicy, timeToMinutes, type BookingPolicy } from './availability';
import { getZonedParts, zonedTimeToDate } from './zonedTime';

export { slotPolicyError, type BookingPolicy } from './availability';

// Slots travel between the server and the browser in UTC (slot_date,
// start_time, end_time and the YYYYMMDDHHMM id). The schedule itself is kept in
// the zone chosen at /admin/availability-config, and each visitor sees slots in
// their own zone.
export const SLOT_TIMEZONE = 'UTC';

// Used until the server sends the schedule's own policy.
export const DEFAULT_BOOKING_POLICY: BookingPolicy = { min_notice_hours: 12, booking_window_days: 91 };

type SlotLike = Pick<TimeSlot, 'slot_date' | 'start_time' | 'is_booked'>;

// Deterministic numeric id: YYYYMMDDHHMM in the slot's wire zone (e.g. 202604151730).
export function encodeSlotId(dateStr: string, startTime: string): number {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [h, mi] = startTime.split(':').map(Number);
  return y * 100000000 + mo * 1000000 + d * 10000 + h * 100 + mi;
}

export function decodeSlotId(id: number): { dateStr: string; startTime: string } | null {
  if (!Number.isInteger(id) || id < 202001010000 || id > 209912312359) return null;
  const mi = id % 100;
  const h = Math.floor(id / 100) % 100;
  const d = Math.floor(id / 10000) % 100;
  const mo = Math.floor(id / 1000000) % 100;
  const y = Math.floor(id / 100000000);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return { dateStr: `${y}-${pad(mo)}-${pad(d)}`, startTime: `${pad(h)}:${pad(mi)}` };
}

/** A slot starting at `start`, written in `zone` (UTC unless an older page asked otherwise). */
export function toWireSlot(start: Date, durationMinutes: number, zone = SLOT_TIMEZONE): TimeSlot {
  const s = getZonedParts(start, zone);
  const e = getZonedParts(new Date(start.getTime() + durationMinutes * 60_000), zone);
  return { id: encodeSlotId(s.dateStr, s.time24), slot_date: s.dateStr, start_time: s.time24, end_time: e.time24, is_booked: false };
}

export function slotStartsAt(slot: Pick<TimeSlot, 'slot_date' | 'start_time'>, zone = SLOT_TIMEZONE): Date {
  return zonedTimeToDate(slot.slot_date, slot.start_time, zone);
}

/** End instant; a slot ending at midnight carries end_time 00:00 on the start's date. */
export function slotEndsAt(slot: Pick<TimeSlot, 'slot_date' | 'start_time' | 'end_time'>, zone = SLOT_TIMEZONE): Date {
  let minutes = timeToMinutes(slot.end_time) - timeToMinutes(slot.start_time);
  if (minutes <= 0) minutes += 24 * 60;
  return new Date(slotStartsAt(slot, zone).getTime() + minutes * 60_000);
}

export function isSlotBookable(slot: SlotLike, now = new Date(), policy = DEFAULT_BOOKING_POLICY): boolean {
  return !slot.is_booked && isWithinPolicy(slotStartsAt(slot), policy, now);
}

export function filterBookableSlots<T extends SlotLike>(slots: T[], now = new Date(), policy = DEFAULT_BOOKING_POLICY): T[] {
  return slots.filter((slot) => isSlotBookable(slot, now, policy));
}
