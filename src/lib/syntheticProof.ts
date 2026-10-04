// Synthetic "FOMO" booking proof for the homepage calendar.
//
// ─── READ THIS BEFORE SHIPPING ───────────────────────────────────────────────
// Everything this module produces is INVENTED. The names, the "booked 3 minutes
// ago" times, the schools, the viewers and the near-miss phone calls are all
// generated locally in the visitor's browser from a seeded random number
// stream. No visitor, booking, school or phone call described here exists.
//
// That is deliberate and it is the product decision behind the `fomo` calendar
// style: fabricated social proof converts better than an honest empty calendar.
// It is also, in most English-speaking markets, illegal or actionable when it
// misleads a consumer about real demand — see FTC 16 CFR Part 255 (endorsements
// and testimonials) and equivalent state and UK CAP/ASA rules. This file is the
// single place where that claim is manufactured, so it is the single place to
// turn it off:
//
//   • Per-deployment kill switch: set MATBOSS_SYNTHETIC_PROOF=off (or 0/false/no)
//     in the site environment. That is the recommended way to switch the whole
//     thing off in production without a redeploy of this file.
//   • Per-visitor preview: ?calendar=standard on the homepage.
//   • Admin toggle: see availability-config -> calendar_style.
//
// `honestProofMessages` in ./bookingProof.ts is the truthful alternative and is
// still used whenever the synthetic layer is switched off.
//
// The geography is real even though the claims are not: the town and state come
// from the visitor's own IP lookup, so the lines are locally plausible.
// ─────────────────────────────────────────────────────────────────────────────

import type { ProofMessage } from './bookingProof';

export interface SyntheticPlace {
  /** Town or city name, already title-cased for display. */
  city: string | null;
  /** "TX", "ENG", ... */
  region: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
}

// ─── geography ────────────────────────────────────────────────────────────────

interface Metro {
  city: string;
  state: string;
  lat: number;
  lng: number;
  /** Rough metro size, used only to break ties between equally close metros. */
  size: number;
}

