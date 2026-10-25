import type { PageContent } from '../types';

const page: PageContent = {
  path: '/how-it-works-v3',
  label: 'How It Works 3.0',
  eyebrow: 'How it works · 3.0',
  h1: 'Four People Call Tonight. Each One Needs a Different Answer.',
  lede:
    'A worried parent, a nervous adult, a former student and a current member can all ring the same number in the same evening. Read them one script and you lose most of them. Here is how MatBoss works out who is calling and what they need — and what lands on your phone afterwards.',
  chips: ['Asks before it explains', 'Answers from your approved sheet', 'Knows when it isn’t a sale'],
  seoTitle: 'How It Works 3.0 — One Evening, Four Different Callers',
  seoDescription:
    'Follow four callers through one evening at a martial arts school — a parent, an adult beginner, a returning student and a member — and see what MatBoss answers, books and hands to your team.',
  edition: {
    originalPath: '/how-it-works',
    previousEditionPath: '/how-it-works-v2',
    bookingTitle: 'Bring the Caller You Hear Most',
    bookingBody:
      'Tell us who usually rings while you teach. We’ll walk through how that call should go at your school on the free 30-minute diagnosis call.',
  },
  blocks: [
    {
      kind: 'prose',
      body:
        'Phone scripts get written for an average caller. Your school never gets one. It gets the parent who has been worrying about her son for a month and finally rang tonight. The 34-year-old who searched for beginner classes four evenings running before working up the nerve. The student who trained with you as a teenager and wants to know if it is too late. The member whose shoulder hurts. The sentence that welcomes one of them pushes the next one away — so the agent’s first job is not to pitch. It is to find out who it is talking to.',
    },
    {
      kind: 'steps',
      title: 'One Tuesday evening, four calls',
      intro:
        'An illustrative evening at a school with a kids’ program and an adult fundamentals class. The times are examples; the pattern is the point.',
      items: [
        {
          label: '5:12pm',
          title: 'A parent whose son is having a hard time at school',
          body:
            'She does not open with the timetable. She opens with what has been happening. The agent asks what she is hoping the class will give him, then answers in the words your instructors use about the kids’ program — before a single time or price. Only then does it offer two real trial slots for his age group and text her the one she picks.',
        },
        {
          label: '6:47pm',
          title: 'An adult who has never trained',
          body:
            'His real question is whether he will be the least fit person in the room. The agent answers that from your sheet, explains what a first fundamentals class involves, tells him what to wear and when to arrive, and books Wednesday at 7:00. It does not hurry him toward a membership he has not asked about.',
        },
        {
          label: '8:31pm',
          title: 'A former student, twelve years later',
          body:
            'He trained with you at sixteen. He is forty-one now and wants to know whether that still counts for anything. Whether old rank carries over is your policy, so the agent answers only if your sheet covers it. If it does not, it books him into a class and passes the question to you, with a note that he trained here before.',
        },
        {
          label: '9:24pm',
          title: 'A member asking about an injury',
          body:
            'This is not an enquiry, and the agent does not treat it like one. It gives no medical advice and tries to book nothing. It takes the message and texts the person your school named for this kind of call, with the member’s details and what they said.',
        },
      ],
    },
    {
      kind: 'points',
      title: 'What decides each answer',
      intro:
        'None of this is clever technology. It is the judgement your best desk person already uses, written down and followed on every call.',
      items: [
        {
          title: 'It asks before it explains',
          body:
            'The first question is what the caller is looking for, not a list of programs. A parent asking about confidence and a parent asking about competition need different first answers, and only one of them wants to hear about the fight team.',
        },
        {
          title: 'It follows your rule on prices, every time',
          body:
            'Some schools explain fees on the phone. Many never do, and invite the caller to a trial instead. The agent follows whichever rule you set — including the third time somebody asks.',
        },
        {
          title: 'It offers two times, not an open question',
          body:
            '“Would you like to come and try a class?” invites “I’ll think about it.” “Thursday at 4:30 or Saturday at 10?” invites a choice. The agent offers real slots from the classes your school says can take a trial.',
        },
        {
          title: 'It recognises the calls that are not sales',
          body:
            'A member rescheduling, a supplier, a wrong number, a spam call. These get handled or passed on without a word of pitch, because nothing irritates a regular faster than being sold to.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'gold',
      title: 'A good booking sometimes means no',
      body:
        'The parent of a four-year-old who asks for the 6pm class gets pointed to the class for little ones. The beginner who asks about advanced sparring gets fundamentals first. If a class is full, it offers the next one that is not. Putting the wrong person on the mat costs you more than a missed call, so the agent books only what your timetable and your rules allow.',
    },
    {
      kind: 'rows',
      title: 'What lands on your phone afterwards',
      intro: 'One short summary per call, written so you can act on it between classes.',
      items: [
        { left: '5:12pm · parent, kids’ program', right: 'Trial booked', note: 'Thursday 4:30 · what she is hoping for, in her words' },
        { left: '6:47pm · adult beginner', right: 'Trial booked', note: 'Wednesday 7:00 · asked about fitness and what to wear' },
        { left: '8:31pm · returning student', right: 'Class booked', note: 'Trained here before · question about old rank passed to you' },
        { left: '9:24pm · current member', right: 'Passed to your team', note: 'Shoulder injury · wants a call back tomorrow' },
      ],
      footnote:
        'Illustrative evening, not a MatBoss result. What the agent can confirm depends on the booking route agreed for your school: where your front desk must approve a time, the summary says “requested”, not “booked”.',
    },
    {
      kind: 'checklist',
      title: 'Call the demo as four different people',
      intro:
        'The live demo on the homepage answers for a sample school. Don’t judge it as a software buyer. Judge it as each caller.',
      items: [
        'Ring as a worried parent and don’t name a class. Does it ask what you’re looking for before it lists times?',
        'Ring as an adult who is out of shape. Does it answer the worry, or skip straight to booking?',
        'Ring as a former student. Does it admit what it doesn’t know instead of inventing a policy?',
        'Ring as a member with a sore knee. Does it stop selling and take a message?',
        'Interrupt it mid-sentence with a different question. Does it follow you, or finish its script?',
      ],
    },
    {
      kind: 'cta',
      title: 'Ring It as Someone Else',
      body:
        'Pick one of the four callers above and try the live front-desk demo. Then bring the caller your school hears most to the free diagnosis call.',
      primary: { href: '/#front-desk-demo-heading', label: 'Try the Front-Desk Demo' },
      link: { to: '/no-show-recovery-v3', label: 'What happens between the call and the class' },
    },
  ],
};

export default page;
