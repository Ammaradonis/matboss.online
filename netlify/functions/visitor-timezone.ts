import type { Context } from '@netlify/functions';

// Returns the visitor's IANA time zone, which Netlify derives from the request IP.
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

// Netlify also forwards its IP geolocation as a base64 JSON header; used if context.geo is empty.
function timeZoneFromGeoHeader(req: Request): string | undefined {
  const raw = req.headers.get('x-nf-geo');
  if (!raw) return undefined;
  const decoders = [(v: string) => Buffer.from(v, 'base64').toString('utf8'), (v: string) => v];
  for (const decode of decoders) {
    try {
      const parsed = JSON.parse(decode(raw)) as { timezone?: unknown };
      if (isValidTimeZone(parsed.timezone)) return parsed.timezone;
    } catch {
      // try the next encoding
    }
  }
  return undefined;
}

export default async (req: Request, context: Context) => {
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  }

  const fromContext = context?.geo?.timezone;
  const timezone = isValidTimeZone(fromContext) ? fromContext : timeZoneFromGeoHeader(req);

  return new Response(
    JSON.stringify({ timezone: timezone ?? null, source: timezone ? 'ip' : 'unavailable' }),
    { status: 200, headers }
  );
};