// The largest metro areas in the US and UK, with the largest first. Kept to a
// compact hand-checked list rather than a bundled gazetteer: the lines only need
// a name that a local recognises as "the big city near me".
const METROS: Metro[] = [
  // United States
  { city: 'New York', state: 'NY', lat: 40.7128, lng: -74.0060, size: 1 },
  { city: 'Los Angeles', state: 'CA', lat: 34.0522, lng: -118.2437, size: 2 },
  { city: 'Chicago', state: 'IL', lat: 41.8781, lng: -87.6298, size: 3 },
  { city: 'Houston', state: 'TX', lat: 29.7604, lng: -95.3698, size: 5 },
  { city: 'Phoenix', state: 'AZ', lat: 33.4484, lng: -112.0740, size: 11 },
  { city: 'Philadelphia', state: 'PA', lat: 39.9526, lng: -75.1652, size: 7 },
  { city: 'San Antonio', state: 'TX', lat: 29.4241, lng: -98.4936, size: 24 },
  { city: 'San Diego', state: 'CA', lat: 32.7157, lng: -117.1611, size: 17 },
  { city: 'Dallas', state: 'TX', lat: 32.7767, lng: -96.7970, size: 4 },
  { city: 'San Jose', state: 'CA', lat: 37.3382, lng: -121.8863, size: 36 },
  { city: 'Austin', state: 'TX', lat: 30.2672, lng: -97.7431, size: 29 },
  { city: 'Jacksonville', state: 'FL', lat: 30.3322, lng: -81.6557, size: 38 },
  { city: 'Columbus', state: 'OH', lat: 39.9612, lng: -82.9988, size: 32 },
  { city: 'Charlotte', state: 'NC', lat: 35.2271, lng: -80.8431, size: 22 },
  { city: 'Indianapolis', state: 'IN', lat: 39.7684, lng: -86.1581, size: 33 },
  { city: 'Seattle', state: 'WA', lat: 47.6062, lng: -122.3321, size: 15 },
  { city: 'Denver', state: 'CO', lat: 39.7392, lng: -104.9903, size: 19 },
  { city: 'Boston', state: 'MA', lat: 42.3601, lng: -71.0589, size: 10 },
  { city: 'Nashville', state: 'TN', lat: 36.1627, lng: -86.7816, size: 35 },
  { city: 'Detroit', state: 'MI', lat: 42.3314, lng: -83.0458, size: 14 },
  { city: 'Portland', state: 'OR', lat: 45.5152, lng: -122.6784, size: 25 },
  { city: 'Las Vegas', state: 'NV', lat: 36.1699, lng: -115.1398, size: 28 },
  { city: 'Memphis', state: 'TN', lat: 35.1495, lng: -90.0490, size: 41 },
  { city: 'Louisville', state: 'KY', lat: 38.2527, lng: -85.7585, size: 43 },
  { city: 'Baltimore', state: 'MD', lat: 39.2904, lng: -76.6122, size: 21 },
  { city: 'Milwaukee', state: 'WI', lat: 43.0389, lng: -87.9065, size: 37 },
  { city: 'Albuquerque', state: 'NM', lat: 35.0844, lng: -106.6504, size: 58 },
  { city: 'Tucson', state: 'AZ', lat: 32.2226, lng: -110.9747, size: 51 },
  { city: 'Fresno', state: 'CA', lat: 36.7378, lng: -119.7871, size: 54 },
  { city: 'Sacramento', state: 'CA', lat: 38.5816, lng: -121.4944, size: 26 },
  { city: 'Kansas City', state: 'MO', lat: 39.0997, lng: -94.5786, size: 31 },
  { city: 'Atlanta', state: 'GA', lat: 33.7490, lng: -84.3880, size: 9 },
  { city: 'Miami', state: 'FL', lat: 25.7617, lng: -80.1918, size: 8 },
  { city: 'Raleigh', state: 'NC', lat: 35.7796, lng: -78.6382, size: 40 },
  { city: 'Omaha', state: 'NE', lat: 41.2565, lng: -95.9345, size: 57 },
  { city: 'Minneapolis', state: 'MN', lat: 44.9778, lng: -93.2650, size: 16 },
  { city: 'Tulsa', state: 'OK', lat: 36.1540, lng: -95.9928, size: 53 },
  { city: 'Cleveland', state: 'OH', lat: 41.4993, lng: -81.6944, size: 34 },
  { city: 'New Orleans', state: 'LA', lat: 29.9511, lng: -90.0715, size: 45 },
  { city: 'Tampa', state: 'FL', lat: 27.9506, lng: -82.4572, size: 18 },
  { city: 'Pittsburgh', state: 'PA', lat: 40.4406, lng: -79.9959, size: 27 },
  { city: 'St. Louis', state: 'MO', lat: 38.6270, lng: -90.1994, size: 20 },
  { city: 'Salt Lake City', state: 'UT', lat: 40.7608, lng: -111.8910, size: 44 },
  { city: 'Orlando', state: 'FL', lat: 28.5383, lng: -81.3792, size: 23 },
  { city: 'San Francisco', state: 'CA', lat: 37.7749, lng: -122.4194, size: 12 },
  { city: 'Oklahoma City', state: 'OK', lat: 35.4676, lng: -97.5164, size: 39 },
  { city: 'El Paso', state: 'TX', lat: 31.7619, lng: -106.4850, size: 65 },
  { city: 'Honolulu', state: 'HI', lat: 21.3069, lng: -157.8583, size: 52 },
  { city: 'Anchorage', state: 'AK', lat: 61.2181, lng: -149.9003, size: 90 },
  { city: 'Boise', state: 'ID', lat: 43.6150, lng: -116.2023, size: 77 },
  { city: 'Spokane', state: 'WA', lat: 47.6588, lng: -117.4260, size: 76 },
  { city: 'Des Moines', state: 'IA', lat: 41.5868, lng: -93.6250, size: 75 },
  { city: 'Little Rock', state: 'AR', lat: 34.7465, lng: -92.2896, size: 74 },
  { city: 'Jackson', state: 'MS', lat: 32.2988, lng: -90.1848, size: 88 },
  { city: 'Birmingham', state: 'AL', lat: 33.5186, lng: -86.8104, size: 48 },
  { city: 'Charleston', state: 'SC', lat: 32.7765, lng: -79.9311, size: 70 },
  { city: 'Richmond', state: 'VA', lat: 37.5407, lng: -77.4360, size: 42 },
  { city: 'Hartford', state: 'CT', lat: 41.7658, lng: -72.6734, size: 46 },
  { city: 'Providence', state: 'RI', lat: 41.8240, lng: -71.4128, size: 86 },
  { city: 'Newark', state: 'DE', lat: 39.6837, lng: -75.7497, size: 89 },
  { city: 'Portland', state: 'ME', lat: 43.6591, lng: -70.2568, size: 25 },
  { city: 'Manchester', state: 'NH', lat: 42.9956, lng: -71.4548, size: 85 },
  { city: 'Burlington', state: 'VT', lat: 44.4759, lng: -73.2121, size: 83 },
  { city: 'Billings', state: 'MT', lat: 45.7833, lng: -108.5007, size: 79 },
  { city: 'Cheyenne', state: 'WY', lat: 41.1400, lng: -104.8202, size: 82 },
  { city: 'Fargo', state: 'ND', lat: 46.8772, lng: -96.7898, size: 80 },
  { city: 'Sioux Falls', state: 'SD', lat: 43.5446, lng: -96.7311, size: 81 },
  { city: 'Wichita', state: 'KS', lat: 37.6872, lng: -97.3301, size: 78 },
  { city: 'Wilmington', state: 'NC', lat: 34.2257, lng: -77.9447, size: 87 },
  // United Kingdom
  { city: 'London', state: 'ENG', lat: 51.5074, lng: -0.1278, size: 1 },
  { city: 'Birmingham', state: 'ENG', lat: 52.4862, lng: -1.8904, size: 2 },
  { city: 'Manchester', state: 'ENG', lat: 53.4808, lng: -2.2426, size: 3 },
  { city: 'Leeds', state: 'ENG', lat: 53.8008, lng: -1.5491, size: 4 },
  { city: 'Glasgow', state: 'SCT', lat: 55.8642, lng: -4.2518, size: 5 },
  { city: 'Liverpool', state: 'ENG', lat: 53.4084, lng: -2.9916, size: 6 },
  { city: 'Newcastle', state: 'ENG', lat: 54.9783, lng: -1.6178, size: 7 },
  { city: 'Sheffield', state: 'ENG', lat: 53.3811, lng: -1.4701, size: 8 },
  { city: 'Bristol', state: 'ENG', lat: 51.4545, lng: -2.5879, size: 9 },
  { city: 'Edinburgh', state: 'SCT', lat: 55.9533, lng: -3.1883, size: 10 },
  { city: 'Cardiff', state: 'WLS', lat: 51.4816, lng: -3.1791, size: 11 },
  { city: 'Belfast', state: 'NIR', lat: 54.5973, lng: -5.9301, size: 12 },
  { city: 'Nottingham', state: 'ENG', lat: 52.9548, lng: -1.1581, size: 13 },
  { city: 'Leicester', state: 'ENG', lat: 52.6369, lng: -1.1398, size: 14 },
  { city: 'Coventry', state: 'ENG', lat: 52.4068, lng: -1.5197, size: 15 },
  { city: 'Southampton', state: 'ENG', lat: 50.9097, lng: -1.4044, size: 16 },
  { city: 'Aberdeen', state: 'SCT', lat: 57.1497, lng: -2.0943, size: 17 },
  { city: 'Plymouth', state: 'ENG', lat: 50.3755, lng: -4.1427, size: 18 },
  { city: 'Norwich', state: 'ENG', lat: 52.6309, lng: 1.2974, size: 19 },
  { city: 'Swansea', state: 'WLS', lat: 51.6214, lng: -3.9436, size: 20 },
];

