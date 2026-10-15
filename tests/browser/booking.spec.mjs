import { test, expect } from '@playwright/test';

const FEED = {
  schools_last_week: 6, calls_next_12_hours: 2, latest_booking_at: '2026-10-04T11:57:00Z',
  recent: [{ discipline: 'karate', city: 'Austin', region: 'TX', country: 'US', students: 120, booked_at: '2026-10-04T11:57:00Z' }],
  upcoming_by_discipline: { karate: 2 }, week_by_discipline: { bjj: 4, karate: 2 }, week_by_region: { 'GB-ENG': 2 }, in_progress: null,
};

async function homepage(page, style = 'standard', presence = { viewers: 0, same_region: 0, slot_viewers: {}, slot_in_form: [] }, syntheticProof, geo = { timezone: 'Europe/London', country: 'GB', region: 'ENG' }) {
  await page.clock.setFixedTime(new Date('2026-10-04T12:00:00Z'));
  await page.route('**/.netlify/functions/visitor-timezone', typeof geo === 'function' ? geo : route => geo ? route.fulfill({ json: geo }) : route.abort());
  await page.route('**/.netlify/functions/booking-activity', route => route.fulfill({ json: FEED }));
  await page.route('**/.netlify/functions/calendar-presence', route => route.fulfill({ json: presence }));
  await page.route('**/.netlify/functions/get-availability?*', route => route.fulfill({ json: {
    policy: { booking_window_days: 91, min_notice_hours: 0 },
    style,
    ...(syntheticProof === undefined ? {} : { synthetic_proof: syntheticProof }),
    slots: [
      { id: 202610251500, slot_date: '2026-10-25', start_time: '15:00', end_time: '15:30', is_booked: false },
      { id: 202610251600, slot_date: '2026-10-25', start_time: '16:00', end_time: '16:30', is_booked: true, booked_at: '2026-10-04T11:57:00Z',
        booked_by: { discipline: 'karate', city: 'Austin', region: 'TX', country: 'US' } },
    ],
  } }));
  await page.goto('/homepage', { waitUntil: 'domcontentloaded' });
}

