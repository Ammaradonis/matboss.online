import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test } from 'node:test';
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';

// Website monitoring against fixture sites: robots.txt, URL safety, extraction
// from Apple- and Samsung-style pages and newsroom feeds, change classification,
// the runner end to end (baseline, alerts, 304s, back-off, blocks, watch windows)
// and the admin endpoint. The fixtures are written for these tests, shaped like
// the official pages; fetch serves them, and DNS answers with fixed addresses.
Object.assign(process.env, {
  PASSWORD: 'fixture-admin-password',
  DATABASE_URL: 'postgres://fixture.invalid/unused',
});
const db = new PGlite();
globalThis.__monitorsTestDb = db;
const password = process.env.PASSWORD;
const sites = new Map();
const requests = [];
const pushes = [];
const browsers = new Map();
let lib, monitorsApi;

const isolate = { name: 'isolate-services', setup(b) {
  b.onResolve({ filter: /^(\.\.?\/db|\.\/envLoader)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
  b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path.endsWith('/db') ? 'export default globalThis.__monitorsTestDb;' : '' }));
} };
async function importBundle(options) {
  const output = await build({ bundle: true, platform: 'node', format: 'esm', write: false, plugins: [isolate], ...options });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}
const post = (body) => new Request('https://matboss.example.invalid/fixture', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const api = async (action, extra = {}) => {
  const res = await monitorsApi(post({ password, action, ...extra }), {});
  return { status: res.status, body: await res.json() };
};

// ─── Fixture sites ────────────────────────────────────────────────────────────

const DE_MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function future(days) {
  const d = new Date(Date.now() + days * 86_400_000);
  return {
    iso: d.toISOString().slice(0, 10),
    de: `${d.getUTCDate()}. ${DE_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
    en: `${EN_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`,
  };
}

function samsungPage({ products, ctas = [], promos = [], lines = [] }) {
  const ld = { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: products.map((p, i) => ({
    '@type': 'ListItem', position: i + 1, item: { '@type': 'Product', '@id': `https://www.samsung.example/at/smartphones/${p.slug}/`,
      name: p.name, offers: { '@type': 'Offer', priceCurrency: 'EUR', price: String(p.price), availability: `https://schema.org/${p.availability ?? 'InStock'}` } },
  })) };
  return `<!doctype html><html lang="de-AT"><head><title>Alle Galaxy Smartphones | Samsung Österreich</title>
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<script>window.session = "a8f9c0d2e4b6a8f9c0d2e4b6a8f9c0d2";</script></head><body>
<header><nav><a href="/at/">Samsung</a> <a href="/at/offer/">Angebote</a></nav></header>
<div id="content" role="main"><h1>Entdecke Galaxy Smartphones</h1>
${products.map(p => `<div class="card"><h3>${p.name}</h3><p>ab ${p.price} €</p><a href="/at/smartphones/${p.slug}/buy/" aria-label="Jetzt kaufen: ${p.name}">Jetzt kaufen</a></div>`).join('\n')}
${ctas.join('\n')}
${promos.map(t => `<p class="promo">${t}</p>`).join('\n')}
${lines.map(t => `<p>${t}</p>`).join('\n')}
</div><footer><p>Session ${Math.random().toString(36).slice(2)} © Samsung</p></footer></body></html>`;
}

const GALAXY = [{ slug: 'galaxy-s26', name: 'Galaxy S26', price: 999 }, { slug: 'galaxy-a18', name: 'Galaxy A18', price: 279 }];

function appleStorePage(cards) {
  return `<!doctype html><html lang="de-AT"><head><title>iPhone kaufen - Apple (AT)</title></head><body>
<div id="globalheader"><nav id="globalnav"><a href="/at/iphone/">iPhone</a></nav></div>
<div id="page"><div role="main" class="rs-step0"><h1>iPhone kaufen</h1><script>var x = 1;</script>
<noscript><div class="rf-cards">${cards.map(c => `<a href="/at/shop/buy-iphone/${c.slug}"><span>${c.badge ?? ''}</span> ${c.name} Genauer ansehen <span class="price">Ab ${c.price}</span> Kaufen</a>`).join('')}</div></noscript>
</div></div></body></html>`;
}