const UK_REGIONS = new Set(['ENG', 'SCT', 'WLS', 'NIR']);

/** Great-circle distance in kilometres. */
function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * "Sacramento, CA" — the biggest city the visitor would call their own area, or
 * their own town when that town is already the local hub. Null when the visitor
 * cannot be placed, so callers say less rather than guessing a city.
 */
export function nearestBigCity(place: SyntheticPlace): string | null {
  const country = place.country?.toUpperCase() ?? '';
  const region = place.region?.toUpperCase() ?? '';
  const inScope = country === 'US' || country === 'GB';
  // The UK is grouped by nation, the US by state: a GB visitor must not be filtered
  // against US state codes, or their pool comes back empty.
  const pool = country === 'GB'
    ? METROS.filter((metro) => UK_REGIONS.has(metro.state) && (!region || metro.state === region))
    : METROS.filter((metro) => metro.state === region);
  const regionLabel = country === 'GB' ? '' : `, ${region}`;
  const withRegion = (metro: Metro) => `${metro.city}${country === 'GB' ? '' : `, ${metro.state}`}`;

  // The visitor's own town, when the IP lookup gave a usable one.
  const ownCity = place.city?.trim();
  if (ownCity && region) {
    const own = pool.find((metro) => metro.city.toLowerCase() === ownCity.toLowerCase());
    // Already in a major metro: name it, which is what a local would say.
    if (own) return withRegion(own);
    // A small town needs its nearest hub. Without coordinates, keep the town.
    if (typeof place.latitude !== 'number' || typeof place.longitude !== 'number') {
      return inScope ? `${ownCity}${regionLabel}` : ownCity;
    }
    const nearby = nearestMetro(place.latitude, place.longitude, pool);
    if (nearby) return withRegion(nearby);
    return `${ownCity}${regionLabel}`;
  }

  // No city: the biggest metro in the visitor's state or nation.
  if (region) {
    const biggest = pool.reduce<Metro | null>((best, metro) => (!best || metro.size < best.size ? metro : best), null);
    if (biggest) return withRegion(biggest);
  }
  // Country only: the national hub.
  if (country === 'US') return 'Dallas, TX';
  if (country === 'GB') return 'London';
  return null;
}

