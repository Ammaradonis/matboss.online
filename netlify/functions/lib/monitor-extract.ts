import { createHash } from 'crypto';
import { HTMLElement, NodeType, parse, type Node } from 'node-html-parser';
import { getZonedParts, zonedTimeToDate } from '../../../src/lib/zonedTime';

// Turns a fetched page or feed into a compact snapshot that can be compared
// with the previous one: the visible text of the monitored section, products
// from the page's structured data (JSON-LD), buy / preorder / notify buttons,
// advertised prices, dated announcements ("Vorbestellungen ab 12. September"),
// offer wording and product page links; or, for RSS / Atom, the feed's items.
//
// Wording is matched in English and German, the languages of the Austrian,
// German, Swiss, UK and US storefronts the starter sources cover.

export type Availability = 'preorder' | 'in_stock' | 'out_of_stock' | 'coming_soon';
export type CtaKind = 'preorder' | 'reserve' | 'notify' | 'coming_soon' | 'sold_out' | 'buy';
export type DateKind = 'preorder' | 'event' | 'launch' | 'ends';

export interface ProductInfo {
  key: string;
  name: string;
  url: string | null;
  sku: string | null;
  price: number | null;
  currency: string | null;
  availability: Availability | null;
  availabilityRaw: string | null;
  availableFrom: string | null;
  source: 'jsonld' | 'meta' | 'link';
}

export interface Cta { kind: CtaKind; label: string; href: string | null }

export interface DateMention {
  kind: DateKind;
  date: string; // YYYY-MM-DD
  time: string | null; // HH:MM, in `zone`
  zone: string;
  at: string | null; // the instant, when the time is known
  text: string;
}

export interface PageSnapshot {
  kind: 'page';
  title: string;
  description: string;
  lang: string | null;
  section: 'selector' | 'main' | 'body';
  selectorMatched: boolean | null;
  lines: string[];
  textHash: string;
  textLength: number;
  products: Record<string, ProductInfo>;
  ctas: Cta[];
  prices: string[];
  priceContext: Record<string, string>;
  dates: DateMention[];
  promos: string[];
  links: Record<string, string>;
  availability: 'preorder' | 'orderable' | 'coming_soon' | 'sold_out' | 'unknown';
}

export interface FeedItem {
  key: string;
  title: string;
  link: string | null;
  publishedAt: string | null;
  summary: string;
  categories: string[];
}

export interface FeedSnapshot {
  kind: 'feed';
  title: string;
  items: FeedItem[];
}

export type Snapshot = PageSnapshot | FeedSnapshot;

export interface ExtractOptions {
  url: string;
  selector?: string | null;
  mode?: 'auto' | 'full' | 'section';
  brand?: string | null;
  timeZone?: string | null;
  ignorePatterns?: string[];
  trackLinks?: boolean;
  now?: Date;
}

const MAX_LINES = 800;
const MAX_LINE = 300;
const hash = (text: string) => createHash('sha256').update(text).digest('base64url').slice(0, 16);