for (const width of [390, 1280]) test(`Inline booking transition and appointment-date offset at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await homepage(page);
  await expect(page.getByText('6 schools booked calls in the last 7 days')).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Live booking activity' })).toHaveCount(0);
  await page.getByRole('button', { name: /Sunday, October 25/ }).click();
  const slot = page.getByRole('button', { name: /3:00 PM.*GMT.*UTC\+00:00/ });
  await expect(slot).toBeVisible();
  await expect(page.getByRole('button', { name: /4:00 PM.*Booked 3 minutes ago/ })).toBeDisabled();
  await slot.click();
  const form = page.getByRole('region', { name: 'Booking details' });
  await expect(form).toBeVisible();
  await expect(page.locator('.modal-overlay')).toHaveCount(0);
  await expect(page.getByPlaceholder('e.g. Iron Circle BJJ')).toBeFocused();
  await page.getByPlaceholder('e.g. Iron Circle BJJ').fill('Test Academy');
  // Back sits at the top and the bottom of the details step.
  const back = form.getByRole('button', { name: 'Back to calendar', exact: true });
  await expect(back).toHaveCount(3);
  await back.last().click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('button', { name: /Back to dates/ })).toBeVisible();
  await slot.click();
  await expect(page.getByPlaceholder('e.g. Iron Circle BJJ')).toHaveValue('Test Academy');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (width === 390) await page.screenshot({ path: 'test-results/booking-mobile.png', fullPage: false });
});

test('FOMO style: every label comes from the mocked bookings, viewers and schedule', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  // Invented activity off: this test is about the honest layer, which is what the
  // FOMO style falls back to when synthetic proof is disabled.
  await homepage(page, 'fomo', { viewers: 2, same_region: 1, slot_viewers: { 202610251500: 1 }, slot_in_form: [] }, false);
  const banner = page.getByRole('complementary', { name: 'Live booking activity', exact: true });
  await expect(banner).toBeVisible();
  await expect(page.getByText('6 schools booked calls in the last 7 days')).toHaveCount(0);
  for (const line of [
    '2 other people are looking at this calendar right now · 1 in England',
    'A 100+ student karate school from Austin, TX booked a call · 3 minutes ago',
    '2 karate schools will meet Ammar in the next 12 hours',
    '2 schools in England booked a call this week',
    '4 BJJ academies and 2 karate schools booked in the last 7 days',
    'Next open time: Sun, Oct 25 at 3:00 PM',
  ]) await expect(banner.locator('.sr-only li', { hasText: line })).toHaveCount(1);
  // One open time left after a real booking that day.
  const day = page.getByRole('button', { name: /Sunday, October 25/ });
  await expect(day).toContainText('Last');
  await day.click();
  // Fog off for this test, so the one real booking is the only thing counted.
  await expect(page.getByText(/1 of 2 times on this day (is|are) already (booked|gone)\./)).toBeVisible();
  const slot = page.getByRole('button', { name: /3:00 PM/ });
  await expect(slot).toContainText('1 other viewing');
  await expect(slot).toContainText('Last open time this day');
  await expect(page.getByRole('button', { name: /4:00 PM.*Booked 3 minutes ago.*by a karate school · Austin, TX/ })).toBeDisabled();
  await slot.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/booking-fomo-slots.png', fullPage: false });
  await slot.click();
  const form = page.getByRole('region', { name: 'Booking details' });
  await expect(form.getByText('1 other person is looking at this time right now.')).toBeVisible();
  await expect(form.getByText('This is the only open time left on Sunday.')).toBeVisible();
  await expect(form.getByLabel(/Main Style/)).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/booking-fomo-details.png', fullPage: false });
  await form.getByRole('button', { name: 'Back to calendar', exact: true }).first().click();
  await expect(form).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/booking-fomo-mobile.png', fullPage: false });
});

test('A failed server booking never becomes a local confirmation', async ({ page }) => {
  await homepage(page);
  await page.route('**/.netlify/functions/book-slot', route => route.fulfill({ status: 503, json: { error: 'Unavailable' } }));
  await page.getByRole('button', { name: /Sunday, October 25/ }).click();
  await page.getByRole('button', { name: /3:00 PM.*GMT/ }).click();
  await page.getByPlaceholder('e.g. Iron Circle BJJ').fill('Test Academy');
  await page.getByPlaceholder('Your full name').fill('Test Owner');
  await page.getByPlaceholder('you@dojo.com').fill('test@example.invalid');
  await page.locator('#booking-phone').fill('07700 900123');
  await page.getByPlaceholder('e.g. 85').fill('85');
  await page.getByPlaceholder('e.g. MindBody, Zen Planner').fill('None');
  await page.getByRole('button', { name: 'Confirm Diagnosis Call' }).click();
  await expect(page.getByText(/We could not confirm your booking/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm Diagnosis Call' })).toBeEnabled();
});

async function openPhoneForm(page) {
  await page.getByRole('button', { name: /Sunday, October 25/ }).click();
  await page.getByRole('button', { name: /3:00 PM/ }).click();
  await page.getByPlaceholder('e.g. Iron Circle BJJ').fill('Phone Test Academy');
  await page.getByPlaceholder('Your full name').fill('Test Owner');
  await page.getByPlaceholder('you@dojo.com').fill('test@example.invalid');
  await page.getByPlaceholder('e.g. 85').fill('85');
  await page.getByPlaceholder('e.g. MindBody, Zen Planner').fill('None');
}

for (const [country, input, expected] of [
  ['GB', '07700 900123', '+447700900123'],
  ['GB', '+44 (0)7700 900123', '+447700900123'],
  ['US', '(415) 555-0123', '+14155550123'],
  ['US', '0044 (0)7700 900123', '+447700900123'],
]) test(`Phone ${input} reaches booking and Make.com only as ${expected}`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const bookings = [], webhooks = [];
  await page.route('**/.netlify/functions/book-slot', route => {
    bookings.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: { booking_id: 'MAT-PHONE-TEST', slot_date: '2026-10-25',
      start_time: '15:00', end_time: '15:30', owner_name: 'Test Owner', school_name: 'Phone Test Academy',
      email: 'test@example.invalid', alerted: true } });
  });
  // Never send test bookings to the real automation.
  await page.route('https://hook.eu1.make.com/**', route => {
    webhooks.push(route.request().postDataJSON());
    return route.fulfill({ status: 200, body: 'Accepted' });
  });
  await homepage(page, 'standard', undefined, undefined, { timezone: 'Europe/London', country });
  await openPhoneForm(page);
  const selector = page.getByRole('combobox', { name: 'Phone country code' });
  await expect(selector).toHaveValue(country);
  await expect(selector.locator('option')).toHaveText(['U.S. +1', 'UK +44']);
  await page.locator('#booking-phone').fill(input);
  await expect(page.locator('#booking-phone')).toHaveValue(input);
  await expect(selector).toHaveValue(expected.startsWith('+44') ? 'GB' : 'US');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Confirm Diagnosis Call' }).click();
  await expect.poll(() => webhooks.length).toBe(1);
  expect(bookings).toHaveLength(1);
  expect(bookings[0].phone).toBe(expected);
  expect(webhooks[0].phone).toBe(expected);
});

test('Phone validation is shown on submit, then clears while correcting the number', async ({ page }) => {
  let requests = 0;
  await page.route('**/.netlify/functions/book-slot', route => { requests++; return route.abort(); });
  await page.route('https://hook.eu1.make.com/**', route => { requests++; return route.abort(); });
  await homepage(page);
  await openPhoneForm(page);
  const phone = page.locator('#booking-phone');
  await phone.fill('077');
  await expect(phone).toHaveAttribute('aria-invalid', 'false');
  await page.getByRole('button', { name: 'Confirm Diagnosis Call' }).click();
  await expect(phone).toBeFocused();
  await expect(page.locator('#phone-error')).toContainText('complete U.S. or UK phone number');
  expect(requests).toBe(0);
  await phone.fill('07700 900123');
  await expect(page.locator('#phone-error')).toHaveCount(0);
});

test('Failed IP detection defaults to U.S. and the visitor can select UK', async ({ page }) => {
  await homepage(page, 'standard', undefined, undefined, null);
  await openPhoneForm(page);
  const selector = page.getByRole('combobox', { name: 'Phone country code' });
  await expect(selector).toHaveValue('US');
  await selector.selectOption('GB');
  await expect(page.locator('#booking-phone')).toHaveAttribute('placeholder', '07700 900123');
  await page.locator('#booking-phone').fill('020 7946 0958');
  await page.getByRole('region', { name: 'Booking details' }).getByRole('button', { name: 'Back to calendar', exact: true }).first().click();
  await page.getByRole('button', { name: /3:00 PM/ }).click();
  await expect(selector).toHaveValue('GB');
  await expect(page.locator('#booking-phone')).toHaveValue('020 7946 0958');
});

for (const edit of ['country', 'number']) test(`A delayed IP lookup preserves the visitor's ${edit}`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-10-04T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-10-04T12:00:01Z'));
  await page.addInitScript(() => sessionStorage.setItem('matboss_visitor_timezone', 'Europe/London'));
  let releaseGeo;
  const pendingGeo = new Promise(resolve => { releaseGeo = resolve; });
  await homepage(page, 'standard', undefined, undefined, async route => {
    await pendingGeo;
    return route.fulfill({ json: { timezone: 'Europe/London', country: 'GB' } });
  });
  await openPhoneForm(page);
  const selector = page.getByRole('combobox', { name: 'Phone country code' });
  if (edit === 'country') {
    await selector.selectOption('GB');
    await selector.selectOption('US');
  } else {
    await page.locator('#booking-phone').fill('(415) 555-0123');
  }
  const geoResponse = page.waitForResponse('**/.netlify/functions/visitor-timezone');
  releaseGeo();
  await geoResponse;
  // A browser round trip lets the fetch continuation and React update finish.
  await page.clock.runFor(50);
  await expect(selector).toHaveValue('US');
  if (edit === 'number') await expect(page.locator('#booking-phone')).toHaveValue('(415) 555-0123');
});

