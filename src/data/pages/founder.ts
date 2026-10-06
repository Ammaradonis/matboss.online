import type { PageContent } from './types';

const founder: PageContent = {
  path: '/founder',
  label: 'Why I Built MatBoss',
  eyebrow: 'Founder’s note',
  h1: 'Why I Built MatBoss',
  lede:
    'I’m Ammar Alkheder. I built MatBoss because I kept running into the same thing at the same time of day: a school full of people, a phone ringing, and nobody who could pick it up. This page is what I actually think, not an origin story with a mission statement stapled to it.',
  chips: ['Built for one industry', 'One school per area', 'Calls recorded', 'Honest about the limits'],
  seoTitle: 'Why I Built MatBoss — Ammar Alkheder, Founder',
  seoDescription:
    'Ammar Alkheder, founder of MatBoss, on the evening he started noticing the missed-call pattern, why the business serves one industry only, and what he will tell you not to buy.',
  faq: [
    {
      question: 'Who is Ammar Alkheder?',
      answer:
        'Ammar Alkheder is the founder of MatBoss, enrollment automation built for martial arts schools. MatBoss answers the calls a school misses while it teaches, books trial classes, sends reminders, recovers no-shows and follows up on leads.',
    },
    {
      question: 'Why does MatBoss only work with martial arts schools?',
      answer:
        'Because the questions are specific — minimum age for kids’ classes, gi or no-gi, what to wear to a first class, belt-testing fees, whether an adult with no experience can start, how a family plan works. A general-purpose receptionist does not know what a Little Dragons enquiry sounds like. Working with one industry means the agent arrives already knowing the job.',
    },
    {
      question: 'Is MatBoss a large company?',
      answer:
        'No. MatBoss is the official business name of Ammar Alkheder, an Austrian sole proprietor (GISA registration 39216625). That is why each agent is built by hand, why we cap monthly onboarding, and why you will deal with the founder rather than an account manager.',
    },
  ],
  blocks: [
    {
      kind: 'prose',
      body:
        'Here is the scene that started this, and I have now seen a version of it in more schools than I can count: it is ten past six on a weekday. The kids’ class is running and the instructor is on the mat with twenty of them. The phone rings in the office. It rings four times, and then it stops, and the parent on the other end — who two minutes ago was going to book a trial for Thursday — is now looking at the next school on the list. Nobody did anything wrong. The instructor was doing exactly what he is paid to do.',
    },
    {
      kind: 'callout',
      tone: 'neutral',
      title: 'One honest note about that scene',
      body:
        'That evening is a composite of a pattern I have heard described by a lot of owners, not a single meeting I can point you to on a calendar. The pattern is real and consistent. If you want a specific story, ask me on the call and I will tell you the ones I have actually seen — and I will tell you which parts I am repeating second-hand.',
    },
    {
      kind: 'points',
      title: 'Four things I believe about this',
      items: [
        {
          title: 'It is a scheduling collision, not a discipline problem',
          body:
            'The same hours parents call are the hours you teach. That is not a flaw in how you run your school — it is what happens when your product requires you to be in one room and your leads arrive in another. Nobody solves that with willpower. You solve it with coverage.',
        },
        {
          title: 'Most schools do not have a lead problem',
          body:
            'They have a phone problem. The ads are working. The reviews are working. The referrals are working. Families are already calling — the money is being spent, the phone is ringing, and the answer at the other end is four rings and a full mailbox.',
        },
        {
          title: 'You already made the investment',
          body:
            'The website, the ad spend, the years of reputation that made the phone ring in the first place. If a quarter of those calls ring out during class time, you did not waste the marketing — you lost it at the last step, which is the cheapest step to fix.',
        },
        {
          title: 'The owner should be teaching',
          body:
            'You did not open a school to be a receptionist, and you did not spend a decade getting good at this to spend your evenings calling people back between rounds. The best version of your school has you on the mat and the phone handled.',
        },
      ],
    },
    {
      kind: 'points',
      title: 'Why one industry, and not all of them',
      items: [
        {
          title: 'The questions are specific and they repeat',
          body:
            'Minimum age for kids’ classes. Whether an adult can start with zero experience. Gi or no-gi. What to wear to the first class. Belt-testing fees. Contracts versus month to month. Birthday parties. Summer camps. The same fifteen questions, every week, in every school.',
        },
        {
          title: 'Because it repeats, the agent starts smart',
          body:
            'Most of the agent already exists before we build yours, which means your setup is a customisation job rather than a build from scratch — and it is why we can tell you a go-live window in days instead of months.',
        },
        {
          title: 'A general receptionist does not know this job',
          body:
            'It does not know that a parent asking about “the little kids’ class” means your four-to-six group, or that a Saturday morning enquiry in September is worth dropping everything for. Specificity is the whole moat, and I am not giving it up to chase dentists.',
        },
      ],
    },
    {
      kind: 'points',
      title: 'What I got wrong first',
      intro: 'There is no version of this where the first build was right. Here is the honest list.',
      items: [
        {
          title: 'I let it talk about money too early',
          body:
            'Early on, the agent would quote a price the moment it was asked, sometimes before it knew what the caller actually wanted. It killed trials. The default now is to answer the question, then move to a booking — and plenty of schools choose not to quote prices on the phone at all. That option exists because of this mistake.',
        },
        {
          title: 'I built features nobody asked for',
          body:
            'Dashboards, reporting, things that looked good in a demo and sat unopened. What owners actually read is a short weekly message with three numbers in it. So that is what we send.',
        },
        {
          title: 'I underestimated how much owners distrust the category',
          body:
            'When I say “AI answers your phone,” a lot of owners hear the phone tree at their insurance company. Explaining does not fix that. A recording of their own school’s name being answered at 9:40pm does. Every page on this site is built around that lesson.',
        },
      ],
    },
    {
      kind: 'points',
      title: 'How I run the parts you cannot see',
      items: [
        {
          title: 'Every call is recorded and transcribed',
          body:
            'Not for surveillance — so that any claim I make about how it performed is checkable by you. If it works, you should be able to hear it working. If it fumbles, you should be able to hear that too, and so should I, because that is how the script gets better.',
        },
        {
          title: 'The agent says it is an AI, in its first sentence',
          body:
            'Disclosure rules for voice agents exist in a growing number of places and are tightening. Beyond that, it is simply the honest way to answer a parent’s call. It costs nothing and it changes nothing about how the call converts.',
        },
        {
          title: 'We keep children out of the data',
          body:
            'The agent collects a parent’s name, phone number and preferred class time. It does not collect a child’s name, school, health information or anything else about them. Recording consent is handled in the greeting and in your agreement.',
        },
        {
          title: 'Nothing goes live without test calls and your sign-off',
          body:
            'A misconfigured agent that gives a parent the wrong class time does not damage the technology’s reputation. It damages yours. So nothing touches your live phone line until we have run the scenarios and you have approved what it says.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'gold',
      title: 'What “one school per area” really means',
      body:
        'We build one agent per area and we hold that line whether or not you sign. It is not a closing tactic — the agent is trained on the local competitive picture and it is genuinely awkward to have two schools in the same town running the same voice. It does mean I have turned schools down, and I will keep doing that. If you want the honest version of how your area looks, ask on the call.',
    },
    {
      kind: 'checklist',
      title: 'What I will tell you not to buy',
      intro: 'The short list of reasons I talk people out of this, which happens more often than you would expect.',
      items: [
        'Your log shows almost nothing ringing out — you already have full-time coverage.',
        'You are three weeks from your biggest intake of the year and cannot spare an hour to set it up.',
        'You want it to replace a front desk person rather than cover the hours she cannot.',
        'You want a guarantee on enrollments. I will not give one, because it depends on things I do not control.',
        'You are not going to look at the call log. If nobody reads the numbers, the system stops improving and I would rather tell you that now.',
      ],
    },
    {
      kind: 'cta',
      title: 'Thirty minutes, and you can push on all of it',
      body:
        'The Leakage Diagnosis Call is free and it is genuinely a diagnosis. Bring your missed-call count and your questions, including the ones about whether I am the right person to do this for your school.',
      link: { to: '/objections', label: 'Read the straight answers first' },
    },
  ],
};

export default founder;