/** Collapses whitespace and drops soft hyphens and zero-width characters. */
export function normalizeText(text: string): string {
  return text.replace(/[­​-‍⁠﻿]/g, '').replace(/[\s   ]+/g, ' ').trim();
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

// Tokens that change on every load and mean nothing: session ids, hashes, nonces.
const VOLATILE = [
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
  /\b(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{24,}\b/g,
];

function compileIgnore(patterns: string[] | undefined): RegExp[] {
  return (patterns ?? []).flatMap((pattern) => {
    try {
      return [new RegExp(pattern, 'gi')];
    } catch {
      return [];
    }
  });
}

// ─── Visible text ─────────────────────────────────────────────────────────────

const BLOCK = new Set(['address', 'article', 'aside', 'blockquote', 'br', 'button', 'dd', 'details', 'div', 'dl', 'dt',
  'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'label', 'legend',
  'li', 'main', 'nav', 'noscript', 'ol', 'option', 'p', 'section', 'summary', 'table', 'td', 'th', 'tr', 'ul']);
// <noscript> is read: a monitor runs no JavaScript, and stores such as Apple's put their product cards there.
const SKIP = new Set(['script', 'style', 'template', 'svg', 'iframe', 'canvas', 'head', 'video', 'audio', 'object', 'picture']);
const CHROME_TAGS = new Set(['header', 'nav', 'footer']);
const CHROME_ROLES = new Set(['navigation', 'banner', 'contentinfo']);
const CHROME_IDS = new Set(['globalnav', 'globalheader', 'ac-globalfooter', 'ac-globalnav']);

interface Scan {
  lines: string[];
  /** The lines inside the page's main element. */
  mainLines: string[];
  actions: HTMLElement[];
  mainActions: HTMLElement[];
  anchors: HTMLElement[];
  mainAnchors: HTMLElement[];
}

/**
 * One pass over the section: its visible text as lines, plus its buttons and
 * links. With `skipChrome`, site headers, navigation and footers outside the
 * main element are left out.
 */
function scan(root: HTMLElement, main: HTMLElement | null, skipChrome: boolean): Scan {
  const result: Scan = { lines: [], mainLines: [], actions: [], mainActions: [], anchors: [], mainAnchors: [] };
  let buffer = '';
  let inMain = false;
  const flush = () => {
    const line = normalizeText(buffer);
    if (line) {
      result.lines.push(line);
      if (inMain) result.mainLines.push(line);
    }
    buffer = '';
  };
  const walk = (node: Node) => {
    if (node.nodeType === NodeType.TEXT_NODE) {
      buffer += node.text;
      return;
    }
    if (node.nodeType !== NodeType.ELEMENT_NODE) return;
    const element = node as HTMLElement;
    const tag = element.rawTagName?.toLowerCase() ?? '';
    if (SKIP.has(tag) || element.getAttribute('aria-hidden') === 'true' || element.hasAttribute('hidden')) return;
    if (skipChrome && !inMain && (CHROME_TAGS.has(tag) || CHROME_ROLES.has(element.getAttribute('role') ?? '') || CHROME_IDS.has(element.id))) return;
    const entering = element === main;
    if (entering) {
      flush();
      inMain = true;
    }
    if (tag === 'a' || tag === 'button' || tag === 'input' || element.getAttribute('role') === 'button') {
      result.actions.push(element);
      if (inMain) result.mainActions.push(element);
      if (tag === 'a' && element.hasAttribute('href')) {
        result.anchors.push(element);
        if (inMain) result.mainAnchors.push(element);
      }
    }
    const block = BLOCK.has(tag);
    if (block) flush();
    for (const child of element.childNodes) walk(child);
    if (block || entering) flush();
    if (entering) inMain = false;
  };
  walk(root);
  flush();
  return result;
}

// Drop immediate repeats (carousels often render a slide twice).
const dedupeRuns = (lines: string[]) => lines.filter((line, i) => line !== lines[i - 1]);
const total = (lines: string[]) => lines.reduce((sum, line) => sum + line.length, 0);

interface Section {
  lines: string[];
  actions: HTMLElement[];
  anchors: HTMLElement[];
  section: PageSnapshot['section'];
  matched: boolean | null;
}

function pickSection(document: HTMLElement, options: ExtractOptions): Section {
  const body = document.querySelector('body') ?? document;
  if (options.selector && options.mode !== 'full') {
    let nodes: HTMLElement[] = [];
    try {
      nodes = document.querySelectorAll(options.selector);
    } catch {
      nodes = [];
    }
    const scans = nodes.map((node) => scan(node, null, false));
    return {
      lines: dedupeRuns(scans.flatMap((s) => s.lines)), actions: scans.flatMap((s) => s.actions),
      anchors: scans.flatMap((s) => s.anchors), section: 'selector', matched: nodes.length > 0,
    };
  }
  if (options.mode === 'full') {
    const all = scan(body, null, false);
    return { lines: dedupeRuns(all.lines), actions: all.actions, anchors: all.anchors, section: 'body', matched: null };
  }
  // Auto: the page's main element when it holds most of the content, else the body without its chrome.
  const main = document.querySelector('main') ?? document.querySelector('[role="main"]');
  const page = scan(body, main, true);
  if (main && total(page.mainLines) >= 0.25 * total(page.lines)) {
    return { lines: dedupeRuns(page.mainLines), actions: page.mainActions, anchors: page.mainAnchors, section: 'main', matched: null };
  }
  return { lines: dedupeRuns(page.lines), actions: page.actions, anchors: page.anchors, section: 'body', matched: null };
}

// ─── Structured data ──────────────────────────────────────────────────────────

function jsonLd(document: HTMLElement): unknown[] {
  return document.querySelectorAll('script[type="application/ld+json"]').flatMap((script) => {
    try {
      return [JSON.parse(script.text)];
    } catch {
      return [];
    }
  });
}

function* walkLd(value: unknown, depth = 0): Generator<Record<string, any>> {
  if (depth > 8 || !value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) yield* walkLd(item, depth + 1);
    return;
  }
  const object = value as Record<string, any>;
  yield object;
  for (const key of ['@graph', 'itemListElement', 'item', 'mainEntity', 'hasVariant', 'isVariantOf']) {
    if (object[key]) yield* walkLd(object[key], depth + 1);
  }
}

const AVAILABILITY: Record<string, Availability> = {
  preorder: 'preorder', presale: 'preorder', instock: 'in_stock', onlineonly: 'in_stock', instoreonly: 'in_stock',
  limitedavailability: 'in_stock', madetoorder: 'in_stock', backorder: 'in_stock', outofstock: 'out_of_stock',
  soldout: 'out_of_stock', discontinued: 'out_of_stock',
};

function urlPath(value: unknown, base: string): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return `${url.origin}${url.pathname}`.replace(/\/$/, '') || null;
  } catch {
    return null;
  }
}

