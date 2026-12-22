// The homepage's rotating headlines: written and chosen by the Ollama model on the hero server (gemma3:4b) from the
// founder's notes (master.txt, 184 pieces, 240 drafts), with
// `python -m backend.matboss_hero headlines master.txt --count 19` (hero-pipeline/README.md, "Homepage headlines").
// Drafts stating money, percentages or counts (worked examples in the notes, not facts), saying the AI fails, or not
// spoken to a school owner were dropped. Shown in a new random order every round, one every 1.7 s, typed by
// TypewriterHeadline; the rotation never ends.
export const HERO_HEADLINES: string[] = [
  'Parents call after work - lost bookings.',
  'Every Missed Trial is a Walking Loss',
  'Lost Calls = Lost Kids: Book Trial Classes Now',
  'Missed Calls = Lost Revenue: Stop the Silent Drain',
  "Lost Calls = Lost Students: Don't Let Them Hang Up",
  'Missed Calls = Empty Gyms: 6pm is the New Deadline',
  "Your School's on Hold - Are You Losing Students?",
  '4 PM Calls Ring Out: Are You Losing Students?',
  'Every Missed Call Costs You Students - Now',
  'Your phone rings during class. Stop losing parents.',
  'Your phone rings at 8:40pm - no one answers.',
  'Answer Every Parent Call Even At 10 PM',
  "Your School's Money is Hanging Up.",
  'Stop the Phone Ringing Out',
  'Three Calls Missed: Trust Lost Forever',
  "Your students are slipping away – and it's costing you.",
  'Every week, students walk away.',
  'Lost Trial Classes? Missed Calls Costing You Thousands',
  "Missed Trials? You're Losing Students",
];

// What screen readers and search engines read as the page's main heading: it does not rotate.
export const HERO_HEADLINE_LABEL = 'Your phone rings during class. Now it gets answered.';
