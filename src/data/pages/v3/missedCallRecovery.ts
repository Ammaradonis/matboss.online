import type { PageContent } from '../types';

const page: PageContent = {
  path: '/missed-call-recovery-v3',
  label: 'Missed Call Recovery 3.0',
  eyebrow: 'Missed calls · 3.0',
  h1: 'Grade Your Phone the Way You Grade a Belt Test.',
  lede:
    'You would never pass a student whose guard drops every time they get tired. The first thing a new family meets at your school is the phone, and almost nobody grades it. Call your own school four times this week, score each call against seven criteria, and you will hear exactly what a stranger hears.',
  chips: ['Four test calls', 'Seven criteria', 'Your own score in twenty minutes'],
  seoTitle: 'Missed Call Recovery 3.0 — Grade Your School’s Phone',
  seoDescription:
    'A belt-test style grading for your martial arts school’s phone: four test calls at four different hours, seven pass criteria, and a score that shows what new families actually hear.',
  edition: {
    originalPath: '/missed-call-recovery',
    previousEditionPath: '/missed-call-recovery-v2',
    bookingTitle: 'Bring Your Score Sheet',
    bookingBody:
      'Run the four test calls first if you can. On the free diagnosis call we’ll go through your scores and the gaps behind them.',
  },
  blocks: [
    {
      kind: 'prose',
      body:
        'On grading day you see everything: the rushed bow, the stance two inches too narrow, the hands that drift down in the third round. You would send a student back to train another month for less. Now think about the families who have not met you yet. Before your coaching, your community or your black belts, they meet your phone. Most owners have never heard that first impression from the outside, and a new family makes up its mind about it in under a minute.',
    },
    {
      kind: 'steps',
      title: 'Four test calls, four different hours',
      intro:
        'Use a number your school will not recognise — a friend’s phone works. Play a parent asking about a seven-year-old, or an adult beginner. Take notes rather than recording; you are testing your own line, not collecting anyone’s voice.',
      items: [
        {
          label: 'Call 1',
          title: 'During your busiest class',
          body:
            'A weekday, ten minutes into the evening session you teach yourself. This is the hour that decides most schools’ intake, and the one you have never heard from the caller’s side.',
        },
        {
          label: 'Call 2',
          title: 'Just after the last class ends',
          body:
            'Somewhere between half past eight and nine. Parents with young children often ring once bedtime is done. Note whether anyone picks up, and if a callback comes, how long it takes.',
        },
        {
          label: 'Call 3',
          title: 'Saturday mid-morning',
          body:
            'Classes are running, the lobby is full and families are planning the week ahead. A busy desk can miss a call as easily as an empty one.',
        },
        {
          label: 'Call 4',
          title: 'Sunday afternoon',
          body:
            'The school is usually closed. It is also when plenty of families sit down and compare their options. Whatever answers — or doesn’t — is your school’s Sunday.',
        },
      ],
    },
    {
      kind: 'rows',
      title: 'The grading criteria',
      intro: 'Score every call. A criterion is either passed or it isn’t. No half stripes.',
      items: [
        { left: 'Picked up', right: 'By the fourth ring', note: 'Voicemail, a full mailbox or ringing out is a fail.' },
        { left: 'Said the school’s name', right: 'In the first sentence', note: 'The caller should know they reached the right place.' },
        { left: 'Asked what you wanted', right: 'Before explaining anything', note: 'Kids or adults, which age, which class.' },
        { left: 'Answered your first question', right: 'Clearly and correctly', note: 'Ages, class times, what to wear, what a trial involves.' },
        { left: 'Offered a trial', right: 'A real day and time', note: '“Pop in any time” is a fail.' },
        { left: 'Confirmed it in writing', right: 'Before you hung up', note: 'A text or email with the time, the address and what to bring.' },
        { left: 'Came back to you', right: 'The same evening', note: 'Scored only when the call was missed. No callback is a fail.' },
      ],
      footnote:
        'A self-assessment where you set the standard, not an industry benchmark. The total matters less than which criteria fail, and at which hour.',
    },
    {
      kind: 'points',
      title: 'Reading your score',
      intro: 'The pattern of fails tells you what kind of problem you have. Not all of them are phone problems.',
      items: [
        {
          title: 'Clean passes on all four calls',
          body:
            'Someone is already covering your phone well. You do not need us for this, and you should spend the money where your school is actually leaking. That is a real result, not a sales line.',
        },
        {
          title: 'Fails only in the evening and at weekends',
          body:
            'A coverage gap. Your daytime handling works; the hours when nobody is free are where families drop out. This is exactly the job an agent that answers in those hours is for.',
        },
        {
          title: 'Answered, but no trial offered',
          body:
            'A handling gap. Somebody picked up and was polite, and the caller still left with nothing booked. Coverage alone will not fix that. An agent that makes the invitation on every call will — and so would a clear script for your desk.',
        },
        {
          title: 'Booked, but nothing in writing',
          body:
            'A confirmation gap. The family has a time in their head and nothing on their phone. These are the trials most likely to quietly not happen.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'red',
      title: 'Families grade you on the first call',
      body:
        'They do not know your lineage, your competition record or how many students you have taken to black belt. They know whether someone answered, whether they were invited in, and whether they had anything in writing afterwards. Every school gets that grade. Most owners simply never see the score.',
    },
    {
      kind: 'checklist',
      title: 'Where MatBoss takes the grading',
      intro: 'If your fails cluster in the hours nobody is free, this is what changes on those calls.',
      items: [
        'It picks up during the hours you choose, including classes, evenings and weekends.',
        'It greets the caller in your school’s name and says it is an AI assistant.',
        'It asks what they are looking for before it explains anything.',
        'It answers from the information your school has approved, and passes on what it can’t answer.',
        'It offers real trial times from your timetable and sends the confirmation before the call ends.',
        'It records and summarises every call, so the next grading is already written down.',
      ],
    },
    {
      kind: 'cta',
      title: 'Run the Grading, Then Bring the Sheet',
      body:
        'Four calls take about twenty minutes. Bring your scores to the free diagnosis call and we’ll show you which fails coverage fixes — and which ones it doesn’t.',
      primary: { href: '#booking', label: 'Review My Phone Score' },
      link: { to: '/how-it-works-v3', label: 'Hear how four callers get answered' },
    },
  ],
};

export default page;
