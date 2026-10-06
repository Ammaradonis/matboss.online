import type { PageContent } from './types';

const missedCallRecovery: PageContent = {
  path: '/missed-call-recovery',
  label: 'Missed Call Recovery',
  eyebrow: 'Problem one · the ringing phone',
  h1: 'Every Call You Miss Is a Student Training Somewhere Else',
  lede:
    'You are not losing that lead. You are donating it to the school across town that happened to pick up. This page is about the single most expensive ninety seconds in your week — and what happens to it once MatBoss answers.',
  chips: ['Answered after close', 'Answered on weekends', 'Text-back within a minute', 'Every call logged'],
  seoTitle: 'Missed Call Recovery for Martial Arts Schools',
  seoDescription:
    'Peak call time is peak class time. See what a missed call actually costs a martial arts school, what happens to it once MatBoss answers, and run the audit on your own numbers.',
  faq: [
    {
      question: 'How many calls does a martial arts school actually miss?',
      answer:
        'It depends entirely on your coverage, which is why we do not publish an industry average. Pull your own log: count the inbound calls between 4pm and 8pm over the last two weeks that were not answered or not called back. That number is the only one that matters, and it takes about ten minutes to find.',
    },
    {
      question: 'Do parents leave voicemails?',
      answer:
        'Rarely, and the ones who do are usually already committed. Most parents are standing in the kitchen with three Google results open. Nobody answers, so they tap the next one. The call does not go cold over a week — it goes cold in about an hour.',
    },
    {
      question: 'We already have a text-back from our booking software. Is that the same thing?',
      answer:
        'No. Text-back sends a message and hopes. MatBoss holds the conversation — the child’s age, which program, what to wear, what it costs — and puts a confirmed trial in your schedule. A text is a nudge; a booked trial is a booking.',
    },
  ],
  blocks: [
    {
      kind: 'prose',
      body:
        'Here is the collision, stated once and then not again: parents call between 4pm and 8pm on weekdays and on Saturday mornings. That is when they finish work, pick the kids up, and finally sit down to sort out the thing their child has been asking about for a month. It is also, without exception, when you are on the mat. Your front desk left at five. Your spouse is making dinner. Nobody is picking up, and nobody is doing anything wrong.',
    },
    {
      kind: 'widget',
      widget: 'front-desk-hours',
      title: 'Draw your own week',
      intro:
        'Coverage against call volume. The interesting part is not the busy afternoon — it is the evening block where the calls are heaviest and the desk is empty.',
    },
    {
      kind: 'steps',
      title: 'What actually happens to a missed call',
      intro: 'Six steps, and the parent is gone before step four.',
      items: [
        {
          label: 'Ring 1–4',
          title: 'The parent calls you first',
          body:
            'You are the closest school, or the one with the best reviews, or the one their neighbour recommended. You are the first call for a reason.',
        },
        {
          label: 'Ring 5',
          title: 'It goes to voicemail',
          body:
            'Or to a full mailbox, or to a generic greeting recorded in 2019. Either way, the parent now knows something about your school that has nothing to do with your coaching.',
        },
        {
          label: 'Ten seconds later',
          title: 'She does not leave a message',
          body:
            'Almost nobody does. She is not annoyed at you. She is standing in a kitchen with a seven-year-old asking whether she called yet, and leaving a message means waiting for a callback she cannot schedule.',
        },
        {
          label: 'Same minute',
          title: 'She taps the next result on Google',
          body:
            'The second school answers. She asks about ages, price, and what to wear. They book her a trial for Thursday. The entire thing took four minutes, and you never knew she existed.',
        },
        {
          label: 'This week',
          title: 'You will never hear about it',
          body:
            'Nobody complains about the call you never answered. There is no angry email, no bad review, no signal at all. The only evidence is an absence — in your trial sheet, in your March numbers, in the class that never quite filled.',
        },
        {
          label: 'The following month',
          title: 'You buy more ads to fix a phone problem',
          body:
            'This is the expensive part. When enrollment dips, the reflex is to spend more on ads. But if you are already missing a fifth of the calls your current ads generate, more ad spend just means more calls ringing out. You are paying to make the phone ring and then letting it ring.',
        },
      ],
    },
    {
      kind: 'widget',
      widget: 'missed-call-audit',
      title: 'What the leak is worth at your tuition',
      intro:
        'Change any box and the answer changes. That is deliberate: a number you calculate survives you thinking about it overnight; a number I assert does not.',
    },
    {
      kind: 'rows',
      title: 'The version owners bring to the call',
      intro:
        'An illustration, not a benchmark — the point is the shape of the arithmetic, and you should replace every figure with yours.',
      items: [
        { left: 'Calls missed in a week', right: '4', note: 'check your own log, 4–8pm' },
        { left: 'Calls missed in a month', right: '17', note: 'that weekly count × 4.33' },
        { left: 'Would have enquired about a trial', right: '4–5', note: 'at a cautious 25%' },
        { left: 'Would have signed up', right: '2', note: 'at a 50% trial conversion' },
        { left: 'What one student is worth', right: '$1,980', note: '$165 tuition × 12 months' },
        { left: 'Walking out every month', right: '$3,960', note: 'illustrative' },
        { left: 'Over a year', right: '$47,520', note: 'illustrative' },
      ],
      footnote:
        'All figures above are illustrative examples, not MatBoss results and not an industry average. Swap in your tuition, your retention and your own missed-call count and the conclusion is yours, not mine.',
    },
    {
      kind: 'points',
      title: 'What changes once the phone gets answered',
      items: [
        {
          title: 'The evening calls get taken',
          body:
            'During class, after close, on Sunday afternoon. The parent gets the answer at the moment she decided to make the call, which is the only moment she was ever going to be easy to reach.',
        },
        {
          title: 'She gets something in writing within a minute',
          body:
            'A text with the trial time, the address, what to bring and what it costs. If she is comparing three schools, you are the only one she has a confirmation from.',
        },
        {
          title: 'Nothing waits for you to get off the mat',
          body:
            'You will read the transcript when you are ready. You are not returning calls between rounds, and your front desk is not chasing parents who have already moved on.',
        },
        {
          title: 'The ad spend stops leaking',
          body:
            'Every pound, dollar or euro you already spent on ads finally gets answered at the door. This is not a new marketing channel. It is plugging the hole under the one you already have.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'neutral',
      title: 'The comparison that decides it',
      body:
        'Do not compare MatBoss to a great receptionist, because you do not have one at 8:40pm. Compare it to what is actually there: four rings, a generic greeting, and a full mailbox. Voicemail is a robot too. It is just a worse one, and it closes zero percent.',
    },
    {
      kind: 'cta',
      title: 'Run the audit on your own line',
      body:
        'The Leakage Diagnosis Call is 30 minutes, free, and genuinely an audit. We look at how your calls get handled now, how many are landing outside your coverage, and what that is costing at your tuition. If the number comes back small, we will tell you to skip this.',
      link: { to: '/revenue-math', label: 'Do the math first' },
    },
  ],
};

export default missedCallRecovery;
