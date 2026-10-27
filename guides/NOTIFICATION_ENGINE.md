# MatBoss Admin notification engine

One place for everything that should reach the admin's phone: product launches, preorders and offers from the
official Apple and Samsung sites, payments and their problems, booked calls and their reminders, public holidays,
and the health of the system itself. Every event is recorded in the notification center; the alert settings decide
which ones also push to the phone, which wait for the daily digest, and which stay in the app.

## What was there before, and what it builds on

The audit found:

- A Vite + React 18 + TypeScript site on Netlify Functions, with PostgreSQL on Neon. Tables create themselves on first use
  (`CREATE TABLE IF NOT EXISTS` and `ALTER TABLE … ADD COLUMN IF NOT EXISTS`); there is no migration tool.
- `/admin` is an installable app (`public/admin.webmanifest`, `public/admin-sw.js`) with its own Web Push sender
  (`lib/web-push.ts`, VAPID keys kept in the database). Alerts went through `notifyAdmin()` in `lib/admin-alerts.ts`:
  one alert per key, retried when no phone received it.
- Admin requests are authenticated on the server with a signed 12-hour session (`lib/admin-auth.ts`).
- Successful Stripe payments and renewals (`stripe-webhook.ts`), PayPal card payments and renewals (`lib/paypal-store.ts`,
  `paypal-webhook.ts`), bookings (`book-slot.ts`, `call_reservations`) and the Vienna holiday reminders already alerted.
- Tests: `node:test` with PGlite (real PostgreSQL in memory) and fetch mocks; Playwright for the booking UI.

The engine keeps all of that and extends it. The `admin_alerts` table became the event store (new columns added in place),
`notifyAdmin()` stayed the single entry point, and the existing callers did not change shape.

## How an alert travels

```
 source                        notifyAdmin()                            phone / app
 ─────────────────────────     ──────────────────────────────────────   ─────────────────────────────
 Stripe / PayPal webhook  ─┐   1. record the event (alert_key dedupes)    push now ─► every device
 book-slot (bookings)      │   2. thread? update the open entry instead   held ─► sent when quiet hours end
 engine: reminders         ├─► 3. route: category, severity, source       digest ─► one push a day
 engine: website monitors  │      overrides, cooldown, rate limit,        app only ─► notification center
 engine: system health    ─┘      quiet hours                            no phone? retry, then email
```

- **Routing** (`lib/notify-rules.ts`, pure functions): per-category delivery (push now, daily digest, app only) and minimum
  severity, per-source overrides (severity, always/never push, quiet-hours bypass, hourly limit, cooldown), cooldown for
  updates, hourly rate limit per source (overflow joins the digest), and quiet hours in the admin's time zone. Critical
  alerts skip the digest and, by default, quiet hours. An unverified source is never made critical automatically.
- **Threads**: monitor findings about the same thing (one product's availability, one page's offers) share a thread. A
  repeat of the same state is ignored; a new state updates the entry ("Updated: …"), pushing again only after the
  cooldown, unless it is an important state change such as unavailable → orderable.
- **Delivery** (`lib/notify-delivery.ts`): every device, every attempt logged in `admin_alert_deliveries` (accepted,
  failed, expired, rate limited). Expired subscriptions are removed. A push that reached no device is retried after 1, 5,
  15, 60, 180 and 360 minutes. Critical alerts that nobody opens or acknowledges are repeated after 30 minutes, twice at
  most. Optional email fallback for important alerts that reached no phone.
