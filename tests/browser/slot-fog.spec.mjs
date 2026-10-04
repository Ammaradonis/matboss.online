import { test, expect } from '@playwright/test';

// The slot fog, in a real browser: real slots get fabricated states, but a day must
// never be left with nothing clickable, and a blocked slot must be genuinely
// unopenable rather than merely styled as such.

const FEED = { schools_last_week: 0, calls_next_12_hours: 0, latest_booking_at: null, recent: [], upcoming_by_discipline: {}, week_by_discipline: {}, week_by_region: {}, in_progress: null };

/** Ten 30-minute slots from 3:00 PM, all on Sunday 25 October 2026. */
const SLOTS = Array.from({ length: 10 }, (_, i) => {
  const hour = 15 + Math.floor(i / 2);
  const minute = i % 2 === 0 ? '00' : '30';
  const hh = String(hour).padStart(2, '0');
  return {
    id: Number(`20261025${hh}${minute}`), slot_date: '2026-10-25', start_time: `${hh}:${minute}`,
    end_time: i % 2 === 0 ? `${hh}:30` : `${String(hour + 1).padStart(2, '0')}:00`, is_booked: false,
  };
});

async function calendar(page, { tracked = true, area = null, slots = SLOTS, freezeClock = true } = {}) {
  await page.route('**/.netlify/functions/visitor-timezone', route => route.fulfill({ json: { timezone: 'Europe/London', country: 'GB', region: 'ENG', city: 'Leeds' } }));
  await page.route('**/.netlify/functions/booking-activity', route => route.fulfill({ json: FEED }));
  await page.route('**/.netlify/functions/calendar-presence', route => route.fulfill({ json: { viewers: 0, same_region: 0, slot_viewers: {}, slot_in_form: [] } }));
  await page.route('**/.netlify/functions/visitor-profile', route => route.fulfill({
    json: { tracked, token: tracked ? 'fog-test-visitor' : null, epoch: 0, visits: 1, afterHours: false, area },
  }));
  await page.route('**/.netlify/functions/get-availability?*', route => route.fulfill({
    json: { policy: { booking_window_days: 91, min_notice_hours: 0 }, style: 'fomo', synthetic_proof: true, slots },
  }));
  // Only pin the clock when the test has not already installed a controllable one:
  // setFixedTime after install replaces the install and the clock stops advancing.
  if (freezeClock) await page.clock.setFixedTime(new Date('2026-10-04T12:00:00Z'));
  await page.goto('/homepage', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Sunday, October 25/ }).click();
}

test('A day keeps genuinely bookable times, so the grid is never dead', async ({ page }) => {
  await calendar(page);
  const open = page.locator('.grid .time-slot:not([aria-disabled])');
  const gone = page.locator('[aria-label="Times already gone"] .time-slot');

  const openCount = await open.count();
  const goneCount = await gone.count();

  // The bug this exists for: fogging every slot, which reads as a broken page.
  expect(openCount).toBeGreaterThanOrEqual(3);
  expect(goneCount).toBeGreaterThan(0);
  // No slot is invented and none goes missing.
  expect(openCount + goneCount).toBe(10);
});

test('A fogged slot is unopenable and carries its state icon', async ({ page }) => {
  await calendar(page);
  const gone = page.locator('[aria-label="Times already gone"] .time-slot');
  const first = gone.first();

  // Not a button: there is nothing to click.
  await expect(first).toHaveAttribute('aria-disabled', 'true');
  expect(await first.evaluate((node) => node.tagName)).toBe('DIV');
  // A locker or eye glyph, and a worded state so colour is not the only signal.
  expect(await first.locator('svg').count()).toBeGreaterThan(0);
  await expect(first).toContainText(/Taken|Being viewed/);

  // It cannot be reached by keyboard either.
  await first.focus().catch(() => {});
  expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-disabled'))).not.toBe('true');
});

test('An exempt visitor gets the real calendar: every slot open, nothing fogged', async ({ page }) => {
  await calendar(page, { tracked: false });
  const open = page.locator('.grid .time-slot:not([aria-disabled])');
  await expect(open).toHaveCount(10);
  await expect(page.locator('[aria-label="Times already gone"] .time-slot')).toHaveCount(0);
});

test('Slots the visitor ran out of time on are locked with a Too late marker', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-04T12:00:00Z') });
  // Exempt and a single slot, so the one real time is definitely clickable.
  await calendar(page, { tracked: false, slots: [SLOTS[0]], freezeClock: false });
  await page.getByRole('button', { name: /3:00 PM/ }).click();

  const timer = page.getByRole('timer', { name: 'Time left to confirm' });
  await expect(timer).toContainText(/5:5\d/);

  // The clock ticks twice per second, so ~3 real minutes ends a 5:59 display.
  await page.clock.fastForward('03:30');
  await expect(page.getByRole('alert')).toContainText('Sorry, you were too late');
  await expect(page.getByRole('alert')).toContainText('3:00 PM');

  await page.getByRole('button', { name: 'Pick another time' }).click();
  const late = page.locator('[aria-label="Times already gone"] .time-slot');
  await expect(late).toHaveCount(1);
  await expect(late.first()).toContainText('Too late');
  // It is no longer offered as a bookable time.
  await expect(page.getByRole('button', { name: /3:00 PM/ })).toHaveCount(0);
});
