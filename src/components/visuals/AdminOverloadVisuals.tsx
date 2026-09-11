import { useEffect, useRef, useState } from 'react';

function useReveal<T extends HTMLElement>(threshold = 0.2) {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) setVisible(true); }, { threshold });
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);

  return { ref, visible };
}

/* ─── Shared: one owner's daily phone duty (the task list, chart, and toggle all use it) ─── */
export const PHONE_DAYS_PER_WEEK = 6;

export const PHONE_DUTY = [
  { task: 'Answer “what’s your schedule?” calls', minutes: 20, auto: 'Answered from your schedule, instantly' },
  { task: 'Return yesterday’s voicemails', minutes: 20, auto: 'No voicemail pile: every call answered live' },
  { task: 'Explain programs and pricing, again', minutes: 15, auto: 'Programs and pricing answered exactly as you configure them' },
  { task: 'Book trials by phone between classes', minutes: 15, auto: 'Trial booked on the call, calendar updated' },
  { task: 'Text reminders to trial families', minutes: 10, auto: 'Confirmation and reminders sent automatically' },
  { task: 'Chase trial no-shows', minutes: 10, auto: 'Reschedule link sent within minutes' },
];

export const PHONE_DUTY_DAILY_MINUTES = PHONE_DUTY.reduce((sum, t) => sum + t.minutes, 0);

const formatHours = (hours: number) => (Number.isInteger(hours) ? String(hours) : hours.toFixed(1));

