# MatBoss Admin Guide — Managing Your Booking Calendar

This guide is written for non-technical users. Follow each step exactly.

---

## 1. How Your Calendar Works

The booking calendar on the homepage shows open Leakage Diagnosis call slots.
You set them at **matboss.online/admin/availability-config** (unlock with the Netlify `PASSWORD`).

- You pick the **schedule time zone** and enter your hours in it. Daylight saving in that zone is handled for you.
- Every visitor sees the open slots **converted to their own time zone** (detected from their location; they can change it).
- Changes reach the homepage within about **10 seconds** of pressing **Save**.
- `availability-config.json` is only the factory default. It applies until the first save, or if the database is unavailable for saving.

---

## 2. Changing Your Weekly Schedule

1. Open **Admin → Availability**.
2. Under **Weekly hours**, tick the days you take calls and set one or more time blocks per day.
   An end time of `00:00` means midnight. **Copy Monday to Tue–Fri** fills the weekdays in one tap.
3. Under **Booking rules** set the call length, the minimum notice (hours), and how many days ahead people can book.
4. Check **What visitors see**: pick any visitor time zone to preview the next 7 or 14 days exactly as the homepage will show them.
5. Press **Save**.

**Changing the schedule time zone** (for example, you moved or travel): pick the new zone. Your hours are converted so the real open
times stay the same. If you would rather keep the same clock times in the new zone (9–5 London instead of 9–5 Los Angeles), tap
**Keep the original clock times instead**. Nothing changes on the homepage until you save.

---

## 3. Adding Blackout Dates (Holidays, Vacations)

Under **Blackout dates**, pick a date and tap **Add date**. No calls are offered on that whole day (in the schedule time zone).
Tap ✕ on a date to reopen it, and **Remove past dates** to tidy up. Press **Save**.

**Calendar style.** On the same page, choose how the homepage calendar sells the call, then **Save**:

- **FOMO** (default): a live activity banner (recent bookings by style and city, calls in the next 12 hours,
  bookings this week in the visitor's state, people viewing right now, next open time), "Last" badges on days,
  labels on times ("1 other viewing", "Someone is booking this now", "Last open time this day"), and who booked
  each taken slot ("by a karate school · Austin, TX").
- **Standard**: open times plus a short summary of confirmed bookings.

Both are built only from real bookings and visits. Names, schools and contact details are never shown, and a
quiet week simply shows fewer lines. To compare without saving, open `/homepage?calendar=fomo` or `?calendar=standard`.

---

## 4. Phone Alerts for Bookings and Payments

The admin pages install on your phone as the **MatBoss Admin** app, which alerts you for every booked call, every successful
Stripe or PayPal checkout, and every monthly renewal charge.

1. Open `matboss.online/admin` in Chrome on your phone → ⋮ → **Add to home screen** → **Install** (not *Create shortcut*).
2. Open **MatBoss Admin** from the home screen, unlock, tap **Turn on alerts** and allow notifications.
3. Tap **Send test alert** to confirm.

Alerts belong to the installed app, so Chrome's own notifications can stay blocked. If alerts stop, check
Android **Settings → Apps → MatBoss Admin → Notifications**, and set its battery use to **Unrestricted** so Samsung doesn't delay them.

If the site has an error while someone books, they still see their confirmation and the alert is sent as soon as the site
recovers (marked "Alert delayed by a site error").

---

## 5. Viewing Bookings

Bookings are not stored in the database. Each booking goes to the Make.com scenario (which sends the confirmation emails) and to
your phone alert. **Admin → Reports & alerts → Recent alerts** lists the latest bookings and payments.

---

## 6. Environment Variables (Netlify)

Set these in **Netlify > Site Settings > Environment Variables**:

| Variable      | Value                        |
|---------------|------------------------------|
| `DATABASE_URL` | Preferred for hosted Postgres providers |
| `DB_HOST`     | `localhost` for local setup or your DB host |
| `DB_PORT`     | `4040` locally or your provider's port |
| `DB_NAME`     | `matboss_online` or your hosted database name |
| `DB_USER`     | `postgres` or your hosted database user |
| `DB_PASSWORD` | Your database password       |
| `DB_SSL`      | `true` for most remote DBs   |
| `MATBOSS_SYNTHETIC_PROOF` | `off` to stop showing invented activity to visitors |
| `PASSWORD`    | Your admin password (locks `/admin`) |

Use either `DATABASE_URL` or the discrete `DB_*` variables. On Netlify, `DATABASE_URL` is usually the cleanest option.

---

## 7. Invented Activity on the Homepage Calendar (read this)

**Your FOMO calendar currently makes up its activity lines, and every visitor
sees them.** Unless you have changed it, the homepage shows things like "Scott
from Sacramento just booked a call", "booked 3 minutes ago", "2 MMA schools in
Dallas are viewing this", and "6 BJJ academies in Miami booked in the last week".

None of it happened. There is no Scott, no booking and no academy. The names,
times and school counts are generated in the visitor's browser. Their town and
state are real, taken from their IP address, which is what makes the lines look
convincing. The open time slots themselves are real.

**This is illegal in most of your markets.** Made-up demand is a deceptive
practice under the FTC's rule on fake reviews and testimonials (16 CFR Part 465),
and the UK's DMCC Act 2024 made fake reviews specifically unlawful. It only takes
one competitor or one customer to screenshot it.

**To switch it off**, do either of these:

- Netlify → Site Settings → Environment Variables → add
  `MATBOSS_SYNTHETIC_PROOF` = `off`. This turns it off for everyone straight away
  and needs no redeploy.
- Admin → Availability → Homepage calendar style → untick **Invented activity**.

With it off, the FOMO calendar falls back to real bookings, real viewers and real
open times. It says less on a quiet week, and all of it is true.

---

## 8. Quick Reference: Time Format

The availability page uses your phone's time picker. Stored times are **24-hour** in the **schedule time zone** you chose:
- `07:00` = 7:00 AM
- `13:00` = 1:00 PM
- `24:00` = midnight (entered as `00:00` in an end time)

Two notes for the autumn clock change: the day the clocks go back is 25 hours
long and two slots can read the same time an hour apart. Both are real, so don't
delete one thinking it is a duplicate.

---

## 9. Need Help?

Contact: alkhederammar147@gmail.com
