import type { PageContent } from '../types';

const page: PageContent = {
  path: '/revenue-math-v3',
  label: 'The Math 3.0',
  eyebrow: 'The arithmetic · 3.0',
  h1: 'From One Answered Call to a Second Instructor.',
  lede:
    'Most return-on-investment pages jump from “calls answered” straight to a revenue figure. This one climbs a rung at a time and labels who controls each rung, so you can see exactly where our job ends and your school’s begins.',
  chips: ['Seven rungs', 'Who controls each one', 'Your numbers replace ours'],
  seoTitle: 'Revenue Math 3.0 — From an Answered Call to a Second Instructor',
  seoDescription:
    'Climb the arithmetic from one answered call to trials, members, revenue and a staffing decision, with every step labelled by who controls it. Illustrative figures you replace with your own.',
  edition: {
    originalPath: '/revenue-math',
    previousEditionPath: '/revenue-math-v2',
    bookingTitle: 'Bring a Number for Each Rung',
    bookingBody:
      'Your tuition, how long members stay, your trial conversion and last month’s call log. We’ll climb the ladder with your figures on the free diagnosis call.',
  },
  blocks: [
    {
      kind: 'prose',
      body:
        'Owners usually see two numbers and nothing in between: the calls their phone shows as missed, and the revenue they made last month. The ladder fills in the space between them — every step a call would have climbed, from a conversation to a decision like hiring the instructor who lets you stop teaching every evening. At each rung, one question keeps the arithmetic honest: who actually controls this step?',
    },
    {
      kind: 'steps',
      title: 'The ladder, one rung at a time',
      intro: 'An illustrative school and one month of enquiries. Every number is an assumption for you to replace.',
      items: [
        {
          label: 'Rung 1',
          title: 'Calls arrive when nobody can answer',
          body:
            'Say 20 new-enquiry calls a month land during classes or after close. Who controls it: nobody, yet. That is the gap. Your real count comes from your own call log.',
        },
        {
          label: 'Rung 2',
          title: 'Every one of them gets a real answer',
          body:
            '20 conversations instead of 20 voicemails. Who controls it: us. This rung is the service itself — answered in your school’s name, from your approved information, with a trial invitation on every call.',
        },
        {
          label: 'Rung 3',
          title: 'Some conversations become booked trials',
          body:
            'If half are genuine prospects who accept a time, that is 10 trials. Who controls it: shared. We make the invitation every time; whether a caller wants a trial is up to them.',
        },
        {
          label: 'Rung 4',
          title: 'Some booked trials reach the mat',
          body:
            'If 7 of the 10 turn up, that is 7 first visits. Who controls it: shared. Confirmations and reminders are ours. The timetable, the weather and the welcome are not.',
        },
        {
          label: 'Rung 5',
          title: 'Some visits become members',
          body:
            'If your instructors convert 3 of the 7, that is 3 new members. Who controls it: you. This is your coaching, your offer and your follow-up — the most important rung, and one nobody can honestly promise you.',
        },
        {
          label: 'Rung 6',
          title: 'Members become revenue over the months they stay',
          body:
            'At $150 a month for an average of 14 months, each is worth about $2,100 — $6,300 for the three, before grading fees, kit and the sibling who follows. Who controls it: you. Retention is your school’s craft.',
        },
        {
          label: 'Rung 7',
          title: 'Revenue becomes a decision',
          body:
            'Hold that pace for a year and the added income starts to look like part of an instructor’s wage, a second evening off a week, or the deposit on new mats. Who controls it: you — and only if every rung beneath it holds.',
        },
      ],
    },
    {
      kind: 'rows',
      title: 'The same month, summarised',
      items: [
        { left: 'Calls landing in the gap', right: '20', note: 'from your call log' },
        { left: 'Answered with a real response', right: '20', note: 'our job' },
        { left: 'Trials booked', right: '10', note: 'shared' },
        { left: 'First visits', right: '7', note: 'shared' },
        { left: 'New members', right: '3', note: 'your instructors' },
        { left: 'Their tuition over an average membership', right: '$6,300', note: '3 × $150 × 14 months · your retention', strong: true },
      ],
      footnote:
        'Illustrative figures, not MatBoss results and not an industry average. Trial, attendance and conversion rates in particular vary widely between schools. Replace every one with your own.',
    },
    {
      kind: 'points',
      title: 'Three checks before you trust the top of the ladder',
      columns: 1,
      items: [
        {
          title: 'Halve every assumption',
          body:
            'Cut the trial rate, attendance and conversion in half and climb again. If the top rung still matters at your tuition, the case is robust. If it collapses to almost nothing, the decision rests on optimism, and you should know that before paying for anything.',
        },
        {
          title: 'Count rung 4 honestly',
          body:
            'Most owners count trials booked and skip trials attended. If attendance is your weakest rung, answering more calls feeds a leak further up the ladder. Fix the welcome as well as the phone.',
        },
        {
          title: 'Ask where any promise stops',
          body:
            'When anyone shows you a revenue figure, ask which rung they stopped at. We promise rung 2 and share rungs 3 and 4. Everything above belongs to your mat, and the ladder only works if everyone treats it that way.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'red',
      title: 'Where our promise ends',
      body:
        'We answer, invite, confirm and remind. We will not promise rungs 5, 6 or 7, because they are decided on your mat by your instructors. Anyone who guarantees you enrollments is promising your coaching on your behalf.',
    },
    {
      kind: 'cta',
      title: 'Find Your Weakest Rung',
      body:
        'Bring your tuition, how long members usually stay and last month’s call log. We’ll climb the ladder with your numbers and find the rung that is really costing you — it isn’t always the phone.',
      primary: { href: '#booking', label: 'Climb My Ladder' },
      link: { to: '/keeps-your-front-desk-v3', label: 'Who owns the rungs inside your school' },
    },
  ],
};

export default page;
