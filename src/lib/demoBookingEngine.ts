import type {
  DemoActiveFilters,
  DemoBookingConfig,
  DemoBookingRecord,
  DemoClassSlotRule,
  DemoDayRule,
  DemoTimeSlot,
  DemoWeekday,
  DerivedFilterOptions,
  MonthSlotResult,
} from '../types/demoBooking';
import { DEMO_WEEKDAY_ORDER } from './demoBookingConstants';

// ─── storage keys ─────────────────────────────────────────────────────────────

const CONFIG_KEY = 'matboss:ultimate-demo:v1';
const BOOKINGS_KEY = 'matboss:ultimate-demo-bookings:v1';

// ─── small utilities ──────────────────────────────────────────────────────────

const WEEKDAY_FROM_DOW: readonly DemoWeekday[] = [
  'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday',
];

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function weekdayOf(d: Date): DemoWeekday {
  return WEEKDAY_FROM_DOW[d.getDay()];
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readJSON<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // demo only — ignore quota/serialization errors
  }
}

// ─── default seed ─────────────────────────────────────────────────────────────

type SeedSlot = [
  startTime: string,
  endTime: string,
  classType: string,
  instructor: string,
  ageGroup: string,
  customAudience: string,
];

const SEED_WEEK: Record<DemoWeekday, { enabled: boolean; slots: SeedSlot[] }> = {
  monday: {
    enabled: true,
    slots: [
      ['18:00', '19:00', 'BJJ Fundamentals', 'Coach Rivera', 'Adults', ''],
      ['19:00', '20:00', 'MMA', 'Coach Rivera', 'Adults', ''],
    ],
  },
  tuesday: {
    enabled: true,
    slots: [
      ['16:30', '17:30', 'Kids Martial Arts', 'Coach Tran', 'Kids', ''],
      ['18:30', '19:30', 'Muay Thai', 'Coach Diaz', 'Adults', ''],
    ],
  },
  wednesday: {
    enabled: true,
    slots: [
      ['18:00', '19:30', 'BJJ Advanced', 'Coach Rivera', 'Adults', 'Competitors'],
    ],
  },
  thursday: {
    enabled: true,
    slots: [
      ['17:00', '18:00', "Women's Self-Defense", 'Coach Park', 'Adults', 'Women'],
    ],
  },
  friday: {
    enabled: true,
    slots: [
      ['18:00', '19:30', 'Law Enforcement Defensive Tactics', 'Coach Rivera', 'Adults', 'Law Enforcement'],
    ],
  },
  saturday: {
    enabled: true,
    slots: [
      ['10:00', '11:00', 'Family Class', 'Coach Tran', 'Family', 'All Ages'],
      ['11:30', '12:30', 'Firefighter Conditioning', 'Coach Diaz', 'Adults', 'Firefighters'],
    ],
  },
  sunday: { enabled: false, slots: [] },
};

function slotFromSeed([startTime, endTime, classType, instructor, ageGroup, customAudience]: SeedSlot): DemoClassSlotRule {
  return {
    id: uid('rule'),
    startTime,
    endTime,
    classType,
    instructor,
    ageGroup,
    customAudience,
    isDraft: false,
  };
}

export function getDefaultConfig(): DemoBookingConfig {
  const weeklyRules = {} as Record<DemoWeekday, DemoDayRule>;
  for (const wd of DEMO_WEEKDAY_ORDER) {
    const seed = SEED_WEEK[wd];
    weeklyRules[wd] = { enabled: seed.enabled, slots: seed.slots.map(slotFromSeed) };
  }
  return {
    schoolName: 'Your Academy',
    timeZone: 'America/Los_Angeles',
    weeklyRules,
  };
}

// ─── config persistence ───────────────────────────────────────────────────────

function normalizeConfig(input: DemoBookingConfig | null | undefined): DemoBookingConfig {
  if (!input || typeof input !== 'object' || !input.weeklyRules) return getDefaultConfig();
  const weeklyRules = { ...input.weeklyRules } as Record<DemoWeekday, DemoDayRule>;
  for (const wd of DEMO_WEEKDAY_ORDER) {
    if (!weeklyRules[wd]) weeklyRules[wd] = { enabled: false, slots: [] };
  }
  return {
    // Older builds saved a city-specific default name; swap it for the neutral one.
    schoolName: input.schoolName === 'Alameda Combat Academy' ? 'Your Academy' : input.schoolName ?? '',
    timeZone: input.timeZone || 'America/Los_Angeles',
    weeklyRules,
  };
}

export function loadConfig(): DemoBookingConfig {
  return normalizeConfig(readJSON<DemoBookingConfig | null>(CONFIG_KEY, null));
}