- **Privacy**: by default the lock screen gets no names or customer details ("New call booked · Tue 10:00 · open
  MatBoss Admin for who booked"); payments show the amount, method and a short reference. Full details are in the app,
  behind the unlock. Settings → *On the lock screen* switches to full details.
- **Notification actions**: tapping opens the alert in the app (`/admin/notifications?event=…`); *Acknowledge* stops a
  critical alert repeating without opening the app (a token bound to that one alert, `notification-ack`); *Open source*
  opens the official page.

## The scheduled engine

`netlify/functions/notification-engine.ts` runs every 5 minutes (`lib/notify-engine.ts`), within a 22-second budget:
release alerts held for quiet hours, retry failed pushes, repeat unacknowledged critical alerts, send holiday, call and
watch-window reminders, send the daily digest, run the website monitors that are due, and clean up once a day.

Each run works out when the next piece of work is due. Later runs on the same warm instance skip without touching the
database until then, and check in at least every `NOTIFY_ENGINE_IDLE_MINUTES` (default 15) for work created elsewhere,
such as a new booking or a new monitor. This keeps Neon's compute from running around the clock. A smaller value means
faster pick-up of new work and more database time; 60 is the thriftiest.

The old hourly `holiday-reminders` function is gone; the engine sends holiday reminders now.

## Website monitoring (Apple, Samsung and any page or feed)

**Starter sources.** The first engine run adds the official sources for the shopping region in the settings (Austria
by default). Each region gets 7 sources, and 2 global sources are shared by all regions:

| Source | What it catches | Default interval |
|---|---|---|
| Apple Newsroom (region) RSS | official announcements, launch and preorder dates | 30 min |
| Apple Store: buy iPhone (region) | models, prices, preorder / buy buttons | 60 min |
| Apple iPhone lineup (region) | new models and product pages | 2 h |
| Apple Trade In (region) | trade-in values and bonuses | 6 h |
| Samsung Newsroom (region) RSS | official regional announcements | 30 min |
| Samsung smartphones (region) | models, prices, availability, preorder buttons | 60 min |
| Samsung offers (region) | promotions, trade-in bonuses, end dates | 2 h |
| Apple Events (global) | announced event dates | 6 h |
| Samsung Global Newsroom RSS | Galaxy Unpacked and global launches | 30 min |

More regions (DE, CH, UK, US) or any other page or feed can be added at **Admin → Monitors**. Deleting the starter
sources is respected; they are not re-added.

**How a page is read** (`lib/monitor-extract.ts`), as a visitor without JavaScript sees it. That includes `<noscript>`
content, which is where Apple's store keeps its product cards.

- Products, prices and availability come from the page's structured data (JSON-LD `Product` / `ItemList`, schema.org
  availability such as `PreOrder` or `InStock`). Apple's model list comes from its `ac:pricing-alias` meta tags, and store
  cards that wrap a model and its price in one link are read too.
- Buttons and links are classified by their wording or label: preorder, reserve, notify me, coming soon, sold out, buy.
- Advertised prices are parsed in the formats `1.299,00 €`, `€ 1,299.99` and `CHF 1'199.–`.
- Dates count when they sit next to preorder, launch, event or offer-end wording, in English or German. A time and time
  zone are picked up when given, for example "Vorbestellungen ab Freitag, 12. September, 14 Uhr MESZ".
- Offer wording is collected: trade-in, bonus, gift, discount, cashback, financing and similar.
- New product page links are collected.
- The visible text of the main content is kept, without navigation and footers, or the section you select with a CSS
  selector.
- RSS and Atom feeds are read item by item.

**What counts as a change** (`lib/monitor-diff.ts`). The first check only records a baseline, plus one quiet "Monitoring
started" entry in the app summarising what it found. After that:

| Finding | Severity (official source) | Category |
|---|---|---|
| A preorder or reservation button appears / a product turns to preorder | **critical** | Preorders |
| A product becomes orderable (was notify me / coming soon / out of stock) | high | Preorders |
| A product is no longer available | normal | Preorders |
| A new product is listed | high | Product launches |
| A price drops / rises | high / normal | Discounts & promotions |
| New offer wording (trade-in, bonus, gift, discount…) | high or normal | Discounts & promotions |
| A preorder, launch or event date is announced | high, plus a suggested watch window | Preorders / Product launches |
| An offer end date appears | normal | Discounts & promotions |
| A product page is linked for the first time | normal | Product launches |
| A new newsroom post (product terms + launch wording) | high, "official announcement" | Product launches |
| Other new newsroom posts | normal | Website changes (daily digest) |
| Enough genuinely new text (default 80 characters) | low or normal | the monitor's category |

