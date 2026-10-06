import { AutomationChart, AutomationDiagram, AutomationInteractive } from './visuals/AutomationVisuals';

export default function SectionAutomationDiscipline() {
  const steps = [
    {
      num: '01',
      title: 'Every Call Answered',
      desc: 'During class, after close, Saturday morning and Sunday night. The parent gets a real answer in your school’s name instead of four rings and a beep. It says it’s an AI in the first sentence, on purpose.',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
      ),
    },
    {
      num: '02',
      title: 'Trial Booked Before They Hang Up',
      desc: 'Ages, programs, pricing policy and the trial offer — answered exactly the way you configured them. It offers real slots from your schedule and texts the parent the confirmation while they are still on the line.',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      ),
    },
    {
      num: '03',
      title: 'The Reminder Nobody Has Time To Send',
      desc: 'A confirmation on booking, a reminder the night before, one tap to reschedule. This is the message a busy Thursday always drops — and the single cheapest way to stop a booked trial from becoming an empty slot.',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
      ),
    },
    {
      num: '04',
      title: 'Rebooked, Not Apologised For',
      desc: 'Missed the trial? Two new times go out the next morning, not a guilt trip. Attended? Follow-up moves them toward enrollment. Anything sensitive or unusual goes to a named human with the full story attached.',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      ),
    },
  ];

  return (
    <section className="py-20 md:py-28 px-4 relative overflow-hidden">
      <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-dojo-gold/3 rounded-full blur-[150px] pointer-events-none" />

      <div className="max-w-5xl mx-auto reveal">
        <div className="text-center mb-12">
          <span className="inline-block px-3 py-1 rounded-full bg-dojo-gold/10 border border-dojo-gold/20
                           text-[10px] font-mono text-dojo-gold uppercase tracking-widest mb-4">
            The Fix · Your Enrollment Engine
          </span>

          <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide mb-4 leading-tight max-w-3xl mx-auto">
            Automation Is Discipline.
            <span className="text-dojo-gold"> While You Coach, MatBoss Books The Trial.</span>
          </h2>

          <p className="text-gray-400 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            In martial arts you don't wing it. You drill it, repeat it and systematise it until it holds under
            pressure. Your enrollment should run the same way. MatBoss isn't a general-purpose chatbot — it
            only knows martial arts schools, so it already knows what a Little Dragons enquiry sounds like.
            Keep your front desk. Cover the hours nobody can hold.
          </p>
        </div>

        {/* Steps */}
        <div className="grid md:grid-cols-2 gap-6">
          {steps.map((step) => (
            <div
              key={step.num}
              className="group relative p-6 rounded-xl bg-dojo-dark/60 border border-white/5
                         hover:border-dojo-gold/20 transition-all duration-300"
            >
              <div className="absolute -top-3 -left-3 w-10 h-10 rounded-full bg-dojo-dark border-2 border-dojo-gold/30
                              flex items-center justify-center">
                <span className="text-xs font-mono text-dojo-gold font-bold">{step.num}</span>
              </div>

              <div className="flex items-start gap-4 ml-4">
                <div className="w-10 h-10 rounded-lg bg-dojo-gold/10 flex items-center justify-center flex-shrink-0 mt-1">
                  <svg className="w-5 h-5 text-dojo-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {step.icon}
                  </svg>
                </div>
                <div>
                  <h3 className="font-heading text-lg tracking-wider text-white mb-2">{step.title}</h3>
                  <p className="text-sm text-gray-400 leading-relaxed">{step.desc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Connector Line */}
        <div className="mt-10 text-center">
          <div className="inline-flex items-center gap-3 px-5 py-3 rounded-full bg-dojo-dark/80 border border-dojo-gold/20">
            <svg className="w-5 h-5 text-dojo-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            <span className="text-sm text-gray-300">
              Works with <strong className="text-white">MindBody</strong>,{' '}
              <strong className="text-white">Zen Planner</strong>,{' '}
              <strong className="text-white">Kicksite</strong>,{' '}
              <strong className="text-white">PushPress</strong>, and more — no migration required.
            </span>
          </div>
        </div>
        <AutomationChart />
        <AutomationDiagram />
        <AutomationInteractive />
      </div>
    </section>
  );
}
