import { useEffect, useRef, useState } from 'react';
import { describeTimeZone, getZonedParts, useNow, useVisitorTimeZone } from '../../lib/timezone';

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

/* ─── CHART: Picture Two Schools ─── */

// Stated assumptions: same 60 calls a month, 1 in 10 answered callers enrolls, 3 more students a
// month from referrals and walk-ins, 4% of students leave each month. School B only answers the
// ~29% of calls that arrive while someone is free (see the phone clock above).
const TWO_SCHOOL_MONTHS = 36;
function projectSchool(callsAnsweredShare: number) {
  const points = [100];
  for (let m = 1; m <= TWO_SCHOOL_MONTHS; m++) {
    const prev = points[m - 1];
    points.push(prev * 0.96 + 60 * callsAnsweredShare * 0.1 + 3);
  }
  return points;
}
const SCHOOL_A = projectSchool(1);
const SCHOOL_B = projectSchool(0.29);

export function CityChart() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.3);
  const width = 700;
  const height = 220;
  const maxY = 220;
  const x = (m: number) => 20 + (m / TWO_SCHOOL_MONTHS) * (width - 40);
  const y = (v: number) => height - 20 - (v / maxY) * (height - 40);
  const toPath = (data: number[]) => `M ${data.map((v, m) => `${x(m)},${y(v)}`).join(' L ')}`;
  const endA = Math.round(SCHOOL_A[TWO_SCHOOL_MONTHS]);
  const endB = Math.round(SCHOOL_B[TWO_SCHOOL_MONTHS]);

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-red uppercase tracking-widest">
          Chart — Picture Two Schools. Same Ads. Same Coaching.
        </span>
      </div>
      <div className="bg-dojo-dark/80 border border-dojo-red/20 rounded-2xl p-6 md:p-8">
        <div className="relative bg-dojo-carbon/50 rounded-xl p-4 border border-white/5">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ height: '220px' }} role="img" aria-label="Active students over three years for two schools">
            {[0, 50, 100, 150, 200].map((v) => (
              <g key={v}>
                <line x1="20" y1={y(v)} x2={width - 20} y2={y(v)} stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
                <text x="22" y={y(v) - 3} className="fill-gray-600 font-mono" style={{ fontSize: '8px' }}>{v}</text>
              </g>
            ))}
            {[12, 24, 36].map((m) => (
              <text key={m} x={x(m)} y={height - 4} textAnchor="middle" className="fill-gray-600 font-mono" style={{ fontSize: '9px' }}>
                Year {m / 12}
              </text>
            ))}
            <path d={toPath(SCHOOL_B)} fill="none" stroke="#dc2626" strokeWidth="2" strokeDasharray="5 5"
              opacity={visible ? 0.8 : 0} style={{ transition: 'opacity 1s ease-out' }} />
            <path d={toPath(SCHOOL_A)} fill="none" stroke="#22c55e" strokeWidth="3"
              strokeDasharray="1400" strokeDashoffset={visible ? '0' : '1400'}
              style={{ transition: 'stroke-dashoffset 2.2s ease-out', filter: 'drop-shadow(0 0 4px rgba(34,197,94,0.4))' }} />
            <circle cx={x(TWO_SCHOOL_MONTHS)} cy={y(SCHOOL_A[TWO_SCHOOL_MONTHS])} r="5" fill="#22c55e"
              opacity={visible ? 1 : 0} style={{ transition: 'opacity 0.5s ease-out 2s' }} />
            <circle cx={x(TWO_SCHOOL_MONTHS)} cy={y(SCHOOL_B[TWO_SCHOOL_MONTHS])} r="4" fill="#dc2626"
              opacity={visible ? 0.8 : 0} style={{ transition: 'opacity 0.5s ease-out 1.2s' }} />
          </svg>

          <div className="flex flex-wrap items-center justify-center gap-6 mt-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-0.5 bg-green-500 rounded-full" />
              <span className="text-[10px] text-gray-400">School A answers every call</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-8 border-t border-dashed border-dojo-red" />
              <span className="text-[10px] text-gray-400">School B answers when someone is free</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mt-6">
          <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/20 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">School A · Year 3</div>
            <div className="font-heading text-2xl text-green-400">{endA} students</div>
            <div className="text-[9px] text-green-500/60">still climbing</div>
          </div>
          <div className="p-4 rounded-xl bg-dojo-red/10 border border-dojo-red/20 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">School B · Year 3</div>
            <div className="font-heading text-2xl text-dojo-red">{endB} students</div>
            <div className="text-[9px] text-dojo-red/60">stuck on a plateau</div>
          </div>
        </div>
        <p className="mt-4 text-center text-[10px] leading-relaxed text-gray-600">
          Illustrative projection. Both schools start with 100 students and get 60 calls a month. 1 in 10 answered callers
          enrolls, 3 more students join each month from referrals, and 4% leave each month.
        </p>
      </div>
    </div>
  );
}

