import type { PageContent } from '../types';

const page: PageContent = {
  path: '/founder-v2', label: 'Founder 2.0',
  eyebrow: 'A note from Ammar Alkheder · 2.0',
  h1: 'Your School’s Name Is on the Greeting. Mine Is Behind the Work.',
  lede: 'I’m Ammar Alkheder, founder of MatBoss. You are trusting a service with conversations that shape how families see your school. That deserves a clear account of who is responsible and what the service is here to do.',
  chips: ['A named founder', 'A specific craft', 'Work you can inspect'],
  seoTitle: 'Founder 2.0 — The Responsibility Behind MatBoss',
  seoDescription: 'Ammar Alkheder on building MatBoss for martial arts schools: practical specialization, visible work and responsibility for the experience callers receive.',
  edition: { originalPath: '/founder', bookingTitle: 'Talk to the Person Behind the Service', bookingBody: 'Book a free 30-minute conversation with Ammar Alkheder about your school and what you need from the relationship.' },
  blocks: [
    { kind: 'prose', body: 'If a parent receives the wrong class time, they will not separate the phone service from the academy. They will say your school gave them the wrong time. That is the responsibility at the centre of MatBoss. The conversation happens under your name, and the work behind it needs to earn that place.' },
    { kind: 'callout', tone: 'gold', title: 'The standard I want you to use', body: 'Could you explain this service to another school owner using something you have actually seen? A useful conversation. A booking that reached the right place. A problem that was acknowledged and corrected. That is the kind of recommendation worth earning.' },
    { kind: 'points', title: 'Why I keep the work close to martial arts schools', columns: 1, items: [
      { title: 'The details change the welcome', body: 'A nervous adult asking about a first BJJ class needs a different answer from a parent choosing a program for a young child. Your terminology, trial rules and class structure matter. Knowing the industry helps me ask better questions; your school’s information still decides the answers.' },
      { title: 'Repeated work should produce better tools', body: 'A question clarified during setup should become part of the reference. A failure found in testing should become a test that can be run again. That is how experience becomes useful: it leaves behind something that makes the next piece of work more dependable.' },
      { title: 'The owner’s attention is part of the cost', body: 'A service can be inexpensive on an invoice and expensive to supervise. Every extra explanation, unowned message or unclear status consumes your time. I want the work to be understandable enough that you can make a decision and get back to running the school.' },
    ] },
    { kind: 'prose', body: 'You should also be able to see who you are buying from. MatBoss is operated by Ammar Alkheder, an Austrian sole proprietor, with the business details and contact information published on this site. A name and registration are a starting point. The stronger test is whether the conversation, the setup and the ongoing work support the promises being made.' },
    { kind: 'points', title: 'What I want the relationship to look like', items: [
      { title: 'Your reason for buying stays in view', body: 'If you came because your spouse was tired of dealing with enquiries at home, a report full of technical activity misses the point. We should talk about whether that burden has changed. The measure of usefulness comes from your original problem.' },
      { title: 'Problems get described plainly', body: 'When something goes wrong, the useful questions are what happened, who was affected and what needs to change. An explanation earns its place when it helps resolve the issue. You should not have to learn the machinery to get a clear answer.' },
      { title: 'Further work needs a reason', body: 'Another campaign or workflow should solve a problem you can identify. First establish whether the initial service helps. Expansion makes sense when there is a next job worth doing, rather than simply another feature available to sell.' },
      { title: 'Your decision deserves respect', body: 'Some schools already have the coverage they need. Some have a different bottleneck. I would rather work from those facts than make every conversation end with the same recommendation. A useful diagnosis can end with a decision to wait.' },
    ] },
    { kind: 'cta', title: 'Judge the Work and the Person Doing It', body: 'Bring the question that matters to you: the school setup, how we handle a mistake, or whether this is the right job to automate. That is a better beginning than a rehearsed pitch.', primary: { href: '#booking', label: 'Speak With Ammar' }, link: { to: '/objections-v2', label: 'Questions worth bringing' } },
  ],
};
export default page;