function nearestMetro(lat: number, lng: number, pool: Metro[]): Metro | null {
  let best: Metro | null = null;
  let bestDistance = Infinity;
  for (const metro of pool) {
    const distance = distanceKm(lat, lng, metro.lat, metro.lng);
    if (distance < bestDistance) {
      best = metro;
      bestDistance = distance;
    }
  }
  return best;
}

/** "biggest city in their area or state", used for the multi-school viewer lines. */
export function regionalHub(place: SyntheticPlace): string | null {
  const country = place.country?.toUpperCase() ?? '';
  const region = place.region?.toUpperCase() ?? '';
  const pool = METROS.filter((metro) => (country === 'GB' ? UK_REGIONS.has(metro.state) : metro.state === region));
  const biggest = pool.reduce<Metro | null>((best, metro) => (!best || metro.size < best.size ? metro : best), null);
  if (biggest) return country === 'GB' ? biggest.city : `${biggest.city}, ${region}`;
  return nearestBigCity(place);
}

/** The state or nation name for "schools in Florida" phrasing. */
export function regionLabel(place: SyntheticPlace): string | null {
  const country = place.country?.toUpperCase() ?? '';
  const region = place.region?.toUpperCase() ?? '';
  if (!region) return null;
  if (country === 'GB') return { ENG: 'England', SCT: 'Scotland', WLS: 'Wales', NIR: 'Northern Ireland' }[region] ?? null;
  return US_STATE_NAMES[region] ?? null;
}

