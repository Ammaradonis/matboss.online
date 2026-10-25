import type { ContentBlock } from '../components/content/Blocks';
import type { PageContent } from './pages/types';

export type { PageContent };

/**
 * Original deep pages plus ten separately authored 2.0 and 3.0 editions.
 *
 * Each entry is the full page as data: SEO, hero, blocks. `ContentPage` renders
 * it. Original copy stays in place; each edition's lesson map and editorial
 * boundaries are documented in `content/sales-pages-v2-editorial.md` and
 * `content/sales-pages-v3-editorial.md`.
 */
import howItWorks from './pages/howItWorks';
import missedCallRecovery from './pages/missedCallRecovery';
import noShowRecovery from './pages/noShowRecovery';
import revenueMath from './pages/revenueMath';
import objections from './pages/objections';
import keepsYourFrontDesk from './pages/keepsYourFrontDesk';
import pricingAndLaunch from './pages/pricingAndLaunch';
import founder from './pages/founder';
import first30Days from './pages/first30Days';
import { V2_CONTENT } from './pages/v2';
import { V3_CONTENT } from './pages/v3';

export const PAGE_CONTENT: Record<string, PageContent> = {
  '/how-it-works': howItWorks,
  '/missed-call-recovery': missedCallRecovery,
  '/no-show-recovery': noShowRecovery,
  '/revenue-math': revenueMath,
  '/objections': objections,
  '/keeps-your-front-desk': keepsYourFrontDesk,
  '/pricing-and-launch': pricingAndLaunch,
  '/founder': founder,
  '/first-30-days': first30Days,
  ...V2_CONTENT,
  ...V3_CONTENT,
};

export type { ContentBlock };