test('FOMO style shows invented activity with a name that changes every 1.5s', async ({ page }) => {
  await homepage(page, 'fomo', undefined, true);
  const ticker = page.getByRole('complementary', { name: 'Booking activity', exact: true });
  await expect(ticker).toBeVisible();

  // The rotating line names a person and the visitor's own area.
  const rotating = ticker.locator('.fomo-line');
  await expect(rotating).toContainText(/on a call with Ammar now|is on (his|her) way to|just booked a call/, { timeout: 15_000 });

  // The name changes on the 1.5s tick...
  const start = await rotating.textContent();
  await expect.poll(async () => rotating.textContent(), { timeout: 15_000 }).not.toBe(start);

  // ...and the pinned line stays put underneath it.
  await expect(ticker).toContainText(/will meet Ammar in the next 12 hours/);

  // Slot labels now describe real scarcity: a slot is either open (and labelled
  // from the real schedule) or fogged to booked/viewing and not clickable at all.
  // The invented per-slot "booked N minutes ago" label is gone on purpose.
  await page.getByRole('button', { name: /Sunday, October 25/ }).click();
  const slot = page.getByRole('button', { name: /3:00 PM/ });
  await expect(slot).toContainText(/Last open time this day|Soonest available|Available/);
  await expect(slot).not.toContainText(/Booked \d+ minutes ago|reserved this/);
});

