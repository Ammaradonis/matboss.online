# Booking location, phone sign-in, and activity

The homepage uses Netlify's request-specific IANA timezone. If that is missing,
it resolves Netlify's coordinates against `geo-tz` boundaries. It never assigns
one timezone to an entire US state. Missing or ambiguous location data falls
back to the device timezone, and the visitor can override the selection.
IP location remains approximate, especially for mobile networks and VPNs.

UTC slot instants are rendered using the offset on the appointment date.
Spring-forward times that do not exist are skipped. Repeated fall-back times are
both generated: a 25-hour day has 25 hours of slots, two of them an hour apart
with the same wall clock reading, and either can be booked. The calendar displays
the appointment's zone and UTC offset. Runtime IANA timezone data and `geo-tz`
should stay current.

The installed Admin app remembers a device for 90 days of inactivity. A Secure,
HttpOnly, SameSite=Strict cookie and a separate device key are both needed to
restore its 12-hour session. Browser tabs do not automatically restore the app's
device. All admin APIs continue to validate authentication. Lock removes this
device's remembered access; changing the admin password invalidates all signed
sessions. HTTPS is required for the remembered-device cookie.

`/admin` and `/admin/availability-config` sit behind `RequireAdmin`, which holds
the page until the remembered session has been checked and redirects a locked
visitor to `/admin`. That stops admin UI being shown, but it is not what enforces
access: every admin API authenticates each request server-side. The
remembered-device cookie is scoped to `Path=/.netlify/functions/admin-session`,
so it is not sent with a plain `GET /admin` document request, and a host-level
rule on `/admin` could not tell an unlocked phone from a stranger.

New confirmed calls are saved in `call_reservations` and occupy unique minute
rows in `call_reserved_minutes`. Conflicting bookings are rejected atomically,
including overlaps after schedule changes. Retry IDs return the original
confirmation. Database outages fail closed: visitors are never told that an
unconfirmed request is booked. Existing legacy alert recovery remains available
for old clients, but those alerts never count as public booking activity.

The calendar refreshes availability every minute and on focus. Disabled booked
slots show their real booking age. Past bookings managed outside this store are
not automatically imported and must be reconciled before relying on it as the
full schedule.

## Calendar styles (standard and FOMO)

`calendar_style` in the saved schedule picks the homepage style (admin page:
Availability → Homepage calendar style; preview with `?calendar=fomo|standard`).
Standard shows anonymous counts. FOMO adds urgency, built only from:

- **Reservations.** Each new booking stores an anonymous profile next to it:
  the style the owner picked (optional form field) or the one their school name
  states (`inferDiscipline`), Netlify's IP city/state/country for the booking
  request, and the self-reported student count (shown banded: 50+, 100+, ...).
  `booking-activity` returns recent bookings, next-12-hour and 7-day counts per
  style and per state, and a scheduled call running now. Booked slots carry
  `booked_by`. School, owner, email and phone never leave the store (tested).
- **Presence.** `calendar-presence` receives a heartbeat every 20 s from FOMO
  calendars: the slot ids on screen and the one open in the booking form. One row
  per network (HMAC of IP + day, keyed by `PASSWORD`), state/nation only, active
  for 70 s, deleted after 10 min or on page hide. It powers "N others viewing",
  "N in Texas" and "Someone is booking this now".
- **The schedule.** Next open time (countdown within 48 h), open times in the
  next 7 days, "Last"/"N left" on days, "Last open time this day", "Soonest
  available", "Often-booked hour" (needs two real bookings at that hour). The
  words "left" and "last" are used only when something nearby is really booked.

Wording lives in `src/lib/bookingProof.ts` (`tests/booking-proof.test.mjs`).
No data means no line; nothing is padded.

## Invented proof (the FOMO layer)

**This is currently ON by default.** On top of the honest layer above, the FOMO
style also shows fabricated activity from `src/lib/syntheticProof.ts`: named
people ("Scott from Sacramento just booked a call"), "booked 3 minutes ago",
school counts per style, viewing schools, a persona on a call with Ammar now, a
persona on their way to a result, and per-slot labels on open times. The persona's
name changes every 1.5 s (`SYNTHETIC_ROTATE_MS`) and its gender alternates on each
tick; the town and state come from the visitor's own IP lookup, so the lines look
local. Slot ids, times and the visitor's area are real. Everything else is
invented in the visitor's browser from a per-session seed: no such visitor,
booking, school or call exists.

