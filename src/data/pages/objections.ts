import type { PageContent } from './types';

const objections: PageContent = {
  path: '/objections',
  label: 'Straight Answers',
  eyebrow: 'No pitch, just answers',
  h1: 'Straight Answers To The Things You’re Actually Worried About',
  lede:
    'These are the twelve things owners actually say on the phone, in their own words, with the answer I give. Some of the answers end in “this might not be for you,” and those are the ones worth reading first.',
  chips: ['Including the “don’t buy” answers', 'Month to month', 'No lock-in', 'Cancel anytime'],
  seoTitle: 'Straight Answers To The Objections Owners Actually Raise',
  seoDescription:
    'The twelve objections martial arts school owners raise about an AI phone agent — and the honest answers, including the cases where MatBoss is the wrong decision.',
  faq: [
    {
      question: 'What if MatBoss is not right for my school?',
      answer:
        'It is month to month and you can cancel anytime. We will also tell you up front if your call volume or existing coverage means this would not pay for itself — we would rather put you on a list and call you when you open the second location than sell you something that does not work.',
    },
    {
      question: 'Does anything about my software have to change?',
      answer:
        'No. MatBoss runs alongside your current booking software and your existing phone number gets forwarded to it. Nothing gets ripped out, nobody has to be retrained, and there is no dashboard to learn — you get a short weekly message with the calls answered and the trials booked.',
    },
    {
      question: 'Is this legal? Do callers have to be told it is an AI?',
      answer:
        'The agent says it is an AI in its first sentence, on purpose. Rules on AI disclosure for voice agents are in force in a growing number of places and are tightening, the disclosure costs nothing, and it converts identically. Call recording consent is handled in the agent’s greeting and in your agreement. We keep children’s data out of the system entirely: we collect a parent’s name, number and preferred class time, nothing about the child.',
    },
  ],
  blocks: [
    {
      kind: 'prose',
      body:
        'I have had most of these conversations several times a week for a while now, and the objections do not vary much. What varies is whether the person selling to you answers them honestly or talks over them. So here they are, including the two where the honest answer costs me a sale.',
    },

    {
      kind: 'straight',
      objection: '“We already answer most of our calls — we don’t really have a problem.”',
      answer:
        'Good. Let’s check rather than argue. Pull your call log for the last two weeks and count the inbound calls between 4pm and 8pm that were not answered or not called back. If that number is low, I will tell you to skip this and leave you alone — and I mean that, because a school that already covers its evenings is not a customer, it is a referral source.',
      verdict: 'If you would rather not count, that is usually the answer to the question.',
    },
    {
      kind: 'straight',
      objection: '“I don’t want a robot talking to parents.”',
      answer:
        'Neither do I, so let’s be accurate about what it is replacing. It is not replacing a great receptionist — you do not have one at 8:40pm on a Tuesday. It is replacing a generic voicemail greeting and a full mailbox that close zero percent. Listen to three recordings from a school like yours, including the ones where it did not go perfectly, and then decide. This objection is settled by evidence, never by an argument.',
    },
    {
      kind: 'straight',
      objection: '“Parents will know it’s AI and hate it.”',
      answer:
        'It tells them it is an AI in the first sentence. That is a legal requirement in a growing number of places, it costs nothing, and in practice almost nobody minds — what parents mind is not getting an answer at all. Hiding it is the version that creates the risk. What we do take seriously is that it must never sound confused or make something up, which is why it only answers from your approved sheet and hands anything unusual to you.',
    },
    {
      kind: 'straight',
      objection: '“My wife handles the phones” — or “my front desk does.”',
      answer:
        'Then you already have a better setup than most schools, and the question is only about hours. How many hours a week is that, and what happens during the 5:30 class, on Sunday, and after nine at night? This does not replace her. It catches what she physically cannot get to while she is teaching a class or making dinner. Ask her which calls she would rather stop taking.',
      verdict: 'Nobody signed up to be on call at 9pm. That includes your spouse.',
    },
    {
      kind: 'straight',
      objection: '“That’s expensive.”',
      answer:
        'Compared to what? One student at your tuition covers months of it. But I will be straight with you: if the price is the first objection, it is usually a proof problem wearing a price costume — you have not yet seen it work, so no number feels justified. So let me show you a recording, or a reference call with another owner, or start you on after-hours calls only for two weeks and let you judge the list of calls that would otherwise have been voicemails. I would rather earn the price than discount it.',
    },
    {
      kind: 'straight',
      objection: '“We’re too small for this.”',
      answer:
        'Small schools usually have the worst coverage, not the best — fewer staff, same parents, and the owner teaching every evening class personally. The leak is proportionally larger at sixty students than at three hundred, because at three hundred you have somebody at a desk. If you have sixty students at a hundred and seventy a month, two recovered enrollments is real recurring revenue, and it is a bigger share of your income than it would be for the big school down the road. (Illustrative figures — use your own.)',
    },
    {
      kind: 'straight',
      objection: '“I could just hire a receptionist.”',
      answer:
        'You could. An evening part-timer covering five to nine, five days a week, is a real payroll line before you add training, holiday cover and the month she leaves — and she still goes home at nine, does not work Saturday morning, and cannot answer while your desk is processing a card payment. If you want a person at the desk during the day, keep the person. This covers the hours a person cannot hold.',
    },
    {
      kind: 'straight',
      objection: '“We tried a call service and it was terrible.”',
      answer:
        'Tell me what specifically went wrong — wrong information, could not book, sounded scripted, no way to check it. Then I will show you that exact failure handled. Most of those services were built for pizza shops and plumbers and priced per minute; a martial arts school needs somebody who knows what a Little Dragons enquiry sounds like and can put a name in the trial slot. Different job.',
    },
    {
      kind: 'straight',
      objection: '“What if it says something wrong or books a kid into the wrong class?”',
      answer:
        'That is a configuration problem, and it is the thing I lose sleep about, so we handle it before it can happen. It only says what is on the sheet you approve. It only books into slots your schedule allows. Every call is recorded and transcribed so you can check it. And nothing goes onto your live phone line until we have run test calls on your number and you have signed off on what it says.',
    },
    {
      kind: 'straight',
      objection: '“I’m not technical. I don’t want another project.”',
      answer:
        'You send me your timetable, your pricing policy, your trial offer and the questions your desk gets asked. I build it, I test it, I load it, and I hand you a phone number to forward. There is no dashboard to learn and no software to migrate. In week one I read your first recordings and fix what fumbled, and after that you get a short weekly message with the numbers.',
      verdict: 'If it takes more than one form and one call from you, we built it wrong.',
    },
    {
      kind: 'straight',
      objection: '“Do we have to be the first school in town to try this?”',
      answer:
        'We only build one agent per area, which means the school across town cannot have this one. That is a real constraint, not a closing tactic — we hold it whether or not you sign. If going first makes you nervous, start with after-hours calls only for two weeks: that is ring-fenced so it touches nothing else, and you can judge it purely on the list of calls that would have been voicemails.',
    },
    {
      kind: 'straight',
      objection: '“What if I want to cancel?”',
      answer:
        'Month to month, no lock-in, cancel anytime. If it does not book trials in your first thirty days, we will talk about a refund. We put that in writing. Long contracts would only tell you that I expect to disappoint you.',
      verdict: 'And if you read this whole page and still think it is not for you, that is a fine outcome. Tell me straight and I will not chase you.',
    },

    {
      kind: 'callout',
      tone: 'gold',
      title: 'The other half of the math',
      body:
        'Every week you spend deciding is another week of the same leak, at your numbers, not mine. That is not a reason to rush — it is a reason to actually run the count this week instead of thinking about it for another quarter. If the count comes back low, you have saved yourself a monthly fee and lost nothing.',
    },
    {
      kind: 'cta',
      title: 'Ask me the one I did not cover',
      body:
        'Thirty minutes, no slides, and you are welcome to spend it interrogating the thing you are least sure about. If the answer is that we are wrong for your school, you will hear it on the call.',
      link: { to: '/pricing-and-launch', label: 'What it costs and how fast it goes live' },
    },
  ],
};

export default objections;
