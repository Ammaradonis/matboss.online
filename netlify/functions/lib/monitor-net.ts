import { lookup } from 'dns/promises';
import { isIP } from 'net';
import { checkMonitorUrl } from '../../../src/lib/monitorModel';

// Outbound requests for the website monitors only ever reach public web
// servers: every address a host name resolves to is checked, and redirects are
// followed one hop at a time so each new location is checked too. This keeps an
// admin-entered URL (or a redirect) from reaching the function's own network.

const MAX_REDIRECTS = 5;

export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const [a, b] = address.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19));
  }
  if (version === 6) {
    const v6 = address.toLowerCase();
    if (v6.startsWith('::ffff:')) return isPrivateAddress(v6.slice(7));
    return v6 === '::' || v6 === '::1' || v6.startsWith('fc') || v6.startsWith('fd') || /^fe[89ab]/.test(v6) || v6.startsWith('ff');
  }
  return true;
}

type Resolver = (host: string) => Promise<string[]>;
const systemResolver: Resolver = async (host) => (await lookup(host, { all: true })).map((entry) => entry.address);
const overrides = globalThis as typeof globalThis & { __monitorHostResolver?: Resolver | null };
const resolveHost: Resolver = (host) => (overrides.__monitorHostResolver ?? systemResolver)(host);

/** Tests replace DNS with fixed answers (kept on globalThis, so every bundled copy of this module sees it). */
export function setHostResolver(resolver: Resolver | null): void {
  overrides.__monitorHostResolver = resolver;
}

export class BlockedUrlError extends Error {}

export async function assertPublicUrl(target: string): Promise<URL> {
  const problem = checkMonitorUrl(target);
  if (problem) throw new BlockedUrlError(problem);
  const url = new URL(target);
  let addresses: string[];
  try {
    addresses = await resolveHost(url.hostname);
  } catch {
    throw new BlockedUrlError(`${url.hostname} could not be found.`);
  }
  if (!addresses.length || addresses.some(isPrivateAddress)) {
    throw new BlockedUrlError(`${url.hostname} points to a private network address, which monitors may not reach.`);
  }
  return url;
}

/** fetch() for monitors: public hosts only, redirects re-checked hop by hop. */
export async function safeFetch(target: string, init: RequestInit): Promise<Response> {
  let current = target;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicUrl(current);
    const res = await fetch(current, { ...init, redirect: 'manual' });
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel().catch(() => undefined);
      current = new URL(location, current).toString();
      continue;
    }
    return res;
  }
  throw new BlockedUrlError('Too many redirects.');
}