These are not counted as changes: lines that were seen before (a banner that rotates back), reordered content, session
ids and tokens, text matching the monitor's ignore patterns, and small edits below the threshold. Keywords per monitor
can require or exclude findings.

**Labels.** Each alert says how far it can be trusted:

- *Official announcement*: from the manufacturer's newsroom.
- *Detected change*: seen on an official page; open the source to confirm.
- *Unverified source*: from a monitor not marked official. These are never made critical automatically.

An alert from a region other than your shopping region says so: an offer on the UK site may not apply in Austria. Nothing
predicts launch dates. A date is only ever one the manufacturer published or one you entered.

**Watch windows.** An announced preorder, launch or event date becomes a suggested window. Confirm it, or add your own,
labelled as not official. A confirmed window sends reminders (a day and 15 minutes before by default) and checks the
brand's monitors every 5 minutes from 30 minutes before it starts until it ends.

**Being a good citizen** (`lib/monitor-fetch.ts`, `monitor-robots.ts`, `monitor-net.ts`):

- **Identity:** requests identify as `MatBossMonitor/1.0 (+https://matboss.online/admin; …)`, with the monitor's
  language.
- **robots.txt:** followed per RFC 9309: a group naming MatBossMonitor, else `*`; longest match wins; wildcards
  supported. A missing file allows everything; an unreadable one blocks the site until it can be read.
- **Conditional requests:** each request asks only for changes (ETag / Last-Modified), within 12-second timeouts and a 3 MB
  cap.
- **Pacing:** one request per site at a time, three sites in parallel.
- **Back-off:** exponential on failure, honouring Retry-After. A quiet page slows to 2× its interval after 24 unchanged
  checks and 3× after 96. All timing has ±10% jitter.
- **Blocks:** a 401, 403, 429 or CAPTCHA page is reported as it is. It is never worked around: no login, no CAPTCHA
  solving, no rotating identities. A monitor that keeps failing raises one health alert.
- **Private networks:** URLs that resolve to private or link-local addresses are refused, and every redirect is
  re-checked.

**Limits to know.**

