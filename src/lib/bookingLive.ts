import { useEffect, useRef, useState } from 'react';
import type { BookingActivityFeed, PresenceSnapshot } from './bookingProof';
import type { SyntheticPlace } from './syntheticProof';
import { fetchVisitorGeo } from './visitorGeo';

// Live data behind the booking calendar's social proof. Activity comes from
// confirmed reservations; presence from other visitors' calendar heartbeats.

const API_BASE = '/.netlify/functions';

/** Confirmed-booking activity, refreshed every minute. Null while loading or if unavailable. */
export function useBookingActivity(): BookingActivityFeed | null {
  const [activity, setActivity] = useState<BookingActivityFeed | null>(null);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE}/booking-activity`, { cache: 'no-store', signal: controller.signal });
        const data = res.ok ? await res.json() : null;
        if (active) setActivity(data);
      } catch {
        if (active) setActivity(null);
      }
    };
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);
  return activity;
}

/** The visitor's own state/nation and IP coordinates from this visit's lookup (shared with time zone detection). */
export function useVisitorPlace(): SyntheticPlace {
  const [place, setPlace] = useState<SyntheticPlace>({ city: null, region: null, country: null, latitude: null, longitude: null });
  useEffect(() => {
    let active = true;
    void fetchVisitorGeo().then((geo) => {
      const text = (value: unknown) => (typeof value === 'string' && value ? value : null);
      const coord = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
      if (active && geo) {
        setPlace({
          country: text(geo.country), region: text(geo.region), city: text(geo.city),
          latitude: coord(geo.latitude), longitude: coord(geo.longitude),
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);
  return place;
}

const HEARTBEAT_MS = 20_000;

/**
 * Tells the server which slots this visitor has on screen (and which one is in the
 * booking form), and returns what everyone else is doing. Only runs when enabled.
 */
export function useCalendarPresence(enabled: boolean, visible: number[], formSlot: number | null): PresenceSnapshot | null {
  const [snapshot, setSnapshot] = useState<PresenceSnapshot | null>(null);
  const latest = useRef({ visible, formSlot });
  latest.current = { visible, formSlot };
  const visibleKey = visible.join(',');

  useEffect(() => {
    if (!enabled) {
      setSnapshot(null);
      return;
    }
    let active = true;
    const send = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const res = await fetch(`${API_BASE}/calendar-presence`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ visible: latest.current.visible, form: latest.current.formSlot }),
        });
        const data = res.ok ? await res.json() : null;
        if (active && data && typeof data.viewers === 'number') setSnapshot(data);
      } catch {
        // Presence is a nicety; the calendar works without it.
      }
    };
    // Settle briefly so a burst of clicks sends one heartbeat.
    const first = window.setTimeout(send, 400);
    const timer = window.setInterval(send, HEARTBEAT_MS);
    const onVisible = () => document.visibilityState === 'visible' && void send();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, visibleKey, formSlot]);

  // Leaving the page removes this visitor at once instead of after the timeout.
  useEffect(() => {
    if (!enabled) return;
    const leave = () => navigator.sendBeacon?.(`${API_BASE}/calendar-presence`, JSON.stringify({ leave: true }));
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, [enabled]);

  return snapshot;
}
