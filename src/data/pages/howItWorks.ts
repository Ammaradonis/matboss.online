import type { PageContent } from './types';

const howItWorks: PageContent = {
  path: '/how-it-works',
  label: 'How It Works',
  eyebrow: 'One parent call, start to finish',
  h1: 'How MatBoss Turns Your Missed Calls Into Booked Trials',
  lede:
    'This page follows a single call — a parent phoning at 6:40pm on a Tuesday while your kids’ class is running — from the first ring to a name on tomorrow’s trial sheet. No technical vocabulary, because none of it matters to the parent on the other end.',
  chips: ['Answered day or night', 'Books into your schedule', 'Says it’s an AI', 'Every call recorded'],
  seoTitle: 'How It Works — From Missed Call To Booked Trial',
  seoDescription:
    'Follow one parent call through MatBoss: what the caller hears, what the agent answers, how the trial lands in your schedule, and what shows up in your inbox. Built for martial arts schools.',
  faq: [
    {
      question: 'How does MatBoss know my class times and prices?',
      answer:
        'You fill in one intake form during or right after the setup call: your schedule, programs by age, your pricing policy, your trial offer, and the questions your front desk answers every week. Everything the agent says comes from that sheet, and you approve it before it answers a single live call.',
    },
    {
      question: 'Can the agent actually put a trial in my calendar?',
      answer:
        'Yes. It offers real trial slots from your schedule, confirms one on the call, and texts the parent the details while they are still on the line. Depending on your setup it books straight into your software or drops the confirmed booking to your front desk.',
    },
    {
      question: 'What happens if a caller asks something the agent does not know?',
      answer:
        'It takes the caller’s name and number and texts you or your front desk immediately with the full context. Anything unusual, sensitive or urgent goes to a person rather than being improvised.',
    },
  ],
  blocks: [
    {
      kind: 'steps',
      title: 'The call, minute by minute',
      intro:
        'The version below runs during your busiest hour. That timing is the entire reason MatBoss exists — not the technology.',
      items: [
        {
          label: '6:40pm',
          title: 'The phone rings and nobody is at the desk',
          body:
            'Kids’ class is on. You are on the mat holding pads for a nine-year-old. Your front desk went home at five. This is the exact window when parents get off work and start calling schools — and it is the same window you are least able to answer. A scheduling collision, not a management failure.',
        },
        {
          label: 'Ring two',
          title: 'MatBoss answers in your school’s name',
          body:
            'It greets the caller the way you would, says it is an AI assistant so nobody is confused or misled, and asks what they are looking for. No phone tree, no “press one for.” Just the question your front desk would ask.',
        },
        {
          label: 'The conversation',
          title: 'It answers what your desk answers four hundred times a year',
          body:
            'What ages the kids’ classes start at. Whether an adult with zero experience can join. Gi or no-gi. What to wear to the first class. What the trial costs, if anything. Belt-testing fees. Birthday parties. All of it read from the sheet you approved.',
        },
        {
          label: 'The booking',
          title: 'It offers real trial slots and confirms one on the call',
          body:
            'Not “someone will call you back.” It names actual times from your schedule, books the one the parent picks, and texts them the confirmation before they hang up. That last part matters: the parent has something in writing within a minute, while they are still deciding between you and the school across town.',
        },
        {
          label: 'After the call',
          title: 'You get the transcript and the details',
          body:
            'Caller name, number, what they asked, what the agent said, and whether a trial was booked. Every call recorded and transcribed, so you can check any of it — including the ones you would rather have handled differently.',
        },
        {
          label: 'When it can’t help',
          title: 'It hands the caller to a human',
          body:
            'A complaint, a cancellation, a question about a specific child’s injury, a price negotiation you would rather handle yourself: the agent takes a message and texts you straight away with the caller’s details attached. Nothing gets invented and nobody gets stonewalled.',
        },
      ],
    },
    {
      kind: 'points',
      title: 'What we set up before it answers a live call',
      intro:
        'We build each agent by hand. That is also why we cap how many schools go live in a month, and why we tell you the real go-live window instead of a number that sounds good.',
      items: [
        {
          title: 'One intake form, filled in once',
          body:
            'Your class schedule, programs by age, pricing policy, trial offer, and the parent questions your desk fields most. You fill it in during or right after the setup call — it takes minutes, not meetings.',
        },
        {
          title: 'Test calls on your number before anything goes live',
          body:
            'We run scripted scenarios before launch: a nervous adult beginner, a parent asking whether classes help with focus, someone asking about the price three different ways, a member who wants to cancel, a birthday party enquiry, and a spam call. Nothing fast goes onto a live client’s phone line without a check.',
        },
        {
          title: 'You sign off on the script',
          body:
            'You hear what it says and you approve what it says. If a parent ever hears the wrong time or the wrong price, that is our mistake, not an acceptable risk.',
        },
        {
          title: 'Your front desk keeps its job',
          body:
            'The agent covers the hours nobody can hold — during class, after close, weekends. Anything needing a person goes to a person. See exactly how that split works on the front-desk page.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'red',
      title: 'Ten seconds beats ten minutes',
      body:
        'You do not have to take my word for any of the above. There is a live agent on the homepage. Start a call and pretend you are a parent — ask it what a seven-year-old needs for a first class, then try to break it. That is the honest way to judge voice quality, and it costs you one phone call.',
    },
    {
      kind: 'qa',
      title: 'The questions owners ask on this page',
      intro: 'Short versions. The long ones, including the uncomfortable ones, are on the straight-answers page.',
      items: [
        {
          q: 'Does it sound like a robot?',
          a: 'Judge it yourself on the live demo rather than trusting a description. It is a real voice agent, not a recording, and it handles interruptions and background noise — a parent with a toddler screaming in the room still gets booked.',
        },
        {
          q: 'Do I need to change my booking software?',
          a: 'No. MatBoss works alongside the software you already run — MindBody, Zen Planner, Kicksite, PushPress — and where an integration is not switched on yet, the agent takes the caller’s details and preferred time and passes them to your front desk immediately, so nothing is lost in the meantime.',
        },
        {
          q: 'Will it quote prices I have not approved?',
          a: 'No. It only says what is on the sheet you sign off. If you do not want prices quoted on the phone, we configure it to invite the caller to the trial instead — your call, and plenty of owners choose that.',
        },
        {
          q: 'What if I hate how it handled a call?',
          a: 'You have the recording. We read the first week of transcripts together, fix what fumbled, and update the script. That is the point of recording everything.',
        },
      ],
    },
    {
      kind: 'cta',
      title: 'See it on your own school',
      body:
        'The free 30-minute Leakage Diagnosis Call is where we look at how your calls actually get handled and tell you where prospective students are slipping through. If the answer is that you do not need this yet, we will say so.',
      link: { to: '/first-30-days', label: 'What the first 30 days look like' },
    },
  ],
};

export default howItWorks;
