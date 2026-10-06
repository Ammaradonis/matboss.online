import type { PageContent } from './types';

const first30Days: PageContent = {
  path: '/first-30-days',
  label: 'Your First 30 Days',
  eyebrow: 'After you sign',
  h1: 'Your First 30 Days With MatBoss',
  lede:
    'Most vendors hand you a welcome email and disappear. Here is the week-by-week version instead: what we do, what you do (very little), and exactly which numbers you will see at the end of the month — with the recordings behind each one.',
  chips: ['One form from you', 'Billing starts at go-live', 'First week reviewed with you', 'Day 30 results review'],
  seoTitle: 'Your First 30 Days With MatBoss — Week By Week',
  seoDescription:
    'What actually happens in your first month: one intake form, test calls on your number, go-live, the first week of recordings reviewed with you, and a day-30 results review.',
  faq: [
    {
      question: 'How much of my time does setup take?',
      answer:
        'One intake form covering your schedule, programs by age, pricing policy, trial offer and the parent questions your desk answers most, then a kickoff call. After that we build, test and tune it. Expect about ten minutes a week from you during the first month — mostly looking at what the agent caught.',
    },
    {
      question: 'What happens if setup takes longer than promised?',
      answer:
        'We tell you, and we make it right rather than billing you through it. Billing starts when the phone is actually being answered, and if we miss the date we said, we add time to your account. Taking setup fees from new schools while earlier schools wait to go live is a failure pattern we refuse to repeat.',
    },
    {
      question: 'What if the agent gets something wrong in the first week?',
      answer:
        'You have the recording and the transcript, so you will know before we do. We read the first week of calls together, fix what fumbled, update the script and re-test. The first week is where the agent stops being a template and starts being yours, and it is included in what you paid.',
    },
  ],
  blocks: [
    {
      kind: 'steps',
      title: 'Week by week',
      intro:
        'This is the actual sequence, not the marketing version. The only step that needs anything from you is the first one.',
      items: [
        {
          label: 'Days 1–3',
          title: 'One intake form and a kickoff call',
          body:
            'You give us your class schedule, programs by age, pricing policy, trial offer, and the questions parents ask most. We agree what the agent should say, what it should never say, and who receives what when it cannot help. That is the whole ask. If it takes more than one form and one call, we built it wrong.',
        },
        {
          label: 'Days 3–7',
          title: 'We build it and run test calls on your number',
          body:
            'Writing the call flow, setting the booking rules, choosing the voice, tuning the wording. Then we run scripted scenarios before launch: a nervous adult beginner, a parent asking whether classes help with focus, price asked three different ways, a cancellation, a birthday party enquiry, a spam call. You hear it before any parent does.',
        },
        {
          label: 'Go live',
          title: 'Your number is forwarded and billing starts here',
          body:
            'Not at signature — at go-live, when the phone is actually being answered. If a full software integration needs longer than launch, we go live anyway with the agent passing caller details to your front desk, and add the connector afterwards. Being covered this week beats being perfect next month.',
        },
        {
          label: 'Week 1',
          title: 'Every call reviewed, script tightened',
          body:
            'We read your first week of transcripts together. Anything that fumbled gets fixed and re-tested, and you get the recordings worth hearing — including the ones that would otherwise have been voicemails you never knew about.',
        },
        {
          label: 'Week 2',
          title: 'Your first real numbers',
          body:
            'Calls answered. Calls caught outside your staffed hours. Trials booked. Confirmations sent. No-shows rebooked. For most owners this is the first time they have ever seen their own after-hours call volume, and it is usually higher than they expected.',
        },
        {
          label: 'Week 3',
          title: 'The proactive catch',
          body:
            'Something we noticed in your calls that you did not ask about, fixed and reported. A question the agent kept getting wrong. A program nobody was asking about. A time slot that keeps coming up. This is the week owners usually stop thinking of it as software.',
        },
        {
          label: 'Day 30',
          title: 'The results review',
          body:
            'Calls answered, after-hours caught, trials booked, no-shows rebooked, and the recordings behind each number. And only then — after the numbers are on the table — a conversation about whether to add anything else.',
        },
      ],
    },
    {
      kind: 'points',
      title: 'What lands in your week, and when',
      intro:
        'Owners read texts, not dashboards. So that is the delivery mechanism.',
      items: [
        {
          title: 'The weekly message',
          body:
            'One short message: calls answered, after-hours calls caught, trials booked, no-shows rebooked. Three or four numbers and a line about anything unusual. If you want the detail, it is behind a link — most weeks you will not open it.',
        },
        {
          title: 'Anything urgent, immediately',
          body:
            'A complaint, a cancellation, a safeguarding question, a parent who needs a person: you or your front desk get a text the moment the call ends, with the caller’s details and what was said.',
        },
        {
          title: 'The full transcripts, on demand',
          body:
            'Every call recorded and transcribed so you can check any of it. Search your own calls for the question you keep getting asked and you will know what to put on the website next.',
        },
        {
          title: 'The day-30 review',
          body:
            'A scheduled conversation with the numbers on one page. The only agenda item is whether this is working at your school — and if it is not, what we change.',
        },
      ],
    },
    {
      kind: 'points',
      title: 'The two weeks after you pay are the ones that decide it',
      intro:
        'This is the window where buyers get quiet and cancel. We plan for it deliberately.',
      items: [
        {
          title: 'Onboarding booked immediately, not eventually',
          body:
            'Your setup call is booked before you close the tab, not “someone will reach out.” A vague first week is how a new client starts wondering whether they made a mistake.',
        },
        {
          title: 'Something answering within days',
          body:
            'Even a partial build beats silence. You will see it working before the invoice feels real.',
        },
        {
          title: 'One captured lead, sent to you personally',
          body:
            'The first time the agent books something after hours, you get that specific call: “someone booked a trial tonight at 8:42pm while you were teaching the adult class.” That moment is the one that ends the doubt, and it usually happens inside the first fortnight.',
        },
        {
          title: 'The wobble, named in advance',
          body:
            'Somewhere around week two you will have a moment of “did I need this?” It is normal. Then it will catch a call at ten at night and you will stop wondering. If it has not caught anything by day 30, we will be the ones raising it.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'red',
      title: 'What we need from you to make this work',
      body:
        'Two things, honestly. Ten minutes in week one, and somebody who will actually look at the call log once a week. If nobody is going to look, tell me that on the diagnosis call — it changes my recommendation, because a system nobody reads stops improving and I would rather not sell you that.',
    },
    {
      kind: 'checklist',
      title: 'What you will be able to answer at day 30',
      intro: 'If we cannot answer these for your school, the first month failed and we will say so.',
      items: [
        'How many calls came in after your staffed hours last month.',
        'How many of those were answered, and how many would have been voicemails before.',
        'How many trials were booked directly off the phone.',
        'How many booked trials were confirmed, reminded and — where needed — rebooked.',
        'What parents keep asking that your website does not answer yet.',
        'What the honest cost per recovered enrolment looks like at your tuition.',
      ],
    },
    {
      kind: 'cta',
      title: 'Ask what day 31 looks like',
      body:
        'If you want the version of this with the awkward parts left in — the failures, the refund conversations, the schools we told to wait — bring those questions to the diagnosis call. Thirty minutes, free, and the answer might be that you do not need us yet.',
      link: { to: '/pricing-and-launch', label: 'Pricing and go-live windows' },
    },
  ],
};

export default first30Days;
