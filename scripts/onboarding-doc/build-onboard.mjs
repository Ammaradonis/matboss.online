/**
 * Generates `the-onboard.docx` — the client-facing onboarding document.
 *
 * Lesson applied (batch-01.md:323): "onboard with a Google Doc for schedule,
 * pricing and FAQs instead of a client portal." This file is built to be
 * uploaded to Drive as a Google Doc and shared with the paying school owner,
 * so it is written to *them*, in their language, with fields they fill in.
 */
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  HeadingLevel,
  TableLayoutType,
  ShadingType,
  PageBreak,
} from 'docx';
import { writeFileSync } from 'node:fs';

const RED = '991B1B';
const DARK = '1A1A1A';
const GREY = '6B7280';
const GOLD = 'A16207';
const LINE = 'D1D5DB';

const FONT = 'Calibri';

/* ── primitives ───────────────────────────────────────────── */

const run = (text, o = {}) =>
  new TextRun({ text, font: FONT, size: o.size ?? 21, bold: o.bold, italics: o.italics, color: o.color, allCaps: o.allCaps, characterSpacing: o.spacing });

const para = (children, o = {}) =>
  new Paragraph({
    children: Array.isArray(children) ? children : [children],
    spacing: { before: o.before ?? 60, after: o.after ?? 120, line: o.line ?? 300 },
    alignment: o.align,
    indent: o.indent,
    keepNext: o.keepNext,
    border: o.border,
  });

const h1 = (text, n) =>
  new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 400, after: 160 },
    keepNext: true,
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: RED, space: 6 } },
    children: [new TextRun({ text: `${n}.  ${text}`, font: FONT, size: 30, bold: true, color: RED })],
  });

const h2 = (text) =>
  new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 280, after: 120 },
    keepNext: true,
    children: [new TextRun({ text, font: FONT, size: 24, bold: true, color: DARK })],
  });

const h3 = (text) =>
  new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 200, after: 90 },
    keepNext: true,
    children: [new TextRun({ text, font: FONT, size: 21, bold: true, color: GOLD })],
  });

const body = (text, o = {}) => para(run(text, o), o);

/** The instruction/answer line the owner fills in. */
const field = (label, hint) => [
  para(run(label, { bold: true, size: 20 }), { before: 140, after: 40, keepNext: true }),
  ...(hint ? [para(run(hint, { italics: true, size: 18, color: GREY }), { before: 0, after: 60 })] : []),
  para(run(''), { after: 180, border: { bottom: { style: BorderStyle.DOTTED, size: 6, color: LINE, space: 4 } } }),
];

const note = (text) =>
  new Paragraph({
    spacing: { before: 140, after: 160 },
    shading: { type: ShadingType.CLEAR, fill: 'FEF3C7' },
    border: { left: { style: BorderStyle.SINGLE, size: 18, color: GOLD, space: 8 } },
    children: [run(text, { size: 19, color: '78350F' })],
  });

const quote = (text, who) => [
  para(run(`“${text}”`, { italics: true, size: 19, color: DARK }), {
    before: 120,
    after: who ? 40 : 140,
    indent: { left: 260 },
    border: { left: { style: BorderStyle.SINGLE, size: 12, color: RED, space: 8 } },
  }),
  ...(who ? [para(run(`— ${who}`, { size: 17, color: GREY }), { before: 0, after: 140, indent: { left: 260 } })] : []),
];

const bullet = (text, level = 0) => {
  const isCheck = text.startsWith('[');
  const label = isCheck ? text.slice(1).trim() : text;
  return new Paragraph({
    children: [run(isCheck ? `☐  ${label}` : `•  ${label}`, { size: 20 })],
    spacing: { before: 30, after: 60, line: 290 },
    indent: { left: 260 + level * 240, hanging: 170 },
  });
};

