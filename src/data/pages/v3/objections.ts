import type { PageContent } from '../types';

const page: PageContent = {
  path: '/objections-v3',
  label: 'Straight Answers 3.0',
  eyebrow: 'For whoever shares the decision · 3.0',
  h1: 'For the Person Who Wasn’t on the Call.',
  lede:
    'Plenty of schools are run by two people even when only one signs: a partner, a co-owner, the person who keeps the books, the one who ends up answering the school phone at dinner. If this page was forwarded to you, these are probably the questions you are about to ask — answered without a sales call.',
  chips: ['Written for the skeptic', 'Nine plain answers', 'Decide it together'],
  seoTitle: 'Straight Answers 3.0 — For Co-Owners, Partners and Bookkeepers',
  seoDescription:
    'Plain answers for the person who shares the decision but missed the demo: what MatBoss is, what it asks of you, who is responsible, and how you would stop it.',
  edition: {
    originalPath: '/objections',
    previousEditionPath: '/objections-v2',
    bookingTitle: 'Book a Time You Can Both Join',
    bookingBody:
      'Pick a slot after classes when both of you are free. Thirty minutes, and the skeptic is welcome to lead the conversation.',
  },
  blocks: [
    {
      kind: 'prose',
      body:
        'If someone at your school said “have a look at this,” you are the most important reader on this site. The person on the demo heard a confident voice book a trial. You are going to hear about it at the kitchen table, with the card statement open. Being the skeptic is not being difficult. It is a job, and the schools that make good decisions usually have someone doing it. Here are the questions skeptics actually ask, in roughly the order they come.',
    },
    {
      kind: 'points',
      title: 'What you would be buying',
      columns: 1,
      items: [
        {
          title: 'What is it, in one sentence?',
          body:
            'A voice agent that answers your school’s phone when nobody else can, in your school’s name. It says it is an AI assistant, answers from information your school approves, offers trial times, sends confirmations and reminders, and passes anything personal to a named person at your school.',
        },
        {
          title: 'Isn’t this just a gadget?',
          body:
            'Set the AI aside for a moment. The only question that matters is whether parents who ring between five and nine get an answer. If they already do, it is a gadget and you should say no. If they don’t, it is cover for hours your school currently leaves empty.',
        },
        {
          title: 'Who are we actually paying?',
          body:
            'MatBoss is run by its founder, Ammar Alkheder, an Austrian sole proprietor (GISA registration 39216625), rather than an agency with a rotating account team. The person on the diagnosis call is the person responsible for the work.',
        },
        {
          title: 'Is it allowed to record parents? Does it have to admit it’s an AI?',
          body:
            'It says it is an AI at the start of every call, and recording consent is handled in the greeting and in your agreement. The rules differ by country and state and are tightening, which is why both are on by default. It doesn’t ask for a child’s name, school or health information.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'gold',
      title: 'Bring evidence to the table, not enthusiasm',
      body:
        'If you were the one on the demo, don’t forward a brochure. Bring two things: last month’s call log for the hours nobody could pick up, and the score from grading your own phone with four test calls. The person who wasn’t on the call deserves numbers, not adjectives.',
    },
    {
      kind: 'points',
      title: 'What it would change',
      columns: 1,
      items: [
        {
          title: 'I’m the one who answers the school phone at dinner. What changes for me?',
          body:
            'The calls you have been catching — while cooking, during bedtime, on the one evening you sat down — get answered without you. What still reaches you is the short list your school decides should: a complaint, an injury question, a member who wants a person. Those arrive as a text with the caller’s details, so you deal with them when you choose rather than when the phone rings.',
        },
        {
          title: 'What will it ask of us?',
          body:
            'At the start, one intake form, a kickoff call and listening to the test calls before anything goes live. After that, reading a short weekly message and saying when something changes — a new class, a holiday closure, a different trial offer.',
        },
        {
          title: 'How will we know whether it’s paying for itself?',
          body:
            'Agree the test before you start: which hours it covers, how many new enquiries arrive in them, how many trials they produce and how many of those become members. By day 30 you will have the first three numbers; members take longer to judge. If the arithmetic doesn’t work at your tuition, it doesn’t work.',
        },
        {
          title: 'What happens to our number if we stop?',
          body:
            'Nothing happens to the number itself. Calls reach MatBoss because your line forwards to it. Stop the service, switch the forwarding off, and your phone rings at the school exactly as it did before. Read the notice period in the service terms before you sign, so stopping holds no surprises.',
        },
        {
          title: 'Why not just carry on as we are?',
          body:
            'Sometimes you should. If someone already answers every call during classes and after close, and the call log backs that up, this buys you very little. The honest tie-breaker is the call log — not your instinct, and not your partner’s.',
        },
      ],
    },
    {
      kind: 'checklist',
      title: 'Decide it together with five facts',
      items: [
        'How many new-enquiry calls arrived last month in hours nobody could answer.',
        'What one new member is worth to the school over the time members usually stay.',
        'Which calls must always reach one of us personally.',
        'Which evenings we would get back if the phone were covered.',
        'What we would need to see at day 30 to keep it — and what would make us stop.',
      ],
    },
    {
      kind: 'cta',
      title: 'Book the Call Together',
      body:
        'Thirty minutes after classes, with both of you on the line. Bring the questions this page didn’t answer — especially the uncomfortable ones.',
      primary: { href: '#booking', label: 'Book a Joint Diagnosis Call' },
      link: { to: '/founder-v3', label: 'What happens when something goes wrong' },
    },
  ],
};

export default page;
