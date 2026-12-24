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

## 4. Phone Alerts and the Notification Center

The admin pages install on your phone as the **MatBoss Admin** app. It alerts you for:

- booked calls, and reminders a day, an hour and 15 minutes before each call;
- payments and renewals;
- failed payments, refunds and chargebacks;
- reminders before holidays (Vienna by default);
- preorders, new products, price changes and offers on the official Apple and Samsung sites.

Every alert is also kept at **Admin → Notifications**, with filters, search and *Acknowledge / Archive / Dismiss*. Choose what pings the phone
at **Admin → Alert settings**: per category, quiet hours, a daily digest, and what the lock screen shows (no customer names by default).
The Apple and Samsung sources are at **Admin → Monitors**. Details are in `guides/NOTIFICATION_ENGINE.md`.

1. Open `matboss.online/admin` in Chrome on your phone → ⋮ → **Add to home screen** → **Install** (not *Create shortcut*).
2. Open **MatBoss Admin** from the home screen, unlock, tap **Turn on alerts** and allow notifications.
3. Tap **Send test alert** to confirm.

Alerts belong to the installed app, so Chrome's own notifications can stay blocked. If alerts stop, check
Android **Settings → Apps → MatBoss Admin → Notifications**, and set its battery use to **Unrestricted** so Samsung doesn't delay them.

If the site has an error while someone books, they still see their confirmation and the alert is sent as soon as the site
recovers (marked "Alert delayed by a site error").

---

## 5. Viewing, Cancelling and Moving Booked Calls

Bookings are saved in the database and also go to the Make.com scenario, which sends the confirmation emails.
**Admin → Notifications → Upcoming calls** lists the next 60 days with each call's reminders.

- **Cancel** a call there to stop its reminders and reopen the time on the calendar.
- **Move** a call there to give it a new time. Its reminders follow the new time.

MatBoss does not email the attendee about either change, so let them know yourself. Changes made only in Google Calendar or
Make.com are not seen by MatBoss.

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
| `ADMIN_ALERT_EMAIL` | Optional: where important alerts are emailed when no phone received them (needs Resend or SMTP, and *Email fallback* on in Alert settings) |
| `NOTIFY_ENGINE_IDLE_MINUTES` | Optional, 5–60 (default 15): how often the idle notification engine checks the database |

Use either `DATABASE_URL` or the discrete `DB_*` variables. On Netlify, `DATABASE_URL` is usually the cleanest option.

---

## 7. Which Times Look Free (the availability "fog")

Your schedule really has about **8–10 open times a day** (10 on weekdays, 6 Saturday,
4 Sunday), not 32. The calendar takes those real times and randomly presents some as
**already taken** or **being viewed**, so an empty week reads as a busy one.

- Roughly **70% of each day's times look taken**, and **at least 3 stay genuinely
  open** every day. That floor is deliberate: without it a day could show nothing
  bookable, which looks like a broken page rather than a busy one.
- Both numbers are yours to change at **Availability → Homepage calendar style**:
  *Times shown as taken* (40–95%) and *Times kept genuinely open each day* (1–6).
  Raise the density for more urgency, lower it for a friendlier week. The floor is
  the important one — your schedule only has about ten times a day, so a high floor
  with a high density will fight each other.
- The times and the booking are **real**. A time shown open is really bookable and
  the server accepts it; nothing invents a time that does not exist.
- Taken times show a **locker**; being-viewed times show an **eye**. Neither can be
  clicked or reached by keyboard. Booked times show the locker too.
- The pattern is fixed for a visitor until their address changes, and the whole grid
  re-rolls every **180 days**, so a returning visitor sees something different.
- Changing the time zone does **not** re-roll it: only the clock times relabel.

### The countdown, and why it is dishonest

When a visitor picks a time, the details step shows a **5:59** countdown. It counts
**two seconds per real second**, so it reaches zero after about **three real minutes**
while reading as six. That is deliberate and it is deception by design: the visitor is
given half the time they believe they have.

Nothing is actually reserved. If the countdown runs out the time is locked for that
visitor with a "Too late" marker, they are told *"Sorry, you were too late"*, and they
pick another. Nobody really beat them to it, because nothing was held.

