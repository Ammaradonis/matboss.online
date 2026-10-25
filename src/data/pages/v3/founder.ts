import type { PageContent } from '../types';

const page: PageContent = {
  path: '/founder-v3',
  label: 'Founder 3.0',
  eyebrow: 'A note from Ammar Alkheder · 3.0',
  h1: 'Judge Me on the Day Something Goes Wrong.',
  lede:
    'Any service sounds good in a demo. The real test is the evening it gets something wrong in front of a parent. I’m Ammar Alkheder, founder of MatBoss, and this is what I do when that happens — written down before it does, so you can hold me to it.',
  chips: ['You hear it from me', 'Every affected caller listed', 'Fixed, tested, explained'],
  seoTitle: 'Founder 3.0 — How Ammar Alkheder Handles Mistakes',
  seoDescription:
    'What MatBoss founder Ammar Alkheder does when the phone agent gets something wrong: how you hear about it, how affected callers are found, and how fixes are tested before they go live.',
  edition: {
    originalPath: '/founder',
    previousEditionPath: '/founder-v2',
    bookingTitle: 'Ask Me About the Hard Cases',
    bookingBody:
      'Book a free 30-minute call with Ammar Alkheder and bring the failure that worries you most. I’ll walk through what would happen, step by step.',
  },
  blocks: [
    {
      kind: 'prose',
      body:
        'Here is the honest version: any system that answers hundreds of calls will, one day, get something wrong. It will quote the Saturday time from before the timetable changed, or mishear a caller on a bad line, or miss that a class was cancelled for a grading. I won’t pretend otherwise. You would find out within a month, and then you would stop believing everything else I told you. What I can promise is how the bad day is handled. That is worth more to a school owner than a promise that it never comes.',
    },
    {
      kind: 'steps',
      title: 'What happens when something goes wrong',
      items: [
        {
          label: '1 · Tell',
          title: 'You hear it from me',
          body:
            'If I find a problem before you do, I tell you what happened, which calls it touched and what I am doing about it. You should never learn about a mistake from a parent standing at your counter.',
        },
        {
          label: '2 · List',
          title: 'Every affected caller, by name',
          body:
            'Calls are recorded and transcribed, so “some callers may have been affected” is never the answer. You get the list: who called, what they were told and what they need now — a corrected time, a call back, a new trial date.',
        },
        {
          label: '3 · Test',
          title: 'The fix is tested before it touches a caller',
          body:
            'A corrected answer or schedule is tested with calls, including the variations that caused the problem, before it goes back on your line.',
        },
        {
          label: '4 · Explain',
          title: 'The cause, in plain words',
          body:
            'Not “the model hallucinated,” and not the name of a supplier you have never heard of. What went wrong in the setup I am responsible for, and what I changed so it doesn’t repeat.',
        },
        {
          label: '5 · Check',
          title: 'A check that the fix held',
          body:
            'After the next busy evening I go back through the calls to confirm the fix worked on real callers, not just on my test.',
        },
      ],
    },
    {
      kind: 'points',
      title: 'Four things that can go wrong, and what happens next',
      intro: 'Examples of the problems any phone system meets sooner or later — not a list of past incidents.',
      items: [
        {
          title: 'The timetable changed and the agent didn’t know',
          body:
            'It quotes the old time. This one is usually a shared miss — a change made at the school that never reached the agent. I still own the fix, and we agree who tells me about changes so it doesn’t happen twice.',
        },
        {
          title: 'A parent is unhappy with how a call went',
          body:
            'I listen to the recording before anything else, then talk to you. If the agent got it wrong, I say so. If it followed your instructions, we look at whether the instructions need changing.',
        },
        {
          title: 'A booking didn’t reach your system',
          body:
            'The details are in the call summary, so nothing is lost. Your desk gets the list to confirm by hand while the connection is repaired.',
        },
        {
          title: 'Calls aren’t connecting at all',
          body:
            'The one that matters most. First your calls ring at the school again, through the forwarding you control, and only then do we look for the cause.',
        },
      ],
    },
    {
      kind: 'checklist',
      title: 'What I won’t do on a bad day',
      items: [
        'Blame your staff for something my setup should have caught.',
        'Hide behind a supplier’s name.',
        'Save a problem for the monthly report.',
        'Argue about what happened when the recording can settle it.',
        'Make you learn how the technology works before you get a straight answer.',
      ],
    },
    {
      kind: 'points',
      title: 'What I ask from you, so I can keep these promises',
      items: [
        {
          title: 'Tell me before things change',
          body:
            'A new timetable, new prices, a different trial offer: tell me before the date, not after, so the agent never learns about a change from a confused caller.',
        },
        {
          title: 'Forward me what parents say',
          body:
            'Good or bad. A comment at the counter about a call is often the fastest way I find out what the recordings alone don’t show.',
        },
        {
          title: 'Name a person for urgent handoffs',
          body:
            'And a backup for when they are away, so a complaint at 8pm on a Friday reaches someone who can act on it.',
        },
        {
          title: 'Read the weekly message',
          body:
            'And say something when a number looks odd. You know what normal looks like at your school better than I do.',
        },
      ],
    },
    {
      kind: 'prose',
      body:
        'I would rather you chose MatBoss after hearing how I handle a mistake than after hearing a perfect demo. The demo shows you the good evening. This page is the promise for the other kind.',
    },
    {
      kind: 'cta',
      title: 'Ask Me the Hardest “What If”',
      body:
        'Bring the failure that worries you most — a wrong time, an upset parent, a dead line. I’ll walk through exactly what would happen at your school on the free 30-minute call.',
      primary: { href: '#booking', label: 'Speak With Ammar' },
      link: { to: '/missed-call-recovery-v3', label: 'Grade the phone you have now' },
    },
  ],
};

export default page;