/* ─── CHART: Weekly Hours The Phone Takes ─── */
export function AdminChart() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.3);

  const tasks = PHONE_DUTY.map((t) => ({ label: t.task, hours: (t.minutes * PHONE_DAYS_PER_WEEK) / 60 }));
  const scale = Math.max(...tasks.map((t) => t.hours)) * 1.25;
  const totalPhone = tasks.reduce((s, t) => s + t.hours, 0);
  const teachingHours = 20;

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest">
          Chart — Weekly Hours The Phone Takes
        </span>
      </div>
      <div className="bg-dojo-dark/80 border border-dojo-gold/20 rounded-2xl p-6 md:p-8">
        <div className="space-y-4">
          {tasks.map((t, i) => (
            <div key={t.label}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-gray-400">{t.label}</span>
                <span className="text-xs font-mono text-dojo-red font-bold">
                  {formatHours(t.hours)} {t.hours === 1 ? 'hr' : 'hrs'}/week
                </span>
              </div>
              <div className="h-6 rounded-lg bg-dojo-carbon overflow-hidden relative">
                <div
                  className="h-full rounded-lg transition-all duration-1000 ease-out relative overflow-hidden"
                  style={{
                    width: visible ? `${(t.hours / scale) * 100}%` : '0%',
                    transitionDelay: `${i * 100}ms`,
                    background: 'linear-gradient(90deg, rgba(220,38,38,0.6), rgba(220,38,38,0.3))',
                  }}
                >
                  <div
                    className="absolute inset-0"
                    style={{
                      background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.1) 50%, transparent 100%)',
                      backgroundSize: '200% 100%',
                      animation: visible ? 'shimmer 2s infinite' : 'none',
                      animationDelay: `${i * 200}ms`,
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-dojo-red/10 border border-dojo-red/20 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">On The Phone</div>
            <div className="font-heading text-3xl text-dojo-red">{formatHours(totalPhone)}h</div>
            <div className="text-[9px] text-gray-600">per week</div>
          </div>
          <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/20 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Teaching</div>
            <div className="font-heading text-3xl text-green-400">{teachingHours}h</div>
            <div className="text-[9px] text-gray-600">per week</div>
          </div>
          <div className="p-4 rounded-xl bg-dojo-gold/10 border border-dojo-gold/20 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Phone Ratio</div>
            <div className="font-heading text-3xl text-dojo-gold">
              {Math.round((totalPhone / (totalPhone + teachingHours)) * 100)}%
            </div>
            <div className="text-[9px] text-gray-600">of working hours</div>
          </div>
        </div>
        <p className="mt-4 text-center text-[10px] text-gray-600">
          {PHONE_DUTY_DAILY_MINUTES} minutes a day, {PHONE_DAYS_PER_WEEK} days a week. Illustrative week for an owner who also teaches.
        </p>
      </div>
    </div>
  );
}

/* ─── DIAGRAM: The Phone Rings Mid-Class ─── */
export function AdminDiagram() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);

  const manualSteps = [
    { icon: '☎', label: 'Phone rings mid-class', sub: "You're demonstrating a sweep" },
    { icon: '…', label: 'Voicemail picks up', sub: 'Or you step off the mat' },
    { icon: '↺', label: 'You call back after class', sub: 'Three hours later' },
    { icon: '✕', label: 'Parent already booked elsewhere', sub: 'You never find out why' },
  ];

  const autoSteps = [
    { icon: '☎', label: 'Phone rings mid-class', sub: 'Class keeps going' },
    { icon: '✓', label: 'MatBoss answers', sub: 'First ring, your answers' },
    { icon: '+', label: 'Trial booked', sub: 'Confirmation text sent' },
    { icon: '★', label: 'You finish class', sub: 'A booked trial and a summary waiting' },
  ];

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest">
          Diagram — The Phone Rings Mid-Class
        </span>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-dojo-dark/80 border border-dojo-red/20 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-3 h-3 rounded-full bg-dojo-red animate-pulse" />
            <span className="text-xs font-mono text-dojo-red uppercase tracking-widest">How It Goes Today</span>
          </div>
          <div className="space-y-3">
            {manualSteps.map((s, i) => (
              <div
                key={s.label}
                className="flex items-center gap-3 p-3 rounded-lg bg-dojo-red/5 border border-dojo-red/10 transition-all duration-500"
                style={{
                  opacity: visible ? 1 : 0,
                  transform: visible ? 'translateX(0)' : 'translateX(-30px)',
                  transitionDelay: `${i * 150}ms`,
                }}
              >
                <div className="w-8 h-8 rounded-lg bg-dojo-red/20 flex items-center justify-center flex-shrink-0">
                  <span className="font-mono text-sm text-dojo-red font-bold">{s.icon}</span>
                </div>
                <div>
                  <div className="text-sm text-white">{s.label}</div>
                  <div className="text-[10px] text-gray-500">{s.sub}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 p-3 rounded-lg bg-dojo-red/10 border border-dojo-red/20 text-center">
            <span className="font-heading text-lg text-dojo-red">RESULT: CLASS INTERRUPTED, STUDENT LOST</span>
          </div>
        </div>

        <div className="bg-dojo-dark/80 border border-green-500/20 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-3 h-3 rounded-full bg-green-500 animate-pulse" />
            <span className="text-xs font-mono text-green-500 uppercase tracking-widest">With MatBoss</span>
          </div>
          <div className="space-y-3">
            {autoSteps.map((s, i) => (
              <div
                key={s.label}
                className="flex items-center gap-3 p-3 rounded-lg bg-green-500/5 border border-green-500/10 transition-all duration-500"
                style={{
                  opacity: visible ? 1 : 0,
                  transform: visible ? 'translateX(0)' : 'translateX(30px)',
                  transitionDelay: `${i * 150}ms`,
                }}
              >
                <div className="w-8 h-8 rounded-lg bg-green-500/20 flex items-center justify-center flex-shrink-0">
                  <span className="font-mono text-sm text-green-400 font-bold">{s.icon}</span>
                </div>
                <div>
                  <div className="text-sm text-white">{s.label}</div>
                  <div className="text-[10px] text-gray-500">{s.sub}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 p-3 rounded-lg bg-green-500/10 border border-green-500/20 text-center">
            <span className="font-heading text-lg text-green-400">RESULT: CLASS UNTOUCHED, TRIAL BOOKED</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── INTERACTIVE: Who Answers? ─── */
export function AdminInteractive() {
  const [automated, setAutomated] = useState(false);
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);

  const tasks = PHONE_DUTY.map((t) => ({ manual: t.task, auto: t.auto, manualTime: t.minutes, autoTime: 0 }));

  const totalManual = tasks.reduce((s, t) => s + t.manualTime, 0);
  const totalAuto = tasks.reduce((s, t) => s + t.autoTime, 0);

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest">
          Interactive — Who Answers?
        </span>
      </div>
      <div
        className="bg-dojo-dark/80 border rounded-2xl p-6 md:p-8 transition-all duration-500"
        style={{
          borderColor: automated ? 'rgba(34,197,94,0.2)' : 'rgba(220,38,38,0.2)',
          opacity: visible ? 1 : 0,
          transform: visible ? 'translateY(0)' : 'translateY(30px)',
        }}
      >
        <div className="flex items-center justify-center gap-4 mb-8">
          <span className={`text-sm font-mono transition-colors ${!automated ? 'text-dojo-red' : 'text-gray-600'}`}>
            You Answer
          </span>
          <button
            onClick={() => setAutomated(!automated)}
            className="relative w-16 h-8 rounded-full transition-colors duration-300 cursor-pointer"
            style={{ background: automated ? '#22c55e' : '#dc2626' }}
            aria-label="Toggle who answers the phone"
            aria-pressed={automated}
          >
            <div
              className="absolute top-1 w-6 h-6 rounded-full bg-white shadow-lg transition-all duration-300"
              style={{ left: automated ? '34px' : '4px' }}
            />
          </button>
          <span className={`text-sm font-mono transition-colors ${automated ? 'text-green-400' : 'text-gray-600'}`}>
            MatBoss Answers
          </span>
        </div>

        <div className="space-y-2">
          {tasks.map((t) => (
            <div
              key={t.manual}
              className={`flex items-center justify-between gap-3 p-3 rounded-lg border transition-all duration-500 ${
                automated ? 'bg-green-500/5 border-green-500/10' : 'bg-dojo-red/5 border-dojo-red/10'
              }`}
            >
              <div className="flex items-center gap-3">
                {automated ? (
                  <svg className="w-4 h-4 text-green-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4 text-dojo-red flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
                <span className="text-sm text-gray-300 transition-all duration-300">
                  {automated ? t.auto : t.manual}
                </span>
              </div>
              <span className={`text-xs font-mono font-bold whitespace-nowrap transition-colors duration-300 ${
                automated ? 'text-green-500' : 'text-dojo-red'
              }`}>
                {automated ? `${t.autoTime} min` : `${t.manualTime} min`}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-4 pt-4 border-t border-white/5 flex items-center justify-between">
          <span className="text-sm text-gray-400">Your daily phone time</span>
          <div className="flex items-center gap-3">
            <span
              className={`font-heading text-2xl transition-all duration-500 ${
                automated ? 'text-green-400' : 'text-dojo-red'
              }`}
              style={{
                textShadow: automated
                  ? '0 0 15px rgba(34,197,94,0.4)'
                  : '0 0 15px rgba(220,38,38,0.4)',
              }}
            >
              {automated ? `${totalAuto} min` : `${totalManual} min`}
            </span>
            {automated && (
              <span className="text-xs text-green-500 font-mono animate-pulse">
                {totalManual} min back on the mat
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
