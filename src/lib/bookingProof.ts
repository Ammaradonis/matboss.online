// Social proof for the booking calendar's "FOMO" style. Every sentence here is
// built from confirmed reservations, live calendar presence, or the open schedule.
// Nothing is invented: no names, no visitors, no bookings, no results. When the
// data is thin the calendar simply says less. Shared by the Netlify functions
// (which store and aggregate) and the browser (which phrases and rotates).

export const DISCIPLINES = {
  bjj: { one: 'BJJ academy', many: 'BJJ academies', option: 'Brazilian Jiu-Jitsu (BJJ)' },
  karate: { one: 'karate school', many: 'karate schools', option: 'Karate' },
  taekwondo: { one: 'Taekwondo school', many: 'Taekwondo schools', option: 'Taekwondo (TKD)' },
  mma: { one: 'MMA gym', many: 'MMA gyms', option: 'MMA' },
  muay_thai: { one: 'Muay Thai gym', many: 'Muay Thai gyms', option: 'Muay Thai' },
  kickboxing: { one: 'kickboxing gym', many: 'kickboxing gyms', option: 'Kickboxing' },
  boxing: { one: 'boxing gym', many: 'boxing gyms', option: 'Boxing' },
  judo: { one: 'judo club', many: 'judo clubs', option: 'Judo' },
  kung_fu: { one: 'kung fu school', many: 'kung fu schools', option: 'Kung Fu / Wing Chun' },
  krav_maga: { one: 'Krav Maga school', many: 'Krav Maga schools', option: 'Krav Maga / self-defense' },
  wrestling: { one: 'wrestling club', many: 'wrestling clubs', option: 'Wrestling' },
  multi: { one: 'martial arts academy', many: 'martial arts academies', option: 'Several styles' },
} as const;

export type Discipline = keyof typeof DISCIPLINES;
const GENERIC = { one: 'martial arts school', many: 'martial arts schools' };

export function isDiscipline(value: unknown): value is Discipline {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(DISCIPLINES, value);
}

// Most specific first: "Kickboxing" must not read as boxing, "Muay Thai & BJJ" reads as Muay Thai.
const NAME_PATTERNS: Array<[Discipline, RegExp]> = [
  ['krav_maga', /krav\s*maga/i],
  ['muay_thai', /muay\s*thai/i],
  ['kickboxing', /kick\s*-?\s*boxing/i],
  ['bjj', /\bbjj\b|jiu[\s-]*j[iu]t?su|\bju[\s-]*jitsu|gracie|grappling|\bno[\s-]?gi\b/i],
  ['mma', /\bmma\b|mixed\s+martial/i],
  ['taekwondo', /tae\s*kwon[\s-]*do|\btkd\b/i],
  ['karate', /karate|shotokan|kyokushin|goju|kenpo|kempo|shorin|isshin/i],
  ['judo', /\bjudo\b/i],
  ['kung_fu', /kung\s*fu|wing\s*chun|shaolin|wushu/i],
  ['wrestling', /wrestl/i],
  ['boxing', /\bboxing\b/i],
];

/** The style a school's own name (or website) states, or null when it doesn't say. */
export function inferDiscipline(...texts: unknown[]): Discipline | null {
  const text = texts.filter((t): t is string => typeof t === 'string').join(' ');
  return NAME_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

export function disciplineLabel(discipline: unknown, count = 1): string {
  const words = isDiscipline(discipline) ? DISCIPLINES[discipline] : GENERIC;
  return count === 1 ? words.one : words.many;
}

/** "a BJJ academy", "an MMA gym", "a 100+ student karate school" */
export function withArticle(phrase: string): string {
  // Acronyms are read letter by letter.
  const acronym = phrase.match(/^[A-Z]{2,}\b/)?.[0];
  const an = acronym ? /^[AEFHILMNORSX]/.test(acronym) : /^[aeiou]/i.test(phrase);
  return `${an ? 'an' : 'a'} ${phrase}`;
}

/** { karate: 2, muay_thai: 3 } → "2 karate schools and 3 Muay Thai gyms" (largest first). */
export function countByDiscipline(counts: Record<string, number>): string {
  const parts = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([key, n]) => `${n} ${disciplineLabel(key, n)}`);
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

// ─── places ───────────────────────────────────────────────────────────────────

export const US_STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'Washington, DC', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  PR: 'Puerto Rico',
};
const UK_NATIONS: Record<string, string> = { ENG: 'England', SCT: 'Scotland', WLS: 'Wales', NIR: 'Northern Ireland' };

