import { createHash } from 'crypto';
import {
  ctaKey, feedItemDates, formatPrice, lineHash, type Availability, type DateMention, type FeedItem, type FeedSnapshot,
  type PageSnapshot, type ProductInfo,
} from './monitor-extract';
import { zonedTimeToDate } from '../../../src/lib/zonedTime';
import { severityRank, type Category, type Confidence, type Severity, type Verification } from '../../../src/lib/notificationModel';

// Compares a monitor's new snapshot with its previous one and turns the
// meaningful differences into findings, each one alert: a preorder button
// appearing, a product becoming orderable, a new product, a price change, new
// offer wording, an announced date, new product pages, a new newsroom post, or a
// substantial text change. Everything else (reordered carousels, rotating
// banners, a reworded footer) is ignored.
//
// "Seen" keeps a bounded memory of lines, offers, links and buttons from earlier
// checks, so content that disappears and comes back is not news twice.

export interface MonitorContext {
  id: string;
  name: string;
  url: string;
  brand: string;
  official: boolean;
  category: Category;
  region: string | null;
  preferredRegion: string;
  timeZone: string;
  minChangeChars: number;
  includeKeywords: string[];
  excludeKeywords: string[];
}

export interface Finding {
  type: 'preorder_open' | 'orderable' | 'sold_out' | 'product_added' | 'product_removed' | 'price_changed' | 'prices_changed'
    | 'offer_added' | 'date_announced' | 'offer_ends' | 'link_added' | 'text_changed' | 'feed_item';
  category: Category;
  severity: Severity;
  verification: Verification;
  confidence: Confidence;
  transition: boolean;
  subject: string;
  fingerprint: string;
  title: string;
  body: string;
  sourceUrl: string;
  effectiveAt: Date | null;
  evidence: Record<string, unknown>;
  /** An announced preorder / launch / event date to suggest as a watch window. */
  window?: DateMention & { title: string };
}

export interface Seen {
  lines: string[];
  promos: string[];
  links: string[];
  ctas: string[];
  dates: string[];
}

const LIMITS: Record<keyof Seen, number> = { lines: 4000, promos: 600, links: 1500, ctas: 600, dates: 300 };
export const emptySeen = (): Seen => ({ lines: [], promos: [], links: [], ctas: [], dates: [] });

/** Adds the snapshot's content to the memory, newest first, within the limits. */
export function remember(seen: Seen, snapshot: PageSnapshot): Seen {
  const merge = (key: keyof Seen, values: string[]) => [...new Set([...values, ...seen[key]])].slice(0, LIMITS[key]);
  return {
    lines: merge('lines', snapshot.lines.map(lineHash)),
    promos: merge('promos', snapshot.promos.map(lineHash)),
    links: merge('links', Object.keys(snapshot.links)),
    ctas: merge('ctas', snapshot.ctas.map(ctaKey)),
    dates: merge('dates', snapshot.dates.map(dateKey)),
  };
}

const dateKey = (d: DateMention) => `${d.kind}|${d.date}|${d.time ?? ''}`;
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0, 16);
const quote = (text: string, max = 160) => `“${text.length > max ? `${text.slice(0, max - 1)}…` : text}”`;

function brandName(ctx: MonitorContext): string {
  return ctx.brand === 'apple' ? 'Apple' : ctx.brand === 'samsung' ? 'Samsung' : ctx.name;
}

function heading(ctx: MonitorContext, what: string): string {
  const region = ctx.region ? ` (${ctx.region})` : '';
  return `${brandName(ctx).toUpperCase()}${region} — ${what}`;
}

function sourcePhrase(ctx: MonitorContext): string {
  return ctx.official ? `The official ${brandName(ctx)} page` : `A monitored page (not an official ${brandName(ctx)} source)`;
}

function regionNote(ctx: MonitorContext): string {
  return ctx.region && ctx.region !== ctx.preferredRegion
    ? `\nThis is the ${ctx.region} site, not your shopping region (${ctx.preferredRegion}); availability and offers can differ.`
    : '';
}

