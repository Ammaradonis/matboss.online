import { isValidTimeZone } from './zonedTime';

// The admin notification engine's shared vocabulary: categories, severities,
// verification labels and the notification settings, with their defaults and
// validation. Used by the Netlify functions and by the admin pages.

export const CATEGORIES = [
  'product_launch', 'preorder', 'promotion', 'website_change', 'payment', 'booking', 'holiday', 'system',
] as const;
export type Category = typeof CATEGORIES[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  product_launch: 'Product launches',
  preorder: 'Preorders & early access',
  promotion: 'Discounts & promotions',
  website_change: 'Website changes',
  payment: 'Payments',
  booking: 'Calendar bookings',
  holiday: 'Public holidays',
  system: 'System health',
};

export const SEVERITIES = ['critical', 'high', 'normal', 'low'] as const;
export type Severity = typeof SEVERITIES[number];

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: 'Critical', high: 'High', normal: 'Normal', low: 'Low',
};

const SEVERITY_RANK: Record<Severity, number> = { low: 0, normal: 1, high: 2, critical: 3 };
export const severityRank = (severity: Severity) => SEVERITY_RANK[severity];
export const atLeast = (severity: Severity, minimum: Severity) => SEVERITY_RANK[severity] >= SEVERITY_RANK[minimum];

// How far an event can be trusted:
//   verified    a signed provider webhook or MatBoss's own records (payments, bookings)
//   official    published by the manufacturer itself (its newsroom feed)
//   detected    a change MatBoss detected on an official page; open the source to confirm
//   scheduled   a date on a calendar (holiday, call, confirmed watch window)
//   unverified  from a source not marked official; never made critical automatically
export const VERIFICATIONS = ['verified', 'official', 'detected', 'scheduled', 'unverified'] as const;
export type Verification = typeof VERIFICATIONS[number];

export const VERIFICATION_LABELS: Record<Verification, string> = {
  verified: 'Verified',
  official: 'Official announcement',
  detected: 'Detected change',
  scheduled: 'Scheduled',
  unverified: 'Unverified source',
};

export type Confidence = 'high' | 'medium' | 'low';

export const DELIVERY_MODES = ['immediate', 'digest', 'feed'] as const;
export type DeliveryMode = typeof DELIVERY_MODES[number];

export const DELIVERY_LABELS: Record<DeliveryMode, string> = {
  immediate: 'Push now',
  digest: 'Daily digest',
  feed: 'App only',
};

/** Only plain web links are ever stored or shown as an alert's source (never javascript: or data: URLs). */
export function isWebUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** Holiday kinds from the holiday data (date-holidays): statutory days off first. */
export const HOLIDAY_TYPES = ['public', 'optional', 'bank', 'school', 'observance'] as const;
export type HolidayType = typeof HOLIDAY_TYPES[number];

export const HOLIDAY_TYPE_LABELS: Record<HolidayType, string> = {
  public: 'Statutory public holidays',
  optional: 'Regional holidays (not a statutory day off)',
  bank: 'Bank holidays and half days',
  school: 'School holidays',
  observance: 'Observances',
};

export interface CategoryRule {
  delivery: DeliveryMode;
  minSeverity: Severity;
}

export interface HolidayCalendarConfig {
  id: string; // e.g. AT-9
  country: string; // ISO 3166-1, e.g. AT
  region: string; // the holiday data's state code, e.g. 9 (Vienna), or ''
  label: string;
  types: HolidayType[];
  daysAhead: number;
  sendAt: string; // HH:MM in the calendar's time zone
  skipSundays: boolean;
  until: string | null; // last holiday date to remind about, YYYY-MM-DD
  enabled: boolean;
}

