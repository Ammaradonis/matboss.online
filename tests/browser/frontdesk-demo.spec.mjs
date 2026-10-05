import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';

// Temporary verification of the front desk demo embed on the homepage.
const GEO = '/.netlify/functions/visitor-timezone';

test('renders between the typewriter headline and the booking calendar', async ({ page }) => {
  mkdirSync('test-results/frontdesk', { recursive: true });
  await page.goto('/');
  await page.waitForLoadState('networkidle').catch(() => {});

  const heading = page.getByRole('heading', { name: /Test The Front Desk Assistant/i });
  await expect(heading).toBeVisible();

  const callButton = page.getByRole('button', { name: /Talk To The US Front Desk/i });
  await expect(callButton).toBeVisible();
  await expect(page.getByRole('link', { name: /Book The Human Call/i })).toBeVisible();
  await expect(page.getByRole('button', { name: 'US', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'UK', exact: true })).toBeVisible();

  // DOM order: headline (h1) -> front desk card -> booking calendar.
  const order = await page.evaluate(() => {
    const h1 = document.querySelector('h1');
    const card = document.querySelector('#front-desk-demo-heading');
    const calendar = document.querySelector('#booking');
    if (!h1 || !card || !calendar) return { ok: false, h1: !!h1, card: !!card, calendar: !!calendar };
    // DOCUMENT_POSITION_FOLLOWING (4) means the card comes after the node it is compared against.
    const after = (node) => Boolean(node.compareDocumentPosition(card) & 4);
    return { ok: after(h1) && !after(calendar), h1: true, card: true, calendar: true };
  });
  expect(order).toEqual({ ok: true, h1: true, card: true, calendar: true });

  await heading.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/frontdesk/us-homepage.png', fullPage: false });
  const card = page.locator('#front-desk-demo-heading').locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
  await card.screenshot({ path: 'test-results/frontdesk/us-card.png' });

  // Clicking must reach the SDK rather than fail on config.
  await callButton.click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'test-results/frontdesk/us-after-click.png', fullPage: false });
  const state = await page.evaluate(() => ({
    connecting: /Connecting/.test(document.body.innerText),
    micBlocked: /blocked the microphone|No microphone was found|could not start/i.test(document.body.innerText),
    missingKey: /not configured in this build/.test(document.body.innerText),
    live: /On the call/.test(document.body.innerText),
  }));
  console.log('AFTER_CLICK', JSON.stringify(state));
  expect(state.missingKey).toBe(false);
});

test('a UK IP gets the UK agent', async ({ page }) => {
  mkdirSync('test-results/frontdesk', { recursive: true });
  await page.route(`**${GEO}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ country: 'GB', timezone: 'Europe/London', city: 'Manchester', region: 'ENG' }),
    })
  );
  await page.goto('/');
  await page.waitForLoadState('networkidle').catch(() => {});

  await expect(page.getByRole('button', { name: /Talk To The UK Front Desk/i })).toBeVisible();
  await expect(page.getByText('Matched to your location', { exact: true })).toBeVisible();
  await expect(page.getByText('British English, Manchester club', { exact: true })).toBeVisible();
  await expect(page.getByText(/Agent: Dan/)).toBeVisible();

  const heading = page.getByRole('heading', { name: /Test The Front Desk Assistant/i });
  await heading.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/frontdesk/uk-homepage.png', fullPage: false });
  const card = page.locator('#front-desk-demo-heading').locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
  await card.screenshot({ path: 'test-results/frontdesk/uk-card.png' });
});

test('a US IP keeps the US agent', async ({ page }) => {
  await page.route(`**${GEO}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ country: 'US', timezone: 'America/Chicago', city: 'Austin', region: 'TX' }),
    })
  );
  await page.goto('/');
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.getByRole('button', { name: /Talk To The US Front Desk/i })).toBeVisible();
  await expect(page.getByText('US English, Texas front desk', { exact: true })).toBeVisible();
  await expect(page.getByText(/Agent: Clara/)).toBeVisible();
});

test('a Canadian IP falls back to the US agent', async ({ page }) => {
  await page.route(`**${GEO}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ country: 'CA', timezone: 'America/Toronto', city: 'Toronto', region: 'ON' }),
    })
  );
  await page.goto('/');
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.getByRole('button', { name: /Talk To The US Front Desk/i })).toBeVisible();
});