/* ─── DIAGRAM: Your Week, Hour By Hour ─── */

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

// Illustrative inquiry volume (0–10) for each day and hour; weekdays match the phone clock above.
const WEEKDAY_VOLUME = [0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 4, 4, 5, 4, 4, 5, 6, 8, 9, 10, 9, 7, 4, 2];
const SATURDAY_VOLUME = [0, 0, 0, 0, 0, 0, 1, 3, 5, 6, 7, 6, 5, 4, 4, 3, 3, 3, 3, 3, 2, 2, 1, 1];
const SUNDAY_VOLUME = [0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 4, 4, 4, 3, 3, 4, 5, 6, 6, 5, 3, 2, 1];

function volumeAt(dayIdx: number, hour: number): number {
  if (dayIdx <= 4) return WEEKDAY_VOLUME[hour];
  return dayIdx === 5 ? SATURDAY_VOLUME[hour] : SUNDAY_VOLUME[hour];
}

// A typical school: weekdays someone is free 10 AM–4 PM, Saturday 1–4 PM after classes, Sunday closed.
function someoneFree(dayIdx: number, hour: number): boolean {
  if (dayIdx <= 4) return hour >= 10 && hour < 16;
  if (dayIdx === 5) return hour >= 13 && hour < 16;
  return false;
}