function asNumber(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.replace(',', '.')) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

function productsFromLd(document: HTMLElement, base: string): Record<string, ProductInfo> {
  const products: Record<string, ProductInfo> = {};
  for (const block of jsonLd(document)) {
    for (const object of walkLd(block)) {
      const types = ([] as unknown[]).concat(object['@type'] ?? []).map(String);
      if (!types.some((t) => /^(Product|ProductGroup|IndividualProduct)$/.test(t))) continue;
      const name = typeof object.name === 'string' ? normalizeText(object.name) : '';
      if (!name) continue;
      const offers = ([] as any[]).concat(object.offers ?? []).flatMap((offer) => (offer?.offers ? [].concat(offer.offers) : [offer]))
        .filter((offer) => offer && typeof offer === 'object');
      const offer = offers.find((o) => asNumber(o.price ?? o.lowPrice ?? o.priceSpecification?.price) !== null) ?? offers[0] ?? {};
      const rawAvailability = typeof offer.availability === 'string' ? offer.availability : null;
      const availability = rawAvailability ? AVAILABILITY[rawAvailability.split('/').pop()!.toLowerCase()] ?? null : null;
      const url = urlPath(object.url ?? object['@id'] ?? offer.url, base);
      const sku = [object.sku, object.mpn, object.gtin13, object.productID].find((v) => typeof v === 'string' && v.trim()) ?? null;
      const key = url ?? (sku ? `sku:${sku}` : `name:${name.toLowerCase()}`);
      if (products[key]) continue;
      products[key] = {
        key, name: clip(name, 120), url, sku,
        price: asNumber(offer.price ?? offer.lowPrice ?? offer.priceSpecification?.price),
        currency: typeof offer.priceCurrency === 'string' ? offer.priceCurrency.toUpperCase() : null,
        availability, availabilityRaw: rawAvailability,
        availableFrom: typeof offer.availabilityStarts === 'string' ? offer.availabilityStarts : null,
        source: 'jsonld',
      };
    }
  }
  return products;
}

const BRAND_WORDS: Record<string, string> = {
  iphone: 'iPhone', ipad: 'iPad', imac: 'iMac', macbook: 'MacBook', airpods: 'AirPods', airtag: 'AirTag', homepod: 'HomePod',
  tv: 'TV', se: 'SE', pro: 'Pro', max: 'Max', air: 'Air', mini: 'mini', ultra: 'Ultra', plus: 'Plus',
};
const humanize = (slug: string) => slug.split('-').map((w) => BRAND_WORDS[w] ?? (w.charAt(0).toUpperCase() + w.slice(1))).join(' ');

