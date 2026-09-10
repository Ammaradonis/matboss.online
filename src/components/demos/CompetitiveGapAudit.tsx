import { useEffect, useMemo, useRef, useState } from 'react';
import { academyNow, useAcademyClock } from './academyClock';

type Scenario = 'midday' | 'class' | 'late' | 'weekend';
type YourMode = 'voicemail' | 'matboss';

interface RaceSchool {
  id: string;
  name: string;
  x: number; // percent on the map
  y: number;
  minutes: Record<Scenario, number | null>; // time to first response; null = never
  how: Record<Scenario, string>;
}

const SCENARIOS: { id: Scenario; label: string; detail: string }[] = [
  { id: 'midday', label: 'Tue 2:15 PM', detail: 'Front desks are staffed' },
  { id: 'class', label: 'Tue 6:40 PM', detail: 'Everyone is on the mat' },
  { id: 'late', label: 'Tue 8:47 PM', detail: 'Every desk is closed' },
  { id: 'weekend', label: 'Sun 10:30 AM', detail: 'Parents plan the week' },
];

// Simulated competitors. Illustrative behavior, not real schools.
const COMPETITORS: RaceSchool[] = [
  {
    id: 'A', name: 'School A · BJJ', x: 20, y: 22,
    minutes: { midday: 2, class: 95, late: 750, weekend: 1370 },
    how: { midday: 'Desk answered live', class: 'Called back between classes', late: 'Called back next morning', weekend: 'Called back Monday' },
  },
  {
    id: 'B', name: 'School B · MMA', x: 80, y: 20,
    minutes: { midday: 1, class: 180, late: 780, weekend: 1440 },
    how: { midday: 'Desk answered live', class: 'Called back after class', late: 'Called back next morning', weekend: 'Called back Monday' },
  },
  {
    id: 'C', name: 'School C · Karate', x: 12, y: 70,
    minutes: { midday: 45, class: null, late: null, weekend: null },
    how: { midday: 'Returned the voicemail', class: 'Never called back', late: 'Never called back', weekend: 'Never called back' },
  },
  {
    id: 'D', name: 'School D · Kids program', x: 86, y: 68,
    minutes: { midday: 3, class: 50, late: 720, weekend: 1330 },
    how: { midday: 'Desk answered live', class: 'Texted back after warm-ups', late: 'Called back next morning', weekend: 'Called back Monday' },
  },
  {
    id: 'E', name: 'School E · Muay Thai', x: 50, y: 12,
    minutes: { midday: 240, class: 300, late: 900, weekend: 2880 },
    how: { midday: 'Owner called back that evening', class: 'Called back late', late: 'Called back at lunch', weekend: 'Called back two days later' },
  },
];

const YOUR_VOICEMAIL: RaceSchool = {
  id: 'YOU', name: 'Your academy', x: 50, y: 88,
  minutes: { midday: 1, class: 900, late: 750, weekend: 1370 },
  how: { midday: 'Desk answered live', class: 'Voicemail. Called back next morning', late: 'Voicemail. Called back next morning', weekend: 'Voicemail. Called back Monday' },
};

const YOUR_MATBOSS: RaceSchool = {
  id: 'YOU', name: 'Your academy', x: 50, y: 88,
  minutes: { midday: 0.1, class: 0.1, late: 0.1, weekend: 0.1 },
  how: { midday: 'MatBoss answered, trial booked', class: 'MatBoss answered, trial booked', late: 'MatBoss answered, trial booked', weekend: 'MatBoss answered, trial booked' },
};

const PARENT = { x: 50, y: 50 };
const RACE_MS = 4200;
const MAX_SECONDS = 48 * 3600;

// Log scale so "6 seconds" and "next morning" fit on one track.
function animDelay(minutes: number | null): number {
  if (minutes === null) return Infinity;
  const seconds = Math.max(2, minutes * 60);
  return (Math.log10(seconds) / Math.log10(MAX_SECONDS)) * RACE_MS;
}

function formatWait(minutes: number | null): string {
  if (minutes === null) return 'Never';
  if (minutes < 1) return `${Math.round(minutes * 60)} sec`;
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}

function scenarioForNow(): Scenario {
  const now = academyNow();
  if (now.onTheMat) return 'class';
  if (now.frontDeskOpen) return 'midday';
  return now.isWeekend ? 'weekend' : 'late';
}