test('Switching invented activity off leaves the honest calendar, still in FOMO style', async ({ page }) => {
  await homepage(page, 'fomo', undefined, false);
  await expect(page.getByRole('complementary', { name: 'Live booking activity', exact: true })).toBeVisible();
  // "Booking activity" is a substring of "Live booking activity", so match exactly.
  await expect(page.getByRole('complementary', { name: 'Booking activity', exact: true })).toHaveCount(0);
  await expect(page.getByText(/on (his|her) way to|just booked a call|academies in .* booked in the last week/)).toHaveCount(0);
});

test('Running out of time locks the slot, says too late, and returns to the day', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-04T12:00:00Z') });
  await page.route('**/.netlify/functions/visitor-timezone', route => route.fulfill({ json: { timezone: 'Europe/London', country: 'GB', region: 'ENG', city: 'Leeds' } }));
  await page.route('**/.netlify/functions/booking-activity', route => route.fulfill({ json: FEED }));
  await page.route('**/.netlify/functions/calendar-presence', route => route.fulfill({ json: { viewers: 0, same_region: 0, slot_viewers: {}, slot_in_form: [] } }));
  // Exempt: no fog, so the one real slot is definitely clickable.
  await page.route('**/.netlify/functions/visitor-profile', route => route.fulfill({
    json: { tracked: false, reason: 'exempt', token: null, epoch: 0, visits: 0, afterHours: false, area: null },
  }));
  await page.route('**/.netlify/functions/get-availability?*', route => route.fulfill({
    json: { policy: { booking_window_days: 91, min_notice_hours: 0 }, style: 'fomo', synthetic_proof: false,
      slots: [{ id: 202610251500, slot_date: '2026-10-25', start_time: '15:00', end_time: '15:30', is_booked: false }] },
  }));

  await page.goto('/homepage', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Sunday, October 25/ }).click();
  await page.getByRole('button', { name: /3:00 PM/ }).click();

  // The details step opens with the countdown running.
  const timer = page.getByRole('timer', { name: 'Time left to confirm' });
  await expect(timer).toBeVisible();
  await expect(timer).toContainText('5:5'); // 5:59 or 5:58 by the time it renders

  // Let the 2x clock run out: ~3 real minutes, so ~90s of fast-forward covers it.
  await page.clock.fastForward('03:30');

  await expect(page.getByRole('alert')).toContainText('Sorry, you were too late');
  await expect(page.getByRole('alert')).toContainText('3:00 PM');
  await expect(page.getByText('Feel free to pick another slot')).toBeVisible();

  // Back on the day, the slot is marked "Too late" and can never be reopened.
  await page.getByRole('button', { name: 'Pick another time' }).click();
  const late = page.locator('[aria-label="Times already gone"] .time-slot');
  await expect(late).toHaveCount(1);
  await expect(late.first()).toContainText('Too late');
  await expect(late.first()).toHaveAttribute('aria-disabled', 'true');
  // It is no longer offered as a bookable time.
  await expect(page.getByRole('button', { name: /3:00 PM/ })).toHaveCount(0);
});

