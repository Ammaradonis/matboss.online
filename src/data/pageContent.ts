import type { ContentBlock } from '../components/content/Blocks';
import type { PageContent } from './pages/types';

export type { PageContent };

/**
 * The nine deep pages, in navigation order.
 *
 * Each entry is the full page as data: SEO, hero, blocks. `ContentPage` renders
 * it. The copy here follows `biz-legacy-for-copy/PLAYBOOK.md` — blunt operator
 * voice, illustrative figures labelled as such, and no claim we cannot produce
 * a recording or a log for.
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
};

export type { ContentBlock };
