import type { Context } from '@netlify/functions';
import { decodeSlotId } from '../../src/lib/bookingRules';
import { presenceKey, presenceSnapshot, recordPresence, removePresence } from './lib/presence-store';

// Heartbeat from the homepage calendar's FOMO style (every ~20 s while visible).
// Body: { visible: [slot ids on screen], form: slot id in the booking form | null } or { leave: true }.
// Returns how many others are looking right now, and at which of these slots.

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store, max-age=0' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
const slotId = (value: unknown): value is number => typeof value === 'number' && decodeSlotId(value) !== null;

export default async (req: Request, context: Context) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  const origin = req.headers.get('origin');
  if ((origin && origin !== new URL(req.url).origin) || req.headers.get('sec-fetch-site') === 'cross-site') {
    return json(403, { error: 'Invalid origin' });
  }
  // sendBeacon posts text/plain, so parse the text either way.
  const body = await req.text().then((text) => JSON.parse(text || '{}')).catch(() => ({})) as Record<string, unknown>;
  const ip = context?.ip || req.headers.get('x-nf-client-connection-ip');
  // Without an address, visits can't be counted once each, so they aren't counted at all.
  if (!ip) return json(200, { viewers: 0, same_region: 0, slot_viewers: {}, slot_in_form: [] });

  try {
    const key = presenceKey(ip);
    if (body.leave === true) {
      await removePresence(key);
      return json(200, { left: true });
    }
    const geo = (context?.geo ?? {}) as { subdivision?: { code?: unknown }; country?: { code?: unknown } };
    const code = (value: unknown, pattern: RegExp) => (typeof value === 'string' && pattern.test(value) ? value.toUpperCase().replace(/^US-/, '') : null);
    const place = { country: code(geo.country?.code, /^[A-Z]{2}$/i), region: code(geo.subdivision?.code, /^(US-)?[A-Z0-9]{1,3}$/i) };
    const visible = Array.isArray(body.visible) ? [...new Set(body.visible.filter(slotId))].slice(0, 48) : [];
    const formSlot = slotId(body.form) ? body.form : null;
    await recordPresence({ key, ...place, visible, formSlot });
    return json(200, await presenceSnapshot(key, place, formSlot && !visible.includes(formSlot) ? [...visible, formSlot] : visible));
  } catch (error) {
    console.error('Calendar presence failed:', (error as Error)?.message);
    return json(503, { error: 'Presence unavailable' });
  }
};