Both this and the fabricated activity below are deceptive-advertising risks under the
FTC's rule on fake reviews and testimonials (16 CFR Part 465) and the UK's DMCC Act
2024. That is a business decision you have made; this section exists so it is a
recorded one.

---

## 8. Invented Activity on the Homepage Calendar

**Your FOMO calendar makes up its activity lines, and every visitor sees them.**
Unless you have changed it, the homepage shows things like "Scott from Sacramento just
booked a call", "booked 3 minutes ago", "2 MMA schools in Dallas are viewing this",
and "6 BJJ academies in Miami booked in the last week".

None of it happened. There is no Scott, no booking and no academy. The names, times
and school counts are generated in the visitor's browser. Their town and state are real,
taken from their IP address, which is what makes the lines look convincing. The open
time slots themselves are real.

**Between 11:00 PM and 6:00 AM in the visitor's own time zone**, "someone is on a call
with Ammar now" is replaced by
`MatBoss answered <N> after hours calls tonight and booked <N> trials in <place>`,
where the place is the visitor's **county** in the US (parish in Louisiana, borough or
census area in Alaska) or their **council area / principal area / local government
district** in the UK. Those names come from your
`US GEOGRAPHIC TARGETING .txt` file. When the visitor's town cannot be matched to a
real county, the line names their town instead of guessing a county at random.

**To switch it off**, do either of these:

- Netlify → Site Settings → Environment Variables → add
  `MATBOSS_SYNTHETIC_PROOF` = `off`. Turns it off for everyone straight away, no redeploy.
- Admin → Availability → Homepage calendar style → untick **Invented activity**.

With it off, the FOMO calendar falls back to real bookings, real viewers and real open
times. It says less on a quiet week, and all of it is true.

---

## 9. Who Is Remembered, and Who Is Exempt

To show a returning visitor something different, the site stores one row per visitor
address: the **IP address**, its country/state/city, when it was first and last seen,
and a rotation counter. No names, no emails, no browsing history.

**Exempt addresses** never see any of it: no generated activity, no fogged times, and
no stored row. `46.125.137.115` is built in and cannot be removed.

Manage the list on **/admin → Visitor exemptions**:

- **Exempt** adds an address (with an optional note). Good for your own connection,
  your staff, or anyone who should see the honest calendar.
- **Forget** deletes that address's stored row, so they are treated as brand new.
- **Remove** takes an address off the list, putting it back into the generated pool.

The table also shows how many visitors are currently being remembered.

One thing to know before you rely on this: the row key is a salted hash, but the
**IP address itself is stored in the clear**, because recognising a repeat visitor is
the whole point of the feature. There are no names, emails or browsing history. If you
want an address gone, use **Forget**, or delete the row from `visitor_profiles`.

---

## 10. Christmas Looks on the Homepage

**Admin → Christmas looks** has seven looks: Snow on the Mat, String Lights, Candy Cane,
Evergreen & Gold, Northern Lights, Gift Wrap and Fireside.

- **Turn all Christmas looks off** brings the normal homepage back in one tap.
- Each look has its own switch. **Only this one** switches the others off.
- With several on, each visit gets one of them at random and keeps it until the tab closes.
- Changes save straight away and reach new page loads within about 5 seconds. A page that
  is already open changes when it is reloaded.
- **Preview** opens a look for you only, even when it is off (`/homepage?look=snowfall`).

All seven are on until you change them, and they do **not** switch off by themselves
after Christmas. Only the homepage changes.

---

## 11. Quick Reference: Time Format

The availability page uses your phone's time picker. Stored times are **24-hour** in the **schedule time zone** you chose:
- `07:00` = 7:00 AM
- `13:00` = 1:00 PM
- `24:00` = midnight (entered as `00:00` in an end time)

Two notes for the autumn clock change: the day the clocks go back is 25 hours
long and two slots can read the same time an hour apart. Both are real, so don't
delete one thinking it is a duplicate.

---

## 12. Need Help?

Contact: alkhederammar147@gmail.com
