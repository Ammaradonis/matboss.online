import type { Context } from '@netlify/functions';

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
  const timezone = [context?.geo?.timezone, fromHeader.timezone].find(isValidTimeZone) ?? null;
  const country =
    [context?.geo?.country?.code, fromHeader.country?.code].find(isValidCountryCode)?.toUpperCase() ?? null;

  return new Response(
    JSON.stringify({ timezone, country, source: timezone ? 'ip' : 'unavailable' }),
    { status: 200, headers }
  );
};
