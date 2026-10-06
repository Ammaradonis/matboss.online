import type { PageContent } from './types';

const pricingAndLaunch: PageContent = {
  path: '/pricing-and-launch',
  label: 'What It Costs And How Fast You’re Live',
  eyebrow: 'The number, in public',
  h1: 'What It Costs, And How Fast You’re Live',
  lede:
    'Owners are tired of booking a call to be qualified for a number. So here is the number, what the setup fee actually buys, and the honest go-live window — including the part where we cap how many schools we take in a month because each agent is built by hand.',
  chips: ['Month to month', 'Cancel anytime', 'Billing starts at go-live', 'No lock-in'],
  seoTitle: 'MatBoss Pricing And Go-Live — What It Costs, In Public',
  seoDescription:
    'MatBoss pricing in public: the monthly fee, the one-time setup and what it buys, how fast schools go live, and why onboarding capacity is genuinely capped.',
  faq: [
    {
      question: 'What does MatBoss cost?',
      answer:
        'Our published US price is $197 a month plus a one-time $119 setup fee, with regional pricing in pounds, euros, Australian and Canadian dollars. Month to month, no lock-in, cancel anytime. At most tuitions that is less than one student — and one recovered enrollment covers the year.',
    },
    {
      question: 'When does billing start?',
      answer:
        'When the phone is actually being answered, not when the paperwork is signed. If setup takes longer than we said, we tell you and we add time to your account rather than billing you through a delay.',
    },
    {
      question: 'Why is there a cap on how many schools you onboard?',
      answer:
        'Because each agent is built and tested by hand — your schedule, your programs, your pricing policy, your trial offer, your test calls. We could sell more than we can build in a month and let the delivery slip, and that is exactly the failure we refuse to repeat. So we say the real number and hold to it.',
    },
  ],
  blocks: [
    {
      kind: 'rows',
      title: 'The price',
      intro:
        'Published, not gated behind a form. Regional pricing exists so you are not paying a currency conversion on top of a subscription.',
      items: [
        { left: 'Monthly', right: '$197', note: 'US · £197 UK · €197 EU · A$278 · C$275' },
        { left: 'One-time setup', right: '$119', note: 'US · £119 UK · €119 EU · A$268 · C$166' },
        { left: 'First month total', right: '$316', note: 'setup plus the first month, then monthly' },
        { left: 'Contract', right: 'Month to month', note: 'cancel anytime, no lock-in' },
        { left: 'Billing starts', right: 'At go-live', note: 'when the phone is actually being answered' },
        { left: 'What one student covers', right: 'The whole year', note: 'at most tuitions, and then some' },
      ],
      footnote:
        'Prices shown are the current published rates for each region and are also on the pricing page with checkout. Nothing here is a projection of what the system will earn you — see the honesty note at the bottom of this page.',
    },
    {
      kind: 'points',
      title: 'What the setup fee buys',
      intro:
        'It is not an activation charge. It buys the work of learning your school, which is the part that decides whether the agent sounds like you or like a call centre.',
      items: [
        {
          title: 'Your school, loaded properly',
          body:
            'Class schedule, programs by age, pricing policy, trial offer, and the questions your front desk fields every week. One intake form, filled in once, during or right after the setup call.',
        },
        {
          title: 'Test calls on your number',
          body:
            'A nervous adult beginner. A parent asking whether classes help with focus. Somebody asking about price three different ways. A member who wants to cancel. A birthday party enquiry. A spam call. All run before launch, with you signing off on the script.',
        },
        {
          title: 'The build and the tuning',
          body:
            'Writing the call flow, setting the booking rules, choosing the voice, and adjusting the wording until it sounds like a person from your town rather than a brochure.',
        },
        {
          title: 'The first week of review, with me',
          body:
            'We read your first week of transcripts together, fix what fumbled and update the script. That is included, not an add-on, because the first week is where the agent stops being generic and starts being yours.',
        },
      ],
    },
    {
      kind: 'steps',
      title: 'How fast you go live',
      intro:
        'Speed is a selling point in itself here, but only when it does not cost quality. The short version: launch the simple thing this week, add the fancy integration later.',
      items: [
        {
          label: 'Day 1',
          title: 'One intake form and a kickoff call',
          body:
            'We collect your schedule, programs by age, pricing policy, trial offer and top parent questions, and agree what the agent should and should not say. This is the only piece of work that needs your time.',
        },
        {
          label: 'Days 2–5',
          title: 'We build it and run test calls',
          body:
            'Your agent is configured, tested against scripted scenarios, and tuned. You hear it before any parent does. Nothing goes onto a live phone line without a check, because a misquoted class time is blamed on us and costs you the family.',
        },
        {
          label: 'Go live',
          title: 'Your number is forwarded and it starts answering',
          body:
            'If a full software integration needs longer, we launch anyway — the agent takes the caller’s details and preferred time and passes them to your front desk immediately, and we add the connector after. Covered this week beats perfect next month.',
        },
        {
          label: 'Week 1',
          title: 'Recordings reviewed and script tightened',
          body:
            'We go through the first week together, fix anything that fumbled, and send you the calls worth hearing. Most schools find the agent has already caught something they would never have known about.',
        },
        {
          label: 'Day 30',
          title: 'The results review',
          body:
            'Calls answered, after-hours calls caught, trials booked, no-shows rebooked — with the recordings behind each number. Only then do we talk about adding anything else.',
        },
      ],
    },
    {
      kind: 'points',
      title: 'Why timing matters more than you think',
      items: [
        {
          title: 'Two enrolment waves carry the year',
          body:
            'January and back-to-school in late August. If setup finishes after the wave has already passed, you have paid for a year of coverage that missed its best month. That is the strongest argument for going live now rather than “after the grading.”',
        },
        {
          title: 'Every week of waiting is the same leak',
          body:
            'Not a different leak — the same one, at your numbers. If the arithmetic on the revenue page says a week costs you money, then a month of “thinking about it” costs four of those. That is the real price of delay, and it is worth checking honestly.',
        },
        {
          title: 'But do not launch into a wave unprepared',
          body:
            'Counterpoint, and a real one: do not start setup the week before your biggest intake of the year. Get it live, tested and settled before the phone gets busy, so the first heavy week is not also its first week.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'red',
      title: 'What we will not do to win your business',
      body:
        'No fake deadlines. No “price goes up Friday.” No invented scarcity. There are real constraints — one school per area, and a genuine cap on how many agents we build in a month — and those are the only ones we will ever use. One fabricated deadline would travel through every Facebook group and grading in the region inside six weeks, and it should.',
    },
    {
      kind: 'checklist',
      title: 'What we will not claim, on this page or any other',
      intro: 'Read these before you decide, because they are the claims you will hear from other vendors.',
      items: [
        'We will not guarantee enrollments, revenue or retention. Those depend on your instructors, your pricing and your retention, and nobody can honestly promise them.',
        'We will not publish an industry statistic we have not measured. If a number appears on this site and is not yours, it is labelled illustrative.',
        'We will not tell you it replaces your front desk. It covers the hours your front desk cannot.',
        'We will not promise a feature that does not exist. If you ask for something we have not built, you get a price and a delivery date, not a yes.',
        'We will not bill you for a month where the agent barely functioned. If that happens, we credit it and say so first.',
      ],
    },
    {
      kind: 'cta',
      title: 'Get a go-live date before you pay anything',
      body:
        'The free 30-minute Leakage Diagnosis Call ends with two things: an honest read on whether this pays for itself at your volume, and a real go-live date if it does. If the answer is “not yet,” you will hear that instead.',
      link: { to: '/first-30-days', label: 'What happens after you sign' },
    },
  ],
};

export default pricingAndLaunch;