const numbered = (n, text) =>
  new Paragraph({
    children: [run(`${n}.  `, { bold: true, size: 20, color: RED }), run(text, { size: 20 })],
    spacing: { before: 60, after: 80, line: 290 },
    indent: { left: 280, hanging: 190 },
  });

/* ── table helper ─────────────────────────────────────────── */

const cell = (text, o = {}) =>
  new TableCell({
    width: o.width ? { size: o.width, type: WidthType.PERCENTAGE } : undefined,
    shading: o.fill ? { type: ShadingType.CLEAR, fill: o.fill } : undefined,
    margins: { top: 70, bottom: 70, left: 110, right: 110 },
    children: [
      new Paragraph({
        spacing: { before: 0, after: 0, line: 270 },
        children: (Array.isArray(text) ? text : [text]).map((t) =>
          run(typeof t === 'string' ? t : t.text, {
            size: o.size ?? 18,
            bold: o.bold ?? (typeof t === 'object' ? t.bold : false),
            color: o.color,
            italics: typeof t === 'object' ? t.italics : false,
          })
        ),
      }),
    ],
  });

const borders = {
  top: { style: BorderStyle.SINGLE, size: 4, color: LINE },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE },
  left: { style: BorderStyle.SINGLE, size: 4, color: LINE },
  right: { style: BorderStyle.SINGLE, size: 4, color: LINE },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: LINE },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: LINE },
};

const table = (headers, rows, widths, fillRows = [], opts = {}) => {
  const head =
    opts.headerRow === false
      ? []
      : [
          new TableRow({
            tableHeader: true,
            children: headers.map((t, i) => cell(t, { bold: true, fill: 'F9FAFB', width: widths[i] })),
          }),
        ];
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders,
    rows: [
      ...head,
      ...rows.map(
        (r, ri) =>
          new TableRow({
            children: r.map((t, i) => cell(t, { width: widths[i], fill: fillRows.includes(ri) ? 'FFFBEB' : undefined })),
          })
      ),
    ],
  });
};

const spacer = (h = 120) => new Paragraph({ spacing: { before: 0, after: h }, children: [run('')] });

/* ── content ──────────────────────────────────────────────── */

const children = [];

/* Cover */
children.push(
  new Paragraph({
    spacing: { before: 800, after: 60 },
    children: [run('MATBOSS', { size: 20, bold: true, color: RED, allCaps: true, spacing: 60 })],
  }),
  new Paragraph({
    spacing: { before: 0, after: 120 },
    children: [run('Your School Setup Document', { size: 52, bold: true, color: DARK })],
  }),
  new Paragraph({
    spacing: { before: 0, after: 240 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: RED, space: 10 } },
    children: [run('Everything we need from you to build your phone agent — in one place.', { size: 22, color: GREY })],
  }),
  spacer(200),
  table(
    ['', ''],
    [
      ['School name', ''],
      ['Owner name', ''],
      ['Date we got started', ''],
      ['Target go-live date', ''],
      ['Who at MatBoss is building this', ''],
    ],
    [34, 66],
    [],
    { headerRow: false }
  ),
  spacer(240),
  note(
    'How to use this document: work down it once, top to bottom — it takes about 25 minutes. Type straight into the boxes. Anything you do not know yet, write "don\'t know" and we will work it out together on the kickoff call. You do not need to be technical, and you will not be asked to configure anything yourself.'
  ),
  spacer(120),
  body(
    'Why we ask all of this: your agent answers the phone in your name, to parents who are deciding between you and the school across town. It can only be as good as what we put in it. The schools that get the best results from this are the ones who filled this in properly on day one — and it is the only admin we will ask of you.',
    { size: 20 }
  ),
  spacer(160),
  para(
    run(
      'One rule we hold to: nothing goes live on your phone line until we have run test calls and you have heard it and approved what it says. Your reputation is on that line, not ours.',
      { size: 20, bold: true, color: RED }
    ),
    {
      shading: { type: ShadingType.CLEAR, fill: 'FEF2F2' },
      border: { left: { style: BorderStyle.SINGLE, size: 18, color: RED, space: 8 } },
      before: 120,
      after: 160,
    }
  )
);

