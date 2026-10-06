import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';

// Verification of the front desk demo embed on the homepage: it must sit between the
// typewriter headline and the booking calendar, and pick its agent from the visitor's IP
// country with no visible control and no geo wording.
const GEO = '/.netlify/functions/visitor-timezone';

function geo(country, timezone, city, region) {
  return {
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ country, timezone, city, region }),
  };
}

/** No "US / UK" buttons, no "detected from your IP" sentence, no location or accent wording. */
async function expectNoManualControlOrGeoCopy(page) {
  await expect(page.getByRole('button', { name: 'US', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'UK', exact: true })).toHaveCount(0);
  const text = await page.locator('body').innerText();
  for (const phrase of [
    /detected from your ip/i,
    /matched to your location/i,
    /default market/i,
    /switch manually/i,
    /location check/i,
    /us english/i,
    /british english/i,
  ]) {
    expect(text, `unexpected copy: ${phrase}`).not.toMatch(phrase);
  }
}

test('renders between the typewriter headline and the booking calendar', async ({ page }) => {
  mkdirSync('test-results/frontdesk', { recursive: true });
  await page.route(`**${GEO}`, (route) => route.fulfill(geo('US', 'America/Chicago', 'Austin', 'TX')));
  await page.goto('/');
  await page.waitForLoadState('networkidle').catch(() => {});

  const heading = page.getByRole('heading', { name: /Test The Front Desk Assistant/i });
  await expect(heading).toBeVisible();

  const callButton = page.getByRole('button', { name: /Talk To The US Front Desk/i });
  await expect(callButton).toBeVisible();
  await expect(page.getByRole('link', { name: /Book The Human Call/i })).toBeVisible();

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

  await expectNoManualControlOrGeoCopy(page);

  await heading.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/frontdesk/us-homepage.png', fullPage: false });
  const card = page.locator('#front-desk-demo-heading').locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
  await card.screenshot({ path: 'test-results/frontdesk/us-card.png' });

  // Clicking must reach the SDK rather than fail on config.
  await callButton.click();
  await page.waitForTimeout(3000);
  const state = await page.evaluate(() => ({
    connecting: /Connecting/.test(document.body.innerText),
    missingKey: /not configured in this build/.test(document.body.innerText),
  }));
  console.log('AFTER_CLICK', JSON.stringify(state));
  expect(state.missingKey).toBe(false);
});

test('a UK IP automatically gets the UK agent', async ({ page }) => {
  mkdirSync('test-results/frontdesk', { recursive: true });
  await page.route(`**${GEO}`, (route) => route.fulfill(geo('GB', 'Europe/London', 'Manchester', 'ENG')));
  await page.goto('/');
  await page.waitForLoadState('networkidle').catch(() => {});

  await expect(page.getByRole('button', { name: /Talk To The UK Front Desk/i })).toBeVisible();
  await expect(page.getByText('A UK front desk', { exact: true })).toBeVisible();
  await expect(page.getByText(/Agent: Dan/)).toBeVisible();
  await expectNoManualControlOrGeoCopy(page);

  const heading = page.getByRole('heading', { name: /Test The Front Desk Assistant/i });
  await heading.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/frontdesk/uk-homepage.png', fullPage: false });
  const card = page.locator('#front-desk-demo-heading').locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
  await card.screenshot({ path: 'test-results/frontdesk/uk-card.png' });
});

test('a US IP automatically gets the US agent', async ({ page }) => {
  await page.route(`**${GEO}`, (route) => route.fulfill(geo('US', 'America/Chicago', 'Austin', 'TX')));
  await page.goto('/');
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.getByRole('button', { name: /Talk To The US Front Desk/i })).toBeVisible();
  await expect(page.getByText('A Texas front desk', { exact: true })).toBeVisible();
  await expect(page.getByText(/Agent: Clara/)).toBeVisible();
  await expectNoManualControlOrGeoCopy(page);
});

test('the Crown Dependencies automatically get the UK agent', async ({ page }) => {
  for (const country of ['IM', 'JE', 'GG']) {
    await page.route(`**${GEO}`, (route) => route.fulfill(geo(country, 'Europe/London', 'Douglas', 'IOM')));
    await page.goto('/');
    await page.waitForLoadState('networkidle').catch(() => {});
    await expect(page.getByRole('button', { name: /Talk To The UK Front Desk/i })).toBeVisible();
    await page.unroute(`**${GEO}`);
  }
});

test('a Canadian IP automatically gets the US agent', async ({ page }) => {
  await page.route(`**${GEO}`, (route) => route.fulfill(geo('CA', 'America/Toronto', 'Toronto', 'ON')));
  await page.goto('/');
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.getByRole('button', { name: /Talk To The US Front Desk/i })).toBeVisible();
  await expectNoManualControlOrGeoCopy(page);
});

test('a failed IP lookup still gets a working agent', async ({ page }) => {
  await page.route(`**${GEO}`, (route) => route.fulfill({ status: 500, body: 'nope' }));
  await page.goto('/');
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.getByRole('button', { name: /Talk To The US Front Desk/i })).toBeVisible();
  await expectNoManualControlOrGeoCopy(page);
});
