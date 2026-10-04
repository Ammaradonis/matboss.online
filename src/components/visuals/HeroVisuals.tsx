import { useEffect, useRef, useState } from 'react';
import { useVisitorCurrency } from '../../lib/currency';
import { persistLeadDiagnostic } from '../../lib/onboarding';
import { describeTimeZone, formatZonedClock, getZonedParts, useNow, useVisitorTimeZone } from '../../lib/timezone';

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

/* ─── CHART: The 24-Hour Phone Clock ─── */

// Illustrative inquiry volume per hour of the day (0 = midnight) for a typical school.
const HOURLY_VOLUME = [0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 4, 4, 5, 4, 4, 5, 6, 8, 9, 10, 9, 7, 4, 2];
// A typical owner-run school: someone is free to answer 10 AM–4 PM, then classes start.
const FREE_TO_ANSWER = (hour: number) => hour >= 10 && hour < 16;
const TOTAL_VOLUME = HOURLY_VOLUME.reduce((a, b) => a + b, 0);
const REACHED_A_PERSON = Math.round(
  (HOURLY_VOLUME.reduce((sum, v, h) => sum + (FREE_TO_ANSWER(h) ? v : 0), 0) / TOTAL_VOLUME) * 100
);

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function wedgePath(cx: number, cy: number, rIn: number, rOut: number, a0: number, a1: number) {
  const p0 = polar(cx, cy, rOut, a0);
  const p1 = polar(cx, cy, rOut, a1);
  const p2 = polar(cx, cy, rIn, a1);
  const p3 = polar(cx, cy, rIn, a0);
  return `M ${p0.x} ${p0.y} A ${rOut} ${rOut} 0 0 1 ${p1.x} ${p1.y} L ${p2.x} ${p2.y} A ${rIn} ${rIn} 0 0 0 ${p3.x} ${p3.y} Z`;
}

function statusAt(hour: number, matboss: boolean) {
  if (matboss) return 'MatBoss picks up on the first ring, answers the questions, and books the trial.';
  if (FREE_TO_ANSWER(hour)) return 'someone at the desk can pick up, if they are not already on another call.';
  if (hour >= 16 && hour < 21) return 'class is on the mat. Nobody is free to pick up the phone.';
  return 'the school is closed. A parent calling now reaches voicemail.';
}