export interface Place {
  city?: string | null;
  region?: string | null; // ISO 3166-2 subdivision without the country prefix: "TX", "ENG"
  country?: string | null; // ISO 3166-1 alpha-2
}

function countryName(code: string): string {
  if (code === 'GB') return 'the UK';
  if (code === 'US') return 'the US';
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** "Texas", "England"; null when the region isn't one we can name. */
export function regionName(place: Place): string | null {
  const region = place.region?.toUpperCase();
  if (!region) return null;
  if (place.country === 'US') return US_STATES[region] ?? null;
  if (place.country === 'GB') return UK_NATIONS[region] ?? null;
  return null;
}

export const regionKey = (place: Place) => (place.country && place.region ? `${place.country}-${place.region.toUpperCase()}` : null);

/** "Austin, TX", "Leeds, England", "Toronto, Canada", or the widest part that is known. */
export function placeLabel(place: Place): string | null {
  const country = place.country?.toUpperCase() ?? '';
  const city = place.city?.trim();
  const region = place.region?.toUpperCase() ?? '';
  if (city) {
    if (country === 'US' && US_STATES[region]) return `${city}, ${region}`;
    if (country === 'GB') return `${city}, ${UK_NATIONS[region] ?? 'UK'}`;
    return country ? `${city}, ${countryName(country)}` : city;
  }
  return regionName({ ...place, country }) ?? (country ? countryName(country) : null);
}

// ─── wording ──────────────────────────────────────────────────────────────────

export function timeAgo(value: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(value)) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function timeUntil(target: Date, now: Date): string {
  const minutes = Math.max(1, Math.round((target.getTime() - now.getTime()) / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
  return `${Math.round(hours / 24)} days`;
}

/** Self-reported student counts are banded so a booking can't be traced to one school. */
export function studentBand(students: unknown): string | null {
  const n = typeof students === 'number' ? students : Number(students);
  if (!Number.isFinite(n) || n < 50) return null;
  if (n >= 300) return '300+ student';
  if (n >= 200) return '200+ student';
  if (n >= 100) return '100+ student';
  return '50+ student';
}

/** "a 100+ student BJJ academy near Austin, TX" */
export function schoolPhrase(event: { discipline?: unknown; students?: unknown } & Place): string {
  const band = studentBand(event.students);
  const kind = disciplineLabel(event.discipline);
  const where = placeLabel(event);
  return `${withArticle(band ? `${band} ${kind}` : kind)}${where ? ` from ${where}` : ''}`;
}

// ─── data shapes ──────────────────────────────────────────────────────────────

export interface ProofEvent extends Place {
  discipline: Discipline | null;
  students: number | null;
  booked_at: string;
}

export interface BookingActivityFeed {
  schools_last_week: number;
  calls_next_12_hours: number;
  latest_booking_at: string | null;
  /** Newest first: the last 14 days of confirmed bookings, anonymised. */
  recent?: ProofEvent[];
  /** Calls starting in the next 12 hours, per style. */
  upcoming_by_discipline?: Record<string, number>;
  /** Distinct schools that booked in the last 7 days, per style and per region ("US-TX"). */
  week_by_discipline?: Record<string, number>;
  week_by_region?: Record<string, number>;
  /** A confirmed call whose slot is running right now. */
  in_progress?: (Place & { discipline: Discipline | null }) | null;
}

export interface PresenceSnapshot {
  /** Other visitors with the calendar open in the last minute or so (one per network). */
  viewers: number;
  /** How many of them are in the visitor's own state/nation. */
  same_region: number;
  /** For the requester's visible slots: how many others have each on screen. */
  slot_viewers: Record<string, number>;
  /** Visible slots another visitor has open in the booking form right now. */
  slot_in_form: number[];
}

export interface ProofMessage {
  id: string;
  tone: 'live' | 'booked' | 'scarce' | 'people';
  text: string;
}

export interface ProofInput {
  activity: BookingActivityFeed | null;
  presence: PresenceSnapshot | null;
  visitor: Place;
  /** Open (bookable) slot starts, soonest first. */
  openStarts: Date[];
  /** Whether any call is booked in the next 7 days ("left" only means something once a slot is taken). */
  bookedSoon: boolean;
  now: Date;
  /** Formats a slot start in the visitor's zone, e.g. "Tue 3:00 PM". */
  formatStart: (date: Date) => string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The rotating banner lines, most compelling first. Empty when there is nothing true to say. */
export function proofMessages({ activity, presence, visitor, openStarts, bookedSoon, now, formatStart }: ProofInput): ProofMessage[] {
  const messages: ProofMessage[] = [];
  const visitorRegion = regionKey(visitor);
  const visitorRegionName = regionName(visitor);

  if (activity?.in_progress) {
    messages.push({ id: 'live', tone: 'live', text: `Happening now: Ammar's scheduled call with ${schoolPhrase(activity.in_progress)}` });
  }
  if (presence && presence.viewers > 0) {
    const local = presence.same_region > 0 && visitorRegionName ? ` · ${presence.same_region} in ${visitorRegionName}` : '';
    messages.push({ id: 'viewers', tone: 'people', text: `${plural(presence.viewers, 'other person is', 'other people are')} looking at this calendar right now${local}` });
  }
  const recent = (activity?.recent ?? []).filter((event) => now.getTime() - Date.parse(event.booked_at) < 14 * 86_400_000);
  recent.slice(0, 5).forEach((event, index) => {
    const phrase = schoolPhrase(event);
    messages.push({ id: `recent-${index}`, tone: 'booked', text: `${phrase[0].toUpperCase()}${phrase.slice(1)} booked a call · ${timeAgo(event.booked_at, now.getTime())}` });
  });
  const upcoming = activity?.upcoming_by_discipline ?? {};
  if (Object.values(upcoming).some((n) => n > 0)) {
    messages.push({ id: 'upcoming', tone: 'booked', text: `${countByDiscipline(upcoming)} will meet Ammar in the next 12 hours` });
  }
  const inRegion = visitorRegion ? activity?.week_by_region?.[visitorRegion] ?? 0 : 0;
  if (inRegion > 0 && visitorRegionName) {
    messages.push({ id: 'region-week', tone: 'booked', text: `${plural(inRegion, 'school', 'schools')} in ${visitorRegionName} booked a call this week` });
  }
  const week = activity?.week_by_discipline ?? {};
  if (Object.values(week).some((n) => n > 0)) {
    messages.push({ id: 'week', tone: 'booked', text: `${countByDiscipline(week)} booked in the last 7 days` });
  }

  const weekAhead = openStarts.filter((start) => start.getTime() - now.getTime() < 7 * 86_400_000);
  if (openStarts.length) {
    const next = openStarts[0];
    const countdown = next.getTime() - now.getTime() < 48 * 3_600_000 ? ` · starts in ${timeUntil(next, now)}` : '';
    messages.push({ id: 'next', tone: 'scarce', text: `Next open time: ${formatStart(next)}${countdown}` });
  }
  if (weekAhead.length > 0 && weekAhead.length <= 12) {
    messages.push({ id: 'scarce-week', tone: 'scarce', text: `Only ${plural(weekAhead.length, 'open time', 'open times')}${bookedSoon ? ' left' : ''} in the next 7 days` });
  }
  return messages;
}

export interface SlotLabelInput {
  slotId: number;
  /** Open slots left on the same (visitor-local) day, including this one. */
  openThatDay: number;
  bookedThatDay: number;
  isSoonest: boolean;
  /** Visitor-local hour that real bookings land on most (needs at least two). */
  popularHour: number | null;
  hour: number;
  presence: PresenceSnapshot | null;
}

/** Up to two short labels for an open slot, strongest first. */
export function slotLabels({ slotId, openThatDay, bookedThatDay, isSoonest, popularHour, hour, presence }: SlotLabelInput): Array<{ tone: ProofMessage['tone']; text: string }> {
  const labels: Array<{ tone: ProofMessage['tone']; text: string }> = [];
  if (presence?.slot_in_form.includes(slotId)) labels.push({ tone: 'live', text: 'Someone is booking this now' });
  const watching = presence?.slot_viewers[String(slotId)] ?? 0;
  if (watching > 0) labels.push({ tone: 'people', text: `${watching} other${watching === 1 ? '' : 's'} viewing` });
  if (openThatDay === 1) labels.push({ tone: 'scarce', text: bookedThatDay > 0 ? 'Last open time this day' : 'Only time this day' });
  if (isSoonest) labels.push({ tone: 'scarce', text: 'Soonest available' });
  if (popularHour !== null && popularHour === hour) labels.push({ tone: 'booked', text: 'Often-booked hour' });
  return labels.slice(0, 2);
}
