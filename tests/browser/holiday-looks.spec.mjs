import { test, expect } from '@playwright/test';

const LOOKS = ['snowfall', 'lights', 'candy', 'evergreen', 'aurora', 'gift', 'fireside'];
const attr = page => page.evaluate(() => document.documentElement.dataset.look ?? null);
const serve = (page, reply) => page.route('**/.netlify/functions/**', route =>
  (route.request().url().includes('holiday-looks') ? route.fulfill(reply()) : route.abort()));

for (const width of [390, 1366]) for (const look of LOOKS) test(`${look} renders without overflow or blocked clicks at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 850 });
  await serve(page, () => ({ json: { looks: [] } }));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`/homepage?look=${look}`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('h1')).toContainText('gets answered');
  expect(await attr(page)).toBe(look);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `test-results/look-${look}-${width}.png` });
  await page.getByRole('button', { name: /Website Navigation/ }).click();
  await expect(page.locator('#site-nav-drawer')).toBeVisible();
  expect(errors).toEqual([]);
});

test('visitors get a look that is on, and cancelling brings the normal page back', async ({ page }) => {
  let looks = ['gift'];
  await serve(page, () => ({ json: { looks } }));
  await page.goto('/homepage');
  await expect.poll(() => attr(page)).toBe('gift');
  await expect(page.getByText('Merry Christmas from MatBoss')).toBeVisible();
  looks = ['aurora'];
  await page.reload();
  await expect.poll(() => attr(page)).toBe('aurora');
  looks = [];
  const reply = page.waitForResponse('**/holiday-looks');
  await page.reload();
  await reply;
  await expect(page.getByText('The calls still come').or(page.getByText('This is peak call time'))).toBeVisible();
  expect(await attr(page)).toBe(null);
});

test('an error keeps the normal page, and other pages are never decorated', async ({ page }) => {
  await serve(page, () => ({ status: 503, json: {} }));
  const reply = page.waitForResponse('**/holiday-looks');
  await page.goto('/homepage');
  await reply;
  expect(await attr(page)).toBe(null);
  await page.goto('/homepage?look=candy');
  await expect.poll(() => attr(page)).toBe('candy');
  await page.getByRole('button', { name: /Website Navigation/ }).click();
  await page.locator('#site-nav-drawer a[href^="/"]').first().click();
  await expect.poll(() => attr(page)).toBe(null);
});

test('admin: one tap cancels a look, one tap cancels all', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  let looks = [...LOOKS];
  await page.addInitScript(() => sessionStorage.setItem('matboss_admin_session', JSON.stringify({ token: 'x', expiresAt: '2099-01-01T00:00:00Z' })));
  await page.route('**/.netlify/functions/**', route => {
    if (!route.request().url().includes('admin-holiday')) return route.fulfill({ json: {} });
    const body = route.request().postDataJSON();
    if (body.action === 'save') looks = body.looks;
    return route.fulfill({ json: { looks } });
  });
  await page.goto('/admin/christmas');
  await page.getByRole('switch', { name: 'Candy Cane' }).click();
  await expect(page.getByRole('switch', { name: 'Candy Cane' })).toHaveAttribute('aria-checked', 'false');
  expect(looks).toEqual(LOOKS.filter(id => id !== 'candy'));
  await page.screenshot({ path: 'test-results/admin-christmas.png' });
  await page.getByRole('button', { name: 'Turn all Christmas looks off' }).click();
  await expect(page.getByText('Christmas is off. Visitors see the normal homepage.')).toBeVisible();
  expect(looks).toEqual([]);
  await page.getByRole('button', { name: 'Only Gift Wrap' }).click();
  await expect(page.getByText('Every visitor sees Gift Wrap.')).toBeVisible();
  expect(looks).toEqual(['gift']);
});