export function saveConfig(config: DemoBookingConfig): void {
  writeJSON(CONFIG_KEY, config);
}

// ─── booking persistence ──────────────────────────────────────────────────────

export function loadBookings(): DemoBookingRecord[] {
  const value = readJSON<DemoBookingRecord[]>(BOOKINGS_KEY, []);
  return Array.isArray(value) ? value : [];
}

export function saveBooking(record: DemoBookingRecord): void {
  const existing = loadBookings();
  existing.push(record);
  writeJSON(BOOKINGS_KEY, existing);
}

// ─── rule construction ────────────────────────────────────────────────────────

export function newSlotRule(): DemoClassSlotRule {
  return {
    id: uid('rule'),
    startTime: '18:00',
    endTime: '19:00',
    classType: 'BJJ',
    instructor: '',
    ageGroup: 'Adults',
    customAudience: '',
    isDraft: true,
  };
}

// ─── derived options ──────────────────────────────────────────────────────────

function dedupeSorted(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of list) {
    const trimmed = v.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

export function getDerivedFilterOptions(config: DemoBookingConfig): DerivedFilterOptions {
  const buckets = { classType: [] as string[], instructor: [] as string[], ageGroup: [] as string[], customAudience: [] as string[] };
  for (const wd of DEMO_WEEKDAY_ORDER) {
    const day = config.weeklyRules[wd];
    if (!day?.enabled) continue;
    for (const slot of day.slots) {
      buckets.classType.push(slot.classType);
      buckets.instructor.push(slot.instructor);
      buckets.ageGroup.push(slot.ageGroup);
      buckets.customAudience.push(slot.customAudience);
    }
  }
  return {
    classTypes: dedupeSorted(buckets.classType),
    instructors: dedupeSorted(buckets.instructor),
    ageGroups: dedupeSorted(buckets.ageGroup),
    customAudiences: dedupeSorted(buckets.customAudience),
  };
}

// ─── month slot generation ────────────────────────────────────────────────────

function tokenMatch(filter: string, value: string): boolean {
  if (!filter) return true;
  return filter.trim().toLowerCase() === value.trim().toLowerCase();
}

function expandRuleForDate(rule: DemoClassSlotRule, dateStr: string): DemoTimeSlot {
  return {
    id: `${dateStr}_${rule.id}`,
    date: dateStr,
    startTime: rule.startTime,
    endTime: rule.endTime,
    classType: rule.classType,
    instructor: rule.instructor,
    ageGroup: rule.ageGroup,
    customAudience: rule.customAudience,
  };
}

function passesFilters(rule: DemoClassSlotRule, filters: DemoActiveFilters): boolean {
  return (
    tokenMatch(filters.classType, rule.classType) &&
    tokenMatch(filters.instructor, rule.instructor) &&
    tokenMatch(filters.ageGroup, rule.ageGroup) &&
    tokenMatch(filters.customAudience, rule.customAudience)
  );
}

export function generateMonthSlots(input: {
  year: number;
  month: number; // 0-indexed
  config: DemoBookingConfig;
  filters: DemoActiveFilters;
  bookings: DemoBookingRecord[];
}): MonthSlotResult {
  const { year, month, config, filters, bookings } = input;
  const bookedIds = new Set(bookings.map(b => b.slotId));
  const slotsByDate: Record<string, DemoTimeSlot[]> = {};
  const availableDates = new Set<string>();

  const lastDay = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= lastDay; day++) {
    const date = new Date(year, month, day);
    const dayRule = config.weeklyRules[weekdayOf(date)];
    if (!dayRule?.enabled) continue;

    const dateStr = formatDate(date);
    const expanded: DemoTimeSlot[] = [];
    for (const rule of dayRule.slots) {
      if (rule.isDraft) continue;
      const slot = expandRuleForDate(rule, dateStr);
      if (bookedIds.has(slot.id)) continue;
      if (!passesFilters(rule, filters)) continue;
      expanded.push(slot);
    }
    if (expanded.length === 0) continue;

    expanded.sort((a, b) => a.startTime.localeCompare(b.startTime));
    slotsByDate[dateStr] = expanded;
    availableDates.add(dateStr);
  }

  return { slotsByDate, availableDates };
}

// ─── display formatters ───────────────────────────────────────────────────────

export function formatClock(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour12} ${period}` : `${hour12}:${pad2(m)} ${period}`;
}

export function formatTimeRange(startTime: string, endTime: string): string {
  return `${formatClock(startTime)} – ${formatClock(endTime)}`;
}

export function formatLongDate(dateStr: string): string {
  const [y, mo, d] = dateStr.split('-').map(Number);
  if (!y || !mo || !d) return dateStr;
  const date = new Date(Date.UTC(y, mo - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export { formatDate as formatDateStr };
