# ULTIMATE Booking System Demo Plan

## Goal

Build the ULTIMATE booking-system demo for U.S. martial arts school owners and ship it as the **second section of `/demo`** — directly under the existing `TRY MATBOSS FREE` form (`src/pages/DemoPage.tsx`) and **above** the existing live-demo showcase (`NoShowRecoveryEngine`, `EnrollmentLeakCalculator`, `TrialConversionSequence`, `LiveBookingBot`, `AdminHoursSavedDashboard`, `CompetitiveGapAudit`).

The new section is split into two synchronized halves:

- An `Admin` panel where the school owner **configures details**.
- A `Schedule` panel that shows the booking calendar and time slots, **filtered in real time** by those details.

`details` means: day availability, time slots for classes, types of classes (BJJ, Muay Thai, MMA, wrestling, karate, judo, kids martial arts), instructor name, age group (kids, teens, adults, family, all ages), and custom class type or audience (law enforcement, women, firefighters, first responders, competitors, beginners).

The demo borrows the scheduling model from `booking-backend.txt` (recurring weekly rules → projected time slots → filterable calendar → conflict-aware booking) but runs **entirely in the browser**. No Netlify function, no webhook, no real database — `localStorage` is the only persistence layer. The visual direction for the `Schedule` half follows the reference image: a clean, light calendar surface, the month name centered between chevrons, Monday-first day headers, circular date buttons, highlighted available days, and a time-zone line beneath the grid.

---

## Step 1: Build The Local Demo Engine, Types, And Default Seed

Create a headless, framework-agnostic booking engine that mirrors the backend model at demo scale.

**New files**

- `src/types/demoBooking.ts` — type contracts.
- `src/lib/demoBookingEngine.ts` — pure functions: slot generation, filter application, conflict checks, `localStorage` read/write.
- `src/components/demos/UltimateBookingSystemDemo.tsx` — the React section (built in Step 2).

**Type contracts (`src/types/demoBooking.ts`)**

```ts
export type DemoWeekday =
  | 'monday' | 'tuesday' | 'wednesday'
  | 'thursday' | 'friday' | 'saturday' | 'sunday';

export type DemoClassSlotRule = {
  id: string;
  startTime: string;   // "HH:mm" in school-local time
  endTime: string;     // "HH:mm"
  classType: string;   // BJJ, Muay Thai, MMA, Wrestling, Karate, Judo, Kids Martial Arts...
  instructor: string;  // free-text
  ageGroup: string;    // Kids, Teens, Adults, Family, All Ages
  customAudience: string; // Law Enforcement, Women, Firefighters, First Responders, Competitors, Beginners, ""
};

export type DemoDayRule = {
  enabled: boolean;
  slots: DemoClassSlotRule[];
};

export type DemoBookingConfig = {
  schoolName: string;
  timeZone: string;        // IANA, e.g. "America/Los_Angeles"
  weeklyRules: Record<DemoWeekday, DemoDayRule>;
};

export type DemoActiveFilters = {
  classType: string;       // "" = all
  instructor: string;
  ageGroup: string;
  customAudience: string;
};

export type DemoTimeSlot = {
  id: string;              // `${date}_${ruleId}`
  date: string;            // "YYYY-MM-DD"
  startTime: string;
  endTime: string;
  classType: string;
  instructor: string;
  ageGroup: string;
  customAudience: string;
};

export type DemoBookingRecord = {
  id: string;
  slotId: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  classType: string;
  instructor: string;
  ageGroup: string;
  customAudience: string;
  form: DemoBookingForm;
  createdAt: string;
};

export type DemoBookingForm = {
  studentName: string;
  parentOrAdultName: string;
  email: string;
  phone: string;
  age: string;
  experienceLevel: string;        // "Brand new" | "Some experience" | "Competitor"
  goal: string;
  preferredContactMethod: 'Email' | 'Phone' | 'Text';
};
```

**Default seed**

On first load, seed a useful U.S. martial-arts schedule, then write it to `localStorage` under a single key (e.g. `matboss:ultimate-demo:v1`). Suggested seed:

- Monday — enabled. 6:00 PM BJJ Fundamentals (Adults, Coach Rivera), 7:00 PM MMA (Adults).
- Tuesday — enabled. 4:30 PM Kids Martial Arts (Kids, Coach Tran), 6:30 PM Muay Thai (Adults).
- Wednesday — enabled. 6:00 PM BJJ Advanced (Adults, Competitors).
- Thursday — enabled. 5:00 PM Women's Self-Defense (Adults, Women).
- Friday — enabled. 6:00 PM Law Enforcement Defensive Tactics (Adults, Law Enforcement).
- Saturday — enabled. 10:00 AM Family Class (Family, All Ages), 11:30 AM Firefighter Conditioning (Adults, Firefighters).
- Sunday — disabled.

Default `timeZone` is `America/Los_Angeles`; the owner can change it.

