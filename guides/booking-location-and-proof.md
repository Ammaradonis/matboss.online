# Booking location, phone sign-in, and activity

The homepage uses Netlify's request-specific IANA timezone. If that is missing,
it resolves Netlify's coordinates against `geo-tz` boundaries. It never assigns
one timezone to an entire US state. Missing or ambiguous location data falls
back to the device timezone, and the visitor can override the selection.
IP location remains approximate, especially for mobile networks and VPNs.

UTC slot instants are rendered using the offset on the appointment date.
Spring-forward times that do not exist are skipped; repeated fall-back times
use the earlier occurrence. The calendar displays the appointment's zone and
UTC offset. Runtime IANA timezone data and `geo-tz` should stay current.

The installed Admin app remembers a device for 90 days of inactivity. A Secure,
HttpOnly, SameSite=Strict cookie and a separate device key are both needed to
restore its 12-hour session. Browser tabs do not automatically restore the app's
device. All admin APIs continue to validate authentication. Lock removes this
device's remembered access; changing the admin password invalidates all signed
sessions. HTTPS is required for the remembered-device cookie.

New confirmed calls are saved in `call_reservations` and occupy unique minute
rows in `call_reserved_minutes`. Conflicting bookings are rejected atomically,
including overlaps after schedule changes. Retry IDs return the original
confirmation. Database outages fail closed: visitors are never told that an
unconfirmed request is booked. Existing legacy alert recovery remains available
for old clients, but those alerts never count as public booking activity.

The calendar refreshes availability every minute and on focus. Disabled booked
slots show their real booking age. The activity feed only exposes anonymous
counts and timestamps from new confirmed reservations. Empty or unavailable
activity produces no banner. Past bookings managed outside this store are not
automatically imported and must be reconciled before relying on it as the full
schedule. No viewer counts, martial-arts disciplines, cities, faces, names, live
attendance, or achieved business outcomes are invented.

## Spreadsheet research

Run `npm run schools:import` after authorized Google credentials are supplied
in the ignored `env.txt`. Supported credentials are a Google OAuth access or
refresh token, or a service-account JSON path. The account needs read access to
both workbooks; an API key or OAuth client secret alone is insufficient.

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
`npm run test:alerts`, and `npm run test:booking-ui`. Browser tests mock service
responses and never send bookings or messages to real users.