This reverses the earlier decision recorded here. That decision was right on the
law and this section says so plainly rather than quietly dropping it: invented
demand is a deceptive practice under the FTC's 2024 rule on fake reviews and
testimonials (16 CFR Part 465, alongside the endorsement guides at Part 255), and
under the UK DMCC Act 2024 which made fake reviews specifically unlawful. It is
also the kind of thing a competitor or a customer can screenshot. The exposure is
the owner's to accept; what this codebase must not do is pretend the lines are
real.

Switching it off, strongest first:

- `MATBOSS_SYNTHETIC_PROOF=off` in the site environment turns it off for every
  visitor without a redeploy. Anything other than `off`/`0`/`false`/`no` leaves
  the saved setting alone. `netlify/functions/get-availability.ts` applies this.
- Availability → Homepage calendar style → **Invented activity** unticks it in the
  saved schedule (`synthetic_proof`).
- `/homepage?calendar=standard` previews the honest calendar without saving.

When it is off, the FOMO style falls back to the honest `bookingProof.ts` layer,
and the Standard style never shows invented lines either way. Under
`prefers-reduced-motion` the ticker stops rotating and lists a few lines instead.

Choosing a time slides the calendar out to the left and the details step in
from the right, scrolled into view. Back (top and bottom of the details step)
reverses it; the calendar keeps its own Back button at its foot.

## Spreadsheet research

The time-zone index (`netlify/functions/lib/us-locality-zones.json`) is learned
by `scripts/learn-locality-zones.mjs`: every tab and every address column of
'U.S. Conquest', labelled by each school's map coordinates, plus a check that
every 'The Official UK' school is on the London clock. It needs a Drive-scoped
Google login; `env.txt` holds only an OAuth client and API key, which cannot
open private sheets by themselves.

The working credential path is gcloud, not `env.txt`:

```
gcloud auth login --enable-gdrive-access      # once; the Drive scope is required
GOOGLE_BEARER="$(gcloud auth print-access-token)" node scripts/export-school-sheets.mjs
node scripts/learn-locality-zones.mjs \
  spreadsheet-research.local/locality/us-conquest.json \
  spreadsheet-research.local/locality/official-uk.json
```

Without `--enable-gdrive-access` every Drive call returns `403 PERMISSION_DENIED`
even though the account can open the sheets in a browser: the plain
`gcloud auth login` token carries no Drive scope.

`node scripts/google-drive-check.mjs` reports reachability by HTTP status only,
and accepts the same `GOOGLE_BEARER`. It exists so a credential problem can be
diagnosed without ever printing a token or a response body.

`scripts/import-school-addresses.mjs` (`npm run schools:import`) is the older,
narrower path: it reads only rows that have an `address` column and writes
`spreadsheet-research.local/{us-conquest,official-uk}.json` with per-tab coverage.
It also accepts `GOOGLE_BEARER` now. It reports `withCoordinates: 0` because the
coordinates are not columns — they live inside the `placeUrl` Google Maps link
(`...!3d33.7624683!4d-96.6558363`), which `learn-locality-zones.mjs` reads from
any cell. Use the exporter above for training; use the importer for coverage.

Confirmed workbook shapes (2026-10-04):

| Workbook | Tabs | Address rows | Coordinates |
|---|---|---|---|
| U.S. Conquest | 50, one per state, none hidden | 24,139 | 24,139 |
| The Official UK | **1** tab, `Sheet1` | 3,826 | 3,826 |

The Official UK is a single tab, not one per nation, and it has no `England`
tab. The Texas rows 12–199 / England rows 19–247 photo scope recorded below
therefore half-matches nothing: re-derive the UK range against `Sheet1`.

Measured accuracy after the retrain, on held-out schools (5-fold): 99.88%
overall, 99.62% inside multi-zone states, where a state-only guess manages
90.82%. The regenerated index was byte-identical to the previous one, so the
address data is stable between runs.

The importer reads every grid tab and every nonempty address column, writes
coverage counts, and retains source tab/row numbers and school websites in
`spreadsheet-research.local/`. Those files are ignored and never shipped to the
browser. Rows with coordinates receive boundary-based timezone candidates;
addresses without coordinates remain unresolved instead of being guessed.
This creates a reference corpus, not a trained IP-geolocation model.

The approved photo research scope supplied by the owner is Texas rows 12–199
of U.S. Conquest and England rows 19–247 of The Official UK. Instructor names
and photo attribution must be verified on the schools' own pages. Permission to
use a photo does not establish a booking, a live call, a business result, or the
visitor's proximity to that person. Preserve the real name/photo pairing.

Validation: `npm run build`, `npm run test:timezone`, `npm run test:availability`,
`npm run test:alerts`, `npm run test:proof`, and `npm run test:booking-ui`. Browser tests mock service
responses and never send bookings or messages to real users.