function rss(items) {
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Apple Newsroom</title><link>https://www.apple.example/at/newsroom/</link>
${items.map(i => `<item><title><![CDATA[${i.title}]]></title><link>${i.link}</link><guid>${i.link}</guid><pubDate>${i.date ?? 'Mon, 26 Oct 2026 18:38:22 GMT'}</pubDate><description>${i.desc ?? ''}</description><category>PRESSEMELDUNG</category></item>`).join('\n')}
</channel></rss>`;
}

function serve(url, body, { status = 200, type = 'text/html; charset=utf-8', headers = {} } = {}) {
  sites.set(url, { status, body, headers: { 'content-type': type, ...headers } });
}

function decrypt(body, browser) {
  const salt = body.subarray(0, 16);
  const serverKey = body.subarray(21, 21 + body[20]);
  const cipherText = body.subarray(21 + body[20]);
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), browser.publicKey, serverKey]);
  const ikm = Buffer.from(hkdfSync('sha256', browser.ecdh.computeSecret(serverKey), browser.authSecret, info, 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(cipherText.subarray(-16));
  const plain = Buffer.concat([decipher.update(cipherText.subarray(0, -16)), decipher.final()]);
  return JSON.parse(plain.subarray(0, -1).toString('utf8'));
}

async function subscribe(id) {
  const ecdh = createECDH('prime256v1');
  const publicKey = ecdh.generateKeys();
  const authSecret = randomBytes(16);
  const endpoint = `https://push.example.invalid/send/${id}`;
  browsers.set(endpoint, { ecdh, publicKey, authSecret });
  await lib.alerts.saveDevice({ endpoint, p256dh: publicKey.toString('base64url'), auth: authSecret.toString('base64url') }, `Fixture ${id}`);
}

const input = (extra = {}) => ({
  name: 'Samsung smartphones (AT)', url: 'https://www.samsung.example/at/smartphones/all-smartphones/', brand: 'samsung',
  category: 'preorder', region: 'AT', language: 'de-AT', currency: 'EUR', timeZone: 'Europe/Vienna', intervalMinutes: 60, ...extra,
});
async function createMonitor(extra = {}) {
  const parsed = lib.model.parseMonitorInput(input(extra));
  assert(parsed.ok, parsed.error);
  const row = await lib.store.createMonitor(parsed.monitor);
  return row;
}
const settings = () => lib.settings.loadNotificationSettings();
const check = async (id) => lib.runner.checkMonitorNow(id, await settings());
const monitorRow = async (id) => (await db.query('SELECT * FROM site_monitors WHERE id = $1', [id])).rows[0];
const ctx = (extra = {}) => ({ id: 'm1', name: 'Samsung smartphones (AT)', url: 'https://www.samsung.example/at/smartphones/all-smartphones/',
  brand: 'samsung', official: true, category: 'preorder', region: 'AT', preferredRegion: 'AT', timeZone: 'Europe/Vienna',
  minChangeChars: 80, includeKeywords: [], excludeKeywords: [], ...extra });
const page = (html, url = 'https://www.samsung.example/at/smartphones/all-smartphones/', brand = 'samsung') =>
  lib.extract.extractPage(html, { url, brand, timeZone: 'Europe/Vienna' });

