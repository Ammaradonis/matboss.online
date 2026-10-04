import './envLoader';
import type { Context } from '@netlify/functions';
import { hasDatabaseConfig } from './lib/database';
import { geoArea } from './lib/geo-area';
import { ephemeralProfile, normaliseIp, rememberVisitor } from './lib/visitor-store';

// The visitor's identity for the FOMO layer, plus what the after-hours line may name.
//
// GET → { tracked, token, epoch, visits, afterHours, area }
//
// `tracked: false` means this address is exempt (the built-in one, or one the admin
// added). Exempt visitors get no token, so they fall through to the honest calendar
// and are not written to the database at all.
//
// This response is private and never cached: it is specific to one address.

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store, max-age=0' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });

/** Local hour is 23..05 => the after-hours line replaces the "on a call now" line. */
export const AFTER_HOURS_FROM = 23;
export const AFTER_HOURS_TO = 6;

/**
 * Strict about its input on purpose: `null < 6` is true in JavaScript, so a missing
 * or unreadable hour would otherwise put every visitor on the after-hours line.
 * An hour we do not know is treated as "not after hours".
 */
const isAfterHours = (hour: number | null): boolean =>
  hour !== null && (hour >= AFTER_HOURS_FROM || hour < AFTER_HOURS_TO);

export default async (req: Request, context: Context) => {
  if (req.method !== 'GET') return json(405, { error: 'Method not allowed' });

  const geo = (context?.geo ?? {}) as {
    country?: { code?: unknown }; subdivision?: { code?: unknown }; city?: unknown;
  };
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
  const country = text(geo.country?.code)?.toUpperCase() ?? null;
  const region = text(geo.subdivision?.code)?.toUpperCase().replace(/^US-/, '') ?? null;
  const city = text(geo.city);
  const ip = context?.ip || req.headers.get('x-nf-client-connection-ip');

  const area = geoArea({ country, region, city });

  // The after-hours decision needs the visitor's own clock. The browser knows its
  // zone; the server only marks whether it is currently the small hours there, so
  // the line is chosen from a real local hour rather than the server's.
  //
  // The header must be tested before it is converted: Number(null) is 0, not NaN, so
  // a missing header would otherwise read as midnight and put every header-less
  // visitor on the after-hours line.
  const rawHour = req.headers.get('x-visitor-hour');
  const parsedHour = rawHour === null || rawHour.trim() === '' ? NaN : Number(rawHour);
  const hour = Number.isInteger(parsedHour) && parsedHour >= 0 && parsedHour <= 23 ? parsedHour : null;
  const afterHours = isAfterHours(hour);

  // An exempt or unidentified visitor gets no identity at all: no token to seed the
  // grid with, and no invented lines. `token: null` is explicit so the browser never
  // has to tell "absent" from "not sent".
  const untracked = (reason: string) => json(200, {
    tracked: false, reason, token: null, epoch: 0, visits: 0, area, afterHours,
  });

  if (!ip || !normaliseIp(ip)) return untracked('no_ip');

  try {
    // Without a database there is nothing to remember, so the identity is derived
    // from the address instead; the grid still rotates, it just is not stored.
    const profile = hasDatabaseConfig()
      ? await rememberVisitor({ ip, country, region, city })
      : ephemeralProfile(ip);

    if (!profile) return untracked('exempt');

    return json(200, {
      tracked: true,
      token: profile.token,
      epoch: profile.epoch,
      visits: profile.visits,
      area,
      afterHours,
    });
  } catch (error) {
    console.error('Visitor profile failed:', (error as Error)?.message);
    // Never block the calendar on this: fall back to untracked and let the honest
    // layer show.
    return untracked('error');
  }
};