test('Normal admin tabs do not restore the installed app device', async ({ page }) => {
  let refreshed = 0;
  await page.addInitScript(() => localStorage.setItem('matboss_admin_device', 'a'.repeat(64)));
  await page.route('**/.netlify/functions/admin-session', route => { refreshed++; return route.fulfill({ status: 401, json: {} }); });
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Unlock', exact: true })).toBeVisible();
  expect(refreshed).toBe(0);
});

test('Installed admin restores after reopening and Lock removes the remembered device', async ({ page, context }) => {
  await context.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = query => query === '(display-mode: standalone)'
      ? { ...original(query), matches: true, addEventListener() {}, removeEventListener() {} } : original(query);
  });
  await page.addInitScript(() => localStorage.setItem('matboss_admin_device', 'a'.repeat(64)));
  let refreshed = 0;
  await context.route('**/.netlify/functions/admin-session', async route => {
    const body = route.request().postDataJSON();
    if (body.action === 'refresh') refreshed++;
    return route.fulfill({ json: body.action === 'logout' ? { locked: true } : { token: 'test.signed-session', expiresAt: new Date(Date.now() + 3600000).toISOString() } });
  });
  await context.route('**/.netlify/functions/admin-onboarding', route => route.fulfill({ json: { submissions: [] } }));
  await context.route('**/.netlify/functions/admin-push', route => route.fulfill({ json: { devices: [], alerts: [], publicKey: '' } }));
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Lock', exact: true })).toBeVisible();
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(page.getByRole('button', { name: 'Lock', exact: true })).toBeVisible();
  expect(refreshed).toBeGreaterThanOrEqual(2);
  await page.getByRole('button', { name: 'Lock', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Unlock', exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('matboss_admin_device'))).toBeNull();
});

test('A locked visitor cannot reach the availability config: it redirects to /admin', async ({ page }) => {
  await page.route('**/.netlify/functions/admin-session', route => route.fulfill({ status: 401, json: {} }));
  await page.goto('/admin/availability-config', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('button', { name: 'Unlock', exact: true })).toBeVisible();
  // The schedule editor is behind the guard, so none of it renders.
  await expect(page.getByRole('heading', { name: 'Availability.' })).toHaveCount(0);
  await expect(page.getByText('Homepage calendar style')).toHaveCount(0);
});

test('The admin guard waits for the remembered session before deciding', async ({ page, context }) => {
  await context.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = query => query === '(display-mode: standalone)'
      ? { ...original(query), matches: true, addEventListener() {}, removeEventListener() {} } : original(query);
  });
  await page.addInitScript(() => localStorage.setItem('matboss_admin_device', 'a'.repeat(64)));
  // Delay the refresh so the guard has to hold the page while it is in flight.
  await context.route('**/.netlify/functions/admin-session', async route => {
    await new Promise(resolve => setTimeout(resolve, 400));
    const body = route.request().postDataJSON();
    return route.fulfill({ json: body.action === 'logout' ? { locked: true } : { token: 'test.signed-session', expiresAt: new Date(Date.now() + 3600000).toISOString() } });
  });
  await context.route('**/.netlify/functions/admin-onboarding', route => route.fulfill({ json: { submissions: [] } }));
  await context.route('**/.netlify/functions/admin-push', route => route.fulfill({ json: { devices: [], alerts: [], publicKey: '' } }));
  const responses = [];
  context.on('response', res => { if (res.url().includes('AvailabilityConfigPage')) responses.push(res.status()); });
  await page.goto('/admin/availability-config', { waitUntil: 'domcontentloaded' });
  // It must stay put rather than bounce to /admin: the session is still being checked.
  await expect(page).toHaveURL(/availability-config/);
  await expect(page.getByRole('heading', { name: 'Availability.' })).toBeVisible();
  expect(responses.length).toBeGreaterThan(0);
});

