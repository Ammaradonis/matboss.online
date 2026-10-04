// Captures the homepage calendar in FOMO style for visual review.
//   node scripts/screenshot-fomo.mjs
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const FEED = {
  schools_last_week: 6, calls_next_12_hours: 2, latest_booking_at: '2026-10-04T11:57:00Z',
  recent: [{ discipline: 'karate', city: 'Austin', region: 'TX', country: 'US', students: 120, booked_at: '2026-10-04T11:57:00Z' }],
  upcoming_by_discipline: { karate: 2 }, week_by_discipline: { bjj: 4 }, week_by_region: { 'US-TX': 2 }, in_progress: null,
};

const details = [
  { id: 202610251500, slot_date: '2026-10-25', start_time: '15:00', end_time: '15:30', is_booked: false },
  { id: 202610251530, slot_date: '2026-10-25', start_time: '15:30', end_time: '16:00', is_booked: false },
  { id: 202610251600, slot_date: '2026-10-25', start_time: '16:00', end_time: '16:30', is_booked: false },
  { id: 202610251630, slot_date: '2026-10-25', start_time: '16:30', end_time: '17:00', is_booked: false },
  { id: 202610251700, slot_date: '2026-10-25', start_time: '17:00', end_time: '17:30', is_booked: false },
  { id: 202610251730, slot_date: '2026-10-25', start_time: '17:30', end_time: '18:00', is_booked: false },
  { id: 202610251800, slot_date: '2026-10-25', start_time: '18:00', end_time: '18:30', is_booked: false },
  { id: 202610251830, slot_date: '2026-10-25', start_time: '18:30', end_time: '19:00', is_booked: true, booked_at: '2026-10-04T11:57:00Z',
    booked_by: { discipline: 'karate', city: 'Austin', region: 'TX', country: 'US' } },
  { id: 202610251900, slot_date: '2026-10-25', start_time: '19:00', end_time: '19:30', is_booked: false },
  { id: 202610251930, slot_date: '2026-10-25', start_time: '19:30', end_time: '20:00', is_booked: false },
];

const browser = await chromium.launch();
mkdirSync('test-results', { recursive: true });
const BASE = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';

for (const [label, width] of [['mobile', 390], ['desktop', 1280]]) {  const page = await browser.newPage({ viewport: { width, height: 1000 }, timezoneId: 'America/Chicago', baseURL: BASE });
  await page.clock.setFixedTime(new Date('2026-10-04T12:00:00Z'));
  await page.route('**/.netlify/functions/visitor-timezone', route => route.fulfill({
    json: { timezone: 'America/Chicago', country: 'US', region: 'TX', city: 'Midland', latitude: 31.9973, longitude: -102.0779 },
  }));
  await page.route('**/.netlify/functions/booking-activity', route => route.fulfill({ json: FEED }));
  await page.route('**/.netlify/functions/calendar-presence', route => route.fulfill({ json: { viewers: 3, same_region: 2, slot_viewers: { 202610251500: 2 }, slot_in_form: [] } }));
  // A tracked visitor, so the fog applies.
  await page.route('**/.netlify/functions/visitor-profile', route => route.fulfill({
    json: { tracked: true, token: 'screenshot-visitor', epoch: 0, visits: 1, afterHours: false, area: { name: 'Travis County', term: 'county', region: 'TX', country: 'US' } },
  }));
  await page.route('**/.netlify/functions/get-availability?*', route => route.fulfill({
    json: { policy: { booking_window_days: 91, min_notice_hours: 0 }, style: 'fomo', synthetic_proof: true, slots: details },
  }));

  await page.goto('/homepage', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Sunday, October 25/ }).click();
  await page.waitForTimeout(2500);
  await page.locator('#booking').screenshot({ path: `test-results/fomo-${label}.png` });
  console.log(`test-results/fomo-${label}.png`);

  // The details step, with the running countdown.
  const open = page.locator('.time-slot:not([aria-disabled])').first();
  if (await open.count()) {
    await open.click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `test-results/fomo-${label}-countdown.png`, fullPage: false });
    console.log(`test-results/fomo-${label}-countdown.png`);
  }
  await page.close();
}

await browser.close();