/* 1 — Where you are */
children.push(
  h1('Where you are right now', 1),
  body(
    'You have paid, so this is now our job, not a proposal. Here is exactly what happens next, and what we need from you at each step. If you only read one section of this document, read this one.',
    { size: 20 }
  ),
  spacer(80),
  table(
    ['When', 'What happens', 'What we need from you'],
    [
      ['Day 1', 'Kickoff call booked. You get this document.', 'This document, filled in as far as you can.'],
      ['Days 1–3', 'We build your agent from what is in here.', 'Nothing. We may ask two or three follow-up questions.'],
      ['Days 3–7', 'We run test calls on your number: nervous beginners, price questions, a cancellation, a spam call.', 'Listen to it once and tell us what to change.'],
      ['Before go-live', 'You approve the exact words your agent says.', 'A yes on the script, in writing.'],
      ['Go-live', 'Your number starts being answered. Billing starts here — not when you signed.', 'Nothing.'],
      ['Week 1', 'We read every call, fix what fumbled, and send you anything worth hearing.', 'Ten minutes to look at what we send.'],
      ['Day 30', 'Results review: calls answered, after-hours caught, trials booked — with the recordings behind each number.', 'Thirty minutes on a call.'],
    ],
    [13, 47, 40]
  ),
  spacer(140),
  body('Billing starts when your phone is actually being answered, not when you signed. If setup runs late, we tell you first and add time to your account.', { size: 19, italics: true, color: GREY }),
  spacer(140),
  h2('The one question we ask before anything else'),
  ...quote(
    'Before we configure anything — what do you need this thing to do that nobody is doing right now?',
    'We ask this on every setup. The answer is rarely "answer the phone."'
  ),
  ...field('Your answer:', 'Write as much or as little as you like. This is what we optimise for.')
);

/* 2 — The school */
children.push(
  h1('The school', 2),
  body('Basic details. Most of this we can pull from your website — please correct anything we got wrong.', { size: 20 }),
  spacer(80),
  ...field('School name, exactly as it should be said on the phone:'),
  ...field('How do you pronounce it?', 'If it is not obvious — e.g. "Shibumi — shih-BOO-mee". Getting this right matters more than it sounds.'),
  ...field('Is there a shorter name parents actually use?'),
  ...field('Your name and your role:'),
  ...field('Best mobile for alerts:', 'This is the number that gets texted when a parent needs a human. Please not the front desk phone.'),
  ...field('Best email for you:'),
  ...field('Who handles invoices and billing?', 'Name and email, if it is not you.'),
  ...field('Full address:', 'Including which entrance parents should use. This goes in the confirmation text.'),
  ...field('Your website:'),
  ...field('Your Google Business Profile link:', 'If you are not sure, search your school name on Google Maps and paste the link.'),
  ...field('Which disciplines do you teach?', 'BJJ, karate, taekwondo, Muay Thai, judo, MMA, boxing, kids programs — list them all.'),
  ...field('How many students do you have right now?'),
  ...field('How many trial classes do you run in a typical month?'),
  ...field('Out of ten booked trials, roughly how many actually turn up?', 'Your best guess is fine. We will get the real number for you once we are live.'),
  ...field('Do you have more than one location?', 'If yes, which one are we starting with? We always start with one.'),
  note(
    'Timezone check: we need to know the exact timezone your classes run in, because every reminder we send depends on it. Confirm this on the kickoff call — an hour of drift means reminders landing at the wrong time.'
  )
);