/** Apple pages list their models in `ac:pricing-alias` meta tags. */
function productsFromMeta(document: HTMLElement): Record<string, ProductInfo> {
  const products: Record<string, ProductInfo> = {};
  for (const meta of document.querySelectorAll('meta[name="ac:pricing-alias"]')) {
    const slug = (meta.getAttribute('content') ?? '').split('=')[0].trim().toLowerCase();
    if (!/^[a-z0-9-]{2,60}$/.test(slug)) continue;
    const key = `alias:${slug}`;
    products[key] = { key, name: humanize(slug), url: null, sku: null, price: null, currency: null, availability: null,
      availabilityRaw: null, availableFrom: null, source: 'meta' };
  }
  return products;
}

// ─── Calls to action ──────────────────────────────────────────────────────────

const CTA_PATTERNS: [CtaKind, RegExp][] = [
  ['preorder', /\b(pre-?order\w*|vorbestell\w*|vorbestellung\w*|vorverkauf)\b/i],
  ['reserve', /\b(reserve( now)?|reservier\w*|jetzt reservieren)\b/i],
  ['notify', /\b(notify me|get notified|benachrichtig\w*|informier\w* mich|erinnere mich)\b/i],
  ['coming_soon', /\b(coming soon|bald erhältlich|demnächst( verfügbar| erhältlich)?|in kürze)\b/i],
  ['sold_out', /\b(sold out|out of stock|currently unavailable|ausverkauft|nicht (mehr )?verfügbar|derzeit nicht verfügbar|nicht lieferbar)\b/i],
  ['buy', /\b(buy( now)?|shop now|order now|add to (bag|cart|basket)|jetzt kaufen|kaufen|bestellen|in den warenkorb|zum warenkorb|jetzt bestellen)\b/i],
];

export function ctaKind(label: string): CtaKind | null {
  for (const [kind, pattern] of CTA_PATTERNS) if (pattern.test(label)) return kind;
  return null;
}

export const ctaKey = (cta: Cta) => `${cta.kind}|${cta.href ?? cta.label.toLowerCase()}`;