**Engine functions (`src/lib/demoBookingEngine.ts`)**

- `loadConfig(): DemoBookingConfig` — returns saved config or the default seed.
- `saveConfig(config)` — writes to `localStorage`.
- `loadBookings(): DemoBookingRecord[]` / `saveBooking(record)`.
- `getDerivedFilterOptions(config)` — returns `{ classTypes, instructors, ageGroups, customAudiences }` derived from currently configured slots so the filter dropdowns can never offer a value the Admin no longer has.
- `generateMonthSlots({ year, month, config, filters, bookings })`:
  1. For each date in the visible month, get the day of week.
  2. If that weekday's `enabled` is false, skip.
  3. Otherwise expand every `DemoClassSlotRule` into a concrete `DemoTimeSlot` for that date.
  4. Drop any slot whose `id` is already in `bookings`.
  5. Apply `filters` (empty string = match all). Match must be case-insensitive and exact-on-token.
  6. Return `{ slotsByDate: Record<string, DemoTimeSlot[]>, availableDates: Set<string> }`.

**Behavioral rules**

- Availability days and times repeat **automatically every month** off the same weekly rules — never copy static dates forward.
- Navigating months regenerates from the rules; the calendar never shows stale dates.
- A local booking blocks **only** that exact slot occurrence — future weeks of the same `ruleId` remain bookable.
- Engine functions are pure; they never touch the DOM or React state.

---

## Step 2: Mount The New Section On `/demo` With `Admin` And `Schedule` Headlines

**Patch `src/pages/DemoPage.tsx`** so the page order becomes:

1. The existing `TRY MATBOSS FREE` request form (unchanged).
2. **NEW**: `<UltimateBookingSystemDemo />` — full-width, dark page background, wrapped in `max-w-6xl mx-auto px-4`, with top/bottom padding that separates it visually from the form above and the showcase below.
3. The existing `<DemoShowcaseIntro />` and the six demo components (unchanged).

The new section renders two clearly-labeled subsections inside one component, in this order:

### `Admin` headline

A compact configuration panel. Not a marketing hero — it must look like an actual admin form so the owner sees they are operating the product.

Controls:

- `School name` text input.
- `Time zone` select (common U.S. IANA zones: `America/Los_Angeles`, `America/Denver`, `America/Chicago`, `America/New_York`).
- **Day-of-week dropdown**: a single `<select>` listing Monday → Sunday. The chosen weekday becomes the active editing context — only its slot rows render below. There is **no** Monday-through-Sunday inline strip; the Admin operates one day at a time via this dropdown.
- **Enabled toggle** for the currently selected weekday: flips `weeklyRules[day].enabled`. When off, that weekday is removed from every month in the calendar — including future months — even if slot rules exist on it.
- For the currently selected weekday, a list of editable slot rows. Each row has:
  - `Start time` — `<select>` dropdown of half-hour increments (e.g., `6:00 AM`, `6:30 AM`, …, `10:00 PM`). **No** raw `<input type="time">` is used.
  - `End time` — `<select>` dropdown of the same half-hour grid; options at or before the chosen start time are disabled so end > start is enforced at the UI level.
  - `Class type` (select with built-in options + free-text "Custom…").
  - `Instructor` (free text).
  - `Age group` (select: Kids, Teens, Adults, Family, All Ages).
  - `Custom audience` (select with examples: Law Enforcement, Women, Firefighters, First Responders, Competitors, Beginners, or blank).
  - `Remove` button.
- `+ Add slot` button rendered beneath the slot list for the selected weekday.
- **Real-time propagation requirement**: every change to any of the controls above — switching weekday, toggling enabled, picking a new start/end hour, editing class type / instructor / age group / custom audience, adding or removing a slot — must (a) persist to `localStorage` immediately (debounced ~150 ms is fine) **and** (b) recompute the `Schedule` half in the same React render pass. The filter dropdown options, the highlighted dates on the calendar, and the visible time slots beneath the calendar must all reflect the new configuration before the next paint. No reload, no manual refresh, no save button.

### `Schedule` headline

A filterable booking calendar that follows the reference UI.

Layout (top → bottom on mobile, side-by-side on `md:` and up):

1. **Filter bar** above the calendar:
   - Four selects: `Class type`, `Instructor`, `Age group`, `Custom audience`.
   - Options come from `getDerivedFilterOptions(config)` — never hardcoded. Each select also has an "All …" option (empty string).
   - Changing any filter updates highlighted dates and visible time slots immediately.
2. **Calendar card** matching the reference image:
   - Clean light surface (e.g., `bg-white/95 text-slate-900` inside a rounded card) so it visually contrasts the dark page and matches the provided UI direction.
   - Month name centered between previous/next chevron buttons.
   - Day headers in Monday-first order: `M T W T F S S`.
   - 6-row grid of circular date buttons.
   - Dates with at least one slot after filters are highlighted (filled circle); other current-month dates are dimmed; out-of-month dates are nearly hidden.
   - The selected date gets the accent fill; today gets a subtle ring.
   - A time-zone line directly beneath the grid: `Time zone — {config.timeZone}` plus the current local time.
