import type { PageContent } from '../types';

const page: PageContent = {
  path: '/pricing-and-launch-v2', label: 'Pricing & Launch 2.0',
  eyebrow: 'From decision to working coverage · 2.0',
  h1: 'A Launch Date Needs More Than a Payment Receipt.',
  lede: 'Get clear on the scope, the information and the approval that make your school ready. Then launch the smallest useful workflow that has been tested all the way through.',
  chips: ['Know the first payment', 'Agree the launch scope', 'Approve the working result'],
  seoTitle: 'Pricing & Launch 2.0 — What Makes Your School Ready to Go Live',
  seoDescription: 'Understand MatBoss setup costs, school inputs, booking dependencies and launch checks. Plan a useful first deployment with clear responsibilities.',
  edition: { originalPath: '/pricing-and-launch', bookingTitle: 'Bring Your Timetable and the Date That Matters', bookingBody: 'We’ll identify the launch dependencies and discuss a realistic window during your free diagnosis call.' },
  blocks: [
    { kind: 'prose', body: 'You want this running before the next intake, but “as soon as possible” gives nobody a plan. A timetable that still needs approval, an unclear trial offer or a booking connection that has not been checked can all hold up a launch. Finding those dependencies early is how you move quickly without making the first caller your test.' },
    { kind: 'rows', title: 'Put the payment and the work on the same page', intro: 'The US checkout collects the first month and setup together.', items: [
      { left: 'First month', right: '$197' },
      { left: 'One-time setup', right: '$119' },
      { left: 'Initial payment', right: '$316', strong: true },
      { left: 'Ongoing subscription', right: '$197/month', note: 'Continues until cancelled under the service terms.' },
    ], footnote: 'Payment is taken through checkout, not deferred automatically until go-live. Confirm the agreed scope and delivery window before paying; regional checkout pages show their own prices.' },
    { kind: 'points', title: 'Two sides of a workable setup', items: [
      { title: 'Your school supplies the decisions', body: 'The current timetable, who each program is for, the trial offer, the policy on quoting prices and the person who receives exceptions. Your front desk can contribute the questions callers actually ask. One school contact approves the final version.' },
      { title: 'We turn those decisions into the workflow', body: 'We configure the conversation, arrange the booking or staff handoff and run test enquiries. The setup work is making your school’s rules usable, including what happens when a request falls outside them.' },
    ] },
    { kind: 'steps', title: 'Use readiness checks to keep the launch moving', items: [
      { label: 'Scope', title: 'Choose one useful starting job', body: 'Perhaps your immediate need is after-hours enquiries. Perhaps it is confirmations and reminders for trials you already book. Agree the first workflow explicitly. Requests for additional campaigns or unusual integrations need their own scope and timing.' },
      { label: 'Connection', title: 'Check how the result reaches your school', body: 'Verify what your booking software supports. If a direct connection needs longer, discuss a staff-confirmed request as the initial route. That is useful only if a named person can complete it and the caller understands the booking is pending.' },
      { label: 'Rehearsal', title: 'Run the ordinary enquiry and the awkward one', body: 'Check the greeting, approved answers, suitable class times and exception handling. Follow the information into the calendar or staff inbox. Correct the failed checks and run them again before asking you to approve launch.' },
      { label: 'Release', title: 'Agree the switch and the first review', body: 'Confirm the routing change, who is available if something needs attention and when the first live conversations will be reviewed. A specific launch window follows from completed checks and the work still outstanding.' },
    ] },
    { kind: 'callout', tone: 'red', title: 'Use your real calendar to set the pace', body: 'An open day, a new beginner course or a staff holiday can give the project a useful target. Leave time to test before that event. If the required connection cannot be ready, choose a workable smaller scope or a later date together.' },
    { kind: 'checklist', title: 'You are ready when these answers are clear', items: [
      'What will the first version handle?',
      'Who has approved the school information?',
      'Where will bookings and exceptions arrive?',
      'What still depends on your software or phone provider?',
      'Who signs off on the test results?',
      'What are the first payment, ongoing cost and agreed launch window?',
    ] },
    { kind: 'cta', title: 'Turn “Soon” Into a Workable Launch Plan', body: 'Bring the timetable you use today and the event you want coverage for. We’ll work out what can be ready and what needs checking first.', primary: { href: '#booking', label: 'Plan My Launch' }, link: { to: '/first-30-days-v2', label: 'How the first month is evaluated' } },
  ],
};
export default page;
