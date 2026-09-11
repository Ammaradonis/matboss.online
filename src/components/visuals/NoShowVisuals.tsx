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

/* ─── CHART: Phone Coverage Gauge ─── */
const SETUPS = [
  { id: 'owner', label: 'Owner teaches, no desk', hours: 4, detail: 'Calls get picked up between private lessons and admin, roughly 11 AM–3 PM.' },
  { id: 'part', label: 'Part-time front desk', hours: 6, detail: 'Someone answers 12–6 PM, then gets pulled into check-ins, payments, and class.' },
  { id: 'full', label: 'Full-time front desk', hours: 10, detail: 'The desk is staffed 10 AM–8 PM. Evenings, late nights, and Sundays still ring out.' },
  { id: 'matboss', label: 'MatBoss answering', hours: 24, detail: 'Every call is answered: during class, after close, and on Sunday morning.' },
] as const;

export function NoShowChart() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.3);
  const [setupId, setSetupId] = useState<(typeof SETUPS)[number]['id']>('part');
  const setup = SETUPS.find((s) => s.id === setupId) ?? SETUPS[1];
  const pct = visible ? Math.round((setup.hours / 24) * 100) : 0;

  // Semi-circle gauge: 180 degrees mapped to arc
  const radius = 90;
  const circumference = Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;
  const color = pct >= 100 ? '#22c55e' : pct >= 40 ? '#f59e0b' : '#dc2626';

  const zones = [
    { label: 'Exposed', range: 'under 25%', color: '#7f1d1d' },
    { label: 'Leaking', range: '25–40%', color: '#dc2626' },
    { label: 'Partial', range: '40–99%', color: '#f59e0b' },
    { label: 'Covered', range: 'every call', color: '#22c55e' },
  ];

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-red uppercase tracking-widest">
          Chart — How Much Of Your Day Can A Person Answer?
        </span>
      </div>
      <div className="bg-dojo-dark/80 border border-dojo-red/20 rounded-2xl p-6 md:p-8">
        <div className="mb-6 grid grid-cols-2 md:grid-cols-4 gap-2">
          {SETUPS.map((s) => (
            <button
              key={s.id}
              onClick={() => setSetupId(s.id)}
              className={`rounded-lg border px-3 py-2 text-[11px] font-mono uppercase tracking-wider transition-colors ${
                setupId === s.id
                  ? s.id === 'matboss' ? 'border-green-500/50 bg-green-500/10 text-green-400' : 'border-dojo-red/50 bg-dojo-red/10 text-dojo-red'
                  : 'border-white/5 text-gray-500 hover:text-gray-300'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center">
          {/* SVG Gauge */}
          <div className="relative w-64 h-36">
            <svg viewBox="0 0 200 110" className="w-full h-full">
              <path
                d="M 10 100 A 90 90 0 0 1 190 100"
                fill="none"
                stroke="rgba(255,255,255,0.05)"
                strokeWidth="16"
                strokeLinecap="round"
              />
              <path
                d="M 10 100 A 90 90 0 0 1 190 100"
                fill="none"
                stroke={color}
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray={`${circumference}`}
                strokeDashoffset={offset}
                style={{
                  transition: 'stroke-dashoffset 1.2s ease-out, stroke 0.6s ease-out',
                  filter: `drop-shadow(0 0 8px ${color}99)`,
                }}
              />
              {/* Needle: a short pointer that sweeps with the arc and stays clear of the hours readout */}
              <g
                style={{
                  transform: `rotate(${(pct / 100) * 180}deg)`,
                  transformOrigin: '100px 100px',
                  transition: 'transform 1.2s ease-out',
                }}
              >
                <line x1="58" y1="100" x2="26" y2="100" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
              </g>
            </svg>

            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 text-center">
              <div className="font-heading text-5xl" style={{ color, textShadow: `0 0 20px ${color}80` }}>
                {setup.hours}h
              </div>
            </div>
          </div>

          <div className="text-sm text-gray-400 mt-4 text-center">
            Hours a live person can pick up: <strong style={{ color }}>{setup.hours} of 24</strong>
          </div>
          <p className="text-xs text-gray-500 mt-2 mb-6 text-center max-w-md">{setup.detail}</p>

          {/* Zone legend */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 w-full">
            {zones.map((z) => (
              <div
                key={z.label}
                className="p-3 rounded-lg border text-center"
                style={{ borderColor: `${z.color}30` }}
              >
                <div className="text-xs font-mono uppercase tracking-widest mb-1" style={{ color: z.color }}>
                  {z.label}
                </div>
                <div className="text-[10px] text-gray-500">{z.range}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── DIAGRAM: What Happens To Interest After A Missed Call ─── */
export function NoShowDiagram() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);

  const timeline = [
    { time: '0 min', event: 'Parent calls, ready to book', interest: 100, color: '#22c55e' },
    { time: '1 min', event: 'Voicemail. They hang up.', interest: 80, color: '#f59e0b' },
    { time: '5 min', event: 'They call the next school', interest: 55, color: '#f59e0b' },
    { time: '20 min', event: 'Trial booked over there', interest: 25, color: '#dc2626' },
    { time: '6 hrs', event: 'Your callback', interest: 10, color: '#dc2626' },
    { time: '24 hrs', event: 'Your second try', interest: 4, color: '#991b1b' },
    { time: '72 hrs', event: 'Gone', interest: 0, color: '#7f1d1d' },
  ];

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-red uppercase tracking-widest">
          Diagram — What Happens To Interest After A Missed Call
        </span>
      </div>
      <div className="bg-dojo-dark/80 border border-white/5 rounded-2xl p-6 md:p-8">
        {/* Decay curve visualization */}
        <div className="relative mb-8">
          <svg viewBox="0 0 700 120" className="w-full h-24 md:h-32">
            {[0, 25, 50, 75, 100].map((y) => (
              <line key={y} x1="0" y1={110 - y * 1.1} x2="700" y2={110 - y * 1.1}
                stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
            ))}
            <path
              d={`M 0,${110 - 100 * 1.1} C 60,${110 - 90 * 1.1} 120,${110 - 60 * 1.1} 233,${110 - 45 * 1.1} S 350,${110 - 15 * 1.1} 466,${110 - 10 * 1.1} S 583,${110 - 3 * 1.1} 700,${110 - 0}`}
              fill="none"
              stroke="#dc2626"
              strokeWidth="3"
              strokeDasharray="1200"
              strokeDashoffset={visible ? '0' : '1200'}
              style={{ transition: 'stroke-dashoffset 2.5s ease-out', filter: 'drop-shadow(0 0 6px rgba(220,38,38,0.4))' }}
            />
            <path
              d={`M 0,${110 - 100 * 1.1} C 60,${110 - 90 * 1.1} 120,${110 - 60 * 1.1} 233,${110 - 45 * 1.1} S 350,${110 - 15 * 1.1} 466,${110 - 10 * 1.1} S 583,${110 - 3 * 1.1} 700,${110 - 0} L 700,110 L 0,110 Z`}
              fill="url(#decayGrad)"
              opacity={visible ? 0.3 : 0}
              style={{ transition: 'opacity 1.5s ease-out 0.5s' }}
            />
            <defs>
              <linearGradient id="decayGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#dc2626" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#dc2626" stopOpacity="0" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute top-0 -left-1 text-[8px] font-mono text-gray-600 -rotate-90 origin-bottom-left">
            INTEREST
          </div>
        </div>

        {/* Timeline steps */}
        <div className="grid grid-cols-7 gap-1">
          {timeline.map((t, i) => (
            <div
              key={t.time}
              className="text-center transition-all duration-500"
              style={{
                opacity: visible ? 1 : 0,
                transform: visible ? 'translateY(0)' : 'translateY(20px)',
                transitionDelay: `${i * 120}ms`,
              }}
            >
              <div className="w-3 h-3 rounded-full mx-auto mb-2" style={{ background: t.color, boxShadow: `0 0 8px ${t.color}40` }} />
              <div className="text-[9px] font-mono text-gray-500">{t.time}</div>
              <div className="text-[8px] text-gray-600 mt-0.5 leading-tight hidden md:block">{t.event}</div>
              <div className="font-heading text-sm mt-1" style={{ color: t.color }}>{t.interest}%</div>
            </div>
          ))}
        </div>

        <div className="mt-6 p-3 rounded-xl bg-dojo-red/10 border border-dojo-red/20 text-center">
          <p className="text-xs text-gray-300">
            A hot lead wants to book <strong className="text-white">right now</strong>. A callback six hours later is
            racing a school that answered in seconds. <strong className="text-dojo-red">MatBoss answers while the parent is still on the line.</strong>
          </p>
          <p className="mt-1 text-[10px] text-gray-600">Illustrative interest curve.</p>
        </div>
      </div>
    </div>
  );
}

/* ─── INTERACTIVE: Tonight's Phone Log ─── */
const CALLS = [
  { time: '5:14 PM', who: 'Parent', ask: 'Do you have classes for a 7-year-old?', voicemail: 'Hung up. Booked with the next school.', matboss: 'Kids trial booked for Thursday 5 PM.', booked: true, lost: true },
  { time: '5:41 PM', who: 'Adult', ask: "Is the beginner class OK if I've never trained?", voicemail: 'Left a message. Cooled off by morning.', matboss: 'Fundamentals trial booked for Tuesday 6:30 PM.', booked: true, lost: true },
  { time: '6:18 PM', who: 'Parent', ask: 'How much are memberships?', voicemail: 'Never left a message. Never called back.', matboss: 'Answered as you configured it. Follow-up text queued.', booked: false, lost: true },
  { time: '6:52 PM', who: 'Member', ask: 'Is Saturday open mat still on?', voicemail: 'One more voicemail for tomorrow.', matboss: 'Answered from your schedule in seconds.', booked: false, lost: false },
  { time: '7:43 PM', who: 'Adult', ask: 'Can I talk to a coach about Muay Thai?', voicemail: 'Emailed two other gyms instead.', matboss: 'Coach callback set for after class, with a summary.', booked: false, lost: true },
  { time: '8:47 PM', who: 'Parent', ask: 'Searched “karate near me.” Yours was the first number.', voicemail: 'Called the next school. You never knew.', matboss: 'Kids trial booked for Saturday 10 AM.', booked: true, lost: true },
];

export function NoShowInteractive() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);
  const [matboss, setMatboss] = useState(false);

  const booked = matboss ? CALLS.filter((c) => c.booked).length : 0;
  const lost = matboss ? 0 : CALLS.filter((c) => c.lost).length;

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest">
          Interactive — Tonight's Phone Log
        </span>
      </div>
      <div
        className="bg-dojo-dark/80 border border-dojo-gold/20 rounded-2xl p-6 md:p-8 transition-all duration-700"
        style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(30px)' }}
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-6">
          <p className="text-sm text-gray-400">Same six calls, 5 PM to 9 PM. Pick who answers.</p>
          <div className="grid grid-cols-2 rounded-lg border border-white/10 overflow-hidden">
            <button
              onClick={() => setMatboss(false)}
              className={`px-4 py-2 text-[10px] font-mono uppercase tracking-widest transition-colors ${!matboss ? 'bg-dojo-red/15 text-dojo-red' : 'text-gray-600 hover:text-gray-400'}`}
            >
              ✕ Voicemail
            </button>
            <button
              onClick={() => setMatboss(true)}
              className={`px-4 py-2 text-[10px] font-mono uppercase tracking-widest transition-colors ${matboss ? 'bg-green-500/15 text-green-400' : 'text-gray-600 hover:text-gray-400'}`}
            >
              ✓ MatBoss
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {CALLS.map((c, i) => {
            const good = matboss;
            const tone = good ? 'border-green-500/15 bg-green-500/5' : c.lost ? 'border-dojo-red/15 bg-dojo-red/5' : 'border-white/5 bg-white/5';
            return (
              <div
                key={c.time}
                className={`grid gap-2 rounded-lg border p-3 transition-all duration-500 md:grid-cols-[5.5rem_1fr_1fr] md:items-center ${tone}`}
                style={{ transitionDelay: `${i * 60}ms` }}
              >
                <div className="flex items-center gap-2 md:block">
                  <span className="font-mono text-xs text-white">{c.time}</span>
                  <span className="text-[9px] font-mono uppercase tracking-widest text-gray-500 md:block">{c.who}</span>
                </div>
                <div className="text-sm text-gray-300 italic">“{c.ask}”</div>
                <div className={`text-xs ${good ? 'text-green-300' : c.lost ? 'text-red-300' : 'text-gray-400'}`}>
                  {good ? '✓ ' : c.lost ? '✕ ' : '… '}
                  {good ? c.matboss : c.voicemail}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-dojo-carbon border border-white/5 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Answered</div>
            <div className={`font-heading text-3xl ${matboss ? 'text-green-400' : 'text-dojo-red'}`}>{matboss ? CALLS.length : 0}/{CALLS.length}</div>
          </div>
          <div className="p-4 rounded-xl bg-dojo-carbon border border-white/5 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Trials booked</div>
            <div className={`font-heading text-3xl ${matboss ? 'text-dojo-gold' : 'text-gray-600'}`}>{booked}</div>
          </div>
          <div className="p-4 rounded-xl bg-dojo-carbon border border-white/5 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Prospects lost</div>
            <div className={`font-heading text-3xl ${lost ? 'text-dojo-red' : 'text-green-400'}`}>{lost}</div>
          </div>
        </div>
        <p className="mt-4 text-center text-sm text-gray-300">
          {matboss
            ? 'You finish class and three trials are already booked. Nobody stepped off the mat.'
            : 'Six calls, zero answered. Most of those families will train somewhere else this month.'}
        </p>
      </div>
    </div>
  );
}