function hrefPath(href: string | undefined, base: string): string | null {
  if (!href || href.startsWith('#')) return null;
  try {
    const url = new URL(href, base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin === new URL(base).origin ? url.pathname : `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

function ctas(elements: HTMLElement[], base: string): Cta[] {
  const seen = new Set<string>();
  const found: Cta[] = [];
  for (const element of elements) {
    const tag = element.rawTagName?.toLowerCase();
    if (tag === 'input' && !['submit', 'button'].includes((element.getAttribute('type') ?? '').toLowerCase())) continue;
    const label = normalizeText(element.getAttribute('aria-label') || element.text || element.getAttribute('title') || element.getAttribute('value') || '');
    if (!label || label.length > 140) continue;
    const kind = ctaKind(label);
    if (!kind) continue;
    const href = hrefPath(element.getAttribute('href'), base);
    // A card's label often includes its price, so a link's identity is its target.
    const key = ctaKey({ kind, label, href });
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ kind, label, href });
    if (found.length >= 120) break;
  }
  return found;
}

// ─── Prices ───────────────────────────────────────────────────────────────────

const AMOUNT = String.raw`\d{1,3}(?:[.,'’   ]\d{3})*(?:[.,]\d{1,2}|,-|,–)?`;
const PRICE = new RegExp(String.raw`(€|EUR|US\$|\$|£|GBP|CHF|Fr\.)\s?(${AMOUNT})|(${AMOUNT})\s?(€|EUR|CHF|Fr\.|£|GBP|USD)(?![a-z])`, 'gi');
const CURRENCY: Record<string, string> = { '€': 'EUR', eur: 'EUR', 'us$': 'USD', $: 'USD', '£': 'GBP', gbp: 'GBP', chf: 'CHF', 'fr.': 'CHF', usd: 'USD' };

/** "1.299,00" → 1299, "1,299.99" → 1299.99, "2.319" → 2319. */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[,.][-–]$/, '').replace(/[\s  '’]/g, '');
  const match = /^(\d[\d.,]*?)(?:([.,])(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const whole = match[1].replace(/[.,]/g, '');
  const value = Number(`${whole}${match[3] ? `.${match[3]}` : ''}`);
  return Number.isFinite(value) ? value : null;
}

export function formatPrice(amount: number, currency: string): string {
  return `${currency} ${amount.toFixed(amount % 1 ? 2 : 0)}`;
}

function textPrices(lines: string[]): { prices: string[]; context: Record<string, string> } {
  const context: Record<string, string> = {};
  for (const line of lines) {
    for (const match of line.matchAll(PRICE)) {
      const symbol = (match[1] ?? match[4] ?? '').toLowerCase();
      const amount = parseAmount(match[2] ?? match[3] ?? '');
      const currency = CURRENCY[symbol];
      if (!currency || amount === null || amount < 1) continue;
      const price = formatPrice(amount, currency);
      if (!context[price]) context[price] = clip(line, 140);
      if (Object.keys(context).length >= 80) break;
    }
  }
  return { prices: Object.keys(context).sort(), context };
}

// ─── Dates in announcements and offers ────────────────────────────────────────

const MONTHS: Record<string, number> = {
  januar: 1, jänner: 1, jaenner: 1, jan: 1, january: 1, februar: 2, feber: 2, feb: 2, february: 2, märz: 3, maerz: 3, mär: 3,
  mar: 3, march: 3, april: 4, apr: 4, mai: 5, may: 5, juni: 6, jun: 6, june: 6, juli: 7, jul: 7, july: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, october: 10, oct: 10, november: 11, nov: 11, dezember: 12, dez: 12,
  december: 12, dec: 12,
};
const MONTH = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
const DATE_PATTERNS: { regex: RegExp; read: (m: RegExpMatchArray) => [number, number, number | null] }[] = [
  { regex: new RegExp(String.raw`\b(\d{1,2})\.\s*(${MONTH})\.?(?:\s+(\d{4}))?`, 'gi'), read: (m) => [Number(m[1]), MONTHS[m[2].toLowerCase()], m[3] ? Number(m[3]) : null] },
  { regex: new RegExp(String.raw`\b(${MONTH})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?`, 'gi'), read: (m) => [Number(m[2]), MONTHS[m[1].toLowerCase()], m[3] ? Number(m[3]) : null] },
  { regex: new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th)?\s+(${MONTH})\.?(?:\s+(\d{4}))?`, 'gi'), read: (m) => [Number(m[1]), MONTHS[m[2].toLowerCase()], m[3] ? Number(m[3]) : null] },
  { regex: /(?<![\d.,])(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?(?![\d,])/g, read: (m) => [Number(m[1]), Number(m[2]), m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : null] },
];
const KEYWORDS: [DateKind, RegExp][] = [
  ['preorder', /vorbestell\w*|pre-?order\w*|reservier\w*|vorverkauf/gi],
  ['event', /\b(event|keynote|unpacked|livestream|präsentation|special event)\b/gi],
  ['ends', /\b(endet|gültig bis|bis zum|bis einschließlich|nur bis|läuft bis|aktion bis|until|ends|valid (?:through|until)|expires)\b/gi],
  ['launch', /\b(erhältlich|verfügbar ab|im handel|available|in stores|launch\w*|markteinführung|release\w*|ab sofort|auf den markt|startet|kommt)\b/gi],
];
const TIME = /(?:\b(?:um|at|ab|from)\s+)?\b(\d{1,2})(?:[:.](\d{2}))?\s*(uhr|h\b|a\.?m\.?|p\.?m\.?)/i;
const ZONES: [RegExp, string][] = [
  [/\b(MESZ|CEST|MEZ|CET)\b/, 'Europe/Vienna'], [/\b(PT|PDT|PST|Pacific)\b/, 'America/Los_Angeles'],
  [/\b(ET|EDT|EST|Eastern)\b/, 'America/New_York'], [/\b(BST|GMT)\b/, 'Europe/London'], [/\bUTC\b/, 'UTC'],
];

function datesIn(lines: string[], fallbackZone: string, now: Date): DateMention[] {
  const today = getZonedParts(now, fallbackZone).dateStr;
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const mentions = new Map<string, DateMention>();
  for (const line of lines) {
    if (line.length > 600) continue;
    const keywords = KEYWORDS.flatMap(([kind, regex]) => [...line.matchAll(regex)].map((m) => ({ kind, index: m.index ?? 0 })));
    if (!keywords.length) continue;
    for (const { regex, read } of DATE_PATTERNS) {
      for (const match of line.matchAll(regex)) {
        const [day, month, givenYear] = read(match);
        if (!month || day < 1 || day > 31 || month > 12) continue;
        const index = match.index ?? 0;
        // The closest keyword before the date (or just after it) says what the date is for.
        const before = keywords.filter((k) => k.index <= index && index - k.index <= 90).sort((a, b) => b.index - a.index)[0];
        const after = keywords.filter((k) => k.index > index && k.index - index <= 40).sort((a, b) => a.index - b.index)[0];
        const kind = (before ?? after)?.kind;
        if (!kind) continue;
        let year = givenYear ?? Number(today.slice(0, 4));
        let date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (Number.isNaN(Date.parse(`${date}T00:00:00Z`))) continue;
        if (!givenYear && Date.parse(`${date}T00:00:00Z`) < todayMs - 60 * 86_400_000) {
          year += 1;
          date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        }
        const dateMs = Date.parse(`${date}T00:00:00Z`);
        if (dateMs < todayMs - 14 * 86_400_000 || dateMs > todayMs + 400 * 86_400_000) continue;
        const rest = line.slice(index + match[0].length, index + match[0].length + 60);
        const timeMatch = TIME.exec(rest);
        let time: string | null = null;
        if (timeMatch) {
          let hour = Number(timeMatch[1]);
          const minute = Number(timeMatch[2] ?? 0);
          const suffix = timeMatch[3].toLowerCase();
          if (suffix.startsWith('p') && hour < 12) hour += 12;
          if (suffix.startsWith('a') && hour === 12) hour = 0;
          if (hour < 24 && minute < 60) time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
        }
        const zone = ZONES.find(([pattern]) => pattern.test(rest))?.[1] ?? fallbackZone;
        const key = `${kind}|${date}|${time ?? ''}`;
        if (!mentions.has(key)) {
          mentions.set(key, {
            kind, date, time, zone, at: time ? zonedTimeToDate(date, time, zone).toISOString() : null, text: clip(line, 220),
          });
        }
      }
    }
  }
  return [...mentions.values()].slice(0, 40);
}

// ─── Offers and product links ─────────────────────────────────────────────────

const PROMO = /(trade[- ]?in|eintausch|tauschbonus|bonus|cashback|rabatt|discount|% ?(?:off|rabatt|sparen)|\bsparen\b|\bspare\b|\bsave\b|gratis|geschenk|\bgift\b|\bfree\b|kostenlos|gutschein|coupon|promo ?code|aktionscode|angebot|\boffer\b|\bdeal\b|sofortrabatt|finanzierung|0 ?% ?(?:zinsen|finanzierung|apr)|zinsfrei|bundle|frühbucher|early bird|exklusiv|exclusive|limited time|nur für kurze zeit|\baktion\b)/i;

function promos(lines: string[]): string[] {
  const found = new Set<string>();
  for (const line of lines) {
    if (line.length < 12 || line.length > 260 || !PROMO.test(line)) continue;
    found.add(line);
    if (found.size >= 60) break;
  }
  return [...found];
}

const PRODUCT_PATHS: Record<string, RegExp> = {
  apple: /\/(iphone|ipad|mac|macbook|imac|watch|airpods|vision|apple-vision-pro|homepod|airtag)[\w-]*\/?$|\/shop\/buy-[a-z]+\/[\w-]+/i,
  samsung: /\/(smartphones|tablets|watches|audio-sound|wearables|tvs|monitors|computers)\/(?:[\w-]+\/)*|\/galaxy-[\w-]+\//i,
};

const CARD_WORDS = /\b(neu|new|genauer ansehen|mehr erfahren|learn more|jetzt kaufen|kaufen|buy|shop|ab|from|starting at|vorbestellen|pre-?order)\b/gi;

/**
 * Store cards that wrap a model and its price in one link ("iPhone 17 … Ab 1.099 € Kaufen")
 * become products too, so a price change is tied to its model.
 */
function productsFromLinks(links: Record<string, string>, base: string): Record<string, ProductInfo> {
  const origin = new URL(base).origin;
  const products: Record<string, ProductInfo> = {};
  for (const [path, label] of Object.entries(links)) {
    const prices = [...label.matchAll(PRICE)];
    if (prices.length !== 1) continue;
    const match = prices[0];
    const amount = parseAmount(match[2] ?? match[3] ?? '');
    const currency = CURRENCY[(match[1] ?? match[4] ?? '').toLowerCase()];
    if (amount === null || !currency) continue;
    const name = normalizeText(label.replace(match[0], ' ').replace(CARD_WORDS, ' ').replace(/[·|•–-]\s*$/, ''));
    if (name.length < 2) continue;
    const key = `${origin}${path}`.replace(/\/$/, '');
    products[key] = { key, name: clip(name, 120), url: key, sku: null, price: amount, currency, availability: null,
      availabilityRaw: null, availableFrom: null, source: 'link' };
  }
  return products;
}

function productLinks(anchors: HTMLElement[], base: string, brand: string | null | undefined, all: boolean): Record<string, string> {
  const pattern = brand ? PRODUCT_PATHS[brand] : undefined;
  if (!pattern && !all) return {};
  const origin = new URL(base).origin;
  const links: Record<string, string> = {};
  for (const anchor of anchors) {
    let url: URL;
    try {
      url = new URL(anchor.getAttribute('href')!, base);
    } catch {
      continue;
    }
    if (url.origin !== origin) continue;
    const path = url.pathname.replace(/\/+$/, '/') || '/';
    if (pattern && !pattern.test(path)) continue;
    const label = normalizeText(anchor.getAttribute('aria-label') || anchor.text || '');
    if (!label || label.length > 100) continue;
    if (!links[path]) links[path] = label;
    if (Object.keys(links).length >= 300) break;
  }
  return links;
}

// ─── Pages ────────────────────────────────────────────────────────────────────

export function extractPage(html: string, options: ExtractOptions): PageSnapshot {
  const now = options.now ?? new Date();
  const document = parse(html, { comment: false, blockTextElements: { script: true, style: true } });
  const title = normalizeText(document.querySelector('title')?.text ?? document.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? '');
  const description = normalizeText(document.querySelector('meta[name="description"]')?.getAttribute('content')
    ?? document.querySelector('meta[property="og:description"]')?.getAttribute('content') ?? '');
  const lang = document.querySelector('html')?.getAttribute('lang') ?? null;
  const products = { ...productsFromMeta(document), ...productsFromLd(document, options.url) };

  const picked = pickSection(document, options);
  const { section, matched } = picked;
  const ignore = compileIgnore(options.ignorePatterns);
  const lines = picked.lines.map((line) => {
    let cleaned = line;
    for (const pattern of [...VOLATILE, ...ignore]) cleaned = cleaned.replace(pattern, '');
    return clip(normalizeText(cleaned), MAX_LINE);
  }).filter(Boolean);

  const found = ctas(picked.actions, options.url);
  const { prices, context } = textPrices(lines);
  const links = productLinks(picked.anchors, options.url, options.brand, Boolean(options.trackLinks));
  for (const [key, product] of Object.entries(productsFromLinks(links, options.url))) products[key] ??= product;
  const kinds = new Set(found.map((cta) => cta.kind));
  const productStates = Object.values(products).map((p) => p.availability);
  const availability: PageSnapshot['availability'] = kinds.has('preorder') || productStates.includes('preorder') ? 'preorder'
    : kinds.has('buy') || productStates.includes('in_stock') ? 'orderable'
      : kinds.has('notify') || kinds.has('coming_soon') ? 'coming_soon'
        : kinds.has('sold_out') || productStates.includes('out_of_stock') ? 'sold_out' : 'unknown';

  return {
    kind: 'page',
    title: clip(title, 200),
    description: clip(description, 300),
    lang,
    section,
    selectorMatched: matched,
    lines: lines.slice(0, MAX_LINES),
    textHash: hash(lines.join('\n')),
    textLength: lines.reduce((sum, line) => sum + line.length, 0),
    products,
    ctas: found,
    prices,
    priceContext: context,
    dates: datesIn(lines, options.timeZone ?? 'UTC', now),
    promos: promos(lines),
    links,
    availability,
  };
}

// ─── Feeds ────────────────────────────────────────────────────────────────────

const decodeEntities = (text: string) => parse(`<p>${text}</p>`).text;

function tag(block: string, name: string): string | null {
  const match = new RegExp(String.raw`<${name}(?:\s[^>]*)?>([\s\S]*?)</${name}>`, 'i').exec(block);
  if (!match) return null;
  const inner = match[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');
  return inner;
}

function plain(markup: string | null): string {
  if (!markup) return '';
  const unwrapped = markup.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // Entity-encoded markup (RSS descriptions) decodes to HTML first.
  const decoded = /&lt;\w/.test(unwrapped) ? decodeEntities(unwrapped) : unwrapped;
  return normalizeText(parse(`<div>${decoded}</div>`).text);
}

function atomLink(block: string): string | null {
  const links = [...block.matchAll(/<link\b([^>]*?)\/?>/gi)].map((m) => m[1]);
  const pick = links.find((attrs) => /rel=["']alternate["']/i.test(attrs)) ?? links.find((attrs) => !/rel=/i.test(attrs)) ?? links[0];
  return pick ? /href=["']([^"']+)["']/i.exec(pick)?.[1] ?? null : null;
}

export function looksLikeFeed(body: string, contentType: string): boolean {
  return /(rss|atom|xml)/i.test(contentType) && /<(rss|feed|rdf:RDF)\b/i.test(body.slice(0, 2000))
    || /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<(rss|feed|rdf:RDF)\b/i.test(body.slice(0, 2000));
}

export function extractFeed(xml: string, base: string): FeedSnapshot {
  const channelTitle = plain(tag(xml.replace(/<(item|entry)\b[\s\S]*$/i, ''), 'title'));
  const items: FeedItem[] = [];
  for (const match of xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)) {
    const block = match[0];
    const atom = match[1].toLowerCase() === 'entry';
    const title = plain(tag(block, 'title'));
    if (!title) continue;
    let link = atom ? atomLink(block) : plain(tag(block, 'link')) || null;
    if (link) {
      try {
        const url = new URL(decodeEntities(link), base);
        link = url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
      } catch {
        link = null;
      }
    }
    const id = plain(tag(block, atom ? 'id' : 'guid'));
    const dateText = plain(tag(block, 'pubDate') ?? tag(block, 'published') ?? tag(block, 'updated') ?? tag(block, 'dc:date'));
    const published = dateText && Number.isFinite(Date.parse(dateText)) ? new Date(dateText).toISOString() : null;
    const summary = clip(plain(tag(block, 'description') ?? tag(block, 'summary') ?? tag(block, 'content')), 500);
    const categories = [...block.matchAll(/<category\b([^>]*)>([\s\S]*?)<\/category>|<category\b([^>]*?)\/>/gi)]
      .map((m) => plain(m[2] ?? '') || /term=["']([^"']+)["']/i.exec(m[1] ?? m[3] ?? '')?.[1] || '')
      .filter(Boolean).slice(0, 8);
    items.push({ key: hash(id || link || `${title}|${published ?? ''}`), title: clip(title, 240), link, publishedAt: published, summary, categories });
    if (items.length >= 60) break;
  }
  return { kind: 'feed', title: clip(channelTitle, 200), items };
}

/** Dates announced in a feed item ("Pre-orders begin Friday, September 12"). */
export function feedItemDates(item: FeedItem, timeZone: string, now: Date): DateMention[] {
  // Not split into sentences: "12. September" would split at its own full stop.
  return datesIn([item.title, item.summary].map(normalizeText).filter(Boolean), timeZone, now);
}

export function extract(body: string, contentType: string, options: ExtractOptions): Snapshot {
  return looksLikeFeed(body, contentType) ? extractFeed(body, options.url) : extractPage(body, options);
}

export const lineHash = hash;