export function HeroChart() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.3);
  const [matboss, setMatboss] = useState(false);
  const { timeZone } = useVisitorTimeZone();
  const now = useNow(30_000);
  const local = getZonedParts(now, timeZone);
  const needleAngle = (local.hour + local.minute / 60) * 15 - 90;
  const needleStart = polar(120, 120, 50, needleAngle);
  const needle = polar(120, 120, 110, needleAngle);
  const zone = describeTimeZone(timeZone, now);

  return (
    <div ref={ref} className="mt-14 max-w-4xl mx-auto">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-red uppercase tracking-widest">
          Chart — The 24-Hour Phone Clock
        </span>
      </div>
      <div className="relative bg-dojo-dark/80 border border-dojo-red/20 rounded-2xl p-6 md:p-8 overflow-hidden">
        <div className="grid md:grid-cols-2 gap-8 items-center">
          {/* Dial */}
          <div className="relative mx-auto w-full max-w-[300px]">
            <svg viewBox="-16 -8 272 256" className="w-full h-auto" role="img" aria-label="Inquiry volume by hour, and when someone is free to answer">
              <circle cx="120" cy="120" r="50" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
              <g
                style={{
                  transform: visible ? 'scale(1)' : 'scale(0.7)',
                  transformOrigin: '120px 120px',
                  opacity: visible ? 1 : 0,
                  transition: 'transform 1s ease-out, opacity 1s ease-out',
                }}
              >
                {HOURLY_VOLUME.map((v, h) => {
                  const covered = matboss || FREE_TO_ANSWER(h);
                  const color = matboss ? '#22c55e' : covered ? '#d4a017' : '#dc2626';
                  const rOut = 54 + Math.max(v, 0.4) * 5.2;
                  return (
                    <path
                      key={h}
                      d={wedgePath(120, 120, 52, rOut, h * 15 - 90 + 1.5, (h + 1) * 15 - 90 - 1.5)}
                      fill={color}
                      fillOpacity={v === 0 ? 0.15 : 0.35 + v * 0.05}
                      style={{ transition: 'fill 0.5s ease-out' }}
                    />
                  );
                })}
              </g>
              {[0, 6, 12, 18].map((h) => {
                const p = polar(120, 120, 116, h * 15 - 90);
                return (
                  <text key={h} x={p.x} y={p.y + 3} textAnchor="middle" className="fill-gray-500 font-mono" style={{ fontSize: '8px' }}>
                    {h === 0 ? '12AM' : h === 6 ? '6AM' : h === 12 ? '12PM' : '6PM'}
                  </text>
                );
              })}
              {/* "You are here" needle, in the visitor's own time zone */}
              <line x1={needleStart.x} y1={needleStart.y} x2={needle.x} y2={needle.y} stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx={needle.x} cy={needle.y} r="3.5" fill="#ffffff" />
              <text x="120" y="112" textAnchor="middle" className="font-heading" style={{ fontSize: '26px', fill: matboss ? '#22c55e' : '#dc2626' }}>
                {matboss ? '100%' : `${REACHED_A_PERSON}%`}
              </text>
              <text x="120" y="126" textAnchor="middle" className="fill-gray-500 font-mono" style={{ fontSize: '6.5px' }}>
                {matboss ? 'OF CALLS ANSWERED' : 'OF CALLS REACH A PERSON'}
              </text>
            </svg>
          </div>

          {/* Readout */}
          <div>
            <div className="grid grid-cols-2 rounded-lg border border-white/10 overflow-hidden mb-5">
              <button
                onClick={() => setMatboss(false)}
                className={`py-2 text-[10px] font-mono uppercase tracking-widest transition-colors ${!matboss ? 'bg-dojo-red/15 text-dojo-red' : 'text-gray-600 hover:text-gray-400'}`}
              >
                ✕ Voicemail
              </button>
              <button
                onClick={() => setMatboss(true)}
                className={`py-2 text-[10px] font-mono uppercase tracking-widest transition-colors ${matboss ? 'bg-green-500/15 text-green-400' : 'text-gray-600 hover:text-gray-400'}`}
              >
                ✓ MatBoss answers
              </button>
            </div>

            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">You are here</div>
            <div className="font-heading text-4xl text-white">{formatZonedClock(now, timeZone)}</div>
            <div className="text-[10px] text-gray-600 mb-4">{zone.longName}</div>
            <p className="text-sm text-gray-300 leading-relaxed mb-5">
              Right now, at a typical school, {statusAt(local.hour, matboss)}
            </p>

            <div className="space-y-2 text-[11px]">
              <div className="flex items-center gap-2 text-gray-400">
                <span className="w-2.5 h-2.5 rounded-sm bg-dojo-red/70" /> Phone rings, nobody free to answer
              </div>
              <div className="flex items-center gap-2 text-gray-400">
                <span className="w-2.5 h-2.5 rounded-sm bg-dojo-gold/70" /> Someone can pick up
              </div>
              <div className="flex items-center gap-2 text-gray-400">
                <span className="w-2.5 h-2.5 rounded-sm bg-green-500/70" /> MatBoss answers
              </div>
            </div>
          </div>
        </div>

        <p className="mt-6 text-center text-[10px] text-gray-600">
          Illustrative inquiry pattern for a school that teaches 4–9 PM. The busiest phone hours are the hours you're busiest.
        </p>
      </div>
    </div>
  );
}