const verificationFor = (ctx: MonitorContext): Verification => (ctx.official ? 'detected' : 'unverified');
const price = (p: ProductInfo) => (p.price !== null && p.currency ? formatPrice(p.price, p.currency) : null);

const AVAILABILITY_LABEL: Record<Availability, string> = {
  preorder: 'preorder', in_stock: 'orderable', out_of_stock: 'unavailable', coming_soon: 'coming soon',
};

function formatWhen(mention: DateMention): string {
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    .format(new Date(`${mention.date}T00:00:00Z`));
  if (!mention.time || !mention.at) return day;
  const time = new Intl.DateTimeFormat('en-US', { timeZone: mention.zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
    .format(new Date(mention.at));
  return `${day}, ${time}`;
}

function matchesKeywords(text: string, ctx: MonitorContext): boolean {
  const haystack = text.toLowerCase();
  if (ctx.excludeKeywords.some((k) => k && haystack.includes(k.toLowerCase()))) return false;
  return !ctx.includeKeywords.length || ctx.includeKeywords.some((k) => k && haystack.includes(k.toLowerCase()));
}

function dateFinding(mention: DateMention, ctx: MonitorContext, sourceUrl: string, subjectPrefix: string): Finding {
  const what = mention.kind === 'preorder' ? 'PREORDER DATE ANNOUNCED' : mention.kind === 'event' ? 'EVENT DATE ANNOUNCED'
    : mention.kind === 'launch' ? 'LAUNCH DATE ANNOUNCED' : 'OFFER END DATE';
  const ends = mention.kind === 'ends';
  const label = mention.kind === 'preorder' ? 'preorders' : mention.kind === 'event' ? 'an event' : 'availability';
  return {
    type: ends ? 'offer_ends' : 'date_announced',
    category: ends ? 'promotion' : mention.kind === 'preorder' ? 'preorder' : 'product_launch',
    severity: ends ? 'normal' : 'high',
    verification: verificationFor(ctx),
    confidence: mention.time ? 'medium' : 'low',
    transition: false,
    subject: `${subjectPrefix}${mention.kind}:${mention.date}`,
    fingerprint: `${mention.date}T${mention.time ?? ''}`,
    title: heading(ctx, what),
    body: ends
      ? `${quote(mention.text)} (${formatWhen(mention)}).${regionNote(ctx)}`
      : `${sourcePhrase(ctx)} mentions ${label} on ${formatWhen(mention)}: ${quote(mention.text)}. Confirm it in MatBoss Admin to get reminders and faster checks around it.${regionNote(ctx)}`,
    sourceUrl,
    effectiveAt: mention.at ? new Date(mention.at) : zonedTimeToDate(mention.date, '00:00', mention.zone),
    evidence: { mention },
    window: ends ? undefined : { ...mention, title: `${brandName(ctx)}${ctx.region ? ` (${ctx.region})` : ''}: ${label} ${formatWhen(mention)}` },
  };
}

/** The findings between two snapshots of a page. */
export function diffPage(previous: PageSnapshot, current: PageSnapshot, seen: Seen, ctx: MonitorContext): Finding[] {
  const findings: Finding[] = [];
  const verification = verificationFor(ctx);
  const sourceUrl = ctx.url;

  // Buttons: a preorder (or reserve) option appearing is the most urgent signal there is.
  const before = new Set(previous.ctas.map(ctaKey));
  const seenCtas = new Set(seen.ctas);
  const hadOrderable = new Set(previous.ctas.filter((c) => c.kind === 'buy').map((c) => c.href ?? c.label.toLowerCase()));
  const waitingBefore = new Set(previous.ctas.filter((c) => ['notify', 'coming_soon', 'sold_out'].includes(c.kind)).map((c) => c.href ?? c.label.toLowerCase()));
  for (const cta of current.ctas) {
    const key = ctaKey(cta);
    if (before.has(key) || seenCtas.has(key)) continue;
    if (cta.kind === 'preorder' || cta.kind === 'reserve') {
      findings.push({
        type: 'preorder_open',
        category: 'preorder',
        severity: ctx.official ? 'critical' : 'high',
        verification,
        confidence: 'high',
        transition: true,
        subject: `cta:${cta.href ?? cta.label.toLowerCase()}`,
        fingerprint: key,
        title: heading(ctx, cta.kind === 'reserve' ? 'RESERVATIONS NOW OPEN' : 'PREORDER NOW AVAILABLE'),
        body: `${sourcePhrase(ctx)} now shows a ${cta.kind === 'reserve' ? 'reservation' : 'preorder'} option: ${quote(cta.label)}. Open the source to verify the model, regional eligibility and terms.${regionNote(ctx)}`,
        sourceUrl,
        effectiveAt: null,
        evidence: { cta, page: current.title },
      });
    } else if (cta.kind === 'buy') {
      const target = cta.href ?? cta.label.toLowerCase();
      if (waitingBefore.has(target) && !hadOrderable.has(target)) {
        findings.push({
          type: 'orderable', category: 'preorder', severity: 'high', verification, confidence: 'medium', transition: true,
          subject: `cta:${target}`, fingerprint: key,
          title: heading(ctx, 'NOW ORDERABLE'),
          body: `${sourcePhrase(ctx)} now shows a buy option where it showed “notify me” or “coming soon”: ${quote(cta.label)}. Verify the model, price and delivery estimate.${regionNote(ctx)}`,
          sourceUrl, effectiveAt: null, evidence: { cta, page: current.title },
        });
      }
    }
  }

  // Products from structured data, store cards and model lists.
  const products = Object.values(current.products);
  const added: ProductInfo[] = [];
  for (const product of products) {
    const old = previous.products[product.key];
    if (!old) {
      added.push(product);
      if (product.availability === 'preorder') {
        findings.push({
          type: 'preorder_open', category: 'preorder', severity: ctx.official ? 'critical' : 'high', verification,
          confidence: 'high', transition: true, subject: `product:${product.key}`, fingerprint: 'preorder',
          title: heading(ctx, 'PREORDER NOW AVAILABLE'),
          body: `${sourcePhrase(ctx)} lists ${quote(product.name, 80)} for preorder${price(product) ? ` at ${price(product)}` : ''}. Open the source to verify the model, regional eligibility and terms.${regionNote(ctx)}`,
          sourceUrl: product.url ?? sourceUrl, effectiveAt: product.availableFrom ? new Date(product.availableFrom) : null,
          evidence: { product },
        });
      }
      continue;
    }
    if (old.availability !== product.availability && product.availability) {
      const from = old.availability ? AVAILABILITY_LABEL[old.availability] : 'not stated';
      if (product.availability === 'preorder') {
        findings.push({
          type: 'preorder_open', category: 'preorder', severity: ctx.official ? 'critical' : 'high', verification,
          confidence: 'high', transition: true, subject: `product:${product.key}`, fingerprint: 'preorder',
          title: heading(ctx, 'PREORDER NOW AVAILABLE'),
          body: `${quote(product.name, 80)} changed from ${from} to preorder on ${sourcePhrase(ctx).replace(/^The/, 'the').replace(/^A/, 'a')}${price(product) ? ` (${price(product)})` : ''}. Open the source to verify the model, regional eligibility and terms.${regionNote(ctx)}`,
          sourceUrl: product.url ?? sourceUrl, effectiveAt: product.availableFrom ? new Date(product.availableFrom) : null,
          evidence: { product, previous: old },
        });
      } else if (product.availability === 'in_stock') {
        findings.push({
          type: 'orderable', category: 'preorder', severity: 'high', verification, confidence: 'high', transition: true,
          subject: `product:${product.key}`, fingerprint: 'in_stock',
          title: heading(ctx, 'NOW ORDERABLE'),
          body: `${quote(product.name, 80)} is now orderable (was ${from})${price(product) ? ` at ${price(product)}` : ''}. Verify the model, price and delivery estimate.${regionNote(ctx)}`,
          sourceUrl: product.url ?? sourceUrl, effectiveAt: null, evidence: { product, previous: old },
        });
      } else if (product.availability === 'out_of_stock') {
        findings.push({
          type: 'sold_out', category: 'preorder', severity: 'normal', verification, confidence: 'high', transition: true,
          subject: `product:${product.key}`, fingerprint: 'out_of_stock',
          title: heading(ctx, 'NO LONGER AVAILABLE'),
          body: `${quote(product.name, 80)} now shows as unavailable (was ${from}).${regionNote(ctx)}`,
          sourceUrl: product.url ?? sourceUrl, effectiveAt: null, evidence: { product, previous: old },
        });
      }
    }
    const oldPrice = price(old);
    const newPrice = price(product);
    if (oldPrice && newPrice && oldPrice !== newPrice) {
      const down = old.currency === product.currency && product.price! < old.price!;
      findings.push({
        type: 'price_changed', category: 'promotion', severity: down ? 'high' : 'normal', verification,
        confidence: product.source === 'jsonld' ? 'high' : 'medium', transition: false,
        subject: `price:${product.key}`, fingerprint: newPrice,
        title: heading(ctx, down ? 'PRICE DROPPED' : 'PRICE CHANGED'),
        body: `${quote(product.name, 80)}: ${oldPrice} → ${newPrice} on ${sourcePhrase(ctx).replace(/^The/, 'the').replace(/^A/, 'a')}. Verify the currency, configuration, region and current offer.${regionNote(ctx)}`,
        sourceUrl: product.url ?? sourceUrl, effectiveAt: null, evidence: { product, previous: { price: old.price, currency: old.currency } },
      });
    }
  }
  if (added.length) {
    const names = added.slice(0, 4).map((p) => `${p.name}${price(p) ? ` (${price(p)})` : ''}`).join(', ');
    findings.push({
      type: 'product_added', category: 'product_launch', severity: ctx.official ? 'high' : 'normal', verification,
      confidence: added.some((p) => p.source === 'jsonld') ? 'high' : 'medium', transition: false,
      subject: 'products', fingerprint: digest(added.map((p) => p.key).sort()),
      title: heading(ctx, added.length === 1 ? 'NEW PRODUCT LISTED' : `${added.length} NEW PRODUCTS LISTED`),
      body: `${sourcePhrase(ctx)} ${quote(current.title || ctx.name, 80)} now lists ${names}${added.length > 4 ? ` and ${added.length - 4} more` : ''}. Verify on the source.${regionNote(ctx)}`,
      sourceUrl: added[0].url ?? sourceUrl, effectiveAt: null, evidence: { products: added.slice(0, 20) },
    });
  }
  const removed = Object.values(previous.products).filter((p) => !current.products[p.key]);
  if (removed.length && removed.length < Object.keys(previous.products).length) {
    findings.push({
      type: 'product_removed', category: 'website_change', severity: 'low', verification, confidence: 'medium', transition: false,
      subject: 'products-removed', fingerprint: digest(removed.map((p) => p.key).sort()),
      title: heading(ctx, 'PRODUCTS NO LONGER LISTED'),
      body: `No longer listed on ${quote(current.title || ctx.name, 80)}: ${removed.slice(0, 5).map((p) => p.name).join(', ')}.`,
      sourceUrl, effectiveAt: null, evidence: { products: removed.slice(0, 20) },
    });
  }

  // Advertised prices with no product to tie them to (only when no product price changed).
  if (!findings.some((f) => f.type === 'price_changed')) {
    const oldPrices = new Set(previous.prices);
    const newPrices = new Set(current.prices);
    const appeared = current.prices.filter((p) => !oldPrices.has(p));
    const gone = previous.prices.filter((p) => !newPrices.has(p));
    if (appeared.length && gone.length && appeared.length <= 6) {
      findings.push({
        type: 'prices_changed', category: 'promotion', severity: 'normal', verification, confidence: 'medium', transition: false,
        subject: 'prices', fingerprint: digest(current.prices),
        title: heading(ctx, 'ADVERTISED PRICES CHANGED'),
        body: `New: ${appeared.map((p) => `${p} (${quote(current.priceContext[p] ?? '', 60)})`).join(', ')}. No longer shown: ${gone.join(', ')}. Verify the configuration and region.${regionNote(ctx)}`,
        sourceUrl, effectiveAt: null, evidence: { appeared, gone },
      });
    }
  }

  // Offer wording never seen before.
  const knownPromos = new Set([...previous.promos.map(lineHash), ...seen.promos]);
  const newPromos = current.promos.filter((line) => !knownPromos.has(lineHash(line)));
  if (newPromos.length) {
    const strong = newPromos.some((line) => /\d|trade|eintausch|bonus|geschenk|gift|gratis|free|rabatt|discount|%/i.test(line));
    findings.push({
      type: 'offer_added', category: 'promotion', severity: strong && ctx.official ? 'high' : 'normal', verification,
      confidence: 'medium', transition: false, subject: 'offers', fingerprint: digest(newPromos),
      title: heading(ctx, 'OFFICIAL OFFER UPDATED'),
      body: `${ctx.official ? `A monitored ${brandName(ctx)} offer page` : 'A monitored page'} has changed: ${newPromos.slice(0, 2).map((l) => quote(l, 140)).join(' ')}${newPromos.length > 2 ? ` and ${newPromos.length - 2} more` : ''}. Review the updated benefits, eligibility and expiration date.${regionNote(ctx)}`,
      sourceUrl, effectiveAt: null, evidence: { offers: newPromos.slice(0, 10) },
    });
  }

  // Dates newly mentioned next to "preorder", "available", "event" or "offer ends".
  const knownDates = new Set([...previous.dates.map(dateKey), ...seen.dates]);
  for (const mention of current.dates) {
    if (!knownDates.has(dateKey(mention))) findings.push(dateFinding(mention, ctx, sourceUrl, ''));
  }

  // Product pages linked for the first time (not the targets of buttons or products already reported).
  const reported = new Set(findings.flatMap((f) => {
    const evidence = f.evidence as { cta?: { href: string | null }; product?: ProductInfo; products?: ProductInfo[] };
    return [evidence.cta?.href, evidence.product?.url, ...(evidence.products ?? []).map((p) => p.url)]
      .filter((value): value is string => Boolean(value))
      .map((value) => (value.startsWith('http') ? new URL(value).pathname : value).replace(/\/*$/, '/'));
  }));
  const knownLinks = new Set([...Object.keys(previous.links), ...seen.links]);
  // A product's own sub-pages (…/galaxy-s27/buy/) count as that product.
  const covered = (path: string) => [...reported].some((done) => path.replace(/\/*$/, '/').startsWith(done));
  const newLinks = Object.entries(current.links).filter(([path]) => !knownLinks.has(path) && !covered(path));
  if (newLinks.length) {
    findings.push({
      type: 'link_added', category: 'product_launch', severity: 'normal', verification, confidence: 'low', transition: false,
      subject: 'links', fingerprint: digest(newLinks.map(([path]) => path).sort()),
      title: heading(ctx, newLinks.length === 1 ? 'NEW PRODUCT PAGE' : `${newLinks.length} NEW PRODUCT PAGES`),
      body: `Linked for the first time from ${quote(current.title || ctx.name, 80)}: ${newLinks.slice(0, 4).map(([path, label]) => `${quote(label, 60)} (${path})`).join(', ')}${newLinks.length > 4 ? ` and ${newLinks.length - 4} more` : ''}.`,
      sourceUrl, effectiveAt: null, evidence: { links: Object.fromEntries(newLinks.slice(0, 30)) },
    });
  }

  // Everything else: only a substantial amount of genuinely new text counts.
  const knownLines = new Set([...previous.lines.map(lineHash), ...seen.lines]);
  const newLines = current.lines.filter((line) => !knownLines.has(lineHash(line)));
  const newChars = newLines.reduce((sum, line) => sum + line.length, 0);
  const titleChanged = previous.title !== current.title && Boolean(current.title);
  if (!findings.length && (newChars >= ctx.minChangeChars || titleChanged)) {
    const currentSet = new Set(current.lines);
    const goneLines = previous.lines.filter((line) => !currentSet.has(line));
    findings.push({
      type: 'text_changed', category: ctx.category, severity: newChars >= ctx.minChangeChars * 4 ? 'normal' : 'low', verification,
      confidence: 'low', transition: false, subject: 'text', fingerprint: current.textHash,
      title: titleChanged ? heading(ctx, 'PAGE TITLE CHANGED') : heading(ctx, 'WEBSITE CHANGED'),
      body: titleChanged
        ? `${quote(previous.title, 80)} is now ${quote(current.title, 80)}.`
        : `${newLines.length} new line${newLines.length === 1 ? '' : 's'} on ${quote(current.title || ctx.name, 80)}: ${quote(newLines[0] ?? '', 140)}${newLines.length > 1 ? ' …' : ''}`,
      sourceUrl, effectiveAt: null,
      evidence: { added: newLines.slice(0, 15), removed: goneLines.slice(0, 15), newChars, previousTitle: previous.title, title: current.title },
    });
  }

  // Most urgent first; the sort is stable, so equals keep the page's order.
  return findings
    .filter((finding) => matchesKeywords(`${finding.title}\n${finding.body}`, ctx))
    .sort((a, b) => severityRank(b.severity) - severityRank(a.severity));
}

const PRODUCT_WORDS = /\b(iphone|ipad|mac|macbook|imac|apple watch|airpods|vision pro|homepod|apple tv|airtag|galaxy|fold\d*|flip\d*|buds\d*|odyssey|neo qled|the frame)\b/i;
const LAUNCH_WORDS = /(introduc\w*|unveil\w*|announc\w*|launch\w*|debut\w*|reveal\w*|\bnew\b|\bneue[nrsm]?\b|präsentiert|kündigt|enthüllt|vorgestellt|stellt\b[^.]{0,80}\bvor\b|erhältlich|available|verfügbar|ab sofort|pre-?order\w*|vorbestell\w*|unpacked)/i;

/** Findings for feed items that were not there before. */
export function diffFeed(snapshot: FeedSnapshot, freshItems: FeedItem[], ctx: MonitorContext, now: Date): Finding[] {
  const findings: Finding[] = [];
  for (const item of freshItems) {
    const text = `${item.title}\n${item.summary}\n${item.categories.join(' ')}`;
    if (!matchesKeywords(text, ctx)) continue;
    const launch = PRODUCT_WORDS.test(text) && LAUNCH_WORDS.test(text);
    const published = item.publishedAt
      ? new Intl.DateTimeFormat('en-US', { timeZone: ctx.timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(item.publishedAt))
      : null;
    const feedName = snapshot.title || ctx.name;
    findings.push({
      type: 'feed_item',
      category: launch ? 'product_launch' : ctx.category === 'product_launch' ? 'website_change' : ctx.category,
      severity: launch && ctx.official ? 'high' : 'normal',
      verification: ctx.official ? 'official' : 'unverified',
      confidence: 'high',
      transition: false,
      subject: `item:${item.key}`,
      fingerprint: item.key,
      title: launch ? 'PRODUCT LAUNCH — OFFICIAL ANNOUNCEMENT' : `${brandName(ctx).toUpperCase()} NEWSROOM — NEW POST`,
      body: `${feedName}: ${quote(item.title, 160)}${published ? ` (${published})` : ''}.${item.summary ? ` ${item.summary.slice(0, 200)}` : ''}${ctx.official ? '' : '\nNot an official source.'}`,
      sourceUrl: item.link ?? ctx.url,
      effectiveAt: item.publishedAt ? new Date(item.publishedAt) : null,
      evidence: { item },
    });
    for (const mention of feedItemDates(item, ctx.timeZone, now)) {
      if (mention.kind === 'ends') continue;
      findings.push(dateFinding(mention, ctx, item.link ?? ctx.url, `${item.key}:`));
    }
  }
  return findings;
}