export interface NotificationSettings {
  timeZone: string;
  /** 'private' keeps names and other personal details off the lock screen. */
  lockScreen: 'private' | 'detailed';
  categories: Record<Category, CategoryRule>;
  quietHours: { enabled: boolean; start: string; end: string; allowCritical: boolean };
  digest: { time: string };
  escalation: { enabled: boolean; minSeverity: Severity; afterMinutes: number; maxRepeats: number };
  limits: { perSourcePerHour: number; cooldownMinutes: number; dedupeDays: number };
  meetingReminders: { enabled: boolean; offsets: number[] };
  watchReminders: { enabled: boolean; offsets: number[] };
  holidays: HolidayCalendarConfig[];
  email: { enabled: boolean; minSeverity: Severity };
  /** The shopping region the Apple and Samsung starter sources are added for. */
  shoppingRegion: string;
}

export const VIENNA_CALENDAR: HolidayCalendarConfig = {
  id: 'AT-9',
  country: 'AT',
  region: '9',
  label: 'Vienna, Austria',
  types: ['public', 'optional'],
  daysAhead: 7,
  sendAt: '09:00',
  skipSundays: true,
  until: '2028-01-01',
  enabled: true,
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  timeZone: 'Europe/Vienna',
  lockScreen: 'private',
  categories: {
    product_launch: { delivery: 'immediate', minSeverity: 'normal' },
    preorder: { delivery: 'immediate', minSeverity: 'low' },
    promotion: { delivery: 'immediate', minSeverity: 'normal' },
    website_change: { delivery: 'digest', minSeverity: 'low' },
    payment: { delivery: 'immediate', minSeverity: 'normal' },
    booking: { delivery: 'immediate', minSeverity: 'low' },
    holiday: { delivery: 'immediate', minSeverity: 'low' },
    system: { delivery: 'immediate', minSeverity: 'high' },
  },
  quietHours: { enabled: false, start: '22:00', end: '07:00', allowCritical: true },
  digest: { time: '08:00' },
  escalation: { enabled: true, minSeverity: 'critical', afterMinutes: 30, maxRepeats: 2 },
  limits: { perSourcePerHour: 4, cooldownMinutes: 60, dedupeDays: 7 },
  meetingReminders: { enabled: true, offsets: [1440, 60, 15] },
  watchReminders: { enabled: true, offsets: [1440, 15] },
  holidays: [VIENNA_CALENDAR],
  email: { enabled: false, minSeverity: 'high' },
  shoppingRegion: 'AT',
};

export const SHOPPING_REGIONS = ['AT', 'DE', 'CH', 'UK', 'US'] as const;
export type ShoppingRegion = typeof SHOPPING_REGIONS[number];

export const SHOPPING_REGION_LABELS: Record<ShoppingRegion, string> = {
  AT: 'Austria', DE: 'Germany', CH: 'Switzerland', UK: 'United Kingdom', US: 'United States',
};

type Parsed = { ok: true; settings: NotificationSettings } | { ok: false; error: string };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (value: unknown): value is Record<string, any> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isIn = <T extends string>(list: readonly T[], value: unknown): value is T => typeof value === 'string' && (list as readonly string[]).includes(value);

