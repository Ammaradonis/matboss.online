import { useEffect, useState } from 'react';
import type { TimeSlot } from '../types';
import { SCHEDULE_TIMEZONE } from './bookingRules';

export type TimeZoneSource = 'ip' | 'browser' | 'manual' | 'default';

export interface VisitorTimeZone {
  timeZone: string;
  source: TimeZoneSource;
}

export interface VisitorTimeZoneState extends VisitorTimeZone {
  detected: boolean;
}

const DETECT_ENDPOINT = '/.netlify/functions/visitor-timezone';
const DETECT_TIMEOUT_MS = 2500;
const OVERRIDE_KEY = 'matboss_visitor_timezone';

export const COMMON_TIME_ZONES = [
  'Pacific/Honolulu',
  'America/Anchorage',
  'America/Los_Angeles',
  'America/Phoenix',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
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

export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function getBrowserTimeZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(tz) ? tz : null;
  } catch {
    return null;
  }
}

// ─── zone math ────────────────────────────────────────────────────────────────

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateStr: string; // YYYY-MM-DD
  time24: string; // HH:MM
}

export function getZonedParts(date: Date, timeZone: string): ZonedParts {
  const values: Record<string, number> = {};
  for (const part of partsFormatter(timeZone).formatToParts(date)) {
    if (part.type !== 'literal') values[part.type] = Number(part.value);
  }
  const hour = (values.hour ?? 0) % 24;
  const minute = values.minute ?? 0;
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour,
    minute,
    second: values.second ?? 0,
    dateStr: `${values.year}-${pad(values.month)}-${pad(values.day)}`,
    time24: `${pad(hour)}:${pad(minute)}`,
  };
}

function offsetMs(date: Date, timeZone: string): number {
  const p = getZonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - (date.getTime() - date.getUTCMilliseconds());
}

/** Wall-clock time in `timeZone` → the actual instant. Two passes handle DST changes. */
export function zonedTimeToDate(dateStr: string, time24: string, timeZone: string): Date {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [h, mi] = time24.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const first = guess - offsetMs(new Date(guess), timeZone);
  return new Date(guess - offsetMs(new Date(first), timeZone));
}

export function formatUtcOffset(date: Date, timeZone: string): string {
  const minutes = Math.round(offsetMs(date, timeZone) / 60000);
  const abs = Math.abs(minutes);
  return `${minutes < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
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

export function scheduleSlotStart(slot: Pick<TimeSlot, 'slot_date' | 'start_time'>): Date {
  return zonedTimeToDate(slot.slot_date, slot.start_time, SCHEDULE_TIMEZONE);
}

export function toVisitorSlot(slot: TimeSlot, visitorTimeZone: string): VisitorSlot {
  const startsAt = scheduleSlotStart(slot);
  const endsAt = zonedTimeToDate(slot.slot_date, slot.end_time, SCHEDULE_TIMEZONE);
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

async function fetchIpTimeZone(): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), DETECT_TIMEOUT_MS);
  try {
    // Never reuse a stored answer: the zone has to come from this visit's IP.
    const res = await fetch(DETECT_ENDPOINT, {
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { timezone?: unknown };
    return isValidTimeZone(data.timezone) ? data.timezone : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

let detection: Promise<VisitorTimeZone> | null = null;

/** Resolves once per page load: the IP-derived zone, else the browser's, else the schedule's. */
export function detectVisitorTimeZone(): Promise<VisitorTimeZone> {
  if (!detection) {
    detection = fetchIpTimeZone().then((ipZone): VisitorTimeZone => {
      if (ipZone) return { timeZone: ipZone, source: 'ip' };
      const browserZone = getBrowserTimeZone();
      if (browserZone) return { timeZone: browserZone, source: 'browser' };
      return { timeZone: SCHEDULE_TIMEZONE, source: 'default' };
    });
  }
  return detection;
}

// Shared store so every widget on the page shows the same zone, including a manual override.
let current: VisitorTimeZoneState = {
  timeZone: getBrowserTimeZone() ?? SCHEDULE_TIMEZONE,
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
