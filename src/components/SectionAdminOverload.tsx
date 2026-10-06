import {
  AdminChart,
  AdminDiagram,
  AdminInteractive,
  PHONE_DUTY,
  PHONE_DUTY_DAILY_MINUTES,
} from './visuals/AdminOverloadVisuals';

export default function SectionAdminOverload() {
  const tasks = [
    ...PHONE_DUTY.map((t) => ({ label: t.task, time: `${t.minutes} min`, wasted: true })),
    { label: 'Teach actual classes', time: '—', wasted: false },
  ];
  const dailyPhone = `${Math.floor(PHONE_DUTY_DAILY_MINUTES / 60)} hr ${PHONE_DUTY_DAILY_MINUTES % 60} min`;

  return (
    <section className="py-20 md:py-28 px-4 relative overflow-hidden">
      <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-dojo-gold/3 rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-5xl mx-auto reveal">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          {/* Left: Task List Visual */}
          <div className="order-2 md:order-1">
            <div className="bg-dojo-dark/60 border border-white/5 rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-4 pb-3 border-b border-white/5">
                <div className="w-2.5 h-2.5 rounded-full bg-dojo-red" />
                <div className="w-2.5 h-2.5 rounded-full bg-dojo-gold" />
                <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
                <span className="ml-2 text-xs text-gray-600 font-mono">phone-duty-today.txt</span>
              </div>

              <div className="space-y-2">
                {tasks.map((task, i) => (
                  <div
                    key={i}
                    className={`flex flex-col gap-2 p-3 rounded-lg transition-all duration-500 sm:flex-row sm:items-center sm:justify-between ${
                      task.wasted
                        ? 'bg-dojo-red/5 border border-dojo-red/10'
                        : 'bg-green-500/5 border border-green-500/10'
                    }`}
                    style={{ animationDelay: `${i * 100}ms` }}
                  >
                    <div className="flex items-center gap-3">
                      {task.wasted ? (
                        <svg className="w-4 h-4 text-dojo-red flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4 text-green-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                      <span className={`text-sm ${task.wasted ? 'text-gray-400' : 'text-white font-medium'}`}>
                        {task.label}
                      </span>
                    </div>
                    <span className={`pl-7 text-xs font-mono sm:pl-0 ${task.wasted ? 'text-dojo-red' : 'text-green-500'}`}>
                      {task.time}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-col gap-1 border-t border-white/5 pt-3 text-left sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs text-gray-500">Daily time the phone takes</span>
                <span className="text-sm font-mono text-dojo-red font-bold">{dailyPhone}</span>
              </div>
            </div>
          </div>

          {/* Right: Content */}
          <div className="order-1 md:order-2">
            <span className="inline-block px-3 py-1 rounded-full bg-dojo-gold/10 border border-dojo-gold/20
                             text-[10px] font-mono text-dojo-gold uppercase tracking-widest mb-4">
              Problem #2 · The Phone Runs Your Day
            </span>

            <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide mb-4 leading-tight">
              Black Belt Discipline.
              <span className="text-dojo-gold"> White Belt Phone System.</span>
            </h2>

            <p className="text-gray-400 leading-relaxed mb-6">
              You have spent years getting good at this. You have a room full of people who trust you with
              their kids. And the phone still interrupts every class, piles up a mailbox nobody empties, and
              asks the same five questions all week long.
            </p>

            <p className="text-gray-400 leading-relaxed mb-6">
              Your instructors are doing receptionist work. You are returning calls between rounds, chasing
              parents who have already moved on, and doing admin at ten at night. Your spouse is on the phone
              during the 5:30 class because there is nobody else. That is not a system. That is survival on
              top of a full teaching load.
            </p>

            <div className="p-4 rounded-xl bg-dojo-gold/5 border border-dojo-gold/15">
              <p className="text-sm text-gray-300 italic">
                “You did not open a school to be a receptionist.”
              </p>
              <p className="text-xs text-gray-500 mt-2">
                Keep your front desk. Keep your evenings. Let MatBoss cover the hours no human can hold.
              </p>
            </div>
          </div>
        </div>
        <AdminChart />
        <AdminDiagram />
        <AdminInteractive />
      </div>
    </section>
  );
}