/* 3 — The phone */
children.push(
  h1('The phone', 3),
  body(
    'This is the section owners skip and then regret. If we get this wrong, the agent either never rings or answers calls you wanted to take yourself.',
    { size: 20 }
  ),
  spacer(80),
  ...field('Which number should the agent answer?'),
  ...field('Is that your main number, or a new one we set up?'),
  spacer(60),
  h3('How should it answer?'),
  bullet('☐  Answer every call, 24 hours a day'),
  bullet('☐  Let it ring at the desk first, and only pick up what nobody catches'),
  bullet('☐  Only answer outside our staffed hours'),
  bullet('☐  Something else — I will explain below'),
  ...field('If you chose the last one, explain here:'),
  spacer(60),
  ...field('Who answers this number today?', 'You, a spouse, the front desk, an answering service, nobody?'),
  ...field('What are your staffed hours?', 'The hours a human is genuinely able to pick up the phone.'),
  ...field('What does your current voicemail greeting say?', 'Paste it if you know it. We will keep or replace it — your call.'),
  ...field('If the agent cannot help someone, what should it do?', 'Take a message and text you, or transfer the call live?'),
  note(
    'About recording and disclosure: your agent will say it is an AI in its first sentence. We do this on purpose — it is required in a growing number of places, it costs nothing, and in practice parents do not mind. What parents mind is not getting an answer at all. We also need your written OK to record calls, which we will collect on the kickoff call.'
  )
);

/* 4 — People */
children.push(
  h1('Who we contact, and who we hand to', 4),
  body('Anything sensitive, urgent or unusual goes to a real person rather than being handled by the agent. Tell us who that person is.', { size: 20 }),
  spacer(80),
  table(
    ['', 'Name', 'Mobile', 'What they handle'],
    [
      ['Main contact for us', '', '', 'Everything day to day'],
      ['Who gets booking alerts', '', '', 'Texted each time a trial is booked'],
      ['Who handles complaints', '', '', 'Anyone upset, or a cancellation'],
      ['Backup, when the main contact is away', '', '', 'So nothing stalls on a holiday'],
    ],
    [26, 22, 20, 32],
    [0]
  ),
  spacer(140),
  ...field('Who at your school is allowed to approve changes to what the agent says?'),
  ...field('Is there anyone who must not be caught out by this?', 'Family businesses have politics. Tell us and we will work around it.'),
  ...field('What is the best number to reach you on if something goes wrong at 9pm?'),
  note(
    'If the agent ever says something wrong, or you are unhappy with anything at all, text us directly rather than waiting. We would rather hear it in week one than find out in month three.'
  )
);

/* 5 — Voice */
children.push(
  h1('How your agent sounds', 5),
  body('Your agent is the first voice many parents will ever hear from your school. Let us get it right.', { size: 20 }),
  spacer(80),
  ...field('Write the exact opening line you want it to say:', 'For example: "Thanks for calling Iron Tiger Martial Arts — this is their AI assistant. Are you asking about kids classes or adult classes?"'),
  ...field('Anything it should never say?', 'No medical claims, no promises about belts or grades, no comments about other schools — anything you want off the table.'),
  spacer(60),
  h3('Tone'),
  bullet('☐  Warm and friendly'),
  bullet('☐  Direct and to the point'),
  bullet('☐  Precise and professional'),
  spacer(60),
  ...field('Does it refer to itself as "we" or as an assistant?', 'Some schools prefer "the team at X", others prefer "an AI assistant for X".'),
  ...field('Do you want a second language line?', 'We build these as a separate add-on — tell us if it is something you want later.'),
  ...field('Any words, names or places it must pronounce correctly?', 'Instructor names, your town, a discipline name. This is the most common source of "it sounded silly".')
);