/* ─── DIAGRAM: The Same Call, Two Endings ─── */
export function HeroDiagram() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);

  const voicemailPath = [
    { time: '8:47 PM', text: 'A parent calls about kids’ classes.' },
    { time: '8:47 PM', text: 'No answer. Voicemail picks up.' },
    { time: '8:48 PM', text: 'They hang up and call the next school on Google.' },
    { time: '8:52 PM', text: 'That school answers. Trial booked for Thursday.' },
    { time: 'Next day', text: 'Your callback: “Thanks, we already signed up somewhere.”' },
  ];

  const matbossPath = [
    { time: '8:47 PM', text: 'A parent calls about kids’ classes.' },
    { time: '8:47 PM', text: 'MatBoss answers on the first ring.' },
    { time: '8:48 PM', text: 'Schedule, age groups, and pricing answered exactly as you set them.' },
    { time: '8:52 PM', text: 'Trial booked for Thursday 5 PM. Confirmation text sent.' },
    { time: 'Next day', text: 'You open your phone to a booked trial and a call summary.' },
  ];

  const lane = (steps: typeof voicemailPath, tone: 'red' | 'green', offset: number) =>
    steps.map((s, i) => (
      <div
        key={i}
        className={`flex items-start gap-3 p-3 rounded-lg border transition-all duration-500 ${
          tone === 'red' ? 'bg-dojo-red/5 border-dojo-red/10' : 'bg-green-500/5 border-green-500/10'
        }`}
        style={{
          opacity: visible ? 1 : 0,
          transform: visible ? 'translateY(0)' : 'translateY(16px)',
          transitionDelay: `${offset + i * 180}ms`,
        }}
      >
        <span className={`mt-0.5 w-2.5 h-2.5 rounded-full flex-shrink-0 ${tone === 'red' ? 'bg-dojo-red' : 'bg-green-500'}`} />
        <div>
          <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest">{s.time}</div>
          <div className="text-sm text-gray-200">{s.text}</div>
        </div>
      </div>
    ));

  return (
    <div ref={ref} className="mt-14 max-w-4xl mx-auto">
      <div className="text-center mb-6">
        <span className="text-[10px] font-mono text-dojo-red uppercase tracking-widest">
          Diagram — The Same Call, Two Endings
        </span>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-dojo-dark/80 border border-dojo-red/20 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-3 h-3 rounded-full bg-dojo-red animate-pulse" />
            <span className="text-xs font-mono text-dojo-red uppercase tracking-widest">Voicemail answers</span>
          </div>
          <div className="space-y-2">{lane(voicemailPath, 'red', 0)}</div>
          <div className="mt-4 p-3 rounded-lg bg-dojo-red/10 border border-dojo-red/20 text-center">
            <span className="font-heading text-lg text-dojo-red">RESULT: A STUDENT YOU PAID TO ATTRACT, GONE</span>
          </div>
        </div>
        <div className="bg-dojo-dark/80 border border-green-500/20 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-3 h-3 rounded-full bg-green-500 animate-pulse" />
            <span className="text-xs font-mono text-green-500 uppercase tracking-widest">MatBoss answers</span>
          </div>
          <div className="space-y-2">{lane(matbossPath, 'green', 300)}</div>
          <div className="mt-4 p-3 rounded-lg bg-green-500/10 border border-green-500/20 text-center">
            <span className="font-heading text-lg text-green-400">RESULT: A BOOKED TRIAL. YOU NEVER LEFT THE MAT.</span>
          </div>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-gray-500">
        Same parent. Same school. The only difference is who picked up.
      </p>
    </div>
  );
}

/* ─── INTERACTIVE: Price The Leak ─── */

// Stated assumptions, shown to the visitor so they can adjust their thinking.
const MISSED_CALLER_ENROLL_RATE = 0.1;
const NO_SHOW_ENROLL_RATE = 0.5;