- Detection trails the site by up to the monitor's interval, plus the 5-minute engine cadence and push delivery time.
- Content that only appears after JavaScript runs (Apple's per-model delivery estimates, for example) is not read. There
  is no headless browser.
- A site that blocks cloud servers will show as blocked. Netlify runs in AWS us-east-1.
- Apple and Samsung publish no webhooks. Their RSS feeds are the official push-like channel and are used for
  announcements.
- Check each site's terms of use for automated access. The starter sources are read at a few requests an hour each.

## Payments

All payment alerts come from signed provider webhooks, never from a browser redirect. Each provider event alerts once.

- **Stripe** (`stripe-webhook.ts`):
  - payment received; renewal paid;
  - payment failed (skipped if the payment has since succeeded);
  - renewal payment failed; awaiting bank transfer; bank transfer partly received; payment processing (app only);
  - subscription cancelled; subscription past due;
  - refund (full or partial); chargeback opened (**critical**, with the response deadline); dispute closed.

  Add `charge.refunded`, `charge.dispute.created` and `charge.dispute.closed` to the Stripe webhook endpoint (see
  `guides/STRIPE_DASHBOARD_SETUP.md`); Stripe only sends the events an endpoint lists.
- **PayPal** (`lib/paypal-store.ts`, `paypal-webhook.ts`):
  - card payment received; renewal paid;
  - card payment declined, failed or pending;
  - renewal declined; subscription suspended;
  - refund; payment reversed (chargeback, **critical**); dispute opened, updated or resolved.

  `npm run paypal:setup` now also subscribes the webhook to `CUSTOMER.DISPUTE.*`. Run it once to update the registration.

## Calls

- **Reminders:** booked calls get reminders a day, an hour and 15 minutes before by default (Settings → Reminders). They
  are worked out in absolute time, so a daylight-saving change never shifts one. They are shown in your time zone and the
  booking schedule's. A reminder whose time had passed when the call was booked or moved is skipped. One the engine reaches
  far too late is dropped rather than sent stale.
- **Cancel or move:** do this from **Notification center → Upcoming calls**. The call's reminders follow, and a cancelled
  call frees its time on the public calendar. Changes made only in Google Calendar or Make.com are not visible to MatBoss,
  and the attendee is not emailed by MatBoss.
- **Problems flagged:** a slot two visitors wanted at once (logged in the app) and a booking the calendar could not save (a
  high alert, at most one an hour).

## Holidays

- **Calendars:** configured at Settings → Holidays, as country plus optional state or region. Each calendar has its own
  kinds of holiday (statutory, regional, bank, school, observances), days ahead, send time, Sunday rule and end date.
- **Default:** Vienna until New Year's Day 2028: the 13 statutory days plus St. Leopold's Day, a week ahead at 9:00, with
  Sundays skipped.
- **Data:** from the `date-holidays` library (open data, maintained with regular releases). Corrections arrive with a
  dependency update. Reminders are keyed by calendar, date and holiday, so a data update never sends one twice. Austrian
  holidays use the names on wien.gv.at.
- **Limitations:** regional rules can lag a change in law, and one-off holidays may be missing. Check important dates
  against an official source.

## Configuration

| Variable | Purpose |
|---|---|
| `ADMIN_ALERT_EMAIL` | Where email fallback goes. Unset = fallback off. Uses the existing `RESEND_API_KEY` or `SMTP_*` settings. |
| `NOTIFY_ENGINE_IDLE_MINUTES` | 5–60, default 15: how often an idle engine still checks the database. |

Everything else lives in **Admin → Alert settings** (stored in `notification_settings`).

## Phones and browsers

Web Push needs the installed app.

- **Android:** Chrome, installed via *Install* (not *Create shortcut*). This is the existing tested setup.
- **iPhone:** iOS 16.4 or later, from the Home Screen app (Safari → Share → Add to Home Screen). Supported by Apple but
  not tested on a device for this build.
- **Desktop:** Chrome, Edge and Firefox can also subscribe.

Samsung battery optimisation can delay notifications; set the app's battery use to *Unrestricted*.

## Admin pages and endpoints

| Page | Function | What |
|---|---|---|
| `/admin/notifications` | `admin-notifications` | feed, filters, search, inbox actions, metrics, calls, system health, run checks now |
| `/admin/monitors` | `admin-monitors` | monitors (add, edit, test, check now, pause, reset, delete), starter sources, watch windows |
| `/admin/notification-settings` | `admin-notifications` | routing, quiet hours, digest, escalation, limits, reminders, holiday calendars, email, privacy |
| (notification button) | `notification-ack` | acknowledge one alert with its own token |
| (schedule) | `notification-engine` | every 5 minutes |

## Tests

| Command | Tests | What it covers |
|---|---|---|
| `npm run test:alerts` | 25 | Push delivery (VAPID, encryption) and lock-screen privacy; bookings, payments and retries; the Vienna and Bavaria holiday calendars; the scheduled function. |
| `npm run test:engine` | 21 | Quiet hours across midnight and DST, routing, settings validation, held alerts, the digest, threads and cooldowns, escalation and the Acknowledge token, retries and the delivery log, rate limits, urgency, TTL and topics, email fallback. Also call reminders across a clock change, cancelling and moving calls, watch windows and boosts, scheduling back-off, the feed and inbox actions, health, and the database-free idle. |
| `npm run test:monitors` | 16 | robots.txt, private-address blocking, Apple- and Samsung-style extraction, dates, feeds, change classification and noise suppression. The runner end to end (baseline, alerts, 304s, slow-down, robots blocks, back-off and recovery, newsroom posts and suggested windows), plus the admin endpoint. |
| `npm run test:checkout`, `npm run test:paypal` | | Stripe and PayPal payment-problem alerts. |

## Deliberately not built

- **Estimated launch dates.** There is no "watchlist estimate" from historical patterns. Only published or admin-entered
  dates are used.
- **A headless browser.** Neither JavaScript-rendered content nor anything behind a login is read.
- **Calendar syncing.** No two-way sync with Google Calendar or Make.com.
