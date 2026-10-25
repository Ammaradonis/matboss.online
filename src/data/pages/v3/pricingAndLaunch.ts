import type { PageContent } from '../types';

const page: PageContent = {
  path: '/pricing-and-launch-v3',
  label: 'Pricing & Launch 3.0',
  eyebrow: 'Choosing your launch window · 3.0',
  h1: 'Launch in the Quiet Weeks. Be Settled Before the Wave.',
  lede:
    'Most schools have a few weeks a year when the phone rings hardest, and those are the worst weeks to start answering it a new way. Use your own sign-up dates to pick a window with room to test, settle and adjust before the busy weeks arrive.',
  chips: ['Plan from your own sign-up dates', 'Test while it’s quiet', 'First payment known upfront'],
  seoTitle: 'Pricing & Launch 3.0 — Choose the Right Weeks to Go Live',
  seoDescription:
    'Plan your MatBoss launch around your school’s calendar — enrollment peaks, gradings, camps and quiet weeks — and see the first payment before you choose a date.',
  edition: {
    originalPath: '/pricing-and-launch',
    previousEditionPath: '/pricing-and-launch-v2',
    bookingTitle: 'Bring Last Year’s Sign-Up Dates',
    bookingBody:
      'Or just your best guess at your busy weeks. On the free diagnosis call we’ll find your next good launch window and work back from it.',
  },
  blocks: [
    {
      kind: 'prose',
      body:
        'Ask owners when their phone is busiest and most will guess. Ask them to open last year’s list of new sign-ups and the answer is usually sitting there: a cluster after New Year, another when schools go back, smaller bumps after a grading or a demo at a local event. Your year has waves. Starting a new way of answering the phone in the middle of one means its first week is your busiest week — exactly when you have the least time to listen to calls and fix what needs fixing.',
    },
    {
      kind: 'callout',
      tone: 'gold',
      title: 'Find your own waves in ten minutes',
      body:
        'Export last year’s new members by the week they joined. Circle the three busiest weeks. Your launch window is the quietest stretch that ends at least two weeks before the first circle. That one rule beats any general advice about seasons, including the list below.',
    },
    {
      kind: 'steps',
      title: 'A school year, seen through the phone',
      intro: 'Common patterns in many schools. Yours may differ — trust your own sign-up dates over this list.',
      items: [
        {
          label: 'January',
          title: 'The resolution rush',
          body:
            'For many schools the first weeks of the year bring the heaviest run of adult and family enquiries. If that is true for you, aim to be live and settled in early December. Starting in the first week of January means learning on your busiest calls.',
        },
        {
          label: 'Spring',
          title: 'Camp and holiday questions',
          body:
            'If you run a summer camp or holiday program, parents start asking well before it opens. The weeks between the New Year rush and those questions make a useful window: real calls to learn from, without the pressure.',
        },
        {
          label: 'Summer',
          title: 'The quiet that works for you',
          body:
            'In many schools summer is slower. That makes it a good time to launch: fewer calls means fewer chances for an early mistake to reach a family, and time to review every conversation properly.',
        },
        {
          label: 'Back to school',
          title: 'The second wave',
          body:
            'When school routines restart, parents look for after-school activities. Aim to have the agent answering — and its first weeks reviewed — a fortnight before your local term begins.',
        },
        {
          label: 'After gradings',
          title: 'The photos go up',
          body:
            'Families share grading and tournament photos, and their friends ask where they train. If you grade on a regular schedule, expect small waves of your own in the days that follow.',
        },
      ],
    },
    {
      kind: 'rows',
      title: 'Count back from the first busy week',
      intro: 'Planning guidance, not a delivery promise. Your actual timeline is agreed on the diagnosis call.',
      items: [
        { left: 'Three weeks before', right: 'Decide and pay', note: 'Intake form, kickoff call, timetable and trial offer final.' },
        { left: 'Two weeks before', right: 'Build and test', note: 'Test calls on your number; you approve what it says.' },
        { left: 'Ten days before', right: 'Switch on in quiet hours', note: 'After close and weekends first, if you prefer, then class hours.' },
        { left: 'The week before', right: 'Review real calls', note: 'Read the first live conversations and adjust.' },
        { left: 'The first busy week', right: 'Settled', note: 'Answering, reviewed and already familiar to your team.', strong: true },
      ],
    },
    {
      kind: 'rows',
      title: 'What the first payment covers',
      intro: 'US checkout takes setup and the first month together, at the moment you buy.',
      items: [
        { left: 'First month', right: '$197' },
        { left: 'One-time setup', right: '$119' },
        { left: 'First payment at checkout', right: '$316', strong: true },
        { left: 'Each month after that', right: '$197', note: 'Continues until cancelled under the service terms.' },
      ],
      footnote:
        'UK, EU, Australian and Canadian prices are on the pricing page. Because the first payment is taken at checkout, buy when you are ready to start the build — not months before your window.',
    },
    {
      kind: 'checklist',
      title: 'Have these ready before your window opens',
      items: [
        'Next term’s timetable, final rather than draft.',
        'Your trial offer, written in one sentence.',
        'Holiday closures and grading dates for the next three months.',
        'The person who receives handoffs during the launch weeks, and their backup.',
        'Who will read the first week of calls, and when.',
      ],
    },
    {
      kind: 'cta',
      title: 'Pick Your Window With Us',
      body:
        'Bring last year’s sign-up dates, or your best guess at your busy weeks. We’ll find the next good launch window and list what needs to be ready by then.',
      primary: { href: '#booking', label: 'Choose My Launch Window' },
      link: { to: '/pricing-v3', label: 'See the full price and checkout' },
    },
  ],
};

export default page;
