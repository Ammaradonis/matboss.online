import type { PageContent } from '../types';

const page: PageContent = {
  path: '/how-it-works-v2',
  label: 'How It Works 2.0',
  eyebrow: 'How it works · 2.0',
  h1: 'Your Best Front-Desk Answers. Written Down. Put to Work.',
  lede: 'You already know how to welcome a beginner. MatBoss turns that knowledge into a repeatable conversation, so the next caller gets a useful answer without waiting for the one person who knows everything.',
  chips: ['Your school’s rules', 'A clear next step', 'Test it yourself'],
  seoTitle: 'How MatBoss Works 2.0 — Turn School Knowledge Into Booked Trials',
  seoDescription: 'See how your timetable, trial rules and front-desk knowledge become a tested phone conversation, with clear boundaries and a practical booking handoff.',
  edition: {
    originalPath: '/how-it-works',
    bookingTitle: 'Bring the Question Your Front Desk Hears Most',
    bookingBody: 'Use your free 30-minute call to walk through the answer, the booking and the handoff for your school.',
  },
  blocks: [
    { kind: 'prose', body: '“Can I start if I have never trained?” Your best receptionist knows the answer involves more than a yes. Which beginner class? Is equipment needed? How early should the caller arrive? That knowledge is valuable. When it lives in one person’s head, everyone else has to interrupt them to use it. MatBoss gives those everyday answers a place to live and a job to do.' },
    { kind: 'steps', title: 'Four decisions turn school knowledge into a working conversation', items: [
      { label: 'The facts', title: 'Decide what a caller can rely on', body: 'We start with your actual timetable, age groups, trial offer and pricing policy. If your website and front desk give different answers, we resolve that before building. The result is one approved reference for your school, including closures and classes that cannot take another trial.' },
      { label: 'The invitation', title: 'Give interest somewhere to go', body: 'A friendly answer should lead to a practical invitation. The agent offers a suitable trial from the booking arrangement agreed for your school. If a caller is only researching, it answers the question without treating every conversation as permission to book.' },
      { label: 'The boundary', title: 'Name the questions a person should answer', body: 'A request to change a membership, discuss an injury or resolve a complaint needs your judgment. We define those handoffs in advance, including who receives the message. The useful outcome is a person with enough context to help, rather than a caller repeating the entire story.' },
      { label: 'The check', title: 'Follow the information all the way through', body: 'You hear the conversation before launch. We also check where the details arrive. A convincing voice is only half the job: the class, time and contact information need to reach the place your team actually uses.' },
    ] },
    { kind: 'callout', tone: 'gold', title: 'A requested time and a confirmed booking are different things', body: 'Direct booking depends on the connection available for your school. Where your front desk must confirm a request, the caller should hear that clearly. We agree that route during setup. A calendar that still needs a human check should never be presented as a completed reservation.' },
    { kind: 'checklist', title: 'Give the demo a proper workout', intro: 'Use a fictional caller. Try the questions that matter at your school.', items: [
      'Ask for a beginner class, then change the day you can attend.',
      'Ask a price question twice in different words. Listen for a consistent answer.',
      'Request a class that is full or outside the relevant age group.',
      'Ask something the school has not supplied an answer for.',
      'Check whether the final message says “booked” or “waiting for confirmation” correctly.',
    ] },
    { kind: 'prose', body: 'This is what you are buying: the work of turning your school’s way of doing things into a dependable routine. You supply the knowledge. We configure the conversation and test the route to your team. When the timetable changes, that reference needs updating too. A good setup makes the answer easier to maintain than a chain of messages between staff.' },
    { kind: 'cta', title: 'Hear the Conversation Before You Make the Decision', body: 'Try the live front-desk demo on the homepage, then bring your school’s hardest everyday question to the diagnosis call.', primary: { href: '/#front-desk-demo-heading', label: 'Try the Front-Desk Demo' }, link: { to: '/objections-v2', label: 'What to test before buying' } },
  ],
};
export default page;
