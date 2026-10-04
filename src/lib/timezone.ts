import { useEffect, useState } from 'react';
import type { TimeSlot } from '../types';
import { slotEndsAt, slotStartsAt } from './bookingRules';
import { fetchVisitorGeo } from './visitorGeo';
import { formatUtcOffset, getZonedParts, isValidTimeZone } from './zonedTime';

export { formatUtcOffset, getZonedParts, isValidTimeZone, zonedTimeToDate, type ZonedParts } from './zonedTime';

export type TimeZoneSource = 'ip' | 'browser' | 'manual' | 'default';

export interface VisitorTimeZone {
  timeZone: string;
  source: TimeZoneSource;
}

export interface VisitorTimeZoneState extends VisitorTimeZone {
  detected: boolean;
}

const OVERRIDE_KEY = 'matboss_visitor_timezone';
// Shown when neither the IP lookup nor the browser reports a zone.
const DEFAULT_VISITOR_TIMEZONE = 'America/Los_Angeles';

export const COMMON_TIME_ZONES = [
  'Pacific/Honolulu',
  'America/Anchorage',
  'America/Los_Angeles',
  'America/Phoenix',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Indiana/Indianapolis',
  'America/Indiana/Knox',
  'America/Detroit',
  'America/Menominee',
  'America/Kentucky/Louisville',
  'America/Boise',
  'America/North_Dakota/Beulah',
  'America/Adak',
  'America/Halifax',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Vienna',
  'Europe/Athens',
  'Africa/Johannesburg',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Perth',
  'Australia/Sydney',
  'Pacific/Auckland',
];

const pad = (n: number) => String(n).padStart(2, '0');

export function getBrowserTimeZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(tz) ? tz : null;
  } catch {
    return null;
  }
}

// ─── display helpers ──────────────────────────────────────────────────────────

/** "17:30" → "5:30 PM" */
export function formatClock(time24: string): string {
  const [h, m] = time24.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function formatZonedClock(date: Date, timeZone: string): string {
  return formatClock(getZonedParts(date, timeZone).time24);
}

/** Formats a calendar date string without letting the browser's own zone shift it. */
export function formatDateLabel(dateStr: string, options: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
}

export function formatHumanDateTime(date: Date, timeZone: string): string {
  const p = getZonedParts(date, timeZone);
  const day = formatDateLabel(p.dateStr, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  return `${day} at ${formatClock(p.time24)}`;
}

function zoneName(timeZone: string, date: Date, style: 'long' | 'short'): string {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: style })
      .formatToParts(date)
      .find((part) => part.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '';
  }
}

export function describeTimeZone(timeZone: string, date = new Date()) {
  const city = timeZone === 'UTC' || timeZone.startsWith('Etc/')
    ? 'UTC'
    : (timeZone.split('/').pop() ?? timeZone).replace(/_/g, ' ');
  return {
    city,
    longName: zoneName(timeZone, date, 'long') || timeZone,
    shortName: zoneName(timeZone, date, 'short') || timeZone,
  };
}

// ─── schedule slots in the visitor's zone ─────────────────────────────────────

export interface VisitorSlot extends TimeSlot {
  startsAt: Date;
  endsAt: Date;
  localDate: string; // YYYY-MM-DD in the visitor's zone
  localStart: string; // HH:MM in the visitor's zone
  localEnd: string;
}

export function toVisitorSlot(slot: TimeSlot, visitorTimeZone: string): VisitorSlot {
  const startsAt = slotStartsAt(slot);
  const endsAt = slotEndsAt(slot);
  const start = getZonedParts(startsAt, visitorTimeZone);
  return {
    ...slot,
    startsAt,
    endsAt,
    localDate: start.dateStr,
    localStart: start.time24,
    localEnd: getZonedParts(endsAt, visitorTimeZone).time24,
  };
}

// ─── detection (IP first, then the browser) ──────────────────────────────────

function readOverride(): string | null {
  try {
    const value = window.sessionStorage.getItem(OVERRIDE_KEY);
    return isValidTimeZone(value) ? value : null;
  } catch {
    return null;
  }
}

function writeOverride(value: string | null): void {
  try {
    if (value) window.sessionStorage.setItem(OVERRIDE_KEY, value);
    else window.sessionStorage.removeItem(OVERRIDE_KEY);
  } catch {
    // storage unavailable: the choice just won't survive a reload
  }
}

// Same clock if the UTC offsets match now and half a year from now (covers both DST seasons).
function sameClock(a: string, b: string): boolean {
  const later = new Date(Date.now() + 182 * 86_400_000);
  return [new Date(), later].every((date) => formatUtcOffset(date, a) === formatUtcOffset(date, b));
}

async function fetchIpTimeZone(): Promise<string | null> {
  const geo = await fetchVisitorGeo();
  const zone = geo?.timezone;
  if (!isValidTimeZone(zone)) return null;
  // In a state that spans several zones, an IP can land on the wrong side of the line;
  // the device's own clock knows which side the visitor is on.
  const browserZone = getBrowserTimeZone();
  const zones = Array.isArray(geo?.stateZones) ? geo.stateZones.filter(isValidTimeZone) : [];
  if (browserZone && !sameClock(browserZone, zone) && zones.some((z) => sameClock(z, browserZone))) return browserZone;
  return zone;
}

let detection: Promise<VisitorTimeZone> | null = null;

/** Resolves once per page load: the IP-derived zone, else the browser's, else the schedule's. */
export function detectVisitorTimeZone(): Promise<VisitorTimeZone> {
  if (!detection) {
    detection = fetchIpTimeZone().then((ipZone): VisitorTimeZone => {
      if (ipZone) return { timeZone: ipZone, source: 'ip' };
      const browserZone = getBrowserTimeZone();
      if (browserZone) return { timeZone: browserZone, source: 'browser' };
      return { timeZone: DEFAULT_VISITOR_TIMEZONE, source: 'default' };
    });
  }
  return detection;
}

// Shared store so every widget on the page shows the same zone, including a manual override.
let current: VisitorTimeZoneState = {
  timeZone: getBrowserTimeZone() ?? DEFAULT_VISITOR_TIMEZONE,
  source: 'browser',
  detected: false,
};
const listeners = new Set<(state: VisitorTimeZoneState) => void>();
let started = false;

function publish(next: VisitorTimeZoneState): void {
  current = next;
  listeners.forEach((listener) => listener(next));
}

function startDetection(): void {
  if (started) return;
  started = true;
  const override = readOverride();
  if (override) {
    publish({ timeZone: override, source: 'manual', detected: true });
    return;
  }
  void detectVisitorTimeZone().then((result) => {
    if (current.source !== 'manual') publish({ ...result, detected: true });
  });
}

export function setVisitorTimeZone(timeZone: string): void {
  if (!isValidTimeZone(timeZone)) return;
  writeOverride(timeZone);
  publish({ timeZone, source: 'manual', detected: true });
}

export function resetVisitorTimeZone(): void {
  writeOverride(null);
  void detectVisitorTimeZone().then((result) => publish({ ...result, detected: true }));
}

export function useVisitorTimeZone(): VisitorTimeZoneState {
  const [state, setState] = useState(current);
  useEffect(() => {
    listeners.add(setState);
    startDetection();
    setState(current);
    return () => {
      listeners.delete(setState);
    };
  }, []);
  return state;
}

export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
