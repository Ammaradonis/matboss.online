// Time-zone arithmetic shared by the browser and the Netlify functions.
// Pure Intl-based helpers with no React or browser-only dependencies.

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

/**
 * Every instant at which `time24` reads on the wall clock in `timeZone` on `dateStr`, earliest first.
 *
 * Normally one. On the autumn fall-back there are two: 01:30 happens once at the
 * summer offset and again an hour later at the winter offset, so a 25-hour day has
 * two separate 01:30 slots and both are real. On the spring-forward gap there are
 * none, and the single candidate is returned so callers still get a usable instant.
 */
export function zonedTimeInstants(dateStr: string, time24: string, timeZone: string): Date[] {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [h, mi] = time24.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  if (!Number.isFinite(guess)) {
    // Handed a date or time we cannot read. Returning an Invalid Date would surface
    // much later as "Invalid time value" from Intl, far from the real cause, so the
    // bad input is reported here instead.
    console.error(`zonedTimeInstants: unreadable date/time (${dateStr} ${time24} ${timeZone})`);
    return [new Date(NaN)];
  }
  // Probe both sides of a transition rather than assuming today's UTC offset.
  const offsets = new Set([-1, 0, 1].map(days => offsetMs(new Date(guess + days * 86_400_000), timeZone)));
  const matches = [...offsets].map(offset => new Date(guess - offset)).filter(date => {
    const parts = getZonedParts(date, timeZone);
    return parts.dateStr === dateStr && parts.time24 === time24;
  }).sort((a, b) => a.getTime() - b.getTime());
  if (matches.length) return matches;
  const first = guess - offsetMs(new Date(guess), timeZone);
  const resolved = new Date(guess - offsetMs(new Date(first), timeZone));
  if (Number.isNaN(resolved.getTime())) {
    console.error(`zonedTimeInstants: could not resolve (${dateStr} ${time24} ${timeZone})`);
    return [new Date(guess)];
  }
  return [resolved];
}

/** Repeated wall times use their earlier occurrence; nonexistent times round-trip differently. */
export function zonedTimeToDate(dateStr: string, time24: string, timeZone: string): Date {
  return zonedTimeInstants(dateStr, time24, timeZone)[0];
}

export function formatUtcOffset(date: Date, timeZone: string): string {
  const minutes = Math.round(offsetMs(date, timeZone) / 60000);
  const abs = Math.abs(minutes);
  return `${minutes < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
