import type { PageContent } from '../types';

const page: PageContent = {
  path: '/pricing-v2', label: 'Pricing 2.0',
  eyebrow: 'The offer · 2.0',
  h1: '$197 a Month. Give It a Job Worth Paying For.',
  lede: 'Choose the enrollment work your school needs handled, check that MatBoss fits, and know the full first payment before you begin. US setup is $119 once; the first payment is $316.',
  chips: ['$316 first payment', '$197/month thereafter', 'Month to month'],
  seoTitle: 'MatBoss Pricing 2.0 — $197 Monthly, $119 Setup, $316 to Start',
  seoDescription: 'See MatBoss US pricing, what the enrollment service covers, regional payment options and how to decide whether the work is worth the monthly fee.',
  edition: { originalPath: '/pricing', bookingTitle: 'Check the Fit Before You Pay', bookingBody: 'The diagnosis call is free. Bring the enrollment task you want handled and the software your school uses.' },
  blocks: [
    { kind: 'rows', title: 'The US price, including the first payment', items: [
      { left: 'Enrollment automation subscription', right: '$197/month' },
      { left: 'One-time setup', right: '$119' },
      { left: 'First month plus setup', right: '$316', strong: true },
      { left: 'Following monthly payments', right: '$197', note: 'Continues until cancelled under the service terms.' },
    ], footnote: 'Checkout collects setup and the first month together. Review your scope, billing details and terms before completing payment.' },
    { kind: 'cta', title: 'Ready to Put the Agreed Plan in Place?', body: 'Continue to the existing secure US checkout to enter your academy details and review payment. If the scope is still unclear, use the free diagnosis below first.', primary: { href: '/checkout', label: 'Continue to US Checkout' }, link: { to: '/pricing-and-launch-v2', label: 'Check launch readiness' } },
    { kind: 'points', title: 'Buy the work your school needs done', intro: 'We map the enquiry-to-enrollment journey with you, configure the agreed workflows and provide ongoing tuning and support.', items: [
      { title: 'Give incoming interest a next step', body: 'For schools with a phone coverage gap, discuss routine enquiry handling and the route into a suitable trial. Confirm the booking or staff handoff supported by your setup before relying on it.' },
      { title: 'Keep booked trials moving toward attendance', body: 'Confirmations, reminders and no-show recovery address the work between choosing a class and arriving for it. Agree the timing, message content and stopping rules so the sequence fits your school.' },
      { title: 'Follow up after the trial', body: 'A visit should have an agreed next step. Configure the relevant follow-up around your enrollment process, while leaving personal membership conversations with your team.' },
      { title: 'Keep the setup useful as the school changes', body: 'Schedules, offers and recurring questions change. Ongoing tuning and support keep the agreed workflow under review. Additional campaigns or custom work need an explicit scope rather than an assumption that every request is included.' },
    ] },
    { kind: 'prose', body: 'You can buy software and run it yourself, extend staff coverage, or improve the process you already have. Each is a reasonable option in the right school. Compare the responsibility each option actually covers: configuration, daily handling, exceptions and maintenance. MatBoss earns its place when the work it takes on is worth more to you than the cost and attention it requires.' },
    { kind: 'callout', tone: 'gold', title: 'A low price cannot rescue the wrong purchase', body: 'If your classes cannot accept students, your enquiry volume is tiny or nobody can handle the personal follow-up, resolve that constraint first. When you have an identifiable gap and room to benefit, the monthly fee has a job you can evaluate.' },
    { kind: 'rows', title: 'Pay in the currency used by your school', intro: 'Regional card checkout prices currently configured on this site. Each first payment includes setup and the first month.', items: [
      { left: 'United States', right: '$316 first · $197/month', note: '$119 setup' },
      { left: 'United Kingdom', right: '£316 first · £197/month', note: '£119 setup' },
      { left: 'Euro region', right: '€316 first · €197/month', note: '€119 setup' },
      { left: 'Australia', right: 'A$546 first · A$278/month', note: 'A$268 setup' },
      { left: 'Canada', right: 'C$441 first · C$275/month', note: 'C$166 setup' },
    ], footnote: 'Choose the appropriate regional checkout below and review its final payment details. Prices in different currencies are separate regional offers.' },
    { kind: 'cta', title: 'Choose Your Checkout', body: 'Use US checkout here, or select your regional or PayPal option from the payment links below. The payment step shows the methods available for your purchase.', primary: { href: '/checkout', label: 'US Checkout — $316 to Start' }, link: { to: '/revenue-math-v2', label: 'Check my break-even first' } },
    { kind: 'links', title: 'Regional and PayPal Payment Options', items: [
      { to: '/uk-pricing', label: 'United Kingdom · GBP' },
      { to: '/eu-pricing', label: 'Euro region · EUR' },
      { to: '/au-pricing', label: 'Australia · AUD' },
      { to: '/ca-pricing', label: 'Canada · CAD' },
      { to: '/paypal', label: 'US PayPal' },
      { to: '/uk-paypal', label: 'UK PayPal' },
    ] },
  ],
};
export default page;