3. **Slot list** beneath the calendar (or to the right on desktop):
   - Shown only when a date is selected.
   - Header: `Available times for {Weekday, Month D, YYYY}`.
   - Each slot button shows `start–end`, class type, instructor, age group, and audience badge.
   - Clicking a slot opens the popup from Step 3.

**Implementation notes**

- The existing `src/components/BookingCalendar.tsx` is a useful reference for the grid math, but the new demo must **not** import `fetchAvailability` or `bookSlot` — those go to the real backend. Build the grid locally on top of `generateMonthSlots`.
- All filter options and slot metadata must reactively follow Admin edits. Deriving them through `useMemo(() => generateMonthSlots(...), [config, filters, bookings, year, month])` is the cleanest path.
- Month navigation is bounded to a reasonable demo range (e.g., current month through current month + 11) so the demo feels real without being infinite.
- `src/App.tsx` currently has no `/homepage` route — only `/`. **Add an alias** `<Route path="/homepage" element={<HomePage />} />` so the redirect in Step 3 lands on the real homepage.

---

## Step 3: Scrollable Popup Form, Always-Success Submit, And Redirect To `/homepage`

When a visitor clicks a generated time slot, open a **modal popup** rendered via a portal.

**Popup requirements**

- The modal is **scrollable on mobile and desktop**: backdrop is fixed; the modal panel uses `max-h-[90vh] overflow-y-auto` with a sticky header.
- The sticky header summarizes the selected slot: class type, instructor, date in long format, start–end time, age group, custom audience badge.
- Closable via backdrop click, `Esc`, and an explicit `×` button.
- Trap focus inside the modal while open.

**Form fields (all required unless noted)**

- `Student name`
- `Parent or adult name` (optional if the visitor self-identifies as an adult)
- `Email`
- `Phone`
- `Age`
- `Experience level` — select: `Brand new`, `Some experience`, `Competitor`
- `Goal or notes` — textarea
- `Preferred contact method` — radio: `Email`, `Phone`, `Text`

**Submit flow (always succeeds, no network)**

```ts
function submitDemoBooking(slot: DemoTimeSlot, form: DemoBookingForm) {
  const booking: DemoBookingRecord = {
    id: crypto.randomUUID(),
    slotId: slot.id,
    slotDate: slot.date,
    startTime: slot.startTime,
    endTime: slot.endTime,
    classType: slot.classType,
    instructor: slot.instructor,
    ageGroup: slot.ageGroup,
    customAudience: slot.customAudience,
    form,
    createdAt: new Date().toISOString(),
  };

  saveBooking(booking);        // writes to localStorage only
  showSuccessOverlay(booking); // green check, "Booking confirmed", slot summary
  setTimeout(() => navigate('/homepage'), 1400);
}
```

- The success overlay replaces the form body inside the same modal — no flash to a blank screen.
- The redirect uses `react-router-dom`'s `useNavigate('/homepage')` so the SPA stays warm.
- Because this is a demo, **the submit handler never fails**. No `try/catch`, no error states, no real fetch. The form is intentionally a closed loop.

**Verification checklist**

- The new section renders **between** the existing form and `<DemoShowcaseIntro />`.
- The `Admin` headline is visible above the controls; the `Schedule` headline is visible above the calendar.
- Availability is configured entirely through dropdown menus — a weekday dropdown selects which day is being edited, and start/end times are chosen from half-hour dropdowns (no raw `<input type="time">` anywhere).
- Switching the weekday dropdown swaps the visible slot rows to that day's slots without touching any other day's state.
- End-time dropdown options at or before the selected start time are disabled.
- Toggling the enabled switch for Sunday off removes every Sunday in every month from the calendar.
- Selecting Wednesday from the dropdown and adding a slot makes every future Wednesday show as available within the visible months — within the same React render pass, no reload needed.
- Editing a slot's class type, instructor, age group, or custom audience updates the corresponding filter dropdown options in real time.
- Picking a filter value reduces the highlighted dates and the slot list at the same time.
- Selecting a date shows only that date's matching slots.
- Clicking a slot opens a scrollable popup whose header summarizes the slot.
- Submitting the form always shows a success state and then navigates to `/homepage`.
- `/homepage` resolves to `HomePage` (route alias added in `src/App.tsx`).
- Reloading the page preserves Admin config and any local bookings via `localStorage`.
- The calendar visually follows the reference image: light surface card, centered month between chevrons, Monday-first headers, circular date buttons, highlighted available days, and a time-zone line beneath the grid.
- Zero network calls fire from this section (verified in DevTools → Network).