function integer(value: unknown, min: number, max: number): number | null {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function offsets(value: unknown, label: string): number[] | string {
  if (!Array.isArray(value)) return `${label} must be a list of minutes.`;
  const list = [...new Set(value.map((v) => integer(v, 1, 10080)))];
  if (list.some((v) => v === null)) return `${label} must be between 1 minute and 7 days.`;
  if (list.length > 6) return `${label}: at most 6 reminders.`;
  return (list as number[]).sort((a, b) => b - a);
}

function calendar(value: unknown, index: number): HolidayCalendarConfig | string {
  const at = `Holiday calendar ${index + 1}`;
  if (!isObject(value)) return `${at} is invalid.`;
  const country = typeof value.country === 'string' ? value.country.trim().toUpperCase() : '';
  if (!/^[A-Z]{2}$/.test(country)) return `${at}: pick a country.`;
  const region = typeof value.region === 'string' ? value.region.trim().toUpperCase() : '';
  if (!/^[A-Z0-9-]{0,10}$/.test(region)) return `${at}: the region code is invalid.`;
  const types = Array.isArray(value.types) ? [...new Set(value.types)].filter((t) => isIn(HOLIDAY_TYPES, t)) as HolidayType[] : [];
  if (!types.length) return `${at}: include at least one kind of holiday.`;
  const daysAhead = integer(value.daysAhead, 0, 60);
  if (daysAhead === null) return `${at}: remind between 0 and 60 days ahead.`;
  if (typeof value.sendAt !== 'string' || !TIME.test(value.sendAt)) return `${at}: the reminder time must be HH:MM.`;
  const until = value.until === null || value.until === '' || value.until === undefined ? null : value.until;
  if (until !== null && (typeof until !== 'string' || !DATE.test(until))) return `${at}: the end date must be YYYY-MM-DD.`;
  const label = typeof value.label === 'string' && value.label.trim() ? value.label.trim().slice(0, 60) : `${country}${region ? `-${region}` : ''}`;
  return {
    id: `${country}${region ? `-${region}` : ''}`,
    country, region, label, types, daysAhead, sendAt: value.sendAt,
    skipSundays: value.skipSundays !== false,
    until,
    enabled: value.enabled !== false,
  };
}

/** Validates settings from the admin page or the database; missing fields take their defaults. */
export function parseNotificationSettings(raw: unknown): Parsed {
  if (!isObject(raw)) return { ok: false, error: 'Settings must be an object.' };
  const d = DEFAULT_NOTIFICATION_SETTINGS;

  const timeZone = raw.timeZone ?? d.timeZone;
  if (!isValidTimeZone(timeZone)) return { ok: false, error: 'Pick a valid time zone.' };
  const lockScreen = raw.lockScreen ?? d.lockScreen;
  if (!isIn(['private', 'detailed'] as const, lockScreen)) return { ok: false, error: 'Lock-screen detail must be private or detailed.' };

  const categories = {} as Record<Category, CategoryRule>;
  for (const category of CATEGORIES) {
    const rule = isObject(raw.categories) && isObject(raw.categories[category]) ? raw.categories[category] : {};
    const delivery = rule.delivery ?? d.categories[category].delivery;
    const minSeverity = rule.minSeverity ?? d.categories[category].minSeverity;
    if (!isIn(DELIVERY_MODES, delivery)) return { ok: false, error: `${CATEGORY_LABELS[category]}: unknown delivery.` };
    if (!isIn(SEVERITIES, minSeverity)) return { ok: false, error: `${CATEGORY_LABELS[category]}: unknown severity.` };
    categories[category] = { delivery, minSeverity };
  }

  const quiet = isObject(raw.quietHours) ? raw.quietHours : {};
  const quietHours = {
    enabled: quiet.enabled === undefined ? d.quietHours.enabled : quiet.enabled === true,
    start: quiet.start ?? d.quietHours.start,
    end: quiet.end ?? d.quietHours.end,
    allowCritical: quiet.allowCritical === undefined ? d.quietHours.allowCritical : quiet.allowCritical === true,
  };
  if (!TIME.test(quietHours.start) || !TIME.test(quietHours.end)) return { ok: false, error: 'Quiet hours must be HH:MM.' };
  if (quietHours.enabled && quietHours.start === quietHours.end) return { ok: false, error: 'Quiet hours must start and end at different times.' };

  const digestTime = isObject(raw.digest) && raw.digest.time !== undefined ? raw.digest.time : d.digest.time;
  if (typeof digestTime !== 'string' || !TIME.test(digestTime)) return { ok: false, error: 'The digest time must be HH:MM.' };

  const esc = isObject(raw.escalation) ? raw.escalation : {};
  const escalation = {
    enabled: esc.enabled === undefined ? d.escalation.enabled : esc.enabled === true,
    minSeverity: esc.minSeverity ?? d.escalation.minSeverity,
    afterMinutes: integer(esc.afterMinutes ?? d.escalation.afterMinutes, 5, 1440),
    maxRepeats: integer(esc.maxRepeats ?? d.escalation.maxRepeats, 1, 5),
  };
  if (!isIn(SEVERITIES, escalation.minSeverity)) return { ok: false, error: 'Escalation: unknown severity.' };
  if (escalation.afterMinutes === null) return { ok: false, error: 'Escalation: repeat after 5 to 1440 minutes.' };
  if (escalation.maxRepeats === null) return { ok: false, error: 'Escalation: repeat 1 to 5 times.' };

  const lim = isObject(raw.limits) ? raw.limits : {};
  const limits = {
    perSourcePerHour: integer(lim.perSourcePerHour ?? d.limits.perSourcePerHour, 1, 60),
    cooldownMinutes: integer(lim.cooldownMinutes ?? d.limits.cooldownMinutes, 0, 1440),
    dedupeDays: integer(lim.dedupeDays ?? d.limits.dedupeDays, 1, 90),
  };
  if (limits.perSourcePerHour === null) return { ok: false, error: 'Rate limit: 1 to 60 alerts per source per hour.' };
  if (limits.cooldownMinutes === null) return { ok: false, error: 'Cooldown: 0 to 1440 minutes.' };
  if (limits.dedupeDays === null) return { ok: false, error: 'Deduplication window: 1 to 90 days.' };

  const meet = isObject(raw.meetingReminders) ? raw.meetingReminders : {};
  const meetingOffsets = offsets(meet.offsets ?? d.meetingReminders.offsets, 'Call reminders');
  if (typeof meetingOffsets === 'string') return { ok: false, error: meetingOffsets };
  const watch = isObject(raw.watchReminders) ? raw.watchReminders : {};
  const watchOffsets = offsets(watch.offsets ?? d.watchReminders.offsets, 'Watch window reminders');
  if (typeof watchOffsets === 'string') return { ok: false, error: watchOffsets };

  const rawCalendars = raw.holidays === undefined ? d.holidays : raw.holidays;
  if (!Array.isArray(rawCalendars) || rawCalendars.length > 6) return { ok: false, error: 'Add at most 6 holiday calendars.' };
  const holidays: HolidayCalendarConfig[] = [];
  for (const [index, value] of rawCalendars.entries()) {
    const parsed = calendar(value, index);
    if (typeof parsed === 'string') return { ok: false, error: parsed };
    if (holidays.some((c) => c.id === parsed.id)) return { ok: false, error: `${parsed.label} is listed twice.` };
    holidays.push(parsed);
  }

  const mail = isObject(raw.email) ? raw.email : {};
  const email = {
    enabled: mail.enabled === true,
    minSeverity: mail.minSeverity ?? d.email.minSeverity,
  };
  if (!isIn(SEVERITIES, email.minSeverity)) return { ok: false, error: 'Email fallback: unknown severity.' };

  const shoppingRegion = raw.shoppingRegion ?? d.shoppingRegion;
  if (!isIn(SHOPPING_REGIONS, shoppingRegion)) return { ok: false, error: 'Pick a supported shopping region.' };

  return {
    ok: true,
    settings: {
      timeZone, lockScreen, categories, quietHours,
      digest: { time: digestTime },
      escalation: escalation as NotificationSettings['escalation'],
      limits: limits as NotificationSettings['limits'],
      meetingReminders: { enabled: meet.enabled === undefined ? d.meetingReminders.enabled : meet.enabled === true, offsets: meetingOffsets },
      watchReminders: { enabled: watch.enabled === undefined ? d.watchReminders.enabled : watch.enabled === true, offsets: watchOffsets },
      holidays,
      email: email as NotificationSettings['email'],
      shoppingRegion,
    },
  };
}

/** "1 day", "90 minutes", "1 hour"… for reminder offsets. */
export function describeOffset(minutes: number): string {
  if (minutes % 1440 === 0) return `${minutes / 1440} day${minutes === 1440 ? '' : 's'}`;
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? '' : 's'}`;
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}
