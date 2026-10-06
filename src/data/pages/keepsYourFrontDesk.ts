import type { PageContent } from './types';

const keepsYourFrontDesk: PageContent = {
  path: '/keeps-your-front-desk',
  label: 'Built Around Your Front Desk',
  eyebrow: 'Coverage, not replacement',
  h1: 'Built Around Your Front Desk, Not Instead Of It',
  lede:
    'You employ your own black belts. You are not trying to fire anybody, and you should be suspicious of anyone selling you a system that makes your staff nervous. MatBoss covers the hours no human can hold — and hands everything that needs a person straight back to a person.',
  chips: ['Keeps your staff', 'Works with your software', 'No new dashboard', 'Hands off to a human'],
  seoTitle: 'Built Around Your Front Desk — Coverage for the Hours Nobody Can Hold',
  seoDescription:
    'MatBoss is coverage for the hours no human can hold: during class, after close and on weekends. What it does, what your front desk keeps, and how the handoff works.',
  faq: [
    {
      question: 'Will MatBoss replace my front desk staff?',
      answer:
        'No. It covers the hours no human can hold — during class, after close and at weekends — and hands anything that needs a person to a person, with the caller’s details attached. Your front desk keeps the tours, the card payments, the retention conversations and the relationships. Those are the parts of the job that actually need a human, and none of them are automated.',
    },
    {
      question: 'Which software does MatBoss work with?',
      answer:
        'It works alongside the systems martial arts schools already run, including MindBody, Zen Planner, Kicksite and PushPress, as well as a shared calendar. Nothing gets ripped out and nobody has to be retrained. Where an integration is not switched on yet, the agent captures the caller’s details and preferred time and passes them to your front desk immediately, so nothing is lost while that connection is set up.',
    },
    {
      question: 'Who is MatBoss not right for?',
      answer:
        'Schools with genuine full-time front desk coverage and almost no missed calls. If somebody is answering your phone from open to close, seven days a week, and your log shows it, then you do not have this problem and we will tell you so. Come back when you open the second location.',
    },
  ],
  blocks: [
    {
      kind: 'prose',
      body:
        'The first honest thing to say is that your front desk person is not bad at phones. She is teaching the five o’clock class, because that is where she is supposed to be, and the phone rings in an empty office while she does it. Nobody in that sentence is underperforming. The problem is arithmetic: one person cannot be on the mat and at the desk in the same minute.',
    },
    {
      kind: 'points',
      title: 'The honest split',
      intro: 'Two columns, written plainly, because this is the part owners want to check first.',
      items: [
        {
          title: 'What your front desk keeps — and is better at',
          body:
            'The tour. Reading a nervous parent’s face across the counter. The conversation that keeps a family through a plateau. Card payments, uniform fitting, the stripe on a kid’s belt, the parent who needs five minutes with somebody who works here. None of that is automated and none of it should be.',
        },
        {
          title: 'What the agent covers — the hours nobody can',
          body:
            '5:15pm on a Tuesday. 9:40pm on a Saturday. Sunday afternoon when the whole week’s research happens. The fourth ring while the desk is processing a card. The call that arrives during the one class where everybody in the building is on the mat.',
        },
        {
          title: 'It answers in your staff’s words',
          body:
            'Your greeting, your program names, your pricing policy, your tone. A caller hears your school, not a call centre. We write it from the same sheet your front desk works from, and you approve every line of it.',
        },
        {
          title: 'Anything unusual goes to a person',
          body:
            'A complaint, a cancellation, a safeguarding question, a parent who wants to talk about their child specifically, a negotiation you would rather handle yourself. The agent takes the details and texts a named human immediately. It does not improvise on the things that matter.',
        },
      ],
    },
    {
      kind: 'widget',
      widget: 'front-desk-hours',
      title: 'Where the coverage actually runs out',
      intro:
        'The same week, drawn with your staffed hours and the hours parents call painted over the top. The overlap in the evening is the entire argument for this existing.',
    },
    {
      kind: 'rows',
      title: 'How it fits with what you already run',
      intro: 'Nothing below requires a migration, an export or a training day.',
      items: [
        { left: 'MindBody', right: 'Works alongside', note: 'booking handoff or front-desk confirmation' },
        { left: 'Zen Planner', right: 'Works alongside', note: 'booking handoff or front-desk confirmation' },
        { left: 'Kicksite', right: 'Works alongside', note: 'booking handoff or front-desk confirmation' },
        { left: 'PushPress', right: 'Works alongside', note: 'booking handoff or front-desk confirmation' },
        { left: 'A shared calendar', right: 'Works on day one', note: 'the fallback that always works' },
        { left: 'Your existing phone number', right: 'Forwarded to MatBoss', note: 'nothing about your line changes for callers' },
      ],
      footnote:
        'Where an integration is not live yet, we launch anyway: the agent takes the caller’s name, number and preferred time and texts them to your front desk straight away. We would rather you were covered this week than wait for a connector.',
    },
    {
      kind: 'points',
      title: 'What your week looks like afterwards',
      items: [
        {
          title: 'Nobody stops class to answer the phone',
          body:
            'The single most common complaint from owners: the phone interrupts every session. After this, it does not. The instructor stays with the class and the parent still gets a real answer.',
        },
        {
          title: 'No dashboard to learn',
          body:
            'Owners read texts, not dashboards. You get a short weekly message — calls answered, after-hours calls caught, trials booked — plus the recordings behind it if you want to hear them. Your front desk gets the full transcripts for anything that needs following up.',
        },
        {
          title: 'Your staff stop being the fallback',
          body:
            'Right now the missed calls land on whoever is nearest, usually you, usually at ten at night. Taking that off your team is the part they will notice fastest, and it is usually the part that makes them supporters of the change rather than wary of it.',
        },
        {
          title: 'You get the numbers you never had',
          body:
            'For the first time you will know how many calls came in after close, how many were caught, and how many trials came out of them. Most owners have never seen that number for their own school.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'neutral',
      title: 'The version I would not sell you',
      body:
        'If you have full-time front desk coverage and your log shows almost nothing ringing out, then this is a monthly fee that buys you nothing and I would rather not have the conversation. That is a real answer on the diagnosis call, not a line.',
    },
    {
      kind: 'cta',
      title: 'Bring your front desk into the decision',
      body:
        'If you are going to change how the phone gets answered, the person who currently answers it should hear the plan first. Bring them to the diagnosis call if you like — thirty minutes, and they will usually ask the sharpest questions in the room.',
      link: { to: '/first-30-days', label: 'See what the first month involves' },
    },
  ],
};

export default keepsYourFrontDesk;
