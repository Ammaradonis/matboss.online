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

/* ─── CHART: Before And After ─── */
export function AutomationChart() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.3);

  const rows = [
    { before: 'Missed calls', after: 'Every call answered' },
    { before: 'Voicemail', after: 'Trials booked automatically' },
    { before: 'Slow callbacks', after: 'Follow-up in minutes' },
    { before: 'Lost leads', after: 'More enrollments' },
    { before: 'Front-desk chaos', after: 'A calm front desk' },
  ];

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest">
          Chart — Before And After
        </span>
      </div>
      <div className="bg-dojo-dark/80 border border-dojo-gold/20 rounded-2xl p-6 md:p-8">
        <div className="grid grid-cols-[1fr_auto_1fr] gap-x-3 gap-y-2 items-center">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-3 h-3 rounded-full bg-dojo-red" />
            <span className="text-xs font-mono text-dojo-red uppercase tracking-widest">Before</span>
          </div>
          <div />
          <div className="flex items-center gap-2 mb-2">
            <div className="w-3 h-3 rounded-full bg-green-500" />
            <span className="text-xs font-mono text-green-500 uppercase tracking-widest">After</span>
          </div>

          {rows.map((r, i) => (
            <div key={r.before} className="contents">
              <div
                className="rounded-lg border border-dojo-red/15 bg-dojo-red/5 px-3 py-3 text-sm text-gray-400 line-through decoration-dojo-red/50 transition-all duration-700"
                style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateX(0)' : 'translateX(-24px)', transitionDelay: `${i * 140}ms` }}
              >
                {r.before}
              </div>
              <span
                className="font-mono text-dojo-gold transition-opacity duration-500"
                style={{ opacity: visible ? 1 : 0, transitionDelay: `${i * 140 + 250}ms` }}
              >
                →
              </span>
              <div
                className="rounded-lg border border-green-500/20 bg-green-500/5 px-3 py-3 text-sm font-medium text-white transition-all duration-700"
                style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateX(0)' : 'translateX(24px)', transitionDelay: `${i * 140 + 400}ms` }}
              >
                {r.after}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 p-4 rounded-xl bg-dojo-gold/10 border border-dojo-gold/20 text-center">
          <span className="text-gray-300 text-sm">
            Keep doing exactly what works. <strong className="text-dojo-gold">Just stop losing leads when you're busy.</strong>
          </span>
        </div>
      </div>
    </div>
  );
}

/* ─── DIAGRAM: Enrollment Engine Blueprint ─── */
export function AutomationDiagram() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);
  const [activeNode, setActiveNode] = useState<number | null>(null);

  // Auto-cycle through nodes when visible
  useEffect(() => {
    if (!visible) return;
    let i = 0;
    const iv = setInterval(() => {
      setActiveNode(i % 6);
      i++;
    }, 2000);
    return () => clearInterval(iv);
  }, [visible]);

  const nodes = [
    { label: 'CALL ANSWERED', sub: 'First ring, day or night', icon: '☎', color: '#d4a017' },
    { label: 'QUESTIONS HANDLED', sub: 'Schedule, programs, pricing', icon: '?', color: '#f59e0b' },
    { label: 'TRIAL BOOKED', sub: 'On the same call', icon: '+', color: '#22c55e' },
    { label: 'CONFIRM + REMIND', sub: 'Now, 24h, and 1h before', icon: 'R', color: '#22c55e' },
    { label: 'NO-SHOW RECOVERY', sub: 'Reschedule link in minutes', icon: '↺', color: '#dc2626' },
    { label: 'FOLLOW-UP + HANDOFF', sub: 'Enrollment steps, coach summary', icon: '★', color: '#22c55e' },
  ];

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest">
          Diagram — Enrollment Engine Blueprint
        </span>
      </div>
      <div className="bg-dojo-dark/80 border border-white/5 rounded-2xl p-6 md:p-8">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {nodes.map((n, i) => {
            const isActive = activeNode === i;
            return (
              <div
                key={n.label}
                className="relative p-4 rounded-xl border transition-all duration-500 cursor-pointer group"
                style={{
                  borderColor: isActive ? `${n.color}60` : 'rgba(255,255,255,0.05)',
                  background: isActive ? `${n.color}10` : 'transparent',
                  opacity: visible ? 1 : 0,
                  transform: visible ? 'scale(1)' : 'scale(0.8)',
                  transitionDelay: `${i * 100}ms`,
                  boxShadow: isActive ? `0 0 20px ${n.color}20` : 'none',
                }}
                onMouseEnter={() => setActiveNode(i)}
              >
                <div
                  className="absolute -top-2 -left-2 w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-mono font-bold text-white"
                  style={{ background: n.color }}
                >
                  {i + 1}
                </div>

                {isActive && (
                  <div
                    className="absolute -inset-1 rounded-xl animate-pulse pointer-events-none"
                    style={{ border: `1px solid ${n.color}30` }}
                  />
                )}

                <div className="flex items-center gap-3 ml-2">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 transition-all duration-300"
                    style={{
                      background: `${n.color}20`,
                      boxShadow: isActive ? `0 0 12px ${n.color}40` : 'none',
                    }}
                  >
                    <span className="font-mono text-sm font-bold" style={{ color: n.color }}>{n.icon}</span>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-white uppercase tracking-wider">{n.label}</div>
                    <div className="text-[10px] text-gray-500">{n.sub}</div>
                  </div>
                </div>

                {i < nodes.length - 1 && i !== 2 && (
                  <div className="absolute -right-3 top-1/2 -translate-y-1/2 hidden md:block">
                    <div
                      className="w-2 h-2 border-r-2 border-t-2 rotate-45 transition-colors duration-300"
                      style={{ borderColor: isActive ? n.color : 'rgba(255,255,255,0.1)' }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex items-center justify-center gap-2">
          {nodes.map((n, i) => (
            <div key={n.label} className="flex items-center gap-2">
              <div
                className="w-2.5 h-2.5 rounded-full transition-all duration-300"
                style={{
                  background: activeNode === i ? n.color : 'rgba(255,255,255,0.1)',
                  boxShadow: activeNode === i ? `0 0 8px ${n.color}60` : 'none',
                }}
              />
              {i < nodes.length - 1 && (
                <div
                  className="w-6 h-0.5 rounded-full transition-all duration-300"
                  style={{
                    background: activeNode !== null && i < activeNode
                      ? `linear-gradient(90deg, ${nodes[i].color}60, ${nodes[i + 1].color}60)`
                      : 'rgba(255,255,255,0.05)',
                  }}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─── INTERACTIVE: Watch One Call Become A Student ─── */
export function AutomationInteractive() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);
  const [step, setStep] = useState(-1);
  const [running, setRunning] = useState(false);

  const simulation = [
    { time: '8:47 PM', event: 'A parent calls about kids’ classes while Coach Mike is teaching', type: 'lead' as const },
    { time: '+2 sec', event: 'MatBoss answers: “Thanks for calling! Coach is on the mat, but I can help. Is this for your child?”', type: 'auto' as const },
    { time: '+1 min', event: 'Age groups, schedule, and the trial offer answered exactly as configured', type: 'auto' as const },
    { time: '+2 min', event: 'Kids trial booked for Thursday at 5 PM. Confirmation text sent.', type: 'success' as const },
    { time: 'Next day', event: 'Reminder: “Maya’s first class is tomorrow at 5 PM. Bring water and comfy clothes.”', type: 'auto' as const },
    { time: 'Class day', event: 'One-hour reminder with arrival details', type: 'auto' as const },
    { time: 'Thursday', event: 'Maya shows up for her trial class', type: 'success' as const },
    { time: '+2 hrs', event: 'Follow-up: how class went, plus the easiest way to get started', type: 'auto' as const },
    { time: '+3 days', event: 'The family enrolls. Coach Mike never picked up the phone.', type: 'success' as const },
  ];

  const runSimulation = () => {
    if (running) return;
    setRunning(true);
    setStep(-1);
    let i = 0;
    const iv = setInterval(() => {
      setStep(i);
      i++;
      if (i >= simulation.length) {
        clearInterval(iv);
        setTimeout(() => setRunning(false), 2000);
      }
    }, 1200);
  };

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest">
          Interactive — Watch One Call Become A Student
        </span>
      </div>
      <div
        className="bg-dojo-dark/80 border border-dojo-gold/20 rounded-2xl p-6 md:p-8 transition-all duration-700"
        style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(30px)' }}
      >
        <div className="text-center mb-6">
          <button
            onClick={runSimulation}
            disabled={running}
            className="px-8 py-3 rounded-xl bg-dojo-gold text-dojo-black font-heading text-lg tracking-wider
                       hover:bg-dojo-amber transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ boxShadow: running ? 'none' : '0 0 20px rgba(212,160,23,0.3)' }}
          >
            {running ? 'Simulation Running...' : step >= 0 ? 'Run Again' : 'Ring The Phone'}
          </button>
        </div>

        <div className="space-y-2 max-h-[400px] overflow-y-auto">
          {simulation.map((s, i) => {
            const isReached = i <= step;
            const isCurrent = i === step;
            const typeColors = {
              lead: { bg: 'rgba(212,160,23,0.1)', border: 'rgba(212,160,23,0.3)', dot: '#d4a017' },
              auto: { bg: 'rgba(34,197,94,0.05)', border: 'rgba(34,197,94,0.2)', dot: '#22c55e' },
              success: { bg: 'rgba(34,197,94,0.1)', border: 'rgba(34,197,94,0.4)', dot: '#22c55e' },
            };
            const c = typeColors[s.type];

            return (
              <div
                key={s.time + s.event}
                className="flex items-start gap-3 p-3 rounded-lg border transition-all duration-500"
                style={{
                  opacity: isReached ? 1 : 0.2,
                  background: isReached ? c.bg : 'transparent',
                  borderColor: isReached ? c.border : 'rgba(255,255,255,0.03)',
                  transform: isCurrent ? 'scale(1.02)' : 'scale(1)',
                  boxShadow: isCurrent ? `0 0 15px ${c.dot}20` : 'none',
                }}
              >
                <div className="flex flex-col items-center gap-1 pt-1">
                  <div
                    className="w-3 h-3 rounded-full transition-all duration-300"
                    style={{
                      background: isReached ? c.dot : 'rgba(255,255,255,0.1)',
                      boxShadow: isCurrent ? `0 0 8px ${c.dot}80` : 'none',
                    }}
                  />
                  {i < simulation.length - 1 && (
                    <div className="w-0.5 h-4 rounded-full" style={{ background: isReached ? `${c.dot}40` : 'rgba(255,255,255,0.05)' }} />
                  )}
                </div>

                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[9px] font-mono text-gray-500">{s.time}</span>
                    {s.type === 'auto' && isReached && (
                      <span className="text-[8px] font-mono text-green-500/60 uppercase">automated</span>
                    )}
                  </div>
                  <p className={`text-sm transition-colors duration-300 ${isReached ? 'text-white' : 'text-gray-600'}`}>
                    {s.event}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {step >= simulation.length - 1 && (
          <div className="mt-4 p-4 rounded-xl bg-green-500/10 border border-green-500/20 text-center animate-fade-in">
            <div className="font-heading text-xl text-green-400 mb-1">Student Enrolled. Zero Calls Returned.</div>
            <p className="text-xs text-gray-400">
              Every step ran while Coach Mike taught. The call that would have gone to voicemail became a member.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