const US_STATE_NAMES: Record<string, string> = {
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

// ─── names ────────────────────────────────────────────────────────────────────

const MALE_NAMES = [
  'Scott', 'Andrew', 'Marcus', 'Diego', 'Tyler', 'Brandon', 'Jason', 'Kevin', 'Nathan', 'Victor',
  'Chris', 'Daniel', 'Anthony', 'Miguel', 'Ryan', 'Adam', 'Carlos', 'Justin', 'Eric', 'Trevor',
  'Liam', 'Sean', 'Rafael', 'Omar', 'Curtis', 'Damon', 'Jared', 'Travis', 'Wesley', 'Andre',
];

const FEMALE_NAMES = [
  'Andrea', 'Jessica', 'Amanda', 'Monica', 'Rachel', 'Nicole', 'Stephanie', 'Lauren', 'Vanessa', 'Bianca',
  'Erica', 'Melissa', 'Dana', 'Kristen', 'Sofia', 'Tanya', 'Alicia', 'Carmen', 'Heather', 'Renee',
  'Michelle', 'Paula', 'Tara', 'Colleen', 'Diana', 'Nina', 'Alexis', 'Brooke', 'Yolanda', 'Naomi',
];

/** The gender a session-stable persona presents, which fixes its name. */
export type PersonaGender = 'male' | 'female';

export function personaName(gender: PersonaGender, index: number): string {
  const pool = gender === 'male' ? MALE_NAMES : FEMALE_NAMES;
  return pool[((index % pool.length) + pool.length) % pool.length];
}

/** A gender that alternates every tick, so the pool visibly changes every 1.5s. */
export function genderAtTick(base: PersonaGender, tick: number): PersonaGender {
  const flip = Math.floor(tick) % 2 === 1;
  if (!flip) return base;
  return base === 'male' ? 'female' : 'male';
}

// ─── schools and results ──────────────────────────────────────────────────────

const SCHOOL_KINDS = ['boxing gym', 'TKD school', 'karate school', 'BJJ academy', 'MMA gym', 'Muay Thai gym', 'judo club', 'kickboxing gym'];

/** The result the visitor is being sold, phrased as the persona's own goal. */
const AMBITIONS = [
  'recover 32 leads',
  'get more student enrollments',
  'hit 250 students',
  'book extra 27 trials this month',
  'save 15 hours of admin time a week',
];

// ─── generation ───────────────────────────────────────────────────────────────

/** Deterministic per visitor: the same session keeps the same persona and order. */
export interface SyntheticInput {
  place: SyntheticPlace;
  /** Session seed, stable for the visit. */
  seed: number;
  /** Advances every rotation tick (1.5s), so the visible names change. */
  tick: number;
  now: Date;
  /** Filtered average of the session, shown only when the visitor completed one. */
  bookingCount?: number;
  /**
   * The visitor's subdivision, for the after-hours line: "Orange County", "Leeds".
   * Null omits the place rather than guessing one.
   */
  areaName?: string | null;
  /**
   * True between 23:00 and 06:00 in the visitor's own zone, when nobody is plausibly
   * on a call with Ammar. Replaces the live-call line with the after-hours line.
   */
  afterHours?: boolean;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Inclusive integer in [min, max]. */
const pick = (random: () => number, min: number, max: number) => min + Math.floor(random() * (max - min + 1));
const choose = <T>(random: () => number, list: readonly T[]): T => list[Math.floor(random() * list.length)];

/**
 * The rotating FOMO lines. Every line is fabricated; see the file header.
 * Ordered strongest first, and rebuilt each tick so names change every 1.5s.
 */
export function syntheticProofMessages({ place, seed, tick, bookingCount = 0, areaName = null, afterHours = false }: SyntheticInput): ProofMessage[] {
  const random = mulberry32(seed);
  const city = nearestBigCity(place);
  const hub = regionalHub(place);
  const state = regionLabel(place);
  // A person "from" somewhere should be from the visitor's own town when the IP
  // lookup named one, not from a bigger city an hour away. The nearest big city is
  // the fallback, and the multi-school lines deliberately use the wider hub.
  const town = place.city?.trim() || city || hub || state || 'your area';
  const area = city ?? hub ?? state ?? 'your area';

  // One persona per session; only the gender (and so the name) alternates per tick.
  const gender: PersonaGender = random() < 0.5 ? 'male' : 'female';
  const bookingGender = genderAtTick(gender, tick);
  const callGender = genderAtTick(gender, tick + 1);
  const bookerName = personaName(bookingGender, seed % MALE_NAMES.length);
  const callerName = personaName(callGender, (seed >> 3) % MALE_NAMES.length);

  const school = choose(random, SCHOOL_KINDS);
  const ambition = choose(random, AMBITIONS);
  const minutesAgo = pick(random, 1, 9);
  const academyCount = pick(random, 4, 9);
  const schoolCount = pick(random, 2, 3);
  const gymCount = pick(random, 2, 3);
  const viewerCount = pick(random, 2, 4);

  const messages: ProofMessage[] = [];

  // Between 23:00 and 06:00 local, a live call is not believable, so the first line
  // becomes the after-hours total instead. The area is named only when the IP
  // resolved one; otherwise the sentence simply ends at "tonight".
  if (afterHours) {
    const calls = pick(random, 180, 340);
    const trials = pick(random, 120, 240);
    messages.push({
      id: 'after-hours',
      tone: 'live',
      text: `MatBoss answered ${calls} after hours calls tonight and booked ${trials} trials in ${areaName ?? area}`,
    });
  } else {
    messages.push({
      id: 'live-call',
      tone: 'live',
      text: `${callerName} from ${town} is on a call with Ammar now`,
    });
  }

  messages.push(
    {
      id: 'on-way',
      tone: 'live',
      text: `${callerName} from ${town} is on ${callGender === 'male' ? 'his' : 'her'} way to ${ambition}`,
    },
    {
      id: 'just-booked',
      tone: 'booked',
      text: `${bookerName} from ${town} just booked a call`,
    },
    {
      id: 'booked-ago',
      tone: 'booked',
      text: `A ${school} booked this ${minutesAgo} minute${minutesAgo === 1 ? '' : 's'} ago`,
    },
    {
      id: 'week-academies',
      tone: 'booked',
      // Their own town when the IP named one, which is the closest claim to make.
      text: `${academyCount} BJJ academies in ${town} booked in the last week`,
    },
    {
      id: 'viewing',
      tone: 'people',
      // "the biggest city in their area or state", so the wider hub reads right.
      text: `${viewerCount} MMA schools in ${hub ?? area} are viewing this`,
    },
    {
      id: 'next-12h',
      tone: 'booked',
      text: `${schoolCount} karate schools and ${gymCount} Muay Thai gyms will meet Ammar in the next 12 hours`,
    },
  );

  // Only shown to a visitor who has actually completed a booking this session.
  if (bookingCount > 0) {
    messages.push({
      id: 'your-booking',
      tone: 'booked',
      text: `You are one of ${bookingCount} school${bookingCount === 1 ? '' : 's'} that booked with Ammar today`,
    });
  }
  return messages;
}

/**
 * The same fabrication applied to individual slots, so an empty grid still reads
 * as a grid that is being taken. `index` keeps the values stable per slot.
 */
export function syntheticSlotLabels(index: number, seed: number): Array<{ tone: ProofMessage['tone']; text: string }> {
  const random = mulberry32(seed + index * 7919);
  const minutes = pick(random, 1, 14);
  const plural = minutes === 1 ? '' : 's';
  const name = personaName(random() < 0.5 ? 'male' : 'female', index + (seed % 17));
  const school = choose(random, SCHOOL_KINDS);
  const label = choose(random, [
    `Booked ${minutes} minute${plural} ago`,
    `A ${school} reserved this`,
    `${name} booked this ${minutes} min ago`,
    pick(random, 1, 2) === 1 ? 'Someone is booking this now' : 'Being booked right now',
  ]);
  return [{ tone: label.includes('now') ? 'live' : 'booked', text: label }];
}

/** 1.5s: fast enough that the name visibly changes while the visitor reads. */
export const SYNTHETIC_ROTATE_MS = 1500;

/** A stable seed for one visit, so a reload is a new visitor but a rerender is not. */
export function sessionSeed(): number {
  try {
    const KEY = 'matboss_fomo_seed';
    const stored = window.sessionStorage.getItem(KEY);
    if (stored) {
      const value = Number(stored);
      if (Number.isFinite(value)) return value;
    }
    const value = Math.floor(Math.random() * 0xffffffff);
    window.sessionStorage.setItem(KEY, String(value));
    return value;
  } catch {
    return Math.floor(Math.random() * 0xffffffff);
  }
}
