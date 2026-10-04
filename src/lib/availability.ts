import { getZonedParts, isValidTimeZone, zonedTimeInstants, zonedTimeToDate } from './zonedTime';

// The booking schedule, edited at /admin/availability-config. Weekly hours and
// blackout dates are written in the schedule's own time zone; slots are
// produced as exact instants, so every visitor sees them in their own zone.
// Shared by the Netlify functions (live slots) and the admin page (preview).

export const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
export type DayKey = (typeof DAY_KEYS)[number];

export interface TimeBlock {
  start: string; // HH:MM
  end: string; // HH:MM, or 24:00 for midnight
}

export interface DaySchedule {
  enabled: boolean;
  blocks: TimeBlock[];
}

export interface BookingPolicy {
  min_notice_hours: number;
  booking_window_days: number;
}

/** standard: open times and confirmed activity only. fomo: adds live demand, scarcity and anonymised recent bookings. */
export type CalendarStyle = 'standard' | 'fomo';
export const CALENDAR_STYLES: CalendarStyle[] = ['fomo', 'standard'];

export interface AvailabilityConfig extends BookingPolicy {
  timezone: string;
  calendar_style: CalendarStyle;
  /**
   * FOMO style only: show the fabricated social-proof lines and slot labels.
   * They are invented in the visitor's browser, so this is the per-deployment
   * switch for them; MATBOSS_SYNTHETIC_PROOF=off overrides it site-wide.
   */
  synthetic_proof: boolean;
  /**
   * FOMO style only: the share of each day's slots presented as taken, as a
   * percentage. The schedule only yields about 8-10 slots a day, so this is what
   * makes an empty week read as a busy one. Bounded, and always subject to
   * fog_min_available below.
   */
  fog_density_percent: number;
  /**
   * FOMO style only: how many slots on a day must stay genuinely bookable. Without
   * a floor a day can be fogged down to nothing clickable, which reads as a broken
   * page rather than a busy one.
   */
  fog_min_available: number;
  slot_duration_minutes: number;
  weekly_schedule: Record<DayKey, DaySchedule>;
  blackout_dates: string[]; // YYYY-MM-DD in the schedule's zone
}

export const SLOT_DURATIONS = [15, 20, 30, 45, 60, 90, 120];

const MINUTE = 60_000;
const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function dayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function isDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return addDays(value, 0) === value;
}

// ─── validation ───────────────────────────────────────────────────────────────

type Parsed = { ok: true; config: AvailabilityConfig } | { ok: false; error: string };

const START_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const END_TIME = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;

