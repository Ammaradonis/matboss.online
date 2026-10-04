// Captures the after-hours line (23:00-06:00 in the visitor's zone), which replaces
// "someone is on a call with Ammar" with the MatBoss after-hours total for the
// visitor's own county or council area.
//
//   node scripts/screenshot-after-hours.mjs
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
// 02:30 in New York: inside the 23:00-06:00 window, so the after-hours line shows.
const NIGHT = new Date('2026-10-05T06:30:00Z');

const CASES = [
  { label: 'us-county', tz: 'America/New_York', geo: { timezone: 'America/New_York', country: 'US', region: 'NY', city: 'Brooklyn' }, area: { name: 'Kings County', term: 'county', region: 'NY', country: 'US' } },
  { label: 'uk-council-area', tz: 'Europe/London', geo: { timezone: 'Europe/London', country: 'GB', region: 'SCT', city: 'Glasgow' }, area: { name: 'Glasgow City', term: 'council area', region: 'SCT', country: 'GB' } },
  { label: 'no-area', tz: 'America/Chicago', geo: { timezone: 'America/Chicago', country: 'US', region: 'TX', city: 'Midland' }, area: null },
];

const browser = await chromium.launch();
mkdirSync('test-results', { recursive: true });

for (const testCase of CASES) {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 }, timezoneId: testCase.tz, baseURL: BASE });
  await page.clock.setFixedTime(NIGHT);
  await page.route('**/.netlify/functions/visitor-timezone', route => route.fulfill({ json: testCase.geo }));
  await page.route('**/.netlify/functions/booking-activity', route => route.fulfill({ json: { schools_last_week: 0, calls_next_12_hours: 0, latest_booking_at: null, recent: [], upcoming_by_discipline: {}, week_by_discipline: {}, week_by_region: {}, in_progress: null } }));
  await page.route('**/.netlify/functions/calendar-presence', route => route.fulfill({ json: { viewers: 0, same_region: 0, slot_viewers: {}, slot_in_form: [] } }));
  await page.route('**/.netlify/functions/visitor-profile', route => route.fulfill({
    json: { tracked: true, token: 'after-hours', epoch: 0, visits: 1, afterHours: true, area: testCase.area },
  }));
  await page.route('**/.netlify/functions/get-availability?*', route => route.fulfill({
    json: { policy: { booking_window_days: 91, min_notice_hours: 0 }, style: 'fomo', synthetic_proof: true,
      slots: [{ id: 202610251500, slot_date: '2026-10-25', start_time: '15:00', end_time: '15:30', is_booked: false }] },
  }));

  await page.goto('/homepage', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  const banner = page.getByRole('complementary', { name: 'Booking activity', exact: true });
  await banner.screenshot({ path: `test-results/after-hours-${testCase.label}.png` });
  const text = (await banner.textContent()).replace(/\s+/g, ' ').trim();
  console.log(`after-hours-${testCase.label}.png -> ${text.slice(0, 160)}`);
  await page.close();
}

await browser.close();
