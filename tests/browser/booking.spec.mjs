import { test, expect } from '@playwright/test';

async function homepage(page) {
  await page.clock.setFixedTime(new Date('2026-10-04T12:00:00Z'));
  await page.route('**/.netlify/functions/visitor-timezone', route => route.fulfill({ json: { timezone: 'Europe/London', country: 'GB' } }));
  await page.route('**/.netlify/functions/booking-activity', route => route.fulfill({ json: { schools_last_week: 6, calls_next_12_hours: 2, latest_booking_at: '2026-10-04T11:57:00Z' } }));
  await page.route('**/.netlify/functions/get-availability?*', route => route.fulfill({ json: {
    policy: { booking_window_days: 91, min_notice_hours: 0 },
    slots: [
      { id: 202610251500, slot_date: '2026-10-25', start_time: '15:00', end_time: '15:30', is_booked: false },
      { id: 202610251600, slot_date: '2026-10-25', start_time: '16:00', end_time: '16:30', is_booked: true, booked_at: '2026-10-04T11:57:00Z' },
    ],
  } }));
  await page.goto('/homepage', { waitUntil: 'domcontentloaded' });
}

for (const width of [390, 1280]) test(`Inline booking transition and appointment-date offset at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await homepage(page);
  await expect(page.getByText('6 schools booked calls in the last 7 days')).toBeVisible();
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
  await form.getByRole('button', { name: 'Back to calendar', exact: true }).first().click();
  await expect(form).toBeHidden();
  await slot.click();
  await expect(page.getByPlaceholder('e.g. Iron Circle BJJ')).toHaveValue('Test Academy');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (width === 390) await page.screenshot({ path: 'test-results/booking-mobile.png', fullPage: false });
});

test('A failed server booking never becomes a local confirmation', async ({ page }) => {
  await homepage(page);
  await page.route('**/.netlify/functions/book-slot', route => route.fulfill({ status: 503, json: { error: 'Unavailable' } }));
  await page.getByRole('button', { name: /Sunday, October 25/ }).click();
  await page.getByRole('button', { name: /3:00 PM.*GMT/ }).click();
  await page.getByPlaceholder('e.g. Iron Circle BJJ').fill('Test Academy');
  await page.getByPlaceholder('Your full name').fill('Test Owner');
  await page.getByPlaceholder('you@dojo.com').fill('test@example.invalid');
  await page.getByPlaceholder('5555550100').fill('5555550100');
  await page.getByPlaceholder('e.g. 85').fill('85');
  await page.getByPlaceholder('e.g. MindBody, Zen Planner').fill('None');
  await page.getByRole('button', { name: 'Confirm Diagnosis Call' }).click();
  await expect(page.getByText(/We could not confirm your booking/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm Diagnosis Call' })).toBeEnabled();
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