/* 6 — Schedule */
children.push(
  h1('Your class schedule', 6),
  body(
    'This is the most important page in this document. Every trial we book comes from this table, so please be thorough — and tell us about holidays, because booking a parent into a closed week is the worst thing that can happen.',
    { size: 20 }
  ),
  spacer(100),
  table(
    ['Day', 'Class name', 'Ages', 'Start', 'End', 'Instructor', 'Can trials join?'],
    [
      ['Monday', '', '', '', '', '', ''],
      ['Tuesday', '', '', '', '', '', ''],
      ['Wednesday', '', '', '', '', '', ''],
      ['Thursday', '', '', '', '', '', ''],
      ['Friday', '', '', '', '', '', ''],
      ['Saturday', '', '', '', '', '', ''],
      ['Sunday', '', '', '', '', '', ''],
    ],
    [12, 25, 11, 10, 10, 17, 15]
  ),
  spacer(100),
  body('If you run more than one class per day, copy the table or just list them below — whatever is quicker for you.', { size: 19, italics: true, color: GREY }),
  spacer(160),
  ...field('Any closures, holidays, gradings or competitions in the next six months?', 'These are the dates we must never book a trial into.'),
  ...field('Does your timetable change with the seasons?', 'Summer camps, holiday hours, exam weeks — if so, when does it change next?'),
  ...field('How much notice do you need before a trial is booked?', 'E.g. "not same-day", or "not within two hours".'),
  ...field('How far ahead should parents be able to book?'),
  ...field('Is there a limit on trial students per class?', 'If a class is full, what should the agent do instead?')
);

/* 7 — Programs and pricing */
children.push(
  h1('Programs, ages and prices', 7),
  body('This is what your agent gets asked about most. Please fill in as much as you can.', { size: 20 }),
  spacer(100),
  table(
    ['Program', 'Ages', 'Days / times', 'Monthly price', 'Joining fee', 'Trial allowed?'],
    [
      ['', '', '', '', '', ''],
      ['', '', '', '', '', ''],
      ['', '', '', '', '', ''],
      ['', '', '', '', '', ''],
      ['', '', '', '', '', ''],
      ['', '', '', '', '', ''],
    ],
    [24, 11, 21, 16, 14, 14]
  ),
  spacer(140),
  h2('The most important decision on this page'),
  body('How should your agent handle the price question? Pick one. We will not guess, because an agent improvising on price is the fastest way to lose a parent — and one wrong price quoted to the wrong person loses you the family.', { size: 20 }),
  spacer(60),
  bullet('☐  Quote prices directly, from the list above'),
  bullet('☐  Do not quote prices — invite them to the trial and let us handle money'),
  bullet('☐  Give a starting price or a range, then hand it to a human'),
  spacer(100),
  ...field('Belt testing and grading fees:', 'How much, and how often do they come round?'),
  ...field('Family, sibling or multi-student pricing:'),
  ...field('Contract terms:', 'Month to month, fixed term, notice period?'),
  ...field('Any discounts, and who qualifies?', 'Founding members, referrals, students, military, family.'),
  ...field('What is included in the monthly price?', 'Uniform, gradings, insurance, competitions?'),
  ...field('Anything the agent must never promise?', 'For example, "you will be a black belt in three years."')
);

/* 8 — The trial */
children.push(
  h1('Your trial offer', 8),
  body('The trial is what we are actually selling on the phone. We need it exactly right.', { size: 20 }),
  spacer(80),
  ...field('What exactly is the trial?', 'A free class, a free week, a paid intro, a two-class pass?'),
  ...field('How long does it last?'),
  ...field('What should the parent bring?', 'Clothing, water, a waiver?'),
  ...field('Who runs the trial, and what should the parent expect when they arrive?'),
  ...field('Who should the parent ask for at the door?'),
  ...field('Is there a waiver or liability form to sign?', 'If yes, where is the link? We can send it in the confirmation text.'),
  ...field('Is there a separate offer for adults and for kids?'),
  ...field('What happens after the trial?', 'Who follows up, when, and what do they say?')
);

