import type { PageContent } from '../types';

const page: PageContent = {
  path: '/keeps-your-front-desk-v2', label: 'Your Front Desk 2.0',
  eyebrow: 'The work your team is there to do · 2.0',
  h1: 'Let Your Best People Finish the Conversation in Front of Them.',
  lede: 'A parent at the counter deserves attention. So does the person calling. Give routine enquiries a clear route, and give your team the space to handle the relationships that need them.',
  chips: ['Fewer interruptions', 'Shared school knowledge', 'Clear handoffs'],
  seoTitle: 'Your Front Desk 2.0 — Give Staff Room to Do Their Best Work',
  seoDescription: 'Build phone coverage around your martial arts staff. Define routine tasks, personal conversations and handoffs so enquiries keep moving without constant interruption.',
  edition: { originalPath: '/keeps-your-front-desk', bookingTitle: 'Bring the Person Who Runs Your Desk', bookingBody: 'Their examples will help us design a workable division of responsibilities during the free diagnosis call.' },
  blocks: [
    { kind: 'prose', body: 'Your receptionist is halfway through helping a parent whose child wants to quit. The phone rings. They can answer it and interrupt an important conversation, or let it ring and leave another family waiting. Asking them to work faster does not create a second pair of ears. Better routing can give both people a next step.' },
    { kind: 'rows', title: 'Give each kind of conversation an owner', intro: 'Agree this division with your team before changing how calls are routed.', items: [
      { left: 'Timetable, trial offer and what to bring', right: 'Approved routine answers', note: 'MatBoss can handle these from your school’s reference information.' },
      { left: 'A suitable trial request', right: 'Agreed booking route', note: 'Direct booking where supported; a clear staff handoff where confirmation is needed.' },
      { left: 'A worried parent or a membership exception', right: 'Your named staff member', note: 'Personal judgment stays with someone who knows the school.' },
      { left: 'An updated schedule or policy', right: 'School approval', note: 'One person confirms the facts so your desk and agent give the same answer.' },
    ] },
    { kind: 'points', title: 'The handoff is where relief becomes real', items: [
      { title: 'Send a task someone can finish', body: '“Please call this number” leaves the desk to reconstruct the enquiry. A useful handoff includes the reason for the call, the relevant program or requested time, and what still needs a decision. Keep the information relevant to the job.' },
      { title: 'Choose a destination people already check', body: 'Another notification channel can become another place to miss things. Decide with your team where enquiries should arrive and who checks them. The right destination depends on how your school already works.' },
      { title: 'Give the cover person the same answers', body: 'Holiday cover should not mean starting from zero. The approved school information also gives your team a reference. Each answer you clarify once is one fewer reason to interrupt the owner next time.' },
      { title: 'Close the loop after the callback', body: 'Once staff have resolved an enquiry, they need a way to mark it handled in their working process. Otherwise two people may chase the same parent while another waits. Ownership needs an ending as well as a beginning.' },
    ] },
    { kind: 'callout', tone: 'gold', title: 'Ask your team what they would use the time for', body: 'Perhaps it is welcoming the new family properly, preparing the trial list or following up with a member who has stopped attending. That answer tells you whether reducing interruptions would improve the school. A theoretical wage saving says much less.' },
    { kind: 'checklist', title: 'A useful conversation to have before setup', items: [
      'Which repeated questions would you happily hand over?',
      'Which conversations should always reach you?',
      'What information is usually missing when someone passes you a message?',
      'Who covers your enquiries when you are away?',
      'What would make this feel like help rather than another job?',
    ] },
    { kind: 'prose', body: 'MatBoss is most useful when that division is clear. The agent handles the agreed routine work; your team can spend its attention on people already in the building and enquiries that need judgment. The owner stops being the only person who knows the answer. That is a stronger school, even before you count another trial.' },
    { kind: 'cta', title: 'Design the Handoff With the People Who Will Use It', body: 'Invite your front desk lead to the diagnosis call. We’ll work from one routine enquiry and one difficult conversation to see where coverage would actually help.', primary: { href: '#booking', label: 'Plan Our Front-Desk Handoff' }, link: { to: '/pricing-and-launch-v2', label: 'What we need before launch' } },
  ],
};
export default page;