export function CityDiagram() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);
  const [matboss, setMatboss] = useState(false);
  const { timeZone } = useVisitorTimeZone();
  const now = useNow(60_000);
  const local = getZonedParts(now, timeZone);
  // Monday = 0 in this grid.
  const todayIdx = (new Date(Date.UTC(local.year, local.month - 1, local.day)).getUTCDay() + 6) % 7;

  let totalVolume = 0;
  let reachedVolume = 0;
  let deadHours = 0;
  let coveredHours = 0;
  DAYS.forEach((_, d) => HOURS.forEach((h) => {
    const v = volumeAt(d, h);
    totalVolume += v;
    if (someoneFree(d, h)) {
      reachedVolume += v;
      coveredHours += 1;
    } else if (v >= 5) {
      deadHours += 1;
    }
  }));
  const reachedPct = Math.round((reachedVolume / totalVolume) * 100);

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-red uppercase tracking-widest">
          Diagram — Your Week, Hour By Hour: Who Answers?
        </span>
      </div>
      <div className="bg-dojo-dark/80 border border-white/5 rounded-2xl p-6 md:p-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between mb-5">
          <p className="text-sm text-gray-400">Brighter cells mean more parents calling. Red means nobody is free to pick up.</p>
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

        <div className="overflow-x-auto">
          <div className="min-w-[640px]">
            <div className="grid gap-1" style={{ gridTemplateColumns: `2.5rem repeat(${HOURS.length}, minmax(0, 1fr))` }}>
              <div />
              {HOURS.map((h) => (
                <div key={h} className="text-center text-[8px] font-mono text-gray-600">
                  {h % 3 === 0 ? `${h % 12 || 12}${h >= 12 ? 'p' : 'a'}` : ''}
                </div>
              ))}
              {DAYS.map((day, d) => (
                <div key={day} className="contents">
                  <div className="text-[10px] font-mono text-gray-500 flex items-center">{day}</div>
                  {HOURS.map((h, hi) => {
                    const v = volumeAt(d, h);
                    const covered = matboss || someoneFree(d, h);
                    const rgb = matboss ? '34,197,94' : covered ? '212,160,23' : '220,38,38';
                    const isNow = d === todayIdx && h === local.hour;
                    return (
                      <div
                        key={h}
                        title={`${day} ${h % 12 || 12}${h >= 12 ? ' PM' : ' AM'}`}
                        className="aspect-square rounded-[3px] transition-all duration-500"
                        style={{
                          background: `rgba(${rgb},${v === 0 ? 0.05 : 0.12 + v * 0.07})`,
                          outline: isNow ? '2px solid #ffffff' : 'none',
                          outlineOffset: isNow ? '1px' : 0,
                          opacity: visible ? 1 : 0,
                          transitionDelay: `${(d * HOURS.length + hi) * 4}ms`,
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 text-[10px] text-gray-500">
          <span className="inline-block w-2.5 h-2.5 rounded-[2px] border-2 border-white align-middle mr-1" />
          You are here: {DAYS[todayIdx]} {local.hour % 12 || 12} {local.hour >= 12 ? 'PM' : 'AM'} ({describeTimeZone(timeZone, now).shortName})
        </p>

        <div className="mt-6 grid grid-cols-3 gap-4">
          <div className="p-3 rounded-xl bg-dojo-carbon border border-white/5 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Weekly Calls Reaching A Person</div>
            <div className={`font-heading text-3xl ${matboss ? 'text-green-400' : 'text-dojo-red'}`}>{matboss ? 100 : reachedPct}%</div>
          </div>
          <div className="p-3 rounded-xl bg-dojo-red/10 border border-dojo-red/20 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Busy Hours Unanswered</div>
            <div className="font-heading text-3xl text-dojo-red">{matboss ? 0 : deadHours}</div>
          </div>
          <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Hours Covered</div>
            <div className="font-heading text-3xl text-green-400">{matboss ? 168 : coveredHours}/168</div>
          </div>
        </div>

        <p className="text-center text-xs text-gray-500 mt-4">
          Illustrative week for a school that teaches evenings and Saturday mornings. The map that matters now is the clock.
        </p>
      </div>
    </div>
  );
}

/* ─── INTERACTIVE: Six Months From Now ─── */
export function CityInteractive() {
  const [currentStudents, setCurrentStudents] = useState(100);
  const [missedPerWeek, setMissedPerWeek] = useState(10);
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);

  // Same ad budget, same coaching. The only change: missed calls get answered (1 in 10 enrolls).
  const months = Array.from({ length: 13 }, (_, i) => i);
  const addedPerMonth = missedPerWeek * (52 / 12) * 0.1;
  const withoutMB = months.map(() => currentStudents);
  const withMB = months.map((m) => Math.round(currentStudents + addedPerMonth * m));

  const maxStudents = Math.max(...withMB) + 20;
  const chartHeight = 200;
  const point = (v: number, i: number) => {
    const x = (i / 12) * 680 + 10;
    const y = chartHeight - ((v / maxStudents) * (chartHeight - 20)) - 10;
    return { x, y };
  };
  const toPath = (data: number[]) => `M ${data.map((v, i) => { const p = point(v, i); return `${p.x},${p.y}`; }).join(' L ')}`;
  const toAreaPath = (data: number[]) => `${toPath(data)} L 690,${chartHeight} L 10,${chartHeight} Z`;
  const sixMonth = point(withMB[6], 6);

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest">
          Interactive — Imagine It's Six Months From Now
        </span>
      </div>
      <div
        className="bg-dojo-dark/80 border border-dojo-gold/20 rounded-2xl p-6 md:p-8 transition-all duration-700"
        style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(30px)' }}
      >
        <p className="text-sm text-gray-400 mb-6 text-center">
          Same ad budget. Same coaching. The only difference is that every missed call gets answered.
        </p>

        <div className="grid md:grid-cols-2 gap-6 mb-6">
          <div>
            <label className="block text-xs font-mono text-gray-500 uppercase tracking-widest mb-2">
              Your current active students
            </label>
            <div className="flex items-center gap-4">
              <input
                type="range" min={40} max={200} value={currentStudents}
                onChange={(e) => setCurrentStudents(Number(e.target.value))}
                className="flex-1 h-2 rounded-full appearance-none cursor-pointer bg-dojo-carbon
                           [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5
                           [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full
                           [&::-webkit-slider-thumb]:bg-dojo-gold [&::-webkit-slider-thumb]:shadow-[0_0_12px_rgba(212,160,23,0.6)]
                           [&::-webkit-slider-thumb]:cursor-pointer"
              />
              <span className="font-heading text-3xl text-white w-16 text-center">{currentStudents}</span>
            </div>
          </div>
          <div>
            <label className="block text-xs font-mono text-gray-500 uppercase tracking-widest mb-2">
              Calls you miss per week
            </label>
            <div className="flex items-center gap-4">
              <input
                type="range" min={1} max={40} value={missedPerWeek}
                onChange={(e) => setMissedPerWeek(Number(e.target.value))}
                className="flex-1 h-2 rounded-full appearance-none cursor-pointer bg-dojo-carbon
                           [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5
                           [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full
                           [&::-webkit-slider-thumb]:bg-dojo-red [&::-webkit-slider-thumb]:shadow-[0_0_12px_rgba(220,38,38,0.6)]
                           [&::-webkit-slider-thumb]:cursor-pointer"
              />
              <span className="font-heading text-3xl text-white w-16 text-center">{missedPerWeek}</span>
            </div>
          </div>
        </div>

        <div className="relative bg-dojo-carbon/50 rounded-xl p-4 border border-white/5">
          <svg viewBox={`0 0 700 ${chartHeight}`} className="w-full" style={{ height: '200px' }}>
            <defs>
              <linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22c55e" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
              </linearGradient>
            </defs>

            {[0, 1, 2, 3, 4].map((i) => (
              <line key={i} x1="10" y1={chartHeight * (i / 4)} x2="690" y2={chartHeight * (i / 4)}
                stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
            ))}

            {months.filter((m) => m % 3 === 0).map((m) => (
              <text key={m} x={(m / 12) * 680 + 10} y={chartHeight - 2}
                className="fill-gray-600 font-mono" style={{ fontSize: '8px' }} textAnchor="middle">
                M{m}
              </text>
            ))}

            <path d={toAreaPath(withMB)} fill="url(#growthFill)"
              opacity={visible ? 1 : 0} style={{ transition: 'opacity 1s ease-out 0.5s' }} />
            <path d={toPath(withoutMB)} fill="none" stroke="#dc2626" strokeWidth="2" strokeDasharray="4 4"
              opacity={visible ? 0.7 : 0} style={{ transition: 'opacity 1s ease-out' }} />
            <path d={toPath(withMB)} fill="none" stroke="#22c55e" strokeWidth="3"
              strokeDasharray="1200" strokeDashoffset={visible ? '0' : '1200'}
              style={{ transition: 'stroke-dashoffset 2s ease-out', filter: 'drop-shadow(0 0 4px rgba(34,197,94,0.4))' }} />

            <line x1={sixMonth.x} y1="0" x2={sixMonth.x} y2={chartHeight - 12} stroke="rgba(212,160,23,0.35)" strokeDasharray="3 3" />
            <circle cx={sixMonth.x} cy={sixMonth.y} r="5" fill="#d4a017"
              opacity={visible ? 1 : 0} style={{ transition: 'opacity 0.5s ease-out 1.5s' }} />
          </svg>

          <div className="flex flex-wrap items-center justify-center gap-6 mt-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-0.5 bg-green-500 rounded-full" />
              <span className="text-[10px] text-gray-400">Every missed call answered</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-8 border-t border-dashed border-dojo-red" />
              <span className="text-[10px] text-gray-400">Same as today</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 mt-6">
          <div className="p-3 rounded-xl bg-dojo-carbon border border-white/5 text-center">
            <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mb-1">Today</div>
            <div className="font-heading text-2xl text-white">{currentStudents}</div>
            <div className="text-[8px] text-gray-600">students</div>
          </div>
          <div className="p-3 rounded-xl bg-dojo-gold/10 border border-dojo-gold/20 text-center">
            <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mb-1">Six Months From Now</div>
            <div className="font-heading text-2xl text-dojo-gold">{withMB[6]}</div>
            <div className="text-[8px] text-gray-600">+{withMB[6] - currentStudents} from calls you used to miss</div>
          </div>
          <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-center">
            <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mb-1">Twelve Months</div>
            <div className="font-heading text-2xl text-green-400">{withMB[12]}</div>
            <div className="text-[8px] text-green-500/60">+{withMB[12] - currentStudents} students</div>
          </div>
        </div>
        <p className="mt-4 text-center text-[10px] text-gray-600">
          Assumes 1 in 10 answered callers enrolls. Before churn, so treat it as the ceiling of what answering can add.
        </p>
      </div>
    </div>
  );
}
