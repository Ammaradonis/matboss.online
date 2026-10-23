import type { PageContent } from '../types';

const page: PageContent = {
  path: '/no-show-recovery-v2', label: 'Trial No-Show Recovery 2.0',
  eyebrow: 'Trial attendance · 2.0',
  h1: 'Make the First Class Easier to Attend.',
  lede: 'A trial booking is a plan made before the rest of the week happens. Give families the practical details, an easy way to change that plan and a welcome that still feels open if they miss it.',
  chips: ['Clear arrival details', 'Room to reschedule', 'A respectful second invitation'],
  seoTitle: 'No-Show Recovery 2.0 — Help Families Make It to Their First Class',
  seoDescription: 'Turn a trial reservation into a manageable first visit with useful confirmations, reminders and respectful rebooking. Measure attendance, not message volume.',
  edition: { originalPath: '/no-show-recovery', bookingTitle: 'Walk Through Your Next Trial Visit', bookingBody: 'Bring the confirmation and reminder you send today. We’ll look for the questions a new family still has to answer.' },
  blocks: [
    { kind: 'prose', body: 'Consider an adult beginner sitting in the car outside your academy. They booked enthusiastically on Monday. Now they are wondering whether everyone else will be advanced, whether they should have bought a uniform, and which door to use. The booking exists. The confidence to walk in may not. That is a different problem from forgetting a date, and another “don’t forget” message does very little to solve it.' },
    { kind: 'points', title: 'Every message should remove a small obstacle', items: [
      { title: '“Am I going to the right place?”', body: 'Include the address and the entrance instructions that regular members no longer notice. If parking or finding the room confuses first-time visitors, put the answer in the confirmation. A parent should be able to hand the message to the other parent and still get everyone there.' },
      { title: '“What do I need?”', body: 'State your actual clothing and equipment rules, the trial cost and when to arrive. A beginner should not have to research what a gi is to decide whether they can attend. Use the same plain explanation your instructor gives at the door.' },
      { title: '“What if this time stops working?”', body: 'Give people a clear way to request a different slot. A shift change or a sick child need not end the enquiry. Confirm the replacement before treating the old reservation as resolved, and make sure your team can see which appointment is current.' },
      { title: '“Is it awkward to ask again?”', body: 'After a missed visit, leave the invitation open. An example: “Sorry we missed you. Would another day work better?” The purpose is to make replying comfortable. Blame gives an already hesitant person another reason to stay quiet.' },
    ] },
    { kind: 'callout', tone: 'gold', title: 'The reminder is part of the welcome', body: 'Your school starts making an impression before anyone steps onto the mat. A useful message says you have thought about the first visit. MatBoss helps send the confirmation, reminder and rebooking sequence agreed for your school, so that welcome does not depend on somebody finding five spare minutes.' },
    { kind: 'checklist', title: 'Agree the stopping rules as well as the sending rules', items: [
      'A cancellation should stop reminders for the cancelled class.',
      'A changed booking should use the new date and time.',
      'A request to stop messages should be respected.',
      'A personal concern should reach the staff member who can help.',
      'A family who has already attended should not receive a no-show invitation.',
    ] },
    { kind: 'rows', title: 'The measure that matters is who arrives', intro: 'Illustrative example only: compare the same group of trial bookings through to attendance.', items: [
      { left: 'Original trial bookings', right: '20' },
      { left: 'Attended the first appointment', right: '12' },
      { left: 'Missed the first appointment', right: '8' },
      { left: 'Later attended after rebooking', right: '3' },
      { left: 'Unique people who attended', right: '15', strong: true },
    ], footnote: 'This example is not a MatBoss result. A rebooking is not an attendance, and the same person should not be counted twice. Allow enough time for the later visit to happen.' },
    { kind: 'cta', title: 'Make Your Next Trial Invitation Easier to Accept', body: 'We’ll review the journey from booking to arrival and choose the most useful change. Sometimes that is a reminder; sometimes it is simply answering the question everyone feels embarrassed to ask.', primary: { href: '#booking', label: 'Review My Trial Welcome' }, link: { to: '/first-30-days-v2', label: 'How to judge the first month' } },
  ],
};
export default page;
