import { useEffect, useState } from 'react';

// Demo academy clock. It runs in the visitor's own time zone, so every
// scenario on /demo reads as *their* academy — wherever they are.

export interface AcademyNow {
  iso: string;         // 2026-04-11T14:32:05-05:00
  hhmmss: string;      // 14:32:05
  hhmm: string;        // 14:32
  clock12: string;     // 2:32:05 PM
  clockShort: string;  // 2:32 PM
  dayOfWeek: string;   // Saturday
  shortDate: string;   // Apr 11
  fullDate: string;    // Saturday, April 11, 2026
  hour24: number;      // 14
  minute: number;      // 32
  weekdayIdx: number;  // 0=Sun..6=Sat
  tzLabel: string;     // CDT / EST / GMT+1
  frontDeskOpen: boolean;
  minutesUntilFrontDeskOpen: number; // 0 if currently open
  onTheMat: boolean;   // coaches are teaching (weekday evenings, Saturday mornings)
  isWeekend: boolean;
}

function parts(date: Date): AcademyNow {
  const pieces = new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false, weekday: 'long', timeZoneName: 'short',
  }).formatToParts(date);

  const get = (type: string) => pieces.find(p => p.type === type)?.value ?? '';

  const hour24 = Number(get('hour')) % 24;
  const minute = Number(get('minute'));
  const second = Number(get('second'));
  const weekday = get('weekday');
  const tzLabel = get('timeZoneName') || 'local';

  const weekdayMap: Record<string, number> = {
    Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3,
    Thursday: 4, Friday: 5, Saturday: 6,
  };
  const weekdayIdx = weekdayMap[weekday] ?? 0;
  const isWeekend = weekdayIdx === 0 || weekdayIdx === 6;

  // Front desk: Mon-Fri 9AM-8PM, Sat 9AM-4PM, Sun closed
  const openHour = 9;
  const closeHour = weekdayIdx === 6 ? 16 : weekdayIdx === 0 ? -1 : 20;
  const frontDeskOpen = closeHour > 0 && hour24 >= openHour && hour24 < closeHour;

  // Class blocks: weekdays 4PM-9PM, Saturday 9AM-1PM
  const onTheMat = weekdayIdx >= 1 && weekdayIdx <= 5
    ? hour24 >= 16 && hour24 < 21
    : weekdayIdx === 6 && hour24 >= 9 && hour24 < 13;

  let minutesUntilOpen = 0;
  if (!frontDeskOpen) {
    const nowOfWeekMin = weekdayIdx * 24 * 60 + hour24 * 60 + minute;
    for (let addDays = 0; addDays <= 7; addDays++) {
      const testDayIdx = (weekdayIdx + addDays) % 7;
      if (testDayIdx === 0) continue; // Sun closed
      const candidate = addDays === 0
        ? (hour24 < openHour ? testDayIdx * 24 * 60 + openHour * 60 - nowOfWeekMin : null)
        : (weekdayIdx + addDays) * 24 * 60 + openHour * 60 - nowOfWeekMin;
      if (candidate !== null && candidate > 0) {
        minutesUntilOpen = candidate;
        break;
      }
    }
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  const hhmmss = `${pad(hour24)}:${pad(minute)}:${pad(second)}`;
  const hhmm = `${pad(hour24)}:${pad(minute)}`;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = ((hour24 + 11) % 12) + 1;
  const clock12 = `${h12}:${pad(minute)}:${pad(second)} ${period}`;
  const clockShort = `${h12}:${pad(minute)} ${period}`;

  const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
  const fullDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  }).format(date);

  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  const approxUtc = new Date(Date.UTC(year, month - 1, day, hour24, minute, second));
  const offsetMin = Math.round((approxUtc.getTime() - date.getTime()) / 60000);
  const offsetH = Math.trunc(offsetMin / 60);
  const offsetM = Math.abs(offsetMin % 60);
  const offsetStr = `${offsetMin >= 0 ? '+' : '-'}${pad(Math.abs(offsetH))}:${pad(offsetM)}`;
  const iso = `${year}-${pad(month)}-${pad(day)}T${hhmmss}${offsetStr}`;

  return {
    iso, hhmmss, hhmm, clock12, clockShort, dayOfWeek: weekday, shortDate, fullDate,
    hour24, minute, weekdayIdx, tzLabel, frontDeskOpen,
    minutesUntilFrontDeskOpen: minutesUntilOpen, onTheMat, isWeekend,
  };
}

export function academyNow(): AcademyNow {
  return parts(new Date());
}

export function formatAcademyTimestamp(d: Date = new Date()): string {
  const p = parts(d);
  return `${p.hhmmss} ${p.tzLabel}`;
}

export function minutesToHuman(mins: number): string {
  if (mins <= 0) return 'now';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h < 24) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  const d = Math.floor(h / 24);
  const rh = h % 24;
  return rh > 0 ? `${d}d ${rh}h` : `${d}d`;
}

/** Reactive clock hook — updates every `tickMs` ms. */
export function useAcademyClock(tickMs = 1000): AcademyNow {
  const [now, setNow] = useState<AcademyNow>(() => academyNow());
  useEffect(() => {
    const iv = setInterval(() => setNow(academyNow()), tickMs);
    return () => clearInterval(iv);
  }, [tickMs]);
  return now;
}
