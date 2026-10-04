import index from './us-locality-zones.json';

// US time zones learned from the coordinates of 24,000+ martial arts schools in the
// 'U.S. Conquest' spreadsheet (regenerate with scripts/learn-locality-zones.mjs).
// Fourteen states have schools in more than one zone; for those the index goes down
// to ZIP and city level. Held-out accuracy when a ZIP is known: 99.88% overall,
// 99.62% inside multi-zone states (a state-only guess gets 90.82% there).

interface LocalityIndex {
  stateDefaults: Record<string, string>;
  stateZones: Record<string, string[]>;
  zip3: Record<string, string>;
  zip5: Record<string, string>;
  city: Record<string, string>;
}
const data = index as LocalityIndex;

export interface Locality {
  country?: unknown;
  region?: unknown; // ISO 3166-2 subdivision: "TX" or "US-TX"
  city?: unknown;
  postalCode?: unknown;
}

export interface LocalityZone {
  zone: string;
  /** False when only the state is known and it spans more than one zone: prefer the device's zone then. */
  precise: boolean;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function stateCode(region: unknown): string {
  const code = text(region).toUpperCase().replace(/^US-/, '');
  return /^[A-Z]{2}$/.test(code) && data.stateDefaults[code] ? code : '';
}

/** The IANA zone for a US locality (ZIP, then city, then ZIP3, then state), or null outside the US. */
export function localityZone(geo: Locality): LocalityZone | null {
  if (text(geo.country).toUpperCase() !== 'US') return null;
  const state = stateCode(geo.region);
  if (!state) return null;
  const zip = text(geo.postalCode).slice(0, 5);
  const hasZip = /^\d{5}$/.test(zip);
  const city = text(geo.city).toLowerCase();

  if (hasZip && data.zip5[zip]) return { zone: data.zip5[zip], precise: true };
  if (city && data.city[`${state}|${city}`]) return { zone: data.city[`${state}|${city}`], precise: true };
  if (hasZip && data.zip3[zip.slice(0, 3)]) return { zone: data.zip3[zip.slice(0, 3)], precise: true };
  // A ZIP or city with no override sits in the state's main zone; without either, a multi-zone state is a guess.
  return { zone: data.stateDefaults[state], precise: hasZip || Boolean(city) || !data.stateZones[state] };
}

/** Zones with different UTC offsets found among a multi-zone state's schools, most common first; [] otherwise. */
export function stateZones(region: unknown): string[] {
  return data.stateZones[stateCode(region)] ?? [];
}
