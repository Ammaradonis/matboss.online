/**
 * The nine deep pages linked from the site navigation.
 *
 * These routes are navigation-only additions. Nothing here changes where the
 * homepage's existing buttons, anchors or checkout links point — those are
 * contractually fixed (`#booking`, `/demo`, `/pricing`, the regional pricing
 * pages, the PayPal flows).
 *
 * `short` is the nav label. `label` is the full page name used in the footer,
 * breadcrumbs and cross-page "next up" links.
 */
export interface SitePageLink {
  path: string;
  short: string;
  label: string;
  /** One line describing what the page is for. Used by nav tooltips and footer. */
  blurb: string;
}

export const SITE_PAGES: SitePageLink[] = [
  {
    path: '/how-it-works',
    short: 'How It Works',
    label: 'How It Works',
    blurb: 'One parent call, from the first ring to a name on tomorrow’s trial sheet.',
  },
  {
    path: '/missed-call-recovery',
    short: 'Missed Calls',
    label: 'Missed Call Recovery',
    blurb: 'The calls that ring out between 4pm and 8pm, and who is answering them.',
  },
  {
    path: '/no-show-recovery',
    short: 'No-Shows',
    label: 'Trial No-Show Recovery',
    blurb: 'You booked the trial. Nobody reminded the parent. That is recoverable.',
  },
  {
    path: '/revenue-math',
    short: 'The Math',
    label: 'The Math Nobody Runs',
    blurb: 'Price a missed call at your tuition, your tenure and your close rate.',
  },
  {
    path: '/objections',
    short: 'Straight Answers',
    label: 'Straight Answers',
    blurb: 'The twelve things owners actually say, answered without a pitch.',
  },
  {
    path: '/keeps-your-front-desk',
    short: 'Your Front Desk',
    label: 'Built Around Your Front Desk',
    blurb: 'Coverage for the hours no human can hold. Not a replacement for your staff.',
  },
  {
    path: '/pricing-and-launch',
    short: 'Pricing & Launch',
    label: 'What It Costs And How Fast You’re Live',
    blurb: 'The number in public, what the setup fee buys, and the go-live window.',
  },
  {
    path: '/founder',
    short: 'Founder',
    label: 'Why I Built MatBoss',
    blurb: 'The evening Ammar watched a phone ring in an empty dojo office.',
  },
  {
    path: '/first-30-days',
    short: 'First 30 Days',
    label: 'Your First 30 Days',
    blurb: 'Week by week, what happens after you sign, and which numbers you see.',
  },
];

const V2_BLURBS: Record<string, string> = {
  '/how-it-works': 'Turn your school’s knowledge into a tested conversation and a clear next step.',
  '/missed-call-recovery': 'Trace the enquiries you already earned before buying more traffic.',
  '/no-show-recovery': 'Remove the practical obstacles between a booking and a first visit.',
  '/revenue-math': 'Set a break-even target using contribution, cash timing and additional members.',
  '/objections': 'Turn the reason you would say no into something you can test.',
  '/keeps-your-front-desk': 'Give staff room to finish the conversation in front of them.',
  '/pricing-and-launch': 'Agree the scope, dependencies and checks that make a launch date real.',
  '/founder': 'The responsibility behind a service that answers in your school’s name.',
  '/first-30-days': 'Gather the evidence you need for the next decision.',
  '/pricing': 'Know the full first payment and give the monthly fee a useful job.',
};

const V3_BLURBS: Record<string, string> = {
  '/how-it-works': 'Four callers in one evening, and the different answer each one needs.',
  '/missed-call-recovery': 'Grade your own phone like a belt test: four calls, seven criteria.',
  '/no-show-recovery': 'Keep the reason a family booked alive until they reach the mat.',
  '/revenue-math': 'Climb from one answered call to a second instructor, rung by rung.',
  '/objections': 'Plain answers for the partner or co-owner who missed the demo.',
  '/keeps-your-front-desk': 'Turn the hours the phone gives back into enrollment work.',
  '/pricing-and-launch': 'Pick a launch window from your own school calendar.',
  '/founder': 'What Ammar does on the day something goes wrong.',
  '/first-30-days': 'What a month of recorded calls will tell you about your school.',
  '/pricing': 'Compare every way schools cover the phone, then see the price.',
};

/** Display names for each topic's editions, in the order they are listed. */
export const EDITION_NAMES = ['Original', '2.0', '3.0'] as const;

function edition(original: SitePageLink, version: '2.0' | '3.0', blurbs: Record<string, string>): SitePageLink {
  const suffix = version === '2.0' ? '-v2' : '-v3';
  return {
    ...original,
    path: `${original.path}${suffix}`,
    short: `${original.short} ${version}`,
    label: `${original.short} ${version}`,
    blurb: blurbs[original.path],
  };
}

/** Keep the original nine-page sequence intact; group each topic's editions for navigation. */
export const SALES_PAGE_EDITIONS = [
  ...SITE_PAGES,
  { path: '/pricing', short: 'Pricing', label: 'Pricing', blurb: 'The offer, regional options and secure checkout.' },
].map((original) => ({
  original,
  v2: edition(original, '2.0', V2_BLURBS),
  v3: edition(original, '3.0', V3_BLURBS),
}));

export const V2_SITE_PAGES: SitePageLink[] = SALES_PAGE_EDITIONS.map(({ v2 }) => v2);
export const V3_SITE_PAGES: SitePageLink[] = SALES_PAGE_EDITIONS.map(({ v3 }) => v3);
