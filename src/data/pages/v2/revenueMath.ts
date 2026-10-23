import type { PageContent } from '../types';

const page: PageContent = {
  path: '/revenue-math-v2', label: 'The Math 2.0',
  eyebrow: 'The buying calculation · 2.0',
  h1: 'What Has to Be True for This to Pay for Itself?',
  lede: 'Start with a break-even target you can check. Work backwards from the cost, use the money a member actually contributes, and keep expected lifetime revenue separate from cash collected this month.',
  chips: ['Count contribution', 'Include setup', 'Allow for uncertainty'],
  seoTitle: 'Revenue Math 2.0 — A Checkable MatBoss Break-Even Calculation',
  seoDescription: 'Calculate a practical break-even target for enrollment automation. Separate revenue, contribution, cash timing and genuinely additional memberships.',
  edition: { originalPath: '/revenue-math', bookingTitle: 'Bring Your Tuition and Your Costs', bookingBody: 'We’ll work through the arithmetic with your figures on the free diagnosis call. Estimates are fine as long as we label them.' },
  blocks: [
    { kind: 'prose', body: 'A new member paying $170 a month does not put $170 of extra profit in your pocket. Payment fees, any extra coaching time and other costs attributable to that membership come first. Equally, a student who might stay a year does not pay that whole year today. A buying decision gets much clearer when those two distinctions stay visible.' },
    { kind: 'rows', title: 'An example you can replace with your own figures', intro: 'Illustrative US calculation. These are assumptions for understanding the method, not measured school results.', items: [
      { left: 'Monthly tuition collected per additional member', right: '$170' },
      { left: 'Additional monthly cost to serve that member', right: '$40', note: 'Include the costs that change when this person joins.' },
      { left: 'Monthly contribution per member', right: '$130', strong: true },
      { left: 'MatBoss monthly fee', right: '$197' },
      { left: 'Ongoing monthly break-even', right: '2 additional active members', note: '$197 ÷ $130 = 1.52; round up to whole members.' },
      { left: 'First payment, including $119 setup', right: '$316' },
      { left: 'First-payment equivalent', right: '3 member-months', note: '$316 ÷ $130 = 2.43; this does not promise same-month payback.' },
    ], footnote: 'Contribution here means tuition collected minus additional costs to serve the member, before allocating existing fixed overhead. Use your own costs and allow for discounts, refunds, attendance limits and collection timing.' },
    { kind: 'points', title: 'Three checks keep the answer useful', columns: 1, items: [
      { title: 'Would these members have joined anyway?', body: 'An enrollment touched by the agent is not automatically an additional enrollment. Track the enquiry source, the gap it covered and the eventual result. Where you cannot establish the difference, treat it as uncertain rather than claiming the full tuition as recovered revenue.' },
      { title: 'Can your class take another member?', body: 'If the beginner class has room, an extra student may add little delivery cost. If that student triggers another instructor or class, the calculation changes. Check the capacity of the actual program the enquiry would join.' },
      { title: 'When does the money arrive?', body: 'Your service payment and membership collections may happen on different dates. Budget for setup and the first month before assuming any return. A plausible annual benefit still needs to fit this month’s cash position.' },
    ] },
    { kind: 'callout', tone: 'gold', title: 'Two active members does not mean two new members every month', body: 'In the example, two genuinely additional members contributing $130 each provide $260 while both remain active and paying. That covers the $197 recurring fee for those months. If one leaves, the calculation changes. Membership duration matters, but it should be observed rather than assumed indefinitely.' },
    { kind: 'prose', body: 'Time saved belongs in the decision too. Keep it on a separate line. Two hours returned to the owner can make the service worthwhile without reducing payroll by a dollar. If that time becomes more paid coaching or replaces an actual expense, count the financial effect you can substantiate. If it becomes an evening at home, name that benefit honestly instead of dressing it up as cash.' },
    { kind: 'checklist', title: 'Run a cautious version before the optimistic one', items: [
      'Use tuition actually collected, after discounts.',
      'Include the setup charge and any costs specific to the agreed scope.',
      'Model fewer additional enrollments and shorter retention than you hope for.',
      'Keep calls, booked trials, attendance and paid memberships in separate columns.',
      'Choose a review date when enough enquiries have completed the journey to judge it.',
    ] },
    { kind: 'cta', title: 'Make the Decision With a Number You Trust', body: 'Bring your own figures. We’ll identify the break-even target and the evidence needed to tell whether your school reaches it.', primary: { href: '#booking', label: 'Work Out My Break-Even' }, link: { to: '/pricing-v2', label: 'See the price and purchase options' } },
  ],
};
export default page;
