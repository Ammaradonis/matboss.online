import type { PageContent } from '../types';

const page: PageContent = {
  path: '/keeps-your-front-desk-v3',
  label: 'Your Front Desk 3.0',
  eyebrow: 'A bigger job for your team · 3.0',
  h1: 'Give Your Front Desk the Job Only a Person Can Do.',
  lede:
    'When routine calls stop pulling your desk away, hours come back. What you do with them decides whether this is a cost or a better school. The strongest move is to hand those hours to the work no voice agent can do: the welcome, the call after a first class, the conversation that keeps a family.',
  chips: ['From catching calls to keeping families', 'A role with a name', 'One number they own'],
  seoTitle: 'Your Front Desk 3.0 — Turn Phone Time Into Enrollment Work',
  seoDescription:
    'Once routine calls are covered, give your front desk a bigger job: welcoming trial families, calling after first classes and noticing members who drift. A practical plan for martial arts schools.',
  edition: {
    originalPath: '/keeps-your-front-desk',
    previousEditionPath: '/keeps-your-front-desk-v2',
    bookingTitle: 'Bring Your Front-Desk Lead',
    bookingBody:
      'We’ll sketch their new week together on the free diagnosis call: what the agent takes over, and what they own instead.',
  },
  blocks: [
    {
      kind: 'callout',
      tone: 'gold',
      title: 'A question worth answering first',
      body:
        'If your best front-desk person had a few more hours every week, what would you have them do? Not filing. Not telling another caller what time the kids’ class starts. Your answer to that question is the real business case for covering the phone.',
    },
    {
      kind: 'prose',
      body:
        'In most schools, the honest answer is the work that decides enrollment and belongs to nobody. Meeting trial families properly at the door. Ringing them the day after their first class. Noticing the member who has slipped from three classes a week to one. None of it can be automated, all of it needs someone who knows your school, and the phone has been quietly eating the hours it requires.',
    },
    {
      kind: 'points',
      title: 'The job only a person can do',
      items: [
        {
          title: 'Meet every trial family at the door',
          body:
            'With the call summary in hand: the parent’s name, the class they booked and why they called. A first visit that starts with “we’ve been expecting you” starts ahead of one that starts with a clipboard.',
        },
        {
          title: 'Call the day after a first class',
          body:
            '“How did she find it? What did she enjoy?” A conversation, not a sequence. It is often where a first visit turns into a membership, and it only works coming from a person.',
        },
        {
          title: 'Catch the quiet drift',
          body:
            'The member whose attendance is fading rarely announces it. Someone who sees the register every day can notice, ask and help before a quiet month becomes a cancellation.',
        },
        {
          title: 'Own the trial sheet',
          body:
            'Every booked trial, attended or missed, with a next step and a name against it. One person who can tell you what happened to every family who called this month.',
        },
      ],
    },
    {
      kind: 'rows',
      title: 'Who does what once the phone is covered',
      items: [
        { left: 'Routine questions during class', right: 'Agent', note: 'Ages, times, what to wear, what a trial involves — from your approved sheet.' },
        { left: 'Booking the trial', right: 'Agent', note: 'Direct where your software allows; a request for your desk to confirm where it doesn’t.' },
        { left: 'Confirmations and reminders', right: 'Agent', note: 'The sequence your school agreed.' },
        { left: 'The welcome at the door', right: 'Front desk', note: 'With the call summary.' },
        { left: 'The call after a first class', right: 'Front desk', note: 'A person, by name.' },
        { left: 'Members drifting away', right: 'Front desk', note: 'Seen in attendance, handled in conversation.' },
        { left: 'Complaints, injuries and exceptions', right: 'Front desk or owner', note: 'Handed over with the caller’s details.' },
      ],
    },
    {
      kind: 'steps',
      title: 'Make the new job real',
      intro: 'A role that only exists in your head disappears by the second busy week. Four things keep it alive.',
      items: [
        {
          label: 'Name it',
          title: 'Give the role a title',
          body:
            '“Enrollment lead.” “First-impressions lead.” Whatever fits your school. A name tells families and the team what this person owns, and tells the person that the work matters.',
        },
        {
          label: 'Measure it',
          title: 'Give it one number',
          body:
            'Trial families who come back for a second class, for example. One number, seen every week, owned by one person. Not a dashboard — a number they can actually move.',
        },
        {
          label: 'Equip it',
          title: 'Send them the summaries first',
          body:
            'The call summaries and the trial list go to the person doing the welcome, so they walk into the evening knowing who is coming and why.',
        },
        {
          label: 'Credit it',
          title: 'Say so out loud when it works',
          body:
            'When a trial family joins, name the person who welcomed and followed up, in front of the team. Recognition costs nothing and keeps the role from quietly sliding back into answering the phone.',
        },
      ],
    },
    {
      kind: 'prose',
      body:
        'If you don’t have a front-desk person yet, this page is about you. Every hour the phone stops taking from your evenings is an hour you can spend on the welcome and the follow-up yourself — or the first sensible step toward hiring someone to do it. Either way, decide the new job before you switch anything on. Otherwise the hours the phone gives back fill up with admin, and the school looks exactly the same in six months.',
    },
    {
      kind: 'cta',
      title: 'Plan the Promotion, Not Just the Phone',
      body:
        'Bring your front-desk lead to the free diagnosis call. We’ll map what the agent takes over and sketch what their new week could look like.',
      primary: { href: '#booking', label: 'Plan Our New Desk Week' },
      link: { to: '/objections-v3', label: 'Answers for whoever shares the decision' },
    },
  ],
};

export default page;
