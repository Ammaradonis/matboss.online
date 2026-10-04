import { useEffect, useState } from 'react';
import { getBrowserTimeZone } from './timezone';
import { fetchVisitorGeo } from './visitorGeo';

export interface Currency {
  code: 'USD' | 'GBP';
  symbol: string;
  /** For copy that names the currency, e.g. "every dollar" / "every pound". */
  name: string;
  plural: string;
}

export const USD: Currency = { code: 'USD', symbol: '$', name: 'dollar', plural: 'dollars' };
export const GBP: Currency = { code: 'GBP', symbol: '£', name: 'pound', plural: 'pounds' };

// The UK and the Crown Dependencies, which all spend sterling.
const STERLING_COUNTRIES = new Set(['GB', 'IM', 'JE', 'GG']);
const STERLING_TIME_ZONES = new Set(['Europe/London', 'Europe/Isle_of_Man', 'Europe/Jersey', 'Europe/Guernsey']);

// Until the IP lookup answers (or if it fails), guess from the browser's zone so UK visitors
// don't see a flash of dollars.
let current: Currency = STERLING_TIME_ZONES.has(getBrowserTimeZone() ?? '') ? GBP : USD;
const listeners = new Set<(currency: Currency) => void>();
let started = false;

function startDetection(): void {
  if (started) return;
  started = true;
  void fetchVisitorGeo().then((geo) => {
    const country = geo?.country;
    if (typeof country !== 'string') return;
    current = STERLING_COUNTRIES.has(country.toUpperCase()) ? GBP : USD;
    listeners.forEach((listener) => listener(current));
  });
}

/** Pounds for visitors whose IP is in the UK, dollars for everyone else. */
export function useVisitorCurrency(): Currency {
  const [currency, setCurrency] = useState(current);
  useEffect(() => {
    listeners.add(setCurrency);
    startDetection();
    setCurrency(current);
    return () => {
      listeners.delete(setCurrency);
    };
  }, []);
  return currency;
}