before(async () => {
  mock.method(console, 'error', () => {});
  mock.method(console, 'log', () => {});
  lib = await importBundle({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
    export * as alerts from './netlify/functions/lib/admin-alerts.ts';
    export * as settings from './netlify/functions/lib/notify-settings.ts';
    export * as robots from './netlify/functions/lib/monitor-robots.ts';
    export * as net from './netlify/functions/lib/monitor-net.ts';
    export * as extract from './netlify/functions/lib/monitor-extract.ts';
    export * as diff from './netlify/functions/lib/monitor-diff.ts';
    export * as store from './netlify/functions/lib/monitor-store.ts';
    export * as runner from './netlify/functions/lib/monitor-runner.ts';
    export * as model from './src/lib/monitorModel.ts';
  ` } });
  monitorsApi = (await importBundle({ entryPoints: ['netlify/functions/admin-monitors.ts'] })).default;
  lib.net.setHostResolver(async (host) => (host.startsWith('internal.') ? ['10.0.0.5'] : ['93.184.216.34']));
  mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = String(input);
    const browser = browsers.get(url);
    if (browser) {
      pushes.push(decrypt(Buffer.from(options.body), browser));
      return new Response(null, { status: 201 });
    }
    requests.push({ url, headers: options.headers ?? {}, redirect: options.redirect });
    assert.equal(options.redirect, 'manual', 'monitors follow redirects themselves');
    const { origin, pathname } = new URL(url);
    if (pathname === '/robots.txt' && !sites.has(url)) {
      return new Response(origin.includes('blocked.') ? 'User-agent: *\nAllow: /\n\nUser-agent: MatBossMonitor\nDisallow: /' : 'User-agent: *\nDisallow: /private/', { status: 200 });
    }
    const site = sites.get(url);
    if (!site) return new Response('Not found', { status: 404 });
    const etag = site.headers.etag;
    if (etag && options.headers?.['If-None-Match'] === etag) return new Response(null, { status: 304, headers: { etag } });
    return new Response(site.body, { status: site.status, headers: site.headers });
  });
  await lib.alerts.ensureAdminAlertTables();
  await lib.store.ensureMonitorTables();
});
beforeEach(async () => {
  await db.exec(`DELETE FROM site_monitors; DELETE FROM admin_alerts; DELETE FROM admin_push_devices;
    DELETE FROM site_monitor_windows; DELETE FROM notification_jobs;`);
  if ((await db.query("SELECT to_regclass('site_robots') AS name")).rows[0].name) await db.exec('DELETE FROM site_robots;');
  lib.robots.forgetRobotsCache();
  sites.clear();
  requests.length = 0;
  pushes.length = 0;
  browsers.clear();
});
after(async () => { lib.net.setHostResolver(null); await db.close(); mock.restoreAll(); });

// ─── Rules for reaching sites ─────────────────────────────────────────────────

test('robots.txt: groups, wildcards, the longest match, Allow on a tie, and a group naming MatBossMonitor', () => {
  const groups = lib.robots.parseRobots(`# comment
User-agent: *
User-agent: Googlebot
Disallow:
Disallow: /*/search/
Disallow: /shop/*bag$
Allow: /shop/*bag$special

User-agent: OtherBot
Disallow: /`);
  const allows = (path) => lib.robots.robotsAllows(groups, path);
  assert.equal(allows('/at/iphone/'), true);
  assert.equal(allows('/at/search/?q=x'), false);
  assert.equal(allows('/shop/your-bag'), false);
  assert.equal(allows('/shop/your-bag/more'), true, '$ anchors the end');
  assert.equal(allows('/robots.txt'), true);
  const named = lib.robots.parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: matbossmonitor\nAllow: /news/\nDisallow: /news/drafts/');
  assert.equal(lib.robots.robotsAllows(named, '/news/x'), true, 'our own group replaces the * group');
  assert.equal(lib.robots.robotsAllows(named, '/news/drafts/x'), false);
  assert.equal(lib.robots.robotsAllows(named, '/other'), true);
  const tie = lib.robots.parseRobots('User-agent: *\nDisallow: /page\nAllow: /page');
  assert.equal(lib.robots.robotsAllows(tie, '/page'), true);
});

test('Monitors only reach public web servers', async () => {
  for (const [url, error] of [
    ['ftp://www.apple.example/', /Only http and https/], ['https://localhost/admin', /public website name/],
    ['https://10.0.0.1/', /public website name/], ['https://www.apple.example:8443/', /standard web ports/],
    ['https://user:pass@www.apple.example/', /user name or password/], ['https://router.home/', /public website name/],
  ]) {
    assert.match(lib.model.checkMonitorUrl(url) ?? '', error, url);
  }
  assert.equal(lib.model.checkMonitorUrl('https://www.apple.com/at/iphone/'), null);
  for (const address of ['10.1.2.3', '127.0.0.1', '169.254.169.254', '172.16.0.1', '192.168.1.1', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) {
    assert.equal(lib.net.isPrivateAddress(address), true, address);
  }
  assert.equal(lib.net.isPrivateAddress('17.253.144.10'), false);
  await assert.rejects(lib.net.assertPublicUrl('https://internal.example/'), /private network address/);
  assert.equal((await lib.net.assertPublicUrl('https://www.apple.example/')).hostname, 'www.apple.example');
});

// ─── Reading pages and feeds ──────────────────────────────────────────────────

test("An Apple-style store page yields its models and prices from the no-script cards", () => {
  const snapshot = page(appleStorePage([
    { slug: 'iphone-duo', name: 'iPhone Duo', price: '2.319 €', badge: 'NEU' },
    { slug: 'iphone-17', name: 'iPhone 17', price: '1.099 €' },
  ]), 'https://www.apple.example/at/shop/buy-iphone', 'apple');
  assert.equal(snapshot.section, 'main');
  assert.deepEqual(Object.values(snapshot.products).map(p => [p.name, p.price, p.currency, p.source]),
    [['iPhone Duo', 2319, 'EUR', 'link'], ['iPhone 17', 1099, 'EUR', 'link']]);
  assert.deepEqual(snapshot.prices, ['EUR 1099', 'EUR 2319']);
  assert.equal(snapshot.availability, 'orderable');
  assert(!snapshot.lines.includes('iPhone'), 'the global navigation is not part of the watched content');
});

test('A Samsung-style page yields products and availability from structured data, and preorder buttons from labels', () => {
  const snapshot = page(samsungPage({
    products: [...GALAXY, { slug: 'galaxy-s27', name: 'Galaxy S27', price: 1199, availability: 'PreOrder' }],
    ctas: ['<a href="/at/smartphones/galaxy-s27/buy/" aria-label="BuyJetzt das Galaxy S27 vorbestellen"><img alt=""></a>'],
  }));
  const products = Object.values(snapshot.products);
  assert.deepEqual(products.map(p => [p.name, p.price, p.availability]),
    [['Galaxy S26', 999, 'in_stock'], ['Galaxy A18', 279, 'in_stock'], ['Galaxy S27', 1199, 'preorder']]);
  assert.deepEqual(snapshot.ctas.filter(c => c.kind === 'preorder'),
    [{ kind: 'preorder', label: 'BuyJetzt das Galaxy S27 vorbestellen', href: '/at/smartphones/galaxy-s27/buy/' }]);
  assert.equal(snapshot.availability, 'preorder');
  assert(!snapshot.lines.some(line => /Session/.test(line)), 'the footer is left out');
  assert(snapshot.links['/at/smartphones/galaxy-s27/buy/']);
});

test('Dates next to preorder, launch, event and offer-end words are read in German and English, with time and zone', () => {
  const pre = future(20);
  const ends = future(40);
  const launch = future(30);
  const snapshot = page(samsungPage({ products: GALAXY, lines: [
    `Vorbestellungen ab Freitag, ${pre.de}, um 14:00 Uhr MEZ.`,
    `Aktion gültig bis ${ends.iso.split('-').reverse().join('.')}`,
    `Available in stores beginning ${launch.en}.`,
    'Bestellnummer 12.34. ist keine Datumsangabe.',
  ] }));
  const byKind = Object.fromEntries(snapshot.dates.map(d => [d.kind, d]));
  assert.equal(byKind.preorder.date, pre.iso);
  assert.equal(byKind.preorder.time, '14:00');
  assert.equal(byKind.preorder.zone, 'Europe/Vienna');
  assert.equal(byKind.ends.date, ends.iso);
  assert.equal(byKind.launch.date, launch.iso);
  assert.equal(snapshot.dates.length, 3, 'a number that only looks like a date is not one');
  const parsed = lib.extract.parseAmount;
  assert.deepEqual([parsed('1.299,00'), parsed('1,299.99'), parsed('2.319'), parsed("1'199.–"), parsed('999,-')], [1299, 1299.99, 2319, 1199, 999]);
});

test('RSS and Atom feeds yield their items, with CDATA and encoded HTML cleaned up', () => {
  const feed = lib.extract.extractFeed(rss([
    { title: 'Apple stellt das neue iPad mini vor & mehr', link: 'https://www.apple.example/at/newsroom/2026/10/ipad-mini/',
      desc: '&lt;p&gt;Apple pr&amp;auml;sentiert heute das &lt;b&gt;neue&lt;/b&gt; iPad mini.&lt;/p&gt;' },
  ]), 'https://www.apple.example/at/newsroom/rss-feed.rss');
  assert.equal(feed.title, 'Apple Newsroom');
  assert.equal(feed.items.length, 1);
  assert.equal(feed.items[0].title, 'Apple stellt das neue iPad mini vor & mehr');
  assert.equal(feed.items[0].summary, 'Apple präsentiert heute das neue iPad mini.');
  assert.equal(feed.items[0].publishedAt, '2026-10-26T18:38:22.000Z');
  assert.deepEqual(feed.items[0].categories, ['PRESSEMELDUNG']);
  const atom = lib.extract.extractFeed(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Samsung Global</title>
    <entry><title>Galaxy Unpacked</title><link rel="alternate" href="/global/unpacked"/><id>tag:samsung,1</id>
    <updated>2026-10-27T08:00:00Z</updated><summary>Join us.</summary><category term="Mobile"/></entry></feed>`, 'https://news.samsung.example/global/feed');
  assert.deepEqual(atom.items.map(i => [i.title, i.link, i.categories[0]]), [['Galaxy Unpacked', 'https://news.samsung.example/global/unpacked', 'Mobile']]);
  const hostile = lib.extract.extractFeed(rss([{ title: 'Click me', link: 'javascript:alert(document.cookie)' }]), 'https://news.example/feed');
  assert.equal(hostile.items[0].link, null, 'only web links are kept from a feed');
  assert.equal(lib.extract.looksLikeFeed('<?xml version="1.0"?>\n<rss version="2.0">', 'text/xml'), true);
  assert.equal(lib.extract.looksLikeFeed('<!doctype html><html>', 'text/html'), false);
});

// ─── What counts as a change ──────────────────────────────────────────────────

test('A preorder button appearing on an official page is a critical alert, flagged as a detected change', () => {
  const before = page(samsungPage({ products: GALAXY }));
  const after = page(samsungPage({ products: GALAXY, ctas: ['<a href="/at/smartphones/galaxy-s27/buy/">Jetzt vorbestellen</a>'] }));
  const findings = lib.diff.diffPage(before, after, lib.diff.emptySeen(), ctx());
  assert.deepEqual(findings.map(f => [f.type, f.severity, f.category, f.verification, f.transition]),
    [['preorder_open', 'critical', 'preorder', 'detected', true]]);
  assert.equal(findings[0].title, 'SAMSUNG (AT) — PREORDER NOW AVAILABLE');
  assert.match(findings[0].body, /^The official Samsung page now shows a preorder option: “Jetzt vorbestellen”\. Open the source to verify the model, regional eligibility and terms\.$/);
  const unofficial = lib.diff.diffPage(before, after, lib.diff.emptySeen(), ctx({ official: false, region: 'UK' }));
  assert.equal(unofficial[0].severity, 'high', 'an unofficial source is never critical');
  assert.equal(unofficial[0].verification, 'unverified');
  assert.match(unofficial[0].body, /^A monitored page \(not an official Samsung source\)/);
  assert.match(unofficial[0].body, /This is the UK site, not your shopping region \(AT\)/);
});

test('Availability, price and product changes are separate findings; repeats and flip-flops are not news', () => {
  const before = page(samsungPage({ products: [...GALAXY, { slug: 'galaxy-s27', name: 'Galaxy S27', price: 1199, availability: 'OutOfStock' }],
    promos: ['Tausche jetzt ein und erhalte bis zu 150 € Eintauschbonus.'] }));
  const after = page(samsungPage({ products: [{ ...GALAXY[0], price: 899 }, GALAXY[1],
    { slug: 'galaxy-s27', name: 'Galaxy S27', price: 1199, availability: 'InStock' },
    { slug: 'galaxy-z-fold9', name: 'Galaxy Z Fold9', price: 1999 }],
  promos: ['Tausche jetzt ein und erhalte bis zu 150 € Eintauschbonus.', 'Gratis Galaxy Buds zu jedem Galaxy Z Fold9.'] }));
  const findings = lib.diff.diffPage(before, after, lib.diff.emptySeen(), ctx());
  const summary = findings.map(f => [f.type, f.severity, f.title]);
  assert.deepEqual(summary, [
    ['price_changed', 'high', 'SAMSUNG (AT) — PRICE DROPPED'],
    ['orderable', 'high', 'SAMSUNG (AT) — NOW ORDERABLE'],
    ['product_added', 'high', 'SAMSUNG (AT) — NEW PRODUCT LISTED'],
    ['offer_added', 'high', 'SAMSUNG (AT) — OFFICIAL OFFER UPDATED'],
  ], 'the new product page is reported once, as the new product');
  assert.match(findings[0].body, /^“Galaxy S26”: EUR 999 → EUR 899 on the official Samsung page\./);
  assert.match(findings[2].body, /now lists Galaxy Z Fold9 \(EUR 1999\)/);
  assert.deepEqual(lib.diff.diffPage(after, after, lib.diff.emptySeen(), ctx()), [], 'the same page twice is not a change');

  // A banner that disappears and comes back is remembered, not reported again.
  const seen = lib.diff.remember(lib.diff.remember(lib.diff.emptySeen(), before), after);
  const without = page(samsungPage({ products: after.products ? [{ ...GALAXY[0], price: 899 }, GALAXY[1],
    { slug: 'galaxy-s27', name: 'Galaxy S27', price: 1199, availability: 'InStock' }, { slug: 'galaxy-z-fold9', name: 'Galaxy Z Fold9', price: 1999 }] : [],
  promos: ['Tausche jetzt ein und erhalte bis zu 150 € Eintauschbonus.'] }));
  const back = lib.diff.diffPage(without, after, seen, ctx());
  assert(!back.some(f => f.type === 'offer_added'), JSON.stringify(back.map(f => f.type)));
});

test('Small text edits are ignored, large ones reported; keywords narrow what alerts', () => {
  const before = page(samsungPage({ products: GALAXY, lines: ['Galaxy Smartphones im Überblick.'] }));
  const small = page(samsungPage({ products: GALAXY, lines: ['Galaxy Smartphones auf einen Blick.'] }));
  assert.deepEqual(lib.diff.diffPage(before, small, lib.diff.emptySeen(), ctx()), []);
  const long = 'Neu: Das Galaxy Care Paket schützt dein Smartphone zwei Jahre lang gegen Displaybruch und Flüssigkeitsschäden, mit Austauschgerät.';
  const big = page(samsungPage({ products: GALAXY, lines: ['Galaxy Smartphones im Überblick.', long] }));
  const findings = lib.diff.diffPage(before, big, lib.diff.emptySeen(), ctx());
  assert.deepEqual(findings.map(f => [f.type, f.category, f.severity]), [['text_changed', 'preorder', 'low']]);
  assert.deepEqual(findings[0].evidence.added, [long]);
  assert.deepEqual(lib.diff.diffPage(before, big, lib.diff.emptySeen(), ctx({ includeKeywords: ['iPhone'] })), []);
  assert.deepEqual(lib.diff.diffPage(before, big, lib.diff.emptySeen(), ctx({ excludeKeywords: ['Care Paket'] })), []);
});

// ─── The runner ───────────────────────────────────────────────────────────────

test('The first check records a baseline quietly; the next change alerts the phone with its evidence', async () => {
  await subscribe('phone');
  const url = 'https://www.samsung.example/at/smartphones/all-smartphones/';
  serve(url, samsungPage({ products: GALAXY }));
  const monitor = await createMonitor();
  assert.equal((await check(monitor.id)).outcome, 'baseline');
  assert.equal(pushes.length, 0, 'no alerts for what was already there');
  const started = (await db.query(`SELECT title, body, delivery FROM admin_alerts WHERE source_id = $1`, [monitor.id])).rows;
  assert.equal(started.length, 1);
  assert.equal(started[0].title, 'Monitoring started: Samsung smartphones (AT)');
  assert.match(started[0].body, /^2 products, 2 prices, 0 preorder buttons/);
  assert.equal(started[0].delivery, 'feed');
  const fetched = requests.find(r => r.url === url);
  assert.match(fetched.headers['User-Agent'], /^MatBossMonitor\/1\.0 \(\+https:\/\/matboss\.online/);
  assert.equal(fetched.headers['Accept-Language'], 'de-AT,de;q=0.9,en;q=0.5');

  serve(url, samsungPage({ products: GALAXY, ctas: ['<a href="/at/smartphones/galaxy-s27/buy/" aria-label="Jetzt das Galaxy S27 vorbestellen">Vorbestellen</a>'] }));
  const result = await check(monitor.id);
  assert.deepEqual([result.outcome, result.findings], ['changed', 1], 'its new product link is part of the same news');
  assert.deepEqual(pushes.map(p => [p.title, p.severity, p.category]), [['SAMSUNG (AT) — PREORDER NOW AVAILABLE', 'critical', 'preorder']]);
  assert.equal(pushes[0].source, url);
  const alert = (await db.query(`SELECT * FROM admin_alerts WHERE category = 'preorder'`)).rows[0];
  assert.equal(alert.verification, 'detected');
  assert.equal(alert.confidence, 'high');
  assert.equal(alert.details.monitor.region, 'AT');
  assert.equal(alert.details.evidence.cta.label, 'Jetzt das Galaxy S27 vorbestellen');
  const row = await monitorRow(monitor.id);
  assert.equal(row.last_outcome, 'changed');
  assert(row.last_changed_at);
  const log = (await db.query('SELECT outcome FROM site_monitor_checks WHERE monitor_id = $1 ORDER BY id', [monitor.id])).rows.map(r => r.outcome);
  assert.deepEqual(log, ['baseline', 'changed']);
});

test('An unchanged page is fetched conditionally; quiet pages slow down', async () => {
  const url = 'https://www.apple.example/at/shop/buy-iphone';
  serve(url, appleStorePage([{ slug: 'iphone-17', name: 'iPhone 17', price: '1.099 €' }]), { headers: { etag: '"v1"' } });
  const monitor = await createMonitor({ name: 'Apple Store', url, brand: 'apple', intervalMinutes: 60 });
  await check(monitor.id);
  assert.equal((await check(monitor.id)).outcome, 'not_modified');
  assert.equal(requests.filter(r => r.url === url).at(-1).headers['If-None-Match'], '"v1"');
  await db.query('UPDATE site_monitors SET unchanged_checks = 30 WHERE id = $1', [monitor.id]);
  const before = Date.now();
  await check(monitor.id);
  const next = new Date((await monitorRow(monitor.id)).next_check_at).getTime();
  assert(next - before > 100 * 60_000, 'after a day of no change, every 2 hours instead of every hour');
});

test('robots.txt blocks are respected and reported, never worked around', async () => {
  const url = 'https://blocked.example/at/offers/';
  serve(url, samsungPage({ products: GALAXY }));
  const monitor = await createMonitor({ name: 'Blocked site', url });
  const result = await check(monitor.id);
  assert.equal(result.outcome, 'blocked');
  assert.match(result.error, /robots\.txt disallows/);
  assert(!requests.some(r => r.url === url), 'the page itself is never requested');
  const alert = (await db.query(`SELECT title, category FROM admin_alerts WHERE source_id = $1`, [monitor.id])).rows[0];
  assert.deepEqual(alert, { title: 'Monitor blocked: Blocked site', category: 'system' });
});

test('Failures back off, raise one health alert after three in a row, and recovery is noted', async () => {
  const url = 'https://www.samsung.example/at/offer/';
  serve(url, 'Service unavailable', { status: 503, headers: { 'retry-after': '7200' } });
  const monitor = await createMonitor({ name: 'Samsung offers', url, intervalMinutes: 30 });
  for (let n = 1; n <= 4; n++) {
    await db.query('UPDATE site_monitors SET lock_until = NULL WHERE id = $1', [monitor.id]);
    const result = await check(monitor.id);
    assert.equal(result.outcome, 'http_error');
  }
  const row = await monitorRow(monitor.id);
  assert.equal(row.consecutive_failures, 4);
  assert(new Date(row.next_check_at).getTime() - Date.now() > 110 * 60_000, 'Retry-After (2 hours) is honoured');
  const health = (await db.query(`SELECT title, version FROM admin_alerts WHERE source_id = $1 AND kind = 'system'`, [monitor.id])).rows;
  assert.deepEqual(health, [{ title: 'Monitor failing: Samsung offers', version: 1 }], 'one alert, not one per failure');
  serve(url, samsungPage({ products: GALAXY }));
  await check(monitor.id);
  const recovered = (await db.query(`SELECT title, version FROM admin_alerts WHERE source_id = $1 AND kind = 'system'`, [monitor.id])).rows;
  assert.deepEqual(recovered, [{ title: 'Monitor working again: Samsung offers', version: 2 }], 'the same thread, updated');
  assert.equal((await monitorRow(monitor.id)).consecutive_failures, 0);
});

test('A new newsroom post is an official announcement, and a preorder date in it becomes a suggested watch window', async () => {
  await subscribe('phone');
  const url = 'https://www.apple.example/at/newsroom/rss-feed.rss';
  const old = { title: 'Siri AI ist in weiteren Sprachen verfügbar', link: 'https://www.apple.example/at/newsroom/2026/10/siri/' };
  serve(url, rss([old]), { type: 'application/rss+xml' });
  const monitor = await createMonitor({ name: 'Apple Newsroom (AT)', url, brand: 'apple', category: 'product_launch', kind: 'auto' });
  assert.equal((await check(monitor.id)).outcome, 'baseline');
  assert.equal((await monitorRow(monitor.id)).kind, 'feed', 'the feed was recognised');
  const pre = future(10);
  serve(url, rss([{ title: 'Apple stellt das neue iPhone 19 vor', link: 'https://www.apple.example/at/newsroom/2026/10/iphone-19/',
    desc: `Kunden können das iPhone 19 ab Freitag, ${pre.de} um 14:00 Uhr MEZ vorbestellen.` }, old]), { type: 'application/rss+xml' });
  const result = await check(monitor.id);
  assert.equal(result.outcome, 'changed');
  assert.deepEqual(pushes.map(p => [p.title, p.severity]), [
    ['PRODUCT LAUNCH — OFFICIAL ANNOUNCEMENT', 'high'],
    ['APPLE (AT) — PREORDER DATE ANNOUNCED', 'high'],
  ]);
  assert.match(pushes[0].body, /^Apple Newsroom: “Apple stellt das neue iPhone 19 vor” \(/);
  assert.equal(pushes[0].source, 'https://www.apple.example/at/newsroom/2026/10/iphone-19/');
  const verification = (await db.query(`SELECT verification FROM admin_alerts WHERE title = 'PRODUCT LAUNCH — OFFICIAL ANNOUNCEMENT'`)).rows[0];
  assert.equal(verification.verification, 'official');
  const windows = (await api('list')).body.windows;
  assert.equal(windows.length, 1);
  assert.equal(windows[0].status, 'suggested');
  assert.equal(windows[0].brand, 'apple');
  assert.equal(new Date(windows[0].starts_at).toISOString().slice(0, 10), pre.iso);
  assert.equal(new Date(windows[0].starts_at).getUTCHours(), 13, '14:00 CET is 13:00 UTC');
  assert.equal((await api('confirm-window', { id: windows[0].id })).body.windows[0].status, 'confirmed');
  // Seen again on the next check: no second alert, no second window.
  await db.query('UPDATE site_monitors SET lock_until = NULL WHERE id = $1', [monitor.id]);
  assert.equal((await check(monitor.id)).findings, 0);
  assert.equal((await api('list')).body.windows.length, 1);
});

test('A monitor pointed at a private network address is refused', async () => {
  const monitor = await createMonitor({ name: 'Internal', url: 'https://internal.example/admin' });
  const result = await check(monitor.id);
  assert.equal(result.outcome, 'blocked');
  assert.match(result.error, /private network address/);
  assert.equal(requests.length, 0);
  assert.equal((await api('create', { monitor: input({ url: 'https://internal.example/x' }) })).status, 400);
});

// ─── The admin endpoint ───────────────────────────────────────────────────────

test('The admin page starts with the official Apple and Samsung sources for Austria, and edits are validated', async () => {
  const list = (await api('list')).body;
  assert.deepEqual(list.monitors.map(m => m.url).sort(), [
    'https://news.samsung.com/at/feed', 'https://news.samsung.com/global/feed', 'https://www.apple.com/apple-events/',
    'https://www.apple.com/at/iphone/', 'https://www.apple.com/at/newsroom/rss-feed.rss', 'https://www.apple.com/at/shop/buy-iphone',
    'https://www.apple.com/at/shop/trade-in', 'https://www.samsung.com/at/offer/', 'https://www.samsung.com/at/smartphones/all-smartphones/',
  ]);
  assert(list.monitors.every(m => m.official && m.enabled));
  assert.equal((await api('list')).body.monitors.length, 9, 'seeded once');
  const ids = list.monitors.map(m => m.id);
  await Promise.all(ids.map(id => api('delete', { id })));
  assert.equal((await api('list')).body.monitors.length, 0, 'deleting the starters is respected');
  const added = (await api('add-presets', { region: 'DE' })).body;
  assert.equal(added.added, 9);
  assert.equal((await api('add-presets', { region: 'UK' })).body.added, 7, 'the global sources are not added twice');

  for (const [monitor, error] of [
    [input({ name: '' }), /name/], [input({ url: 'https://localhost/' }), /public website name/],
    [input({ intervalMinutes: 5 }), /every 15 to 1440 minutes/], [input({ mode: 'section' }), /CSS selector/],
    [input({ options: { ignorePatterns: ['(unclosed'] } }), /regular expression/],
  ]) {
    const res = await api('create', { monitor });
    assert.equal(res.status, 400);
    assert.match(res.body.error, error);
  }
  const created = (await api('create', { monitor: input({ name: 'Galaxy S27 page', routing: { severity: 'critical', push: 'always' } }) })).body;
  const mine = created.monitors.find(m => m.name === 'Galaxy S27 page');
  assert.equal(mine.routing.severity, 'critical');
  assert.equal((await api('pause', { id: mine.id })).body.monitors.find(m => m.id === mine.id).enabled, false);
  assert.equal((await api('resume', { id: mine.id })).body.monitors.find(m => m.id === mine.id).enabled, true);

  serve(input().url, samsungPage({ products: GALAXY }));
  const preview = (await api('test', { monitor: input() })).body.preview;
  assert.equal(preview.kind, 'page');
  assert.equal(preview.products.length, 2);
  assert.equal(preview.section, 'main');
  const checked = (await api('check', { id: mine.id })).body;
  assert.equal(checked.result.outcome, 'baseline');
  assert.equal(checked.monitors.find(m => m.id === mine.id).summary.products, 2);
  const detail = (await api('get', { id: mine.id })).body;
  assert.equal(detail.checks.length, 1);
  assert.equal((await api('reset-baseline', { id: mine.id })).status, 200);
  assert.equal((await monitorRow(mine.id)).baseline, null);
  const window = await api('add-window', { window: { brand: 'apple', region: 'AT', title: 'iPhone preorders',
    start: new Date(Date.now() + 86_400_000).toISOString(), end: new Date(Date.now() + 90_000_000).toISOString() } });
  assert.equal(window.body.windows.find(w => w.title === 'iPhone preorders').verification, 'manual');
  assert.equal((await api('add-window', { window: { brand: 'apple', title: 'x', start: 'soon', end: 'later' } })).status, 400);
});
