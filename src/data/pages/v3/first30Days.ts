import type { PageContent } from '../types';

const page: PageContent = {
  path: '/first-30-days-v3',
  label: 'Your First 30 Days 3.0',
  eyebrow: 'What the first month teaches · 3.0',
  h1: 'By Day 30, Your Callers Will Have Told You What to Change.',
  lede:
    'For the first time, every enquiry in the hours MatBoss covers is recorded, transcribed and summarised — including the ones that used to ring out. Read a month of them together and you get something no survey has ever given you: why families call, in their own words.',
  chips: ['Their questions', 'Their words', 'Your next three changes'],
  seoTitle: 'First 30 Days 3.0 — What a Month of Calls Teaches Your School',
  seoDescription:
    'Your first month of recorded, transcribed calls is research: the questions families ask, the classes they want, the hours they call and the words they use. Turn it into three changes.',
  edition: {
    originalPath: '/first-30-days',
    previousEditionPath: '/first-30-days-v2',
    bookingTitle: 'Bring the Question You’d Ask Every Caller',
    bookingBody:
      'If you could ask every family one thing, what would it be? We’ll talk about what a first month of calls could tell you on the free diagnosis call.',
  },
  blocks: [
    {
      kind: 'prose',
      body:
        'Ask an owner why families choose their school and you get a confident answer: the coaching, the community, the location. Ask the families and the answer is sometimes different. Until now you could not really ask. Calls you answered left no record, and calls you missed left a number and nothing else. A month of transcribed enquiries changes that. It is the most honest research your school will ever do, and it arrives as a by-product of answering the phone.',
    },
    {
      kind: 'points',
      title: 'What a month of calls usually shows',
      intro: 'What to look for, not a promise of what you will find. Every school’s callers are different, which is the point of reading them.',
      items: [
        {
          title: 'The question you answer forty times a month',
          body:
            'Parking. Sibling discounts. Whether parents can watch. Whether the uniform is included. When the same question keeps coming, it belongs in your confirmation message and on your website, not only on the phone.',
        },
        {
          title: 'The class people ask for that you don’t run',
          body:
            'Requests for a weekday morning class, a teen group or a women’s class show up as patterns. Demand you can hear is cheaper to test than demand you guess at.',
        },
        {
          title: 'The hours people really call',
          body:
            'Not the hours you assume. The timestamps show when coverage matters most — and, for some schools, when a person at the desk would earn their wage.',
        },
        {
          title: 'The words families use',
          body:
            'Parents rarely say “martial arts curriculum.” They say “he needs something for his confidence” or “she wants to do what her cousin does.” Their phrases make better headlines than anything written in an office.',
        },
        {
          title: 'The moment callers hesitate',
          body:
            'Price, the timetable, “I need to check with my partner.” Where the conversation stalls tells you which part of your offer needs a clearer answer.',
        },
      ],
    },
    {
      kind: 'rows',
      title: 'A month of calls, read as research',
      intro: 'An illustrative tally from one month of summaries. Yours will look different.',
      items: [
        { left: 'Asked what age children can start', right: '14', note: 'Put the age groups in the first line of the kids’ page.' },
        { left: 'Called after 8pm', right: '11', note: 'Coverage matters most here.' },
        { left: 'Asked whether parents can watch', right: '9', note: 'Answer it in the trial confirmation.' },
        { left: 'Asked about a weekday morning class', right: '6', note: 'Worth testing with a trial session.' },
        { left: 'Hesitated at price', right: '5', note: 'Check how the trial offer is explained.' },
      ],
      footnote:
        'Illustrative figures, not MatBoss results. The value is in your own tally, read in one sitting rather than call by call.',
    },
    {
      kind: 'steps',
      title: 'Turn the month into three changes',
      items: [
        {
          label: 'Weeks 1–2',
          title: 'Read for patterns, not exceptions',
          body:
            'Read the summaries in one sitting rather than one at a time, and tally the questions. A single odd call is a story. The same question eight times is a decision.',
        },
        {
          label: 'Week 3',
          title: 'Choose three changes you can make this month',
          body:
            'One for your website or confirmation message. One for your timetable or trial offer. One for how your team welcomes a first visit.',
        },
        {
          label: 'Day 30',
          title: 'Update the answer in both places',
          body:
            'Change the agent’s approved answers and your website together, so the next caller hears the better answer from both.',
        },
        {
          label: 'Next month',
          title: 'Check whether the question went away',
          body:
            'If people keep asking after you answered it on the site, the answer isn’t clear yet. Rewrite it in the words they used.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'gold',
      title: 'Use it to serve callers, not to watch staff',
      body:
        'Callers are told the call is recorded, and the recordings exist to serve them better. Read them to improve your answers, your timetable and your welcome — not to score your team or pass around a parent’s private worry.',
    },
    {
      kind: 'checklist',
      title: 'Questions to put to your first month',
      items: [
        'What did people ask most, and is the answer easy to find before they call?',
        'What did people ask for that we don’t offer?',
        'When did most new enquiries arrive?',
        'Which of their phrases have we never used ourselves?',
        'Where did callers hesitate, and what would have helped?',
        'Which one change will we make before the next 30 days?',
      ],
    },
    {
      kind: 'cta',
      title: 'Find Out What Your Callers Would Say',
      body:
        'Bring the thing you have always wondered about why families choose — or don’t choose — your school. We’ll talk about what a first month of calls could show you.',
      primary: { href: '#booking', label: 'Book the Diagnosis Call' },
      link: { to: '/pricing-and-launch-v3', label: 'Pick a month with calls to learn from' },
    },
  ],
};

export default page;
