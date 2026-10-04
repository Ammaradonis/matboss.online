import { useEffect, useState } from 'react';
import { getZonedParts } from './zonedTime';
import { getBrowserTimeZone } from './timezone';

// The visitor's FOMO identity from the visitor-profile function.
//
// `token` seeds the slot fog and the activity lines, so the same visitor sees the
// same grid until they return from a different address or the 180-day epoch rolls.
// `tracked: false` means exempt (the built-in address or one added on /admin): the
// honest calendar is used and nothing is fabricated.

export interface VisitorArea {
  name: string;
  term: string;
  region: string;
  country: string;
}

export interface VisitorProfile {
  tracked: boolean;
  token: string | null;
  epoch: number;
  visits: number;
  area: VisitorArea | null;
  afterHours: boolean;
}

const API_BASE = '/.netlify/functions';
const EMPTY: VisitorProfile = { tracked: false, token: null, epoch: 0, visits: 0, area: null, afterHours: false };

function localHour(): number | null {
  try {
    // The visitor's own clock, falling back to the detected zone.
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || getBrowserTimeZone();
    if (!zone) return new Date().getHours();
    return getZonedParts(new Date(), zone).hour;
  } catch {
    return new Date().getHours();
  }
}

let cached: Promise<VisitorProfile> | null = null;

/** Resolves once per page load. */
export function fetchVisitorProfile(): Promise<VisitorProfile> {
  if (!cached) {
    const hour = localHour();
    cached = fetch(`${API_BASE}/visitor-profile`, {
      cache: 'no-store',
      headers: hour === null ? undefined : { 'x-visitor-hour': String(hour) },
    })
      .then(async (res) => (res.ok ? { ...EMPTY, ...(await res.json()) } as VisitorProfile : EMPTY))
      .catch(() => EMPTY);
  }
  return cached;
}

export function useVisitorProfile(): VisitorProfile {
  const [profile, setProfile] = useState<VisitorProfile>(EMPTY);
  useEffect(() => {
    let active = true;
    void fetchVisitorProfile().then((value) => { if (active) setProfile(value); });
    return () => { active = false; };
  }, []);
  return profile;
}