/* 9 — Questions bank */
children.push(
  h1('The questions parents ask you', 9),
  body(
    'List the questions your front desk answers most often, and how you want them answered. This becomes your agent\'s knowledge base — and it is the difference between an agent that sounds like your school and one that sounds like a call centre.',
    { size: 20 }
  ),
  spacer(60),
  body('We have started you off with the ones every school gets. Fill in your answers.', { size: 19, italics: true, color: GREY }),
  spacer(100),
  table(
    ['Parent asks', 'What we should say', 'Send to a human?'],
    [
      ['"What age can they start?"', '', ''],
      ['"Can adults with no experience join?"', '', ''],
      ['"What should they wear to the first class?"', '', ''],
      ['"Is it gi or no-gi?"', '', ''],
      ['"How much is it a month?"', '', ''],
      ['"Do you do birthday parties?"', '', ''],
      ['"Can I watch the class?"', '', ''],
      ['"Do you run summer camps?"', '', ''],
      ['"Is there a contract?"', '', ''],
      ['"Is there parking?"', '', ''],
      ['"Do you do competitions?"', '', ''],
      ['', '', ''],
      ['', '', ''],
      ['', '', ''],
      ['', '', ''],
    ],
    [38, 44, 18]
  ),
  spacer(140),
  h3('These ones always go to a human — please confirm'),
  bullet('Anyone who wants to cancel or asks for a refund'),
  bullet('Anyone who is upset or making a complaint'),
  bullet('Anything about a specific child\'s health, injury, disability or behaviour'),
  bullet('Anything to do with child safety'),
  bullet('Anyone negotiating on price'),
  bullet('Anything legal, insurance-related or from the press'),
  ...field('Anything else you want sent straight to a person:')
);

/* 10 — Bookings */
children.push(
  h1('How trials get booked', 10),
  body('This decides whether a trial lands in your calendar or in your inbox.', { size: 20 }),
  spacer(80),
  ...field('What software holds your calendar?', 'MindBody, Zen Planner, Kicksite, PushPress, Spark, Gymdesk, Google Calendar, paper?'),
  ...field('Who manages that account, and can they give us access?', 'Name, email, and the best time to reach them.'),
  spacer(60),
  h3('What should the agent be allowed to do?'),
  bullet('☐  Book the trial directly into our system'),
  bullet('☐  Take the details and preferred time, and let our front desk confirm'),
  bullet('☐  Not sure — advise us'),
  spacer(100),
  ...field('Who should receive the booking details, and how?', 'Text, email, or straight into the software?'),
  ...field('What should the confirmation text to the parent say?', 'We will draft this for you if you prefer — leave blank and we will.'),
  ...field('Do you want the parent to get an email as well as a text?'),
  ...field('If two parents want the last trial space, what should happen?')
);

/* 11 — No-shows */
children.push(
  h1('When someone does not turn up', 11),
  body(
    'A booked trial that nobody attends is not a lost family — it is a family nobody reminded. We handle this automatically, but we need to know your preferences.',
    { size: 20 }
  ),
  spacer(80),
  ...field('How quickly do you know when someone has not turned up?', 'Does the front desk mark it, or would we have to work it out another way?'),
  ...field('How soon after a missed trial is it still appropriate to text the parent?', 'We usually suggest the next morning rather than the same evening.'),
  ...field('Should the rebooking message offer two specific times, or ask them to pick?'),
  ...field('After how many attempts should the agent stop and hand it to a human?'),
  ...field('Should we also follow up with people who enquired months ago and never joined?', 'This is an optional add-on, and we need your written OK because it involves us making outbound calls on your behalf.'),
  note(
    'One thing worth knowing: reminders the night before are the single cheapest way to stop a booked trial becoming an empty slot — and they are also the first thing a busy front desk drops on a heavy Thursday. That is the whole reason this runs automatically.'
  )
);

