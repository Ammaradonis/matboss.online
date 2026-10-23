import type { PageContent } from '../types';

const page: PageContent = {
  path: '/missed-call-recovery-v2', label: 'Missed Call Recovery 2.0',
  eyebrow: 'Missed calls · 2.0',
  h1: 'Before You Buy More Leads, Find Out What Happened to the Last Ones.',
  lede: 'Your ads, reviews and referrals have already done the hard part: someone chose to contact your school. MatBoss helps that interest reach a conversation and a trial invitation instead of disappearing into an unworked call log.',
  chips: ['Protect the demand you earned', 'Find the actual coverage gap', 'Count unique enquiries'],
  seoTitle: 'Missed Call Recovery 2.0 — Make More of the Demand You Already Have',
  seoDescription: 'Audit the gap between a martial arts enquiry and a useful response. Find where phone coverage can help before increasing your advertising budget.',
  edition: { originalPath: '/missed-call-recovery', bookingTitle: 'Bring Ten Recent Unanswered Calls', bookingBody: 'We’ll help separate genuine enquiries, repeat attempts and follow-up gaps during your free diagnosis.' },
  blocks: [
    { kind: 'prose', body: 'Picture a parent who found you through another family. They read your reviews, checked the journey and decided your school was worth calling. No advertising campaign can manufacture a warmer introduction than that. Yet your phone log may show nothing beyond a number and “missed.” The work that earned their interest is visible everywhere except the place where someone was supposed to help them act on it.' },
    { kind: 'points', title: 'There are three places to look before changing the ads', columns: 1, items: [
      { title: 'Did someone reach the caller?', body: 'An outbound attempt is useful evidence of effort. It does not tell you whether you spoke. Check whether a real conversation followed the unanswered call. If the only record is “called back,” you still do not know what happened to the enquiry.' },
      { title: 'Was there a useful next step?', body: '“We offer kids’ classes” leaves a parent with another job. An appropriate class, a clear trial offer and a way to choose a time move the decision forward. Look for enquiries that were answered politely but never invited anywhere.' },
      { title: 'Did the next person know about it?', body: 'A caller should not arrive for a trial that the instructor knows nothing about. Check where the details went and who owned the next step. Sometimes the phone was answered perfectly and the information stopped there.' },
    ] },
    { kind: 'steps', title: 'A small audit is enough to choose a starting point', items: [
      { label: 'Collect', title: 'Use a recent, ordinary week', body: 'Pull the inbound log and your trial diary for the same dates. Include the hours you were staffed as well as the hours you were closed. A busy reception can have a coverage gap even when someone is sitting at the desk.' },
      { label: 'Sort', title: 'Count people rather than rings', body: 'Separate new enquiries from existing members, suppliers, spam and repeat attempts. Mark unknown callers as unknown. Three calls from one parent are one opportunity, and an unanswered number alone does not prove that a student was lost.' },
      { label: 'Choose', title: 'Cover the gap that actually exists', body: 'If the gap is after closing, discuss after-hours coverage. If it happens during class changeovers, look at overflow. MatBoss can answer routine enquiries and move suitable callers toward a trial within the scope agreed for your school.' },
    ] },
    { kind: 'callout', tone: 'red', title: 'Your marketing may be working better than your booking diary suggests', body: 'When enquiries arrive but do not reach a conversation, buying more traffic increases the workload at the same weak point. Fixing the response gives the demand you already earned a better chance to turn into attendance.' },
    { kind: 'prose', body: 'There is another possible finding: your team already reaches nearly every genuine enquiry. In that case, phone answering may not be your next investment. Perhaps the trial offer is unclear or the available times do not suit families. The point of the audit is to locate the obstacle, so the money you spend next has a specific job.' },
    { kind: 'cta', title: 'Find the Gap Before Funding More Traffic', body: 'Bring your call log and trial diary. We’ll trace a few real enquiries together and identify which part of the response needs attention.', primary: { href: '#booking', label: 'Review My Enquiry Handling' }, link: { to: '/no-show-recovery-v2', label: 'Calls answered, but trials still empty?' } },
  ],
};
export default page;
