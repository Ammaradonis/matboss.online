import type { PageContent } from '../types';

const page: PageContent = {
  path: '/first-30-days-v2', label: 'Your First 30 Days 2.0',
  eyebrow: 'The first month’s evidence · 2.0',
  h1: 'At Day 30, You Should Have Evidence for the Next Decision.',
  lede: 'Your first month has a job: show what the service handled, where it helped and what still needs work. Agree the scorecard before launch so a busy call log cannot be mistaken for a business result.',
  chips: ['A starting point', 'Visible work', 'An informed next step'],
  seoTitle: 'First 30 Days 2.0 — Evidence for Your Next MatBoss Decision',
  seoDescription: 'Evaluate the first month of MatBoss with a baseline, useful call reviews, clear outcome counts and a decision based on your school’s original goal.',
  edition: { originalPath: '/first-30-days', bookingTitle: 'Choose Your First-Month Question', bookingBody: 'Use the free diagnosis to decide what you would need to see to call the service useful at your school.' },
  blocks: [
    { kind: 'prose', body: '“It seems to be working” is a weak reason to keep paying. So is “the phone has been quiet” as a reason to stop. You need to see what happened during the agreed coverage, which enquiries moved forward and what your team still had to do. The first month should make those facts easier to see.' },
    { kind: 'steps', title: 'A review plan for the first 30 days of live service', intro: 'Setup comes first. Start this review period when the agreed workflow goes live so the observation dates are meaningful.', items: [
      { label: 'Before live', title: 'Write down why you are buying', body: 'Choose the main question: are after-hours enquiries getting a response, are more booked trials attending, or is the desk spending less time on repeated questions? Record a comparable recent period where records exist. If they do not, say so and begin measuring.' },
      { label: 'Week 1', title: 'Inspect the conversations behind the counts', body: 'Review the first live examples against the approved school information. Look for accuracy, suitable invitations and clear handoffs. An enquiry handled awkwardly is something to investigate, even if the call counter says it was answered.' },
      { label: 'Week 2', title: 'Follow the enquiry into the school', body: 'Check whether staff received what they needed and whether bookings or requests reached the right destination. Confirm attendance separately. This is where a promising phone conversation meets the daily routine that has to support it.' },
      { label: 'Week 3', title: 'Make a specific improvement and check it', body: 'Use a recurring question or a failed handoff to choose an adjustment. Record what changed and why. Test the revised version. If the current setup is working well, verify it rather than manufacturing a problem to make the report interesting.' },
      { label: 'Day 30', title: 'Choose the next step from the evidence', body: 'Review the original question, the results and the unresolved issues. Continue the useful scope, adjust a weak part, or discuss ending the service. A low-volume month may leave the commercial answer uncertain; any further observation should be an explicit decision about time and cost.' },
    ] },
    { kind: 'rows', title: 'A short report with distinct meanings', items: [
      { left: 'Calls handled', right: 'Activity', note: 'Include the date range and coverage hours.' },
      { left: 'Unique new enquiries', right: 'Opportunities', note: 'Separate existing members, spam and repeat attempts.' },
      { left: 'Confirmed trials', right: 'Bookings', note: 'Keep requests awaiting staff approval separate.' },
      { left: 'Trials attended', right: 'Visits', note: 'Use the school’s attendance record.' },
      { left: 'New paid memberships', right: 'Commercial outcome', note: 'Verified by the school; distinguish attribution from proven additional revenue.' },
      { left: 'Open issues and changes', right: 'Next actions', note: 'Each needs an owner and a way to check completion.' },
    ] },
    { kind: 'callout', tone: 'gold', title: 'The quiet benefit needs to be visible too', body: 'If the original problem was the owner’s interrupted evenings, ask whether those evenings changed. If it was the desk’s repeated callbacks, check that workload. Revenue matters, and so does the specific responsibility you wanted taken off your hands.' },
    { kind: 'prose', body: 'One month is not always enough to know how long a new member will stay, or whether a seasonal increase would have happened anyway. It is enough to begin separating facts from guesses. You should leave the review knowing what the service did, what your school achieved afterwards and what remains uncertain. That makes the next payment a decision rather than a habit.' },
    { kind: 'cta', title: 'Decide What Success Would Look Like Before You Start', body: 'Bring the problem that made you look for help this week. We’ll turn it into a practical first-month question and identify the records needed to answer it.', primary: { href: '#booking', label: 'Set My First-Month Scorecard' }, link: { to: '/revenue-math-v2', label: 'Put a cost against the result' } },
  ],
};
export default page;