export function HeroInteractive() {
  const [missedPerWeek, setMissedPerWeek] = useState(10);
  const [trialsPerMonth, setTrialsPerMonth] = useState(20);
  const [noShowPct, setNoShowPct] = useState(30);
  const [studentValue, setStudentValue] = useState(2000);
  const { symbol } = useVisitorCurrency();
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);

  const missedStudentsYear = missedPerWeek * 52 * MISSED_CALLER_ENROLL_RATE;
  const noShowStudentsYear = trialsPerMonth * 12 * (noShowPct / 100) * NO_SHOW_ENROLL_RATE;
  const missedLeak = Math.round(missedStudentsYear * studentValue);
  const noShowLeak = Math.round(noShowStudentsYear * studentValue);
  const annualLeak = missedLeak + noShowLeak;
  const monthlyLeak = Math.round(annualLeak / 12);
  const recoveryLow = Math.round(annualLeak * 0.25);
  const recoveryHigh = Math.round(annualLeak * 0.4);

  useEffect(() => {
    persistLeadDiagnostic({
      monthly_trial_volume: String(trialsPerMonth),
      no_show_rate: String(noShowPct),
      student_value: String(studentValue),
      student_lifetime_months: '14',
      estimated_leakage_cents: annualLeak * 100,
      estimated_recovery_low_cents: recoveryLow * 100,
      estimated_recovery_high_cents: recoveryHigh * 100,
      selected_playbook: 'assisted-setup',
      owner_persona: trialsPerMonth >= 30 ? 'operator' : 'growth-minded',
    });
  }, [annualLeak, noShowPct, recoveryHigh, recoveryLow, studentValue, trialsPerMonth]);

  const sliders = [
    { label: 'Calls you miss per week', value: missedPerWeek, set: setMissedPerWeek, min: 1, max: 60, step: 1, display: String(missedPerWeek), thumb: '[&::-webkit-slider-thumb]:bg-dojo-red' },
    { label: 'Trials booked per month', value: trialsPerMonth, set: setTrialsPerMonth, min: 5, max: 60, step: 1, display: String(trialsPerMonth), thumb: '[&::-webkit-slider-thumb]:bg-dojo-red' },
    { label: "Trials that don't show", value: noShowPct, set: setNoShowPct, min: 5, max: 60, step: 1, display: `${noShowPct}%`, thumb: '[&::-webkit-slider-thumb]:bg-dojo-gold' },
    { label: 'Value of one student', value: studentValue, set: setStudentValue, min: 900, max: 5200, step: 100, display: `${symbol}${studentValue.toLocaleString()}`, thumb: '[&::-webkit-slider-thumb]:bg-white' },
  ];

  return (
    <div ref={ref} className="mt-14 max-w-4xl mx-auto">
      <div className="text-center mb-6">
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest">
          Interactive — Price Your Leak
        </span>
      </div>
      <div
        className="bg-dojo-dark/80 border border-dojo-gold/20 rounded-2xl p-6 md:p-8 transition-all duration-700"
        style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(30px)' }}
      >
        <div className="mb-8 grid gap-6 md:grid-cols-2">
          {sliders.map((s) => (
            <label key={s.label} className="block text-xs font-mono text-gray-500 uppercase tracking-widest">
              {s.label}
              <span className="mt-3 flex items-center gap-4">
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={s.value}
                  onChange={(e) => s.set(Number(e.target.value))}
                  className={`flex-1 h-2 rounded-full appearance-none cursor-pointer bg-dojo-carbon
                             [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5
                             [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full
                             ${s.thumb} [&::-webkit-slider-thumb]:cursor-pointer
                             [&::-webkit-slider-thumb]:shadow-[0_0_12px_rgba(220,38,38,0.5)]`}
                />
                <span className="w-20 text-right font-heading text-3xl text-white">{s.display}</span>
              </span>
            </label>
          ))}
        </div>

        {/* Results cascade */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-dojo-carbon border border-white/5 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Missed-call students</div>
            <div className="font-heading text-3xl text-dojo-red">{missedStudentsYear.toFixed(0)}</div>
            <div className="text-[9px] text-gray-600">lost per year</div>
          </div>
          <div className="p-4 rounded-xl bg-dojo-carbon border border-white/5 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">No-show students</div>
            <div className="font-heading text-3xl text-dojo-red">{noShowStudentsYear.toFixed(0)}</div>
            <div className="text-[9px] text-gray-600">lost per year</div>
          </div>
          <div className="p-4 rounded-xl bg-dojo-carbon border border-dojo-red/20 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Walking out / month</div>
            <div className="font-heading text-3xl text-dojo-red">{symbol}{monthlyLeak.toLocaleString()}</div>
            <div className="text-[9px] text-gray-600">in student value</div>
          </div>
          <div className="p-4 rounded-xl bg-dojo-red/10 border border-dojo-red/30 text-center">
            <div className="text-xs font-mono text-dojo-red uppercase tracking-widest mb-1">Walking out / year</div>
            <div
              className="font-heading text-3xl text-dojo-red"
              style={{ textShadow: '0 0 20px rgba(220,38,38,0.5)' }}
            >
              {symbol}{annualLeak.toLocaleString()}
            </div>
            <div className="text-[9px] text-gray-400">already paid for, never collected</div>
          </div>
        </div>

        <p className="mt-4 text-center text-[10px] leading-relaxed text-gray-600">
          Assumes 1 in 10 missed callers would have enrolled, and half of the no-shows would have joined after a trial. Change the sliders to match your school.
        </p>

        <div className="mt-6 rounded-xl border border-dojo-gold/20 bg-dojo-gold/10 p-4 text-center">
          <p className="text-sm leading-relaxed text-gray-300">
            Recovering just 25–40% of it is worth <span className="font-mono text-dojo-gold">{symbol}{recoveryLow.toLocaleString()}–{symbol}{recoveryHigh.toLocaleString()}</span> a year. These numbers follow you into checkout and onboarding.
          </p>
          <a
            href="#booking"
            className="mt-4 inline-flex rounded-xl bg-dojo-red px-5 py-3 font-heading tracking-wider text-white transition-colors hover:bg-dojo-crimson"
          >
            Plug This Leak
          </a>
        </div>
      </div>
    </div>
  );
}
