import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const originals = [
  '/how-it-works', '/missed-call-recovery', '/no-show-recovery', '/revenue-math',
  '/objections', '/keeps-your-front-desk', '/pricing-and-launch', '/founder',
  '/first-30-days', '/pricing',
];
const editions = originals.map((path) => `${path}-v2`);
const allPaths = [...originals, ...editions].sort();

// Copy and navigation checks run without live booking services or writes.
test.beforeEach(async ({ page }) => {
  await page.route('**/.netlify/functions/**', (route) => route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'Booking services are not part of this navigation test.' }),
  }));
});

async function expectTwentyLinks(locator) {
  await expect(locator).toHaveCount(20);
  expect((await locator.evaluateAll((links) => links.map((link) => link.getAttribute('href')))).sort()).toEqual(allPaths);
}

test('the homepage index and menu contain all twenty distinct sales destinations', async ({ page }) => {
  await page.goto('/');
  const index = page.getByRole('region', { name: 'Website Navigation', exact: true });
  await expectTwentyLinks(index.getByRole('link'));
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await nav.getByRole('button', { name: 'Website Navigation' }).click();
  await expectTwentyLinks(nav.getByRole('list', { name: 'Sales page editions' }).getByRole('link'));
  await page.keyboard.press('Escape');
  await expect(nav.getByRole('button', { name: 'Website Navigation' })).toBeFocused();
  await expect(page.locator('#site-nav-drawer')).toBeHidden();
});

test('each original and new page resolves, with distinct copy and correct canonicals', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const headings = new Set();
  for (const path of [...originals, ...editions]) {
    await page.goto(path);
    const heading = page.locator('h1');
    await expect(heading).toHaveCount(1);
    await expect(heading).toBeVisible();
    const text = await heading.innerText();
    expect(text).not.toMatch(/not found/i);
    expect(headings.has(text), `duplicate headline on ${path}`).toBe(false);
    headings.add(text);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://matboss.online${path}`);
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `https://matboss.online${path}`);
    const footerIndex = page.locator('footer').getByRole('heading', { name: 'Go Deeper' }).locator('..');
    await expectTwentyLinks(footerIndex.getByRole('link'));
    if (path.endsWith('-v2')) {
      await expect(page.getByRole('link', { name: 'Read the original version' })).toHaveAttribute('href', path.slice(0, -3));
      await expect(page.locator('#booking')).toHaveCount(1);
      const article = await page.locator('article').innerText();
      expect(article.split(/\s+/).length).toBeGreaterThan(400);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test('mobile editions remain usable and Pricing 2.0 reaches the existing checkout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  mkdirSync('test-results/sales-editions', { recursive: true });
  for (const path of editions) {
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await nav.getByRole('button', { name: 'Website Navigation' }).click();
  const links = nav.getByRole('list', { name: 'Sales page editions' }).getByRole('link');
  await expectTwentyLinks(links);
  await expect(nav.getByRole('link', { name: 'Pricing — 2.0', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Pricing — Original', exact: true })).not.toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: 'test-results/sales-editions/mobile-menu.png' });
  await nav.getByRole('link', { name: 'How It Works — 2.0', exact: true }).click();
  await expect(page).toHaveURL(/\/how-it-works-v2$/);
  await expect(page.locator('#site-nav-drawer')).toBeHidden();
  await page.locator('article').getByRole('link', { name: 'What to test before buying' }).click();
  await expect(page).toHaveURL(/\/objections-v2$/);
  await expect(page.locator('h1')).toBeInViewport();

  await page.goto('/pricing-v2');
  await page.screenshot({ path: 'test-results/sales-editions/mobile-pricing.png' });
  for (const path of ['/uk-pricing', '/eu-pricing', '/au-pricing', '/ca-pricing', '/paypal', '/uk-paypal']) {
    await expect(page.locator(`article a[href="${path}"]`)).toHaveCount(1);
  }
  await page.getByRole('link', { name: 'Continue to US Checkout', exact: true }).click();
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.locator('#checkout')).toBeAttached();
  await expect(page.getByText('Page not found', { exact: true })).toHaveCount(0);
});
