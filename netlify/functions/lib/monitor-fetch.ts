import { BlockedUrlError, safeFetch } from './monitor-net';
import { checkRobots, MONITOR_USER_AGENT } from './monitor-robots';

// One polite request for a website monitor: robots.txt first, then a
// conditional GET (If-None-Match / If-Modified-Since) with the monitor's
// language, an honest user agent, a timeout and a size cap. It never retries by
// itself and never works around a block: a 403, a 429 or a CAPTCHA page is
// reported as it is, and the scheduler backs off.

export const MAX_PAGE_BYTES = 3_000_000;

export interface FetchInput {
  url: string;
  etag?: string | null;
  lastModified?: string | null;
  language?: string | null;
  timeoutMs: number;
}

export interface FetchResult {
  outcome: 'ok' | 'not_modified' | 'blocked' | 'http_error' | 'network_error';
  status: number;
  body: string;
  contentType: string;
  etag: string | null;
  lastModified: string | null;
  finalUrl: string;
  bytes: number;
  truncated: boolean;
  durationMs: number;
  retryAfterSeconds: number | null;
  error: string | null;
}

function acceptLanguage(language: string | null | undefined): string {
  if (!language) return 'en;q=0.8,*;q=0.5';
  const base = language.split('-')[0];
  return base !== language ? `${language},${base};q=0.9,en;q=0.5` : `${language},en;q=0.5`;
}

/** Retry-After as seconds: a number of seconds or an HTTP date. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (!value) return null;
  if (/^\d+$/.test(value.trim())) return Number(value.trim());
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.max(0, Math.round((at - now) / 1000)) : null;
}

async function readCapped(res: Response, maxBytes: number): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  if (!res.body) return { bytes: new Uint8Array(await res.arrayBuffer()), truncated: false };
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
    if (total >= maxBytes) {
      truncated = true;
      await reader.cancel().catch(() => undefined);
      break;
    }
  }
  const bytes = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    const slice = chunk.subarray(0, Math.min(chunk.byteLength, bytes.byteLength - offset));
    bytes.set(slice, offset);
    offset += slice.byteLength;
    if (offset >= bytes.byteLength) break;
  }
  return { bytes, truncated };
}

function decode(bytes: Uint8Array, contentType: string): string {
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1]?.toLowerCase() ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

export async function politeFetch(input: FetchInput): Promise<FetchResult> {
  const started = Date.now();
  const base = {
    status: 0, body: '', contentType: '', etag: null, lastModified: null, finalUrl: input.url, bytes: 0,
    truncated: false, retryAfterSeconds: null, error: null,
  };
  // One time limit for robots.txt and the page together.
  const deadline = started + input.timeoutMs;
  let robots;
  try {
    robots = await checkRobots(input.url, Math.min(4000, Math.round(input.timeoutMs / 2)));
  } catch (error) {
    if (!(error instanceof BlockedUrlError)) throw error;
    return { ...base, outcome: 'blocked', durationMs: Date.now() - started, error: error.message };
  }
  if (!robots.allowed) return { ...base, outcome: 'blocked', durationMs: Date.now() - started, error: robots.reason };

  const headers: Record<string, string> = {
    'User-Agent': MONITOR_USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/rss+xml,application/atom+xml,application/xml;q=0.9,*/*;q=0.5',
    'Accept-Language': acceptLanguage(input.language),
  };
  if (input.etag) headers['If-None-Match'] = input.etag;
  if (input.lastModified) headers['If-Modified-Since'] = input.lastModified;

  try {
    const res = await safeFetch(input.url, { headers, signal: AbortSignal.timeout(Math.max(1000, deadline - Date.now())) });
    const common = {
      ...base,
      status: res.status,
      contentType: res.headers.get('content-type') ?? '',
      etag: res.headers.get('etag'),
      lastModified: res.headers.get('last-modified'),
      finalUrl: res.url || input.url,
      retryAfterSeconds: parseRetryAfter(res.headers.get('retry-after')),
    };
    if (res.status === 304) {
      await res.arrayBuffer().catch(() => undefined);
      return { ...common, outcome: 'not_modified', etag: common.etag ?? input.etag ?? null,
        lastModified: common.lastModified ?? input.lastModified ?? null, durationMs: Date.now() - started };
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      const blocked = res.status === 401 || res.status === 403 || res.status === 429;
      return {
        ...common,
        outcome: 'http_error',
        durationMs: Date.now() - started,
        error: blocked
          ? `The site refused the request (HTTP ${res.status}). MatBoss does not work around access controls; it backs off and tries later.`
          : `HTTP ${res.status}`,
      };
    }
    const { bytes, truncated } = await readCapped(res, MAX_PAGE_BYTES);
    return { ...common, outcome: 'ok', body: decode(bytes, common.contentType), bytes: bytes.byteLength, truncated,
      durationMs: Date.now() - started };
  } catch (error) {
    if (error instanceof BlockedUrlError) return { ...base, outcome: 'blocked', durationMs: Date.now() - started, error: error.message };
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return { ...base, outcome: 'network_error', durationMs: Date.now() - started,
      error: timedOut ? `No response within ${Math.round(input.timeoutMs / 1000)} s` : error instanceof Error ? error.message : String(error) };
  }
}
