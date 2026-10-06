import type { PageContent } from './types';

const revenueMath: PageContent = {
  path: '/revenue-math',
  label: 'The Math Nobody Runs',
  eyebrow: 'The arithmetic, in your currency',
  h1: 'The Math Nobody Runs On Their Own Phone Line',
  lede:
    'Most owners can tell you what their software costs to the dollar. Almost none can tell you what their phone costs, because the phone does not send an invoice — it just quietly sends families somewhere else. This page is a calculator, not a claims page. You supply the numbers.',
  chips: ['Your tuition', 'Your retention', 'Your missed calls', 'No invented benchmarks'],
  seoTitle: 'The Math Nobody Runs — What A Missed Call Costs Your School',
  seoDescription:
    'Work out what missed calls cost your martial arts school using your own tuition, retention and conversion numbers. An interactive calculator, not a page of invented statistics.',
  faq: [
    {
      question: 'What is a martial arts student worth?',
      answer:
        'Monthly tuition multiplied by how many months they stay, plus the testing fees, gear, camps and the sibling who joins six months later. We do not publish an average because yours is the only one that decides anything — put your tuition and your retention into the calculator and it will tell you.',
    },
    {
      question: 'Why will you not just tell me the answer?',
      answer:
        'Because a number I assert is a number you can dismiss, and honestly because we have not measured your school. The calculator hands you the inputs so the conclusion is yours. It also means nobody can accuse us of inventing a statistic, which matters in an industry this small.',
    },
    {
      question: 'Is this a projection of what MatBoss will earn me?',
      answer:
        'No, and we will not give you one. We do not guarantee enrollments, revenue or retention — nobody can honestly guarantee those, because they depend on your instructors, your pricing and your retention. We guarantee the things we control, and those are listed on the pricing page.',
    },
  ],
  blocks: [
    {
      kind: 'prose',
      body:
        'Two numbers decide whether this is worth doing. The first is what one student is worth to you over their whole membership, which most owners underestimate. The second is how many calls ring out during the hours you cannot answer, which most owners have never counted. Get those two numbers and the rest is multiplication.',
    },
    {
      kind: 'widget',
      widget: 'revenue-calculator',
      title: 'Run it with your numbers',
      intro:
        'Defaults are filled in so the panel is not empty. Overwrite every one of them — particularly the last, which is the only number in here that is a judgement rather than a fact.',
    },
    {
      kind: 'rows',
      title: 'The pieces that get left out of the sum',
      intro:
        'When owners price a student they usually use tuition only. Here is what is actually in the drawer.',
      items: [
        { left: 'Monthly tuition', right: 'Your rate', note: 'the obvious one' },
        { left: 'Months retained', right: 'Your average', note: 'the multiplier most people guess low on' },
        { left: 'Grading and belt testing fees', right: 'Per student, per year', note: 'real revenue, usually omitted' },
        { left: 'Gear, uniform, pads', right: 'At signup and at gradings', note: 'often the first-month margin' },
        { left: 'Camps, parties, seminars', right: 'Seasonal', note: 'belongs to the family you already have' },
        { left: 'The sibling', right: 'A second membership', note: 'the compounding one, and the reason a single recovered family is worth more than it looks' },
      ],
      footnote:
        'No industry averages are claimed anywhere on this page. Every figure is either your own input or plainly labelled as illustrative.',
    },
    {
      kind: 'points',
      title: 'Three ways to price the same leak',
      intro:
        'Same arithmetic, three different frames. Use whichever one lands with the person holding the chequebook — sometimes that is a spouse, and the payroll frame is the one that works there.',
      items: [
        {
          title: 'Against the ad spend you already paid',
          body:
            'You are buying leads now. If a fifth of the calls those leads generate ring out, part of that budget is not underperforming — it is being thrown away at the door. The cheapest growth available to you is answering the phone you already made ring.',
        },
        {
          title: 'Against the front-desk wage',
          body:
            'An evening part-timer covering 5pm to 9pm, five days a week, is a payroll line — plus training, plus holiday cover, plus the month she leaves — and she still goes home at nine, does not work Sundays, and cannot cover Saturday morning. Compare the two costs honestly on the same page. (Illustrative, and local wages vary widely.)',
        },
        {
          title: 'Against one student',
          body:
            'The frame that closes most often. Not “a monthly subscription” but “one-fifth of one student” or “one recovered enrollment covers the year.” If the whole first year costs less than one member, the argument is over — and if it does not, we should be having a different conversation.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'red',
      title: 'The one-sentence version',
      body:
        'Your busiest call hour and your least available hour are the same hour. Everything above is just what that collision costs, expressed in your numbers rather than mine.',
    },
    {
      kind: 'checklist',
      title: 'What to bring to the diagnosis call',
      intro: 'Thirty minutes is enough if you have these four things to hand.',
      items: [
        'Your phone log for the last two weeks, or access to it while we talk.',
        'Your current monthly tuition per student, and roughly how long students stay.',
        'Roughly what you spend on ads or lead generation in a month.',
        'Who answers the phone between 5pm and 9pm on a Tuesday — including the honest answer of “nobody.”',
      ],
    },
    {
      kind: 'cta',
      title: 'Let’s put real numbers on it',
      body:
        'The free 30-minute Leakage Diagnosis Call is where we do this arithmetic against your actual figures rather than the illustrative ones above. You will leave with a number either way — including the possibility that the number is small and you should wait.',
      link: { to: '/objections', label: 'Still not sure? Straight answers' },
    },
  ],
};

export default revenueMath;
