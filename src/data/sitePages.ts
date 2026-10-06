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
