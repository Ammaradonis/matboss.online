import { isValidTimeZone } from './zonedTime';
import { SEVERITIES, type Category, type Severity } from './notificationModel';

// Website monitors as the admin configures them at /admin/monitors: what to
// watch, how often, what counts as a change, and how its alerts are routed.
// Shared by the admin page and the admin-monitors function.

export const MONITOR_BRANDS = ['apple', 'samsung', 'other'] as const;
export type MonitorBrand = typeof MONITOR_BRANDS[number];

export const MONITOR_KINDS = ['auto', 'page', 'feed'] as const;
export type MonitorKind = typeof MONITOR_KINDS[number];

export const MONITOR_MODES = ['auto', 'full', 'section'] as const;
export type MonitorMode = typeof MONITOR_MODES[number];

export const MONITOR_CATEGORIES = ['product_launch', 'preorder', 'promotion', 'website_change'] as const satisfies readonly Category[];
export type MonitorCategory = typeof MONITOR_CATEGORIES[number];

export const MIN_INTERVAL_MINUTES = 15;
export const MAX_INTERVAL_MINUTES = 1440;
/** During a confirmed preorder or launch window, matching monitors are checked this often. */
export const BOOST_INTERVAL_MINUTES = 5;

export interface MonitorOptions {
  includeKeywords: string[];
  excludeKeywords: string[];
  ignorePatterns: string[];
  minChangeChars: number;
  trackLinks: boolean;
}

export interface MonitorRouting {
  severity: Severity | null;
  push: 'default' | 'always' | 'never';
  quietBypass: boolean;
  maxPerHour: number | null;
  cooldownMinutes: number | null;
}

export interface MonitorInput {
  name: string;
  url: string;
  kind: MonitorKind;
  brand: MonitorBrand;
  official: boolean;
  category: MonitorCategory;
  purpose: string;
  region: string | null;
  language: string | null;
  currency: string | null;
  timeZone: string | null;
  enabled: boolean;
  intervalMinutes: number;
  adaptive: boolean;
  mode: MonitorMode;
  selector: string | null;
  options: MonitorOptions;
  routing: MonitorRouting;
}

export const DEFAULT_MONITOR_OPTIONS: MonitorOptions = {
  includeKeywords: [], excludeKeywords: [], ignorePatterns: [], minChangeChars: 80, trackLinks: false,
};

export const DEFAULT_MONITOR_ROUTING: MonitorRouting = {
  severity: null, push: 'default', quietBypass: false, maxPerHour: null, cooldownMinutes: null,
};

const isObject = (value: unknown): value is Record<string, any> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isIn = <T extends string>(list: readonly T[], value: unknown): value is T => typeof value === 'string' && (list as readonly string[]).includes(value);

function words(value: unknown, label: string): string[] | string {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const cleaned = [...new Set(list.map((v) => (typeof v === 'string' ? v.trim() : '')).filter(Boolean))];
  if (cleaned.length > 20) return `${label}: at most 20.`;
  if (cleaned.some((v) => v.length > 60)) return `${label}: each at most 60 characters.`;
  return cleaned;
}

function optionalInteger(value: unknown, min: number, max: number): number | null | undefined {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
}

/** A plain http(s) URL on a public host name; private addresses are refused again on the server, after DNS. */
export function checkMonitorUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return 'Enter the page address (https://…).';
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return 'Enter the full page address, starting with https://.';
  }
  if (!['http:', 'https:'].includes(url.protocol)) return 'Only http and https pages can be monitored.';
  if (url.username || url.password) return 'Addresses with a user name or password cannot be monitored.';
  if (url.port && !['80', '443'].includes(url.port)) return 'Only the standard web ports (80 and 443) can be monitored.';
  const host = url.hostname.toLowerCase();
  if (!host.includes('.') || /^(localhost|.*\.(local|internal|localhost|lan|home|corp))$/.test(host)
    || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith('[')) {
    return 'Use a public website name, not an IP address or local host.';
  }
  return null;
}

type Parsed = { ok: true; monitor: MonitorInput } | { ok: false; error: string };

