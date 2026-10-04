import type { Context } from '@netlify/functions';
import { find } from 'geo-tz';
import { localityZone, stateZones } from './lib/locality-zone';

// Returns the visitor's IANA time zone and ISO country code, which Netlify derives from the request IP.
// Nothing is stored or logged, and the response is never shared between visitors.

const headers = {
  'Content-Type': 'application/json',
  'Cache-Control': 'private, no-store, max-age=0',
};

function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function isValidCountryCode(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z]{2}$/.test(value);
}

interface GeoHeader {
  timezone?: unknown;
  country?: { code?: unknown };
  latitude?: unknown;
  longitude?: unknown;
  city?: unknown;
  postalCode?: unknown;
  subdivision?: { code?: unknown; name?: unknown };
}

// A lookup that only resolved the country carries a default point and zone for it
// (for the US, a spot in Kansas on Central time). In countries with several zones
// that guess is wrong for most visitors, so the device's own zone is used instead.
const MULTI_ZONE_COUNTRIES = new Set(['US', 'CA', 'MX', 'BR', 'AU', 'RU', 'ID', 'KZ', 'MN', 'CD', 'CL', 'ES', 'PT', 'EC', 'NZ']);

function coordinatesZone(geo: GeoHeader): string | null {
  const { latitude, longitude } = geo;
  if (typeof latitude !== 'number' || typeof longitude !== 'number'
    || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  try {
    const zones = find(latitude, longitude).filter(isValidTimeZone);
    // Boundary/contested locations need a device zone or manual selection.
    return zones.length === 1 ? zones[0] : null;
  } catch { return null; }
}

// Netlify also forwards its IP geolocation as a base64 JSON header; used if context.geo is empty.
function geoFromHeader(req: Request): GeoHeader {
  const raw = req.headers.get('x-nf-geo');
  if (!raw) return {};
  const decoders = [(v: string) => Buffer.from(v, 'base64').toString('utf8'), (v: string) => v];
  for (const decode of decoders) {
    try {
      const parsed = JSON.parse(decode(raw)) as unknown;
      if (parsed && typeof parsed === 'object') return parsed as GeoHeader;
    } catch {
      // try the next encoding
    }
  }
  return {};
}

export default async (req: Request, context: Context) => {
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  }

  const fromHeader = geoFromHeader(req);
  const geo: GeoHeader = context?.geo ?? {};
  const country =
    [geo.country?.code, fromHeader.country?.code].find(isValidCountryCode)?.toUpperCase() ?? null;
  const region = geo.subdivision?.code ?? fromHeader.subdivision?.code;
  const city = geo.city ?? fromHeader.city;
  const postalCode = geo.postalCode ?? fromHeader.postalCode;
  const trustIp = Boolean(city || postalCode) || !MULTI_ZONE_COUNTRIES.has(country ?? '');
  // ZIP → city → state lookup learned from 24,000+ US school addresses (scripts/learn-locality-zones.mjs).
  const locality = localityZone({ country, region, city, postalCode });

  const timezone = (trustIp ? [geo.timezone, fromHeader.timezone].find(isValidTimeZone) : undefined)
    ?? (locality?.precise ? locality.zone : undefined)
    ?? (trustIp ? coordinatesZone(geo) ?? coordinatesZone(fromHeader) : null);

  return new Response(
    // stateZones lets the browser prefer its own zone when the visitor's state spans several.
    JSON.stringify({ timezone, country, stateZones: country === 'US' ? stateZones(region) : [], source: timezone ? 'ip' : 'unavailable' }),
    { status: 200, headers }
  );
};
