import {
  DEFAULT_MONITOR_OPTIONS, DEFAULT_MONITOR_ROUTING, type MonitorInput,
} from '../../../src/lib/monitorModel';
import type { ShoppingRegion } from '../../../src/lib/notificationModel';

// Official Apple and Samsung sources per shopping region: each brand's
// newsroom feed (announcements, launch and preorder dates), its smartphone store
// pages (new models, prices, preorder and buy buttons) and its offer pages, plus
// Apple's events page and Samsung's global newsroom, which serve every region.

interface RegionPaths {
  apple: string;
  appleStore: string;
  samsung: string;
  samsungNews: string;
  language: string;
  currency: string;
  timeZone: string;
}

const REGIONS: Record<ShoppingRegion, RegionPaths> = {
  AT: { apple: '/at', appleStore: '/at', samsung: '/at', samsungNews: 'at', language: 'de-AT', currency: 'EUR', timeZone: 'Europe/Vienna' },
  DE: { apple: '/de', appleStore: '/de', samsung: '/de', samsungNews: 'de', language: 'de-DE', currency: 'EUR', timeZone: 'Europe/Berlin' },
  CH: { apple: '/chde', appleStore: '/ch-de', samsung: '/ch', samsungNews: 'ch', language: 'de-CH', currency: 'CHF', timeZone: 'Europe/Zurich' },
  UK: { apple: '/uk', appleStore: '/uk', samsung: '/uk', samsungNews: 'uk', language: 'en-GB', currency: 'GBP', timeZone: 'Europe/London' },
  US: { apple: '', appleStore: '', samsung: '/us', samsungNews: 'us', language: 'en-US', currency: 'USD', timeZone: 'America/New_York' },
};

export interface MonitorPreset extends MonitorInput {
  preset: string;
}

function preset(id: string, fields: Partial<MonitorInput> & Pick<MonitorInput, 'name' | 'url' | 'brand' | 'category'>): MonitorPreset {
  return {
    preset: id,
    kind: 'auto', official: true, purpose: '', region: null, language: null, currency: null, timeZone: null,
    enabled: true, intervalMinutes: 60, adaptive: true, mode: 'auto', selector: null,
    options: { ...DEFAULT_MONITOR_OPTIONS }, routing: { ...DEFAULT_MONITOR_ROUTING },
    ...fields,
  };
}

/** The starter sources for a region, global ones included. */
export function regionPresets(region: ShoppingRegion): MonitorPreset[] {
  const r = REGIONS[region];
  const local = { region, language: r.language, currency: r.currency, timeZone: r.timeZone };
  return [
    preset(`${region}:apple-newsroom`, {
      ...local, name: `Apple Newsroom (${region})`, url: `https://www.apple.com${r.apple}/newsroom/rss-feed.rss`, kind: 'feed',
      brand: 'apple', category: 'product_launch', intervalMinutes: 30,
      purpose: 'Official Apple announcements: new products, launch and preorder dates.',
    }),
    preset(`${region}:apple-buy-iphone`, {
      ...local, name: `Apple Store: buy iPhone (${region})`, url: `https://www.apple.com${r.appleStore}/shop/buy-iphone`,
      brand: 'apple', category: 'preorder', intervalMinutes: 60,
      purpose: 'iPhone models, prices and preorder or buy buttons in the official store.',
    }),
    preset(`${region}:apple-iphone`, {
      ...local, name: `Apple iPhone lineup (${region})`, url: `https://www.apple.com${r.apple}/iphone/`,
      brand: 'apple', category: 'product_launch', intervalMinutes: 120,
      purpose: 'New iPhone models and product pages.',
    }),
    preset(`${region}:apple-trade-in`, {
      ...local, name: `Apple Trade In (${region})`, url: `https://www.apple.com${r.appleStore}/shop/trade-in`,
      brand: 'apple', category: 'promotion', intervalMinutes: 360,
      purpose: 'Official trade-in values and bonuses.',
    }),
    preset(`${region}:samsung-newsroom`, {
      ...local, name: `Samsung Newsroom (${region})`, url: `https://news.samsung.com/${r.samsungNews}/feed`, kind: 'feed',
      brand: 'samsung', category: 'product_launch', intervalMinutes: 30,
      purpose: 'Official Samsung announcements for the region: launches, preorder dates and offers.',
    }),
    preset(`${region}:samsung-smartphones`, {
      ...local, name: `Samsung smartphones (${region})`, url: `https://www.samsung.com${r.samsung}/smartphones/all-smartphones/`,
      brand: 'samsung', category: 'preorder', intervalMinutes: 60,
      purpose: 'Galaxy models, prices and preorder or buy buttons in the official store.',
    }),
    preset(`${region}:samsung-offers`, {
      ...local, name: `Samsung offers (${region})`, url: `https://www.samsung.com${r.samsung}/offer/`,
      brand: 'samsung', category: 'promotion', intervalMinutes: 120,
      purpose: 'Official promotions, trade-in bonuses and their end dates.',
    }),
    preset('global:apple-events', {
      name: 'Apple Events', url: 'https://www.apple.com/apple-events/', brand: 'apple', category: 'product_launch',
      intervalMinutes: 360, language: 'en-US', timeZone: 'America/Los_Angeles',
      purpose: 'Announced Apple event dates.',
    }),
    preset('global:samsung-newsroom', {
      name: 'Samsung Global Newsroom', url: 'https://news.samsung.com/global/feed', kind: 'feed', brand: 'samsung',
      category: 'product_launch', intervalMinutes: 30, language: 'en', timeZone: 'Asia/Seoul',
      purpose: 'Galaxy Unpacked and global launch announcements.',
    }),
  ];
}
