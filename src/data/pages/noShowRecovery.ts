import type { PageContent } from './types';

const noShowRecovery: PageContent = {
  path: '/no-show-recovery',
  label: 'Trial No-Show Recovery',
  eyebrow: 'Problem two · the empty slot',
  h1: 'You Booked the Trial. Nobody Called the Parent the Night Before.',
  lede:
    'A booked trial that nobody shows up for is not a lost family. It is a family that was never reminded, never rebooked and never followed up — three jobs that nobody on your team has ninety spare seconds to do. This is the leak that happens after the phone is already answered.',
  chips: ['Confirmation on booking', 'Reminder the night before', 'Rebook the morning after', 'Dead leads revived'],
  seoTitle: 'Trial No-Show Recovery for Martial Arts Schools',
  seoDescription:
    'Trials that never walk in, first-month dropouts and hundreds of dead leads. How MatBoss confirms, reminds, rebooks and follows up so booked trials actually become members.',
  faq: [
    {
      question: 'Why do trial students not show up?',
      answer:
        'Mostly because nobody confirmed with them. Life gets in the way between Tuesday when they booked and Thursday when the class is on — a shift change, a sick child, a work call. A reminder the night before recovers a large share of those, and a rebooking text the morning after a no-show recovers a share of what is left. Neither requires anyone on your team to remember.',
    },
    {
      question: 'Can MatBoss work on reminders only, without answering calls?',
      answer:
        'Yes. Plenty of owners start there — reminders, confirmations and rebooking on the trials they already book — and add the phone answering later once they have watched it work for a few weeks. It is a smaller first step and it is a reasonable one.',
    },
    {
      question: 'What about people who enquired months ago and never signed up?',
      answer:
        'Those are dead leads, and they are the cheapest list you own: people who already trusted you once. We can run reactivation on them as a separate add-on, with the school’s written authorisation, because outbound calling carries its own consent and disclosure rules. We will not run it without that authorisation.',
    },
  ],
  blocks: [
    {
      kind: 'prose',
      body:
        'The phone call is only the first leak. The second one is quieter and, in most schools, larger: the trial gets booked, and then nothing happens until the parent either turns up or does not. There is no confirmation, because the front desk is processing a card payment. There is no reminder, because between the 5pm and 6pm classes there is no gap. There is no follow-up after a no-show, because by then everyone assumes she was not serious. Three omissions, none of them anyone’s fault, and the whole thing reads to the parent as a school that is not quite on top of it.',
    },
    {
      kind: 'steps',
      title: 'The three messages nobody has time to send',
      intro:
        'None of these are clever. They are simply the things that do not get done when the person who would do them is teaching.',
      items: [
        {
          label: 'On booking',
          title: 'A confirmation while the parent is still on the line',
          body:
            'Trial time, address, what to bring, what it costs, who to ask for. It arrives within a minute of the call ending, which matters most when she is still deciding between you and the school down the road. It also gives you something concrete she has to actively cancel.',
        },
        {
          label: 'Night before',
          title: 'A reminder, sent by something that does not forget',
          body:
            'Short, friendly, one tap to reschedule. This is the single highest-value message in the whole system, and it is also the first one a busy front desk drops on a Thursday. A reminder the evening before is what turns a maybe into a parent in the car park.',
        },
        {
          label: 'Morning after',
          title: 'A rebooking message, not an apology',
          body:
            'If she did not come, the agent does not guilt her and does not go quiet. It offers two new times she can pick from. A missed trial is not a lost family until nobody follows up — and that follow-up is exactly the thing that never happens on a busy week.',
        },
      ],
    },
    {
      kind: 'points',
      title: 'The leak after the leak',
      intro:
        'Once confirmations and reminders are running, the same machinery covers the three lists every school is sitting on.',
      items: [
        {
          title: 'The first-month dropout window',
          body:
            'The families most likely to drift are the ones who joined four to six weeks ago, when the novelty has worn off and the schedule has got real. A check-in at the right moment holds memberships that would otherwise quietly lapse — and a lapsed membership costs the same as a lead you never had.',
        },
        {
          title: 'The waitlist and the enquiries that never converted',
          body:
            'People who asked about the summer camp and did not book. Parents who tried to get a trial slot in September when you were full. Everyone who enquired in the last two years and never signed. They are not cold leads; they are people who already chose to talk to you once.',
        },
        {
          title: 'The families already in the building',
          body:
            'A parent who booked a birthday party and never enrolled, a sibling who has been watching from the bench for a year, an adult who came to one class and got busy. Your existing families are the cheapest enrollment source you have and the first thing a busy school stops working.',
        },
        {
          title: 'The no-shows you never counted',
          body:
            'Most owners can tell you roughly how many calls they miss. Almost none can tell you how many booked trials never walk in, because nobody tracks it. Week two of MatBoss gives you that number for the first time, and it is usually uncomfortable.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'gold',
      title: 'What this looks like on a Monday',
      body:
        'You did not send a single message. Four trials got confirmed while you taught. Two got reminded on Sunday evening. One no-show from last week has been rebooked for Wednesday. You will see all of it in one short weekly message — because the agent does its work at 9:40pm while you are asleep, and work you cannot see is work you will not believe in.',
    },
    {
      kind: 'qa',
      title: 'Objections specific to reminders',
      items: [
        {
          q: 'Will parents find automated reminders annoying?',
          a: 'A confirmation and one reminder the night before is what every dentist, salon and airline does. What parents find annoying is driving to a class that was cancelled, or never hearing from a school again after a no-show.',
        },
        {
          q: 'What if we already send reminders manually?',
          a: 'Then you are ahead of most schools, and you also know exactly how often it gets skipped on a busy Thursday. The question is not whether the system exists — it is whether it runs on the week you have flu, a grading and two staff away.',
        },
        {
          q: 'Does this replace the retention conversation?',
          a: 'No. It gets the parent through the door and keeps the lines open. The conversation that keeps a family for three years is still yours, and it is the part of the job worth your time.',
        },
      ],
    },
    {
      kind: 'cta',
      title: 'Find out how many trials never walk in',
      body:
        'Most schools have never counted it. Thirty minutes on the Leakage Diagnosis Call is enough to look at how trials move through your school from enquiry to first stripe — and to tell you which of those three messages is currently missing.',
      link: { to: '/keeps-your-front-desk', label: 'How this fits with your front desk' },
    },
  ],
};

export default noShowRecovery;
