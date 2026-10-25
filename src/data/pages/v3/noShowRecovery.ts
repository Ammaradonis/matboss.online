import type { PageContent } from '../types';

const page: PageContent = {
  path: '/no-show-recovery-v3',
  label: 'Trial No-Show Recovery 3.0',
  eyebrow: 'Trial attendance · 3.0',
  h1: 'Families Say Yes on the Phone. They Decide Again on Trial Day.',
  lede:
    'A trial usually gets booked at a high point: the evening a child asked again, the week a parent decided something had to change. By trial day that feeling is competing with homework, traffic and a long shift. The messages in between should carry the reason they called, not just the time they picked.',
  chips: ['Keep the reason they called', 'Name the person who’ll meet them', 'Invite them back to the reason'],
  seoTitle: 'No-Show Recovery 3.0 — Keep the Reason a Family Booked',
  seoDescription:
    'A trial is decided on the phone and decided again on the day. See how confirmations and reminders can carry the reason a family called, so more booked trials reach the mat.',
  edition: {
    originalPath: '/no-show-recovery',
    previousEditionPath: '/no-show-recovery-v2',
    bookingTitle: 'Bring the Reasons Families Give You',
    bookingBody:
      'Tell us the three things parents most often say when they book. On the free diagnosis call we’ll check whether your messages before the first class still speak to them.',
  },
  blocks: [
    {
      kind: 'prose',
      body:
        'Tuesday, 8:20pm. Daniel books his daughter’s first class for Thursday at 4:30. He has meant to call for weeks; tonight she asked again, and he finally did. On the phone, the decision felt obvious. Thursday, 3:50pm: his meeting is running over, she says she is tired, it is raining and the car park will be full. Nothing about the booking has changed. Everything about the reason has faded. The family is about to decide again, and whatever they last read from your school will be in the car with them when they do.',
    },
    {
      kind: 'steps',
      title: 'From the yes to the mat',
      intro: 'Four moments where the reason either survives or gets lost.',
      items: [
        {
          label: 'On the call',
          title: 'Listen for why, and keep their words',
          body:
            'The agent asks what prompted the call and keeps the caller’s own words about what they are hoping for in the summary your team receives: “she wants something active with kids her age.” It doesn’t ask for a child’s name, school or health details. The point is the welcome, not a file.',
        },
        {
          label: 'Within a minute',
          title: 'A confirmation that remembers the reason',
          body:
            'Time, place and what to bring, plus one line that connects back to why they called, written from what your school actually offers. A parent should be able to read it at 3:50pm on trial day and remember why they said yes.',
        },
        {
          label: 'The evening before',
          title: 'A reminder that answers tomorrow’s hesitation',
          body:
            'Most hesitation is predictable: first-time nerves, not knowing anyone, worrying about being thrown in at the deep end. If your sheet says first classes are about settling in, the reminder says so. Reassurance the night before does more work than a bare appointment time.',
        },
        {
          label: 'At the door',
          title: 'Somebody already knows why they came',
          body:
            'The summary goes to whoever runs the trial. “You must be Daniel — you said she’s been asking to try this for weeks. And what’s your name?” is a welcome. Making a family explain themselves at the counter is processing. Which one they get is decided before they arrive.',
        },
      ],
    },
    {
      kind: 'points',
      title: 'Four rules for messages that protect the yes',
      items: [
        {
          title: 'Lead with the reason, then the logistics',
          body:
            'People act on why before when. Put the line about what they are coming for ahead of the address and the parking note, not buried underneath them.',
        },
        {
          title: 'Name a person, not a business',
          body:
            '“Coach Sam will meet you at the front” is an appointment with someone. “Our staff will assist you” is an appointment with a building.',
        },
        {
          title: 'Describe the first class as it really runs',
          body:
            'The warm-up, learning to bow in, meeting the group. Say what actually happens in the first visit at your school, so nobody imagines the worst version on the drive over.',
        },
        {
          title: 'Keep the child at the centre',
          body:
            'For kids’ trials, write about what the first class is like for a child their age. Contracts, belt levels and programs the family has not asked about can wait until after the mat.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'gold',
      title: 'If they miss it, invite them back to the reason',
      body:
        'A no-show message that only offers a new slot reads like admin. One that returns to why they called reads like a door left open: “We missed you both on Thursday. The class she wanted to try runs again on Saturday at 10 and Monday at 4:30 — would either suit?” Agree the wording and when to stop, then let the sequence send it every time instead of whenever someone remembers.',
    },
    {
      kind: 'checklist',
      title: 'Read your own confirmation at 3:50pm on trial day',
      intro: 'Tired, late and looking for a reason to stay home. Would this message still get you there?',
      items: [
        'Does it mention why the family booked, or only when?',
        'Does it name the person who will meet them?',
        'Does it say what the first ten minutes are like?',
        'Does it answer the nervous question nobody asks out loud?',
        'Would a parent who has never set foot in a martial arts school understand every word of it?',
      ],
    },
    {
      kind: 'prose',
      body:
        'No message makes a family turn up, and some plans genuinely change. That is fine. What the sequence can do is make sure the reason they called is the last thing they read before deciding, instead of a time and an address. Judge it the plain way: of the families who booked, how many reached the mat, each counted once.',
    },
    {
      kind: 'cta',
      title: 'Rewrite One Confirmation With Us',
      body:
        'Bring the confirmation and reminder you send today, and the three reasons parents most often give. We’ll rewrite one together on the free diagnosis call.',
      primary: { href: '#booking', label: 'Review My Trial Messages' },
      link: { to: '/first-30-days-v3', label: 'What a month of calls will tell you' },
    },
  ],
};

export default page;