function wholeNumber(value: unknown, min: number, max: number): number | null {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** Checks an edited schedule and returns it normalized (blocks sorted, dates deduplicated). */
export function parseAvailabilityConfig(input: unknown): Parsed {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, any>;
  if (!isValidTimeZone(raw.timezone)) return { ok: false, error: 'Choose a valid time zone.' };

  const duration = wholeNumber(raw.slot_duration_minutes, 5, 240);
  if (duration === null) return { ok: false, error: 'Slot length must be between 5 and 240 minutes.' };
  const window = wholeNumber(raw.booking_window_days, 1, 365);
  if (window === null) return { ok: false, error: 'Booking window must be between 1 and 365 days.' };
  const notice = wholeNumber(raw.min_notice_hours ?? 12, 0, 720);
  if (notice === null) return { ok: false, error: 'Minimum notice must be between 0 and 720 hours.' };

  // Fog settings are bounded so a typo cannot fog a day to nothing or leave it
  // wide open. Defaults match the shipped behaviour.
  const fogDensity = wholeNumber(raw.fog_density_percent ?? 70, 40, 95);
  if (fogDensity === null) return { ok: false, error: 'Fog density must be between 40 and 95 percent.' };
  const fogMinAvailable = wholeNumber(raw.fog_min_available ?? 3, 1, 6);
  if (fogMinAvailable === null) return { ok: false, error: 'Open slots per day must be between 1 and 6.' };

  const weekly = {} as Record<DayKey, DaySchedule>;
  for (const key of DAY_KEYS) {
    const day = raw.weekly_schedule?.[key];
    const blocks: TimeBlock[] = [];
    const label = key[0].toUpperCase() + key.slice(1);
    if (day?.blocks !== undefined && !Array.isArray(day.blocks)) return { ok: false, error: `${label}: hours are malformed.` };
    for (const block of day?.blocks ?? []) {
      if (!START_TIME.test(block?.start) || !END_TIME.test(block?.end)) {
        return { ok: false, error: `${label}: use times like 09:00 and 17:30.` };
      }
      if (timeToMinutes(block.end) <= timeToMinutes(block.start)) {
        return { ok: false, error: `${label}: each block must end after it starts (${block.start}–${block.end}).` };
      }
      blocks.push({ start: block.start, end: block.end });
    }
    if (blocks.length > 12) return { ok: false, error: `${label}: at most 12 blocks per day.` };
    blocks.sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
    for (let i = 1; i < blocks.length; i++) {
      if (timeToMinutes(blocks[i].start) < timeToMinutes(blocks[i - 1].end)) {
        return { ok: false, error: `${label}: ${blocks[i - 1].start}–${blocks[i - 1].end} overlaps ${blocks[i].start}–${blocks[i].end}.` };
      }
    }
    weekly[key] = { enabled: day?.enabled === true, blocks };
  }

  const dates = Array.isArray(raw.blackout_dates) ? raw.blackout_dates : [];
  if (dates.length > 500) return { ok: false, error: 'At most 500 blackout dates.' };
  if (!dates.every(isDateString)) return { ok: false, error: 'Blackout dates must be real dates (YYYY-MM-DD).' };

  return {
    ok: true,
    config: {
      timezone: raw.timezone,
      calendar_style: raw.calendar_style === 'standard' ? 'standard' : 'fomo',
      // A schedule saved before this setting existed keeps the FOMO behaviour it had.
      synthetic_proof: raw.synthetic_proof === undefined ? true : raw.synthetic_proof === true,
      fog_density_percent: fogDensity,
      fog_min_available: fogMinAvailable,
      slot_duration_minutes: duration,
      booking_window_days: window,
      min_notice_hours: notice,
      weekly_schedule: weekly,
      blackout_dates: [...new Set(dates as string[])].sort(),
    },
  };
}

// ─── slots ────────────────────────────────────────────────────────────────────

/** Every slot start in [from, to), read from the weekly hours in the schedule's zone. */
export function slotStartsBetween(config: AvailabilityConfig, from: Date, to: Date): Date[] {
  const zone = config.timezone;
  const duration = config.slot_duration_minutes;
  const blackout = new Set(config.blackout_dates);
  const lastDay = getZonedParts(new Date(to.getTime() + DAY), zone).dateStr;
  const starts = new Map<number, Date>();

  for (let day = getZonedParts(new Date(from.getTime() - DAY), zone).dateStr; day <= lastDay; day = addDays(day, 1)) {
    if (blackout.has(day)) continue;
    const schedule = config.weekly_schedule[DAY_KEYS[dayOfWeek(day)]];
    if (!schedule?.enabled) continue;
    for (const block of schedule.blocks) {
      const end = timeToMinutes(block.end);
      for (let m = timeToMinutes(block.start); m + duration <= end; m += duration) {
        const time = minutesToTime(m);
        // On the autumn fall-back a wall time happens twice, an hour apart; both are
        // real slots, so the 25-hour day keeps all of its hours. In spring a skipped
        // wall time never round-trips and is dropped: there is no such slot.
        for (const start of zonedTimeInstants(day, time, zone)) {
          const actual = getZonedParts(start, zone);
          if (actual.dateStr !== day || actual.time24 !== time) continue;
          if (start >= from && start < to) starts.set(start.getTime(), start);
        }
      }
    }
  }
  return [...starts.values()].sort((a, b) => a.getTime() - b.getTime());
}

/** True when the slot starting at `start` is part of the schedule. */
export function isScheduledStart(config: AvailabilityConfig, start: Date): boolean {
  return slotStartsBetween(config, start, new Date(start.getTime() + 1)).length === 1;
}

/** The window in which slots can be booked right now. */
export function bookableRange(policy: BookingPolicy, now = new Date()): { from: Date; to: Date } {
  return {
    from: new Date(now.getTime() + policy.min_notice_hours * 60 * MINUTE),
    to: new Date(now.getTime() + policy.booking_window_days * DAY),
  };
}

export function isWithinPolicy(start: Date, policy: BookingPolicy, now = new Date()): boolean {
  const { from, to } = bookableRange(policy, now);
  return start >= from && start < to;
}

export function slotPolicyError(policy: BookingPolicy): string {
  return policy.min_notice_hours > 0
    ? `Time slots must be booked at least ${policy.min_notice_hours} hours in advance and within the next ${policy.booking_window_days} days. Please choose another time.`
    : `Time slots must be booked within the next ${policy.booking_window_days} days. Please choose another time.`;
}

// ─── switching the schedule's zone ────────────────────────────────────────────

/**
 * Re-expresses the weekly hours in another zone so the real availability stays
 * the same, using the coming week's UTC offsets. Blocks that cross midnight in
 * the new zone are split across the two days. Blackout dates are kept as-is.
 */
export function convertSchedule(config: AvailabilityConfig, timezone: string, now = new Date()): AvailabilityConfig {
  const byDay = new Map<DayKey, Array<[number, number]>>(DAY_KEYS.map((key) => [key, []]));
  const today = getZonedParts(now, config.timezone).dateStr;

  DAY_KEYS.forEach((key, dow) => {
    const schedule = config.weekly_schedule[key];
    if (!schedule.enabled) return;
    const date = addDays(today, (dow - dayOfWeek(today) + 7) % 7);
    for (const block of schedule.blocks) {
      const startsAt = zonedTimeToDate(date, block.start, config.timezone);
      const endMinutes = timeToMinutes(block.end);
      const endsAt = endMinutes === 1440
        ? zonedTimeToDate(addDays(date, 1), '00:00', config.timezone)
        : zonedTimeToDate(date, block.end, config.timezone);
      const s = getZonedParts(startsAt, timezone);
      const e = getZonedParts(endsAt, timezone);
      const startDay = DAY_KEYS[dayOfWeek(s.dateStr)];
      const sMin = s.hour * 60 + s.minute;
      const eMin = e.hour * 60 + e.minute;
      if (e.dateStr === s.dateStr) {
        byDay.get(startDay)!.push([sMin, eMin]);
      } else {
        byDay.get(startDay)!.push([sMin, 1440]);
        if (eMin > 0) byDay.get(DAY_KEYS[dayOfWeek(e.dateStr)])!.push([0, eMin]);
      }
    }
  });

  const weekly = {} as Record<DayKey, DaySchedule>;
  for (const key of DAY_KEYS) {
    const merged: Array<[number, number]> = [];
    for (const [start, end] of byDay.get(key)!.sort((a, b) => a[0] - b[0])) {
      const last = merged[merged.length - 1];
      if (last && start <= last[1]) last[1] = Math.max(last[1], end);
      else merged.push([start, end]);
    }
    weekly[key] = {
      enabled: merged.length > 0,
      blocks: merged.map(([start, end]) => ({ start: minutesToTime(start), end: minutesToTime(end) })),
    };
  }
  return { ...config, timezone, weekly_schedule: weekly };
}
