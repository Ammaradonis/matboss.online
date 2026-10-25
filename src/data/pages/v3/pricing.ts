import type { PageContent } from '../types';

const page: PageContent = {
  path: '/pricing-v3',
  label: 'Pricing 3.0',
  eyebrow: 'The offer · 3.0',
  h1: 'You Already Pay for Phone Coverage. Compare What You Get.',
  lede:
    'Every school covers its phone somehow: voicemail, the owner’s own mobile, someone at home, a part-time hire, an answering service. Each one costs something — money, evenings, or the families who hang up. Put them side by side, then decide what $197 a month is worth to your school.',
  chips: ['$316 first payment (US)', '$197/month thereafter', 'Regional and PayPal options'],
  seoTitle: 'Pricing 3.0 — MatBoss Against Every Other Way to Cover Your Phone',
  seoDescription:
    'Compare voicemail, your own mobile, family at home, a part-time hire and an answering service with MatBoss at $197 a month plus $119 setup (US). Regional and PayPal checkout options.',
  edition: {
    originalPath: '/pricing',
    previousEditionPath: '/pricing-v2',
    bookingTitle: 'Compare Your Current Coverage for Free',
    bookingBody:
      'Book the free diagnosis call before paying. Bring your call log and we’ll tell you plainly whether MatBoss beats what you already have.',
  },
  blocks: [
    {
      kind: 'prose',
      body:
        'The usual way to judge a monthly fee is against having nothing. But no school has nothing. Someone or something already deals with the calls that arrive during class and after close, and every option sends a bill — some in money, some in evenings, some in families who never call back. The fair comparison is option against option, judged at the moment it matters: a weekday evening with every instructor on the mat.',
    },
    {
      kind: 'points',
      title: 'Six ways schools cover the phone',
      intro: 'The same questions for each: what it costs, which hours it really covers, and what it misses.',
      items: [
        {
          title: 'Voicemail',
          body:
            'Costs nothing on a statement. Covers every hour, in theory. Misses most of the callers who hang up rather than leave a message — and nobody ever reports that loss.',
        },
        {
          title: 'Your own mobile',
          body:
            'Costs nothing in money. Covers the moments you can step away. Misses every call while you teach, and the evening you hoped to have back. A callback at 9:30pm rarely reaches a parent at the moment they decided to ring.',
        },
        {
          title: 'Someone at home',
          body:
            'Costs nothing in money and plenty in goodwill. Covers the hours they happen to be free. Misses anything that needs your timetable to hand, and the evenings of someone who never signed up to be a receptionist.',
        },
        {
          title: 'A part-time desk hire',
          body:
            'Costs a wage, plus training and cover. Covers the hours they work, with real warmth and judgement. Misses the time after they leave, their breaks, and every call while they are helping someone at the counter.',
        },
        {
          title: 'An answering service',
          body:
            'Usually charged per call or per minute, across long hours. Before you buy one, ask whether they know your kids’ classes from your adult classes, whether they can book a trial into your timetable, and who updates them when it changes.',
        },
        {
          title: 'MatBoss',
          body:
            '$197 a month and $119 setup in the US. Covers the hours you choose, in your school’s name, saying it is an AI. Books or requests trials, sends confirmations and reminders, records every call. Misses the welcome at the door and the conversations that keep a family — those stay with your people.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'red',
      title: 'The cheapest option on paper is usually the one already in use',
      body:
        'Voicemail and your own mobile never appear on a statement, which is exactly why their cost is so easy to ignore. Before you compare any fee, count what your current option misses: the calls in the hours nobody can answer, and what one new member is worth to you.',
    },
    {
      kind: 'rows',
      title: 'The price, in full',
      items: [
        { left: 'Monthly subscription', right: '$197' },
        { left: 'One-time setup', right: '$119' },
        { left: 'First payment at checkout', right: '$316', strong: true },
        { left: 'Each month after', right: '$197', note: 'Continues until cancelled under the service terms.' },
      ],
      footnote:
        'Checkout takes the setup fee and the first month together. Read the scope, billing details and service terms, including the notice needed to cancel, before completing payment.',
    },
    {
      kind: 'cta',
      title: 'Ready to Put It on Your Line?',
      body:
        'Continue to the secure US checkout to enter your academy details and review the first payment. Paying in another currency, or by PayPal? Those options are below.',
      primary: { href: '/checkout', label: 'Continue to US Checkout' },
      link: { to: '/revenue-math-v3', label: 'Climb the math before you pay' },
    },
    {
      kind: 'rows',
      title: 'The same offer in your currency',
      intro: 'Each first payment includes setup and the first month.',
      items: [
        { left: 'United States', right: '$316 · then $197/month', note: '$119 setup' },
        { left: 'United Kingdom', right: '£316 · then £197/month', note: '£119 setup' },
        { left: 'Euro region', right: '€316 · then €197/month', note: '€119 setup' },
        { left: 'Australia', right: 'A$546 · then A$278/month', note: 'A$268 setup' },
        { left: 'Canada', right: 'C$441 · then C$275/month', note: 'C$166 setup' },
      ],
      footnote:
        'Separate regional offers in local currency. Check the final amount on the checkout page for your region before paying.',
    },
    {
      kind: 'links',
      title: 'Regional and PayPal Checkout',
      items: [
        { to: '/uk-pricing', label: 'United Kingdom · GBP' },
        { to: '/eu-pricing', label: 'Euro region · EUR' },
        { to: '/au-pricing', label: 'Australia · AUD' },
        { to: '/ca-pricing', label: 'Canada · CAD' },
        { to: '/paypal', label: 'US PayPal' },
        { to: '/uk-paypal', label: 'UK PayPal' },
      ],
    },
  ],
};

export default page;
