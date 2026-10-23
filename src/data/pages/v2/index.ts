import howItWorks from './howItWorks';
import missedCallRecovery from './missedCallRecovery';
import noShowRecovery from './noShowRecovery';
import revenueMath from './revenueMath';
import objections from './objections';
import keepsYourFrontDesk from './keepsYourFrontDesk';
import pricingAndLaunch from './pricingAndLaunch';
import founder from './founder';
import first30Days from './first30Days';
import pricing from './pricing';
import type { PageContent } from '../types';

export const V2_CONTENT: Record<string, PageContent> = Object.fromEntries(
  [howItWorks, missedCallRecovery, noShowRecovery, revenueMath, objections,
    keepsYourFrontDesk, pricingAndLaunch, founder, first30Days, pricing]
    .map((page) => [page.path, page]),
);