export function parseMonitorInput(raw: unknown): Parsed {
  if (!isObject(raw)) return { ok: false, error: 'Monitor details are missing.' };
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name || name.length > 80) return { ok: false, error: 'Give the monitor a name (up to 80 characters).' };
  const urlError = checkMonitorUrl(raw.url);
  if (urlError) return { ok: false, error: urlError };
  const url = new URL(String(raw.url).trim()).toString();

  const kind = raw.kind ?? 'auto';
  if (!isIn(MONITOR_KINDS, kind)) return { ok: false, error: 'Unknown monitor type.' };
  const brand = raw.brand ?? 'other';
  if (!isIn(MONITOR_BRANDS, brand)) return { ok: false, error: 'Unknown manufacturer.' };
  const category = raw.category ?? 'website_change';
  if (!isIn(MONITOR_CATEGORIES, category)) return { ok: false, error: 'Unknown category.' };
  const purpose = typeof raw.purpose === 'string' ? raw.purpose.trim().slice(0, 200) : '';

  const region = typeof raw.region === 'string' && raw.region.trim() ? raw.region.trim().toUpperCase() : null;
  if (region && !/^[A-Z]{2,3}$/.test(region)) return { ok: false, error: 'The region is a 2-letter code, such as AT.' };
  const language = typeof raw.language === 'string' && raw.language.trim() ? raw.language.trim() : null;
  if (language && !/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(language)) return { ok: false, error: 'The language is a code such as de-AT.' };
  const currency = typeof raw.currency === 'string' && raw.currency.trim() ? raw.currency.trim().toUpperCase() : null;
  if (currency && !/^[A-Z]{3}$/.test(currency)) return { ok: false, error: 'The currency is a 3-letter code, such as EUR.' };
  const timeZone = typeof raw.timeZone === 'string' && raw.timeZone.trim() ? raw.timeZone.trim() : null;
  if (timeZone && !isValidTimeZone(timeZone)) return { ok: false, error: 'Pick a valid time zone.' };

  const intervalMinutes = Number(raw.intervalMinutes ?? 60);
  if (!Number.isInteger(intervalMinutes) || intervalMinutes < MIN_INTERVAL_MINUTES || intervalMinutes > MAX_INTERVAL_MINUTES) {
    return { ok: false, error: `Check every ${MIN_INTERVAL_MINUTES} to ${MAX_INTERVAL_MINUTES} minutes.` };
  }
  const mode = raw.mode ?? (raw.selector ? 'section' : 'auto');
  if (!isIn(MONITOR_MODES, mode)) return { ok: false, error: 'Unknown monitoring mode.' };
  const selector = typeof raw.selector === 'string' && raw.selector.trim() ? raw.selector.trim() : null;
  if (mode === 'section' && !selector) return { ok: false, error: 'Enter the CSS selector of the section to watch.' };
  if (selector && selector.length > 300) return { ok: false, error: 'The selector is too long.' };

  const o = isObject(raw.options) ? raw.options : {};
  const includeKeywords = words(o.includeKeywords, 'Keywords to require');
  if (typeof includeKeywords === 'string') return { ok: false, error: includeKeywords };
  const excludeKeywords = words(o.excludeKeywords, 'Keywords to ignore');
  if (typeof excludeKeywords === 'string') return { ok: false, error: excludeKeywords };
  const ignorePatterns = Array.isArray(o.ignorePatterns) ? o.ignorePatterns.map((p: unknown) => String(p).trim()).filter(Boolean) : [];
  if (ignorePatterns.length > 10 || ignorePatterns.some((p: string) => p.length > 200)) return { ok: false, error: 'At most 10 ignore patterns of up to 200 characters.' };
  for (const pattern of ignorePatterns) {
    try {
      new RegExp(pattern);
    } catch {
      return { ok: false, error: `This ignore pattern is not a valid regular expression: ${pattern}` };
    }
  }
  const minChangeChars = Number(o.minChangeChars ?? DEFAULT_MONITOR_OPTIONS.minChangeChars);
  if (!Number.isInteger(minChangeChars) || minChangeChars < 10 || minChangeChars > 5000) {
    return { ok: false, error: 'The minimum change is 10 to 5000 characters.' };
  }

  const r = isObject(raw.routing) ? raw.routing : {};
  const severity = r.severity === null || r.severity === undefined || r.severity === '' ? null : r.severity;
  if (severity !== null && !isIn(SEVERITIES, severity)) return { ok: false, error: 'Unknown severity.' };
  const push = r.push ?? 'default';
  if (!isIn(['default', 'always', 'never'] as const, push)) return { ok: false, error: 'Unknown phone alert setting.' };
  const maxPerHour = optionalInteger(r.maxPerHour, 1, 60);
  if (maxPerHour === undefined) return { ok: false, error: 'Alerts per hour: 1 to 60, or empty for the default.' };
  const cooldownMinutes = optionalInteger(r.cooldownMinutes, 0, 1440);
  if (cooldownMinutes === undefined) return { ok: false, error: 'Cooldown: 0 to 1440 minutes, or empty for the default.' };

  return {
    ok: true,
    monitor: {
      name, url, kind, brand, official: raw.official !== false, category, purpose, region, language, currency, timeZone,
      enabled: raw.enabled !== false, intervalMinutes, adaptive: raw.adaptive !== false, mode, selector,
      options: { includeKeywords, excludeKeywords, ignorePatterns, minChangeChars, trackLinks: o.trackLinks === true },
      routing: { severity, push, quietBypass: r.quietBypass === true, maxPerHour, cooldownMinutes },
    },
  };
}
