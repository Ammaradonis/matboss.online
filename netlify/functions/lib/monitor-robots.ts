import pool from '../db';
import { BlockedUrlError, safeFetch } from './monitor-net';

// robots.txt for the website monitors (RFC 9309). The rules for MatBossMonitor,
// or for every crawler when the file has no group for it, decide whether a page
// may be fetched: the longest matching rule wins and Allow wins a tie, with `*`
// and `$` wildcards. A missing robots.txt (4xx) allows everything; an unreachable
// one (5xx, network error) blocks the site until it can be read again.
// Each site's file is cached for a day, in memory and in the database.

export const MONITOR_AGENT = 'MatBossMonitor';
export const MONITOR_USER_AGENT = `${MONITOR_AGENT}/1.0 (+https://matboss.online/admin; official-site change monitor)`;
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 500_000;

interface Rule { allow: boolean; pattern: string }
interface Group { agents: string[]; rules: Rule[] }

export interface RobotsDecision {
  allowed: boolean;
  reason: string;
}

/** Parses a robots.txt body into its user-agent groups. */
export function parseRobots(body: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let collectingAgents = false;
  for (const raw of body.split(/\r?\n|\r/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const colon = line.indexOf(':');
    if (colon < 1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === 'user-agent') {
      if (!collectingAgents || !current) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      collectingAgents = true;
    } else if (field === 'allow' || field === 'disallow') {
      collectingAgents = false;
      if (!current) continue;
      // An empty Disallow allows everything: no rule.
      if (value) current.rules.push({ allow: field === 'allow', pattern: value });
    } else {
      collectingAgents = false;
    }
  }
  return groups;
}

function patternRegex(pattern: string): RegExp {
  const anchored = pattern.endsWith('$');
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`);
}

const normalizePath = (path: string) => {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
};

/** Whether `pathAndQuery` may be fetched under these rules. */
export function robotsAllows(groups: Group[], pathAndQuery: string, agent = MONITOR_AGENT): boolean {
  if (pathAndQuery === '/robots.txt') return true;
  const token = agent.toLowerCase();
  const named = groups.filter((group) => group.agents.includes(token));
  const applicable = named.length ? named : groups.filter((group) => group.agents.includes('*'));
  const path = normalizePath(pathAndQuery);
  let best: Rule | null = null;
  for (const rule of applicable.flatMap((group) => group.rules)) {
    if (!patternRegex(normalizePath(rule.pattern)).test(path)) continue;
    const longer = !best || rule.pattern.length > best.pattern.length;
    const tieAllow = best && rule.pattern.length === best.pattern.length && rule.allow && !best.allow;
    if (longer || tieAllow) best = rule;
  }
  return !best || best.allow;
}

type CacheEntry = { status: number; body: string; fetchedAt: number };
const memory = new Map<string, CacheEntry>();

let tablePromise: Promise<void> | undefined;
function ensureTable(): Promise<void> {
  if (!tablePromise) tablePromise = pool.query(`CREATE TABLE IF NOT EXISTS site_robots (
      origin TEXT PRIMARY KEY,
      status INTEGER NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`).then(() => undefined, (error) => { tablePromise = undefined; throw error; });
  return tablePromise;
}

async function fetchRobots(origin: string, timeoutMs: number): Promise<CacheEntry> {
  try {
    const res = await safeFetch(`${origin}/robots.txt`, {
      headers: { 'User-Agent': MONITOR_USER_AGENT, Accept: 'text/plain,*/*;q=0.5' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = res.ok ? (await res.text()).slice(0, MAX_BYTES) : '';
    if (!res.ok) await res.arrayBuffer().catch(() => undefined);
    return { status: res.status, body, fetchedAt: Date.now() };
  } catch (error) {
    if (error instanceof BlockedUrlError) throw error;
    return { status: 0, body: '', fetchedAt: Date.now() };
  }
}

async function robotsFor(origin: string, timeoutMs: number): Promise<CacheEntry> {
  const cached = memory.get(origin);
  if (cached && Date.now() - cached.fetchedAt < TTL_MS) return cached;
  await ensureTable();
  const row = (await pool.query<{ status: number; body: string; fetched_at: Date }>(
    'SELECT status, body, fetched_at FROM site_robots WHERE origin = $1', [origin])).rows[0];
  // A cached failure is retried sooner than a good copy.
  const ttl = row && (row.status === 0 || row.status >= 500) ? 30 * 60 * 1000 : TTL_MS;
  if (row && Date.now() - new Date(row.fetched_at).getTime() < ttl) {
    const entry = { status: row.status, body: row.body, fetchedAt: new Date(row.fetched_at).getTime() };
    memory.set(origin, entry);
    return entry;
  }
  const fresh = await fetchRobots(origin, timeoutMs);
  await pool.query(`INSERT INTO site_robots (origin, status, body, fetched_at) VALUES ($1, $2, $3, NOW())
    ON CONFLICT (origin) DO UPDATE SET status = EXCLUDED.status, body = EXCLUDED.body, fetched_at = NOW()`,
  [origin, fresh.status, fresh.body]);
  memory.set(origin, fresh);
  return fresh;
}

/** Whether the site's robots.txt lets the monitor fetch `url`. */
export async function checkRobots(url: string, timeoutMs = 8000): Promise<RobotsDecision> {
  const target = new URL(url);
  const entry = await robotsFor(target.origin, timeoutMs);
  if (entry.status === 0 || entry.status >= 500) {
    return { allowed: false, reason: `robots.txt could not be read (${entry.status || 'network error'}); the site is skipped until it can.` };
  }
  if (entry.status >= 400) return { allowed: true, reason: 'No robots.txt: allowed.' };
  const allowed = robotsAllows(parseRobots(entry.body), `${target.pathname}${target.search}`);
  return { allowed, reason: allowed ? 'Allowed by robots.txt.' : 'robots.txt disallows this page for automated monitors.' };
}

export function forgetRobotsCache(): void {
  memory.clear();
}