export default function CompetitiveGapAudit() {
  const clock = useAcademyClock(30000);
  const [scenario, setScenario] = useState<Scenario>(() => scenarioForNow());
  const [yourMode, setYourMode] = useState<YourMode>('voicemail');
  const [elapsed, setElapsed] = useState<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const schools = useMemo(
    () => [...COMPETITORS, yourMode === 'matboss' ? YOUR_MATBOSS : YOUR_VOICEMAIL],
    [yourMode]
  );

  const ranked = useMemo(
    () => [...schools].sort((a, b) => (a.minutes[scenario] ?? Infinity) - (b.minutes[scenario] ?? Infinity)),
    [schools, scenario]
  );

  const stop = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  };

  useEffect(() => stop, []);

  const fire = () => {
    stop();
    const t0 = performance.now();
    const tick = (t: number) => {
      const e = t - t0;
      setElapsed(e);
      if (e < RACE_MS + 200) rafRef.current = requestAnimationFrame(tick);
    };
    setElapsed(0);
    rafRef.current = requestAnimationFrame(tick);
  };

  const resetRace = () => {
    stop();
    setElapsed(null);
  };

  const done = elapsed !== null && elapsed >= RACE_MS;
  const responded = (s: RaceSchool) => elapsed !== null && elapsed >= animDelay(s.minutes[scenario]);
  const winner = ranked[0];
  const you = ranked.find((s) => s.id === 'YOU')!;
  const yourRank = ranked.findIndex((s) => s.id === 'YOU') + 1;
  const liveAnswers = schools.filter((s) => (s.minutes[scenario] ?? Infinity) <= 5).length;
  const neverCalled = schools.filter((s) => s.minutes[scenario] === null).length;
  const competitorTimes = COMPETITORS.map((s) => s.minutes[scenario]).filter((m): m is number => m !== null);
  const avgCompetitor = competitorTimes.reduce((a, b) => a + b, 0) / Math.max(1, competitorTimes.length);
  const activeScenario = SCENARIOS.find((s) => s.id === scenario)!;

  return (
    <section className="my-24 scroll-mt-32" id="demo-response-race">
      <div className="mb-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-dojo-gold/40 to-dojo-gold/60" />
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest whitespace-nowrap">
          Leak #2 · Slow Follow-Up · 03 / 06
        </span>
        <div className="h-px flex-1 bg-gradient-to-l from-transparent via-dojo-gold/40 to-dojo-gold/60" />
      </div>

      <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide leading-tight">
        THE RESPONSE RACE
      </h2>
      <p className="mt-3 text-dojo-gold font-mono text-xs uppercase tracking-[0.25em]">
        Schools used to compete on location. Now they compete on speed.
      </p>
      <p className="mt-4 text-gray-400 max-w-2xl leading-relaxed">
        A parent looking for classes rarely calls just one school. They call three, sometimes five, and whoever answers first usually books the trial. Pick when the parent calls, choose how your academy answers, then place the call. The schools here are simulated. The pattern isn't.
      </p>

      <div className="mt-8 rounded-2xl border border-dojo-gold/20 bg-dojo-dark/80 backdrop-blur-sm overflow-hidden">
        <div className="border-b border-white/5 bg-black/40 px-6 py-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-2.5 h-2.5 rounded-full bg-dojo-gold animate-pulse" />
            <span className="text-[11px] font-mono text-gray-400 uppercase tracking-widest">
              One parent · six schools · {activeScenario.label}
            </span>
          </div>
          <span className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">
            Your academy now <span className="text-dojo-gold">{clock.clockShort}</span>
            {!clock.frontDeskOpen && <span className="text-dojo-red"> · desk closed</span>}
          </span>
        </div>

        {/* Controls */}
        <div className="p-6 border-b border-white/5 grid lg:grid-cols-[1fr_auto] gap-5 items-end">
          <div>
            <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-2">When the parent calls</div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {SCENARIOS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => { setScenario(s.id); resetRace(); }}
                  className={`text-left p-3 rounded-lg border transition-all ${scenario === s.id ? 'border-dojo-gold bg-dojo-gold/10' : 'border-white/5 hover:border-white/15'}`}
                >
                  <div className={`text-xs font-mono ${scenario === s.id ? 'text-dojo-gold' : 'text-white'}`}>{s.label}</div>
                  <div className="text-[10px] text-gray-500 mt-0.5">{s.detail}</div>
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-2">Your academy answers with</div>
            <div className="grid grid-cols-2 rounded border border-white/10 overflow-hidden">
              <button
                onClick={() => { setYourMode('voicemail'); resetRace(); }}
                className={`px-3 py-2.5 text-[10px] font-mono uppercase tracking-widest transition-colors ${yourMode === 'voicemail' ? 'bg-dojo-red/15 text-dojo-red' : 'text-gray-600 hover:text-gray-400'}`}
              >
                ✕ Voicemail
              </button>
              <button
                onClick={() => { setYourMode('matboss'); resetRace(); }}
                className={`px-3 py-2.5 text-[10px] font-mono uppercase tracking-widest transition-colors ${yourMode === 'matboss' ? 'bg-green-500/15 text-green-400' : 'text-gray-600 hover:text-gray-400'}`}
              >
                ✓ MatBoss
              </button>
            </div>
          </div>
        </div>

        {/* Scoreboard */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-0 border-b border-white/5">
          <ShockStat value={`${liveAnswers}/6`} label="answered within 5 min" color={liveAnswers <= 2 ? '#dc2626' : '#d4a017'} />
          <ShockStat value={formatWait(avgCompetitor)} label="avg competitor response" color="#dc2626" />
          <ShockStat value={`${neverCalled}/6`} label="never called back" color="#7f1d1d" />
          <ShockStat value={`#${yourRank}`} label="your place in the race" color={yourRank === 1 ? '#22c55e' : '#dc2626'} />
        </div>

        <div className="grid lg:grid-cols-5 gap-0">
          {/* Race map */}
          <div className="lg:col-span-2 p-6 border-r border-white/5">
            <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-4">Race map · one call, six schools</div>
            <div className="relative aspect-[4/5] rounded-xl bg-black/40 border border-white/5 overflow-hidden">
              <svg viewBox="0 0 100 125" className="absolute inset-0 w-full h-full" aria-hidden>
                {[25, 50, 75, 100].map((y) => (
                  <line key={y} x1="0" y1={y} x2="100" y2={y} stroke="rgba(255,255,255,0.03)" strokeWidth="0.3" />
                ))}
                {[25, 50, 75].map((x) => (
                  <line key={x} x1={x} y1="0" x2={x} y2="125" stroke="rgba(255,255,255,0.03)" strokeWidth="0.3" />
                ))}
                {schools.map((s) => {
                  const hit = responded(s);
                  const isWinner = done && s === winner;
                  return (
                    <line
                      key={`${s.id}-line`}
                      x1={PARENT.x}
                      y1={PARENT.y * 1.25}
                      x2={s.x}
                      y2={s.y * 1.25}
                      stroke={isWinner ? '#22c55e' : hit ? 'rgba(212,160,23,0.55)' : elapsed !== null ? 'rgba(220,38,38,0.35)' : 'rgba(255,255,255,0.06)'}
                      strokeWidth={isWinner ? 1 : 0.5}
                      strokeDasharray={hit ? undefined : '1.5 1.5'}
                    />
                  );
                })}
              </svg>

              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                style={{ left: `${PARENT.x}%`, top: `${PARENT.y}%` }}
              >
                <div className={`w-9 h-9 rounded-full bg-dojo-carbon border border-white/20 flex items-center justify-center text-base ${elapsed !== null && !done ? 'animate-pulse' : ''}`}>📱</div>
                <div className="mt-1 px-1.5 py-0.5 rounded bg-black/80 text-[8px] font-mono uppercase tracking-widest text-gray-300 whitespace-nowrap">Parent</div>
              </div>

              {schools.map((s) => {
                const hit = responded(s);
                const isYou = s.id === 'YOU';
                const isWinner = done && s === winner;
                const color = isWinner ? '#22c55e' : hit ? '#d4a017' : elapsed !== null ? '#dc2626' : '#6b7280';
                return (
                  <div
                    key={s.id}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                    style={{ left: `${s.x}%`, top: `${s.y}%` }}
                  >
                    <div
                      className={`rounded-full transition-all ${isYou ? 'w-5 h-5 border-2 border-white' : 'w-3.5 h-3.5'}`}
                      style={{ background: color, boxShadow: `0 0 ${isWinner ? 18 : 8}px ${color}90` }}
                    />
                    <div className="mt-1 px-1.5 py-0.5 rounded bg-black/80 text-[7px] font-mono uppercase whitespace-nowrap" style={{ color }}>
                      {isWinner ? '👑 ' : ''}{isYou ? 'You' : s.id}{elapsed !== null ? ` · ${hit ? formatWait(s.minutes[scenario]) : '…'}` : ''}
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              onClick={fire}
              disabled={elapsed !== null && !done}
              className="mt-4 w-full px-5 py-3 rounded bg-dojo-gold text-dojo-black text-xs font-semibold uppercase tracking-widest hover:opacity-90 disabled:opacity-40 transition-opacity"
              style={{ boxShadow: '0 0 15px rgba(212,160,23,0.4)' }}
            >
              {elapsed === null ? '☎ Place the call' : done ? '↻ Call again' : '● Ringing six schools…'}
            </button>
          </div>

          {/* Response lanes */}
          <div className="lg:col-span-3 p-6">
            <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-4">
              Time to first response · log scale, seconds → two days
            </div>
            <div className="space-y-2">
              {ranked.map((s, idx) => {
                const minutes = s.minutes[scenario];
                const hit = responded(s);
                const isYou = s.id === 'YOU';
                const pct = minutes === null ? 100 : Math.max(3, (animDelay(minutes) / RACE_MS) * 100);
                const barColor = done && idx === 0 ? '#22c55e' : minutes === null ? '#7f1d1d' : isYou ? '#d4a017' : '#dc2626';
                return (
                  <div
                    key={s.id}
                    className={`rounded-lg border p-3 ${isYou ? 'border-dojo-gold/40 bg-dojo-gold/5' : 'border-white/5 bg-black/20'}`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-heading text-sm text-gray-500 w-6">{done && idx === 0 ? '👑' : `#${idx + 1}`}</span>
                        <span className={`text-sm font-semibold truncate ${isYou ? 'text-dojo-gold' : 'text-white'}`}>{s.name}</span>
                      </div>
                      <span className="text-[10px] font-mono text-gray-400 whitespace-nowrap">
                        {elapsed === null || hit || minutes === null ? formatWait(minutes) : '…'}
                      </span>
                    </div>
                    <div className="h-1.5 bg-dojo-carbon rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: elapsed === null ? '0%' : `${Math.min(pct, ((elapsed ?? 0) / RACE_MS) * 100)}%`,
                          background: barColor,
                          boxShadow: `0 0 8px ${barColor}80`,
                        }}
                      />
                    </div>
                    <div className="mt-1.5 text-[10px] text-gray-500">{s.how[scenario]}</div>
                  </div>
                );
              })}
            </div>

            {done && (
              <div className={`mt-4 rounded-xl border p-4 ${winner.id === 'YOU' ? 'border-green-500/30 bg-green-500/5' : 'border-dojo-red/30 bg-dojo-red/5'}`}>
                <div className={`text-[10px] font-mono uppercase tracking-widest mb-1 ${winner.id === 'YOU' ? 'text-green-400' : 'text-dojo-red'}`}>
                  {winner.id === 'YOU' ? '✓ You answered first' : `✕ ${winner.name} answered first`}
                </div>
                <div className="text-white text-sm leading-relaxed">
                  {winner.id === 'YOU'
                    ? `The parent had an answer in ${formatWait(you.minutes[scenario])} and a trial on the calendar before anyone else picked up.`
                    : `They booked the trial. Your callback came ${formatWait(you.minutes[scenario])} after the call, and by then the parent had already said yes to someone else.`}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* What changes */}
        <div className="p-6 border-t border-white/5 bg-gradient-to-br from-dojo-red/5 via-transparent to-dojo-gold/5">
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <div className="text-[10px] font-mono text-green-400 uppercase tracking-widest mb-3">✓ What changes with MatBoss answering</div>
              <FixRow text="Answers on the first ring: during class, after close, and on Sunday morning" />
              <FixRow text="Books the trial on the same call instead of taking a message" />
              <FixRow text="Texts the confirmation before the parent hangs up" />
              <FixRow text="Hands your coach a full summary when a human should call back" />
            </div>
            <div className="flex flex-col justify-between gap-4">
              <div>
                <div className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest mb-2">Your competitor closes at 8 PM. You don't.</div>
                <p className="text-sm text-gray-400 leading-relaxed">
                  If a parent calls three schools tonight, the one that answers has the advantage. Not the one with the best coaching. The one that picked up.
                </p>
              </div>
              <div className="flex items-center justify-between flex-wrap gap-4 rounded-xl border border-white/5 bg-black/30 p-4">
                <div className="text-white text-sm max-w-xs">
                  Want to know what a parent hears when they call you after hours? We'll mystery-shop your academy and send you the full report.
                </div>
                <button
                  onClick={() => document.querySelector('form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="px-5 py-3 rounded bg-dojo-gold text-dojo-black text-xs font-semibold uppercase tracking-widest hover:opacity-90 transition-opacity"
                >
                  → Audit my response
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ShockStat({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <div className="p-5 text-center border-r border-b md:border-b-0 border-white/5 last:border-r-0">
      <div className="font-heading text-3xl md:text-4xl" style={{ color, textShadow: `0 0 15px ${color}50` }}>{value}</div>
      <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mt-1">{label}</div>
    </div>
  );
}

function FixRow({ text }: { text: string }) {
  return (
    <div className="mb-2 p-3 rounded-lg bg-green-500/5 border border-green-500/15 flex items-start gap-2">
      <span className="text-green-400 text-xs mt-0.5">✓</span>
      <span className="text-[11px] text-gray-300 leading-relaxed">{text}</span>
    </div>
  );
}