/* 12 — Messages */
children.push(
  h1('What we send, and when', 12),
  body('Tick what you want. We will draft the wording and you approve it before anything goes out.', { size: 20 }),
  spacer(60),
  table(
    ['Message', 'Send it?', 'When', 'By text or email'],
    [
      ['Booking confirmation', '☐', 'Immediately after the call', ''],
      ['Reminder before the trial', '☐', 'The evening before', ''],
      ['Day-of nudge', '☐', 'A couple of hours before', ''],
      ['Missed trial — rebook', '☐', 'The next morning', ''],
      ['After the trial — next steps', '☐', 'Within a day or two', ''],
      ['First-month check-in', '☐', 'Around week four', ''],
      ['', '☐', '', ''],
    ],
    [30, 12, 32, 26]
  ),
  spacer(140),
  h3('Quiet hours'),
  body('What hours should we never send messages? Nobody wants a text at 11pm.', { size: 20 }),
  ...field('Do not message between:', 'For example: 8pm and 8am.'),
  ...field('What should make us stop messaging someone?', 'A reply, the word STOP, a complaint, a wrong number — tell us anything else you want included.'),
  ...field('How many messages before it starts feeling like too many?', 'Your call. We would rather under-send than annoy a parent.')
);

/* 13 — Compliance */
children.push(
  h1('Consent and compliance', 13),
  body('Short section, but we cannot go live without it. This protects you as much as us.', { size: 20 }),
  spacer(80),
  bullet('☐  You authorise us to record and transcribe calls to your school\'s number on your behalf.'),
  bullet('☐  You authorise us to send text messages and emails to people who contact your school.'),
  bullet('☐  You understand your agent will tell callers it is an AI in its first sentence.'),
  bullet('☐  You are happy for us to store call recordings and transcripts, with access limited to you and us.'),
  spacer(140),
  ...field('Who is your contact for parent data requests?', 'If a parent asks what we hold about them, who do we speak to?'),
  ...field('How long should we keep recordings and transcripts?', 'Our default is 12 months unless you tell us otherwise.'),
  ...field('Anything else we should know about how your school handles family information?')
);

/* 14 — Calendar */
children.push(
  h1('Your enrolment year', 14),
  body('Martial arts runs on a predictable calendar. If we know your busy periods, we can make sure you are covered before the rush rather than during it.', { size: 20 }),
  spacer(80),
  ...field('When is your biggest intake of the year?'),
  ...field('And your second biggest?'),
  ...field('When is your next belt test or grading?'),
  ...field('Any events, seminars or competitions coming up?'),
  ...field('Are you running any promotions at the moment?', 'If so, we can have the agent mention them.'),
  ...field('Anything else we should know about this year?', 'A new class, a second location, an anniversary, a new instructor.')
);

/* 15 — Measuring */
children.push(
  h1('What "working" looks like to you', 15),
  body('We report on this every month. We would rather measure what matters to you than what is easy for us to count.', { size: 20 }),
  spacer(80),
  ...quote('If we come back in 30 days and this has been a success, what does the message say?', 'Your words, not ours.'),
  ...field('Your answer:'),
  spacer(80),
  h3('We will report these to you every month'),
  bullet('Calls answered, and how many came in outside your staffed hours'),
  bullet('Trials booked directly off the phone'),
  bullet('Confirmations and reminders sent'),
  bullet('Missed trials recovered'),
  bullet('Trials that went on to join, where your software can tell us'),
  spacer(120),
  note(
    'One thing we will never do is promise you a number of new students. Nobody can honestly promise that — it depends on your instructors, your pricing and how you follow up. What we commit to is the part we control: your phone gets answered day and night, every caller gets a text with a booking, every call is recorded so you can check it, and you can cancel any time.'
  )
);

