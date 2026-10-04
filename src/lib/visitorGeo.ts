// One IP geolocation lookup per page load, shared by time zone and currency detection.

const GEO_ENDPOINT = '/.netlify/functions/visitor-timezone';
const GEO_TIMEOUT_MS = 2500;

export interface VisitorGeo {
  timezone: unknown;
  country: unknown;
  /** Zones of the visitor's US state when it spans more than one (from the school-address index). */
  stateZones: unknown;
}

async function loadVisitorGeo(): Promise<VisitorGeo | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), GEO_TIMEOUT_MS);
  try {
    // Never reuse a stored answer: the location has to come from this visit's IP.
    const res = await fetch(GEO_ENDPOINT, {
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { timezone?: unknown; country?: unknown; stateZones?: unknown };
    return { timezone: data.timezone, country: data.country, stateZones: data.stateZones };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

let request: Promise<VisitorGeo | null> | null = null;

/** Resolves once per page load: the IP lookup's raw (unvalidated) fields, or null if it failed. */
export function fetchVisitorGeo(): Promise<VisitorGeo | null> {
  if (!request) request = loadVisitorGeo();
  return request;
}