/* 16 — Send us */
children.push(
  h1('What to send us', 16),
  body('Some of this you can attach rather than type. Anything you do not have, tell us and we will chase it once.', { size: 20 }),
  spacer(60),
  table(
    ['Item', 'How', 'Done?'],
    [
      ['Class timetable', 'Section 6 of this document', '☐'],
      ['Pricing sheet or program list', 'Attach, or section 7', '☐'],
      ['Trial offer details', 'Section 8', '☐'],
      ['Questions your front desk gets asked', 'Section 9', '☐'],
      ['Two or three real calls or voicemails', 'Forward them, or we will take them from your line', '☐'],
      ['Access to your booking software', 'Ask your software provider, or we can work without it to start', '☐'],
      ['Your logo', 'Attach, for parent-facing messages', '☐'],
      ['Sign-off on the script', 'We will send it — just reply yes', '☐'],
    ],
    [40, 48, 12]
  )
);

/* 17 — Final checklist */
children.push(
  h1('Checklist before we go live', 17),
  body('We work down this list with you. Nothing on your phone line until every box is ticked.', { size: 20 }),
  spacer(60),
  bullet('☐  This document filled in and returned'),
  bullet('☐  Kickoff call done'),
  bullet('☐  Your agent built with your name, schedule and offer'),
  bullet('☐  A named person for anything sensitive, with a mobile number'),
  bullet('☐  Written authorisation to record calls and act on your behalf'),
  bullet('☐  Test calls run: a nervous beginner, a price question, a cancellation, a spam call'),
  bullet('☐  You have listened to it and approved the exact words'),
  bullet('☐  Confirmation and reminder messages approved'),
  bullet('☐  A real go-live date, agreed with you'),
  spacer(120),
  body('What we will not do: we will not put an agent on your phone line before it handles your trial offer correctly, and we will not bill you for a month where it barely worked.', { size: 20, bold: true })
);

/* 18 — Why */
children.push(
  h1('Why we ask for all of this', 18),
  body(
    'Every field in this document exists because leaving it blank causes a specific, predictable failure:',
    { size: 20 }
  ),
  spacer(60),
  table(
    ['If we do not know', 'What goes wrong'],
    [
      ['Your exact schedule and closures', 'A parent gets booked into a class that is not running, and you look disorganised'],
      ['Your price policy', 'The agent quotes a price you did not approve, and a family walks'],
      ['How to pronounce your school name', 'The first thing a parent hears is wrong'],
      ['Who handles complaints', 'Someone upset gets handled by a machine'],
      ['Your quiet hours', 'A parent gets a text at 11pm and it feels intrusive'],
      ['Which software holds your calendar', 'Trials land in an inbox nobody checks'],
      ['What "working" means to you', 'We report numbers you do not care about and miss the one you do'],
    ],
    [40, 60]
  ),
  spacer(160),
  para(
    run(
      'If any of this feels like a lot, tell us and we will fill it in together on the kickoff call. Twenty-five minutes now is what makes the difference between an agent that sounds like your school and one that sounds like a robot.',
      { size: 20, italics: true, color: GREY }
    ),
    { spacing: { before: 120, after: 160 } }
  )
);

/* footer */
children.push(
  spacer(240),
  new Paragraph({
    border: { top: { style: BorderStyle.SINGLE, size: 8, color: LINE, space: 8 } },
    spacing: { before: 200, after: 80 },
    children: [run('MatBoss — built for martial arts schools, nothing else.', { size: 18, color: GREY })],
  }),
  para(run('Questions about any of this: reply on this document, or email info@matboss.online. If something is wrong, tell us early — we would always rather fix it in week one.', { size: 18, color: GREY }))
);

/* ── build ────────────────────────────────────────────────── */

const doc = new Document({
  creator: 'MatBoss',
  title: 'Your School Setup Document',
  description: 'Onboarding intake for a new MatBoss school.',
  styles: {
    default: {
      document: { run: { font: FONT, size: 21, color: DARK } },
    },
  },
  sections: [
    {
      properties: {
        page: { margin: { top: 1000, right: 1000, bottom: 1000, left: 1000 } },
      },
      children,
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
writeFileSync('the-onboard.docx', buffer);
console.log(`wrote the-onboard.docx (${(buffer.length / 1024).toFixed(1)} KB, ${children.length} block-level nodes)`);
