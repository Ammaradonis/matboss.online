import { useEffect, useRef, useState } from 'react';

// Example inputs: 15 missed calls a week, 10% would have enrolled, $2,000 per student.
const EXAMPLE = {
  missedPerWeek: 15,
  enrollPct: 10,
  studentValue: 2000,
};

const WEEKS_PER_MONTH = 52 / 12;

type Mode = 'voicemail' | 'answered';

function useAnimatedNumber(target: number, duration = 600): number {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const from = fromRef.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = from + (target - from) * eased;
      fromRef.current = next;
      setValue(next);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return value;
}

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;

export default function EnrollmentLeakCalculator() {
  const [missedPerWeek, setMissedPerWeek] = useState(EXAMPLE.missedPerWeek);
  const [enrollPct, setEnrollPct] = useState(EXAMPLE.enrollPct);
  const [studentValue, setStudentValue] = useState(EXAMPLE.studentValue);
  const [mode, setMode] = useState<Mode>('voicemail');

  const studentsPerWeek = missedPerWeek * (enrollPct / 100);
  const weekly = studentsPerWeek * studentValue;
  const monthly = weekly * WEEKS_PER_MONTH;
  const yearly = weekly * 52;
  const oneFamilyAMonth = studentValue * 12;

  const animatedWeekly = useAnimatedNumber(weekly);
  const animatedMonthly = useAnimatedNumber(monthly);
  const animatedYearly = useAnimatedNumber(yearly, 800);

  const highlighted = Math.round(studentsPerWeek);
  const tone = mode === 'voicemail' ? 'red' : 'green';

  return (
    <section className="my-24 scroll-mt-32" id="demo-missed-call-math">
      <div className="mb-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-dojo-gold/40 to-dojo-gold/60" />
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest whitespace-nowrap">
          The Math · 02 / 06
        </span>
        <div className="h-px flex-1 bg-gradient-to-l from-transparent via-dojo-gold/40 to-dojo-gold/60" />
      </div>

      <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide leading-tight">
        WHAT A MISSED CALL IS WORTH
      </h2>
      <p className="mt-3 text-dojo-gold font-mono text-xs uppercase tracking-[0.25em]">
        Most owners calculate the cost of software. Few calculate the cost of missed calls.
      </p>
      <p className="mt-4 text-gray-400 max-w-2xl leading-relaxed">
        A missed call never shows up on a report. It just walks to the next school. Three numbers put a price on it: the calls you miss in a week, how many of those callers would have joined if someone answered, and what one student is worth to you. The defaults are an example. Swap in your own.
      </p>

      <div className="mt-8 rounded-2xl border border-dojo-gold/20 bg-dojo-dark/80 backdrop-blur-sm overflow-hidden">
        <div className="border-b border-white/5 bg-black/40 px-6 py-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-2.5 h-2.5 rounded-full bg-dojo-gold animate-pulse" />
            <span className="text-[11px] font-mono text-gray-400 uppercase tracking-widest">
              Missed-call math · editable example
            </span>
          </div>
          <button
            onClick={() => {
              setMissedPerWeek(EXAMPLE.missedPerWeek);
              setEnrollPct(EXAMPLE.enrollPct);
              setStudentValue(EXAMPLE.studentValue);
            }}
            className="text-[9px] font-mono text-gray-500 uppercase tracking-widest hover:text-dojo-gold transition-colors"
          >
            ↻ Reset example
          </button>
        </div>

        {/* Inputs */}
        <div className="p-6 grid md:grid-cols-3 gap-6 border-b border-white/5">
          <SliderInput
            label="Calls you miss per week"
            hint="During class, at lunch, after close"
            value={missedPerWeek}
            min={1}
            max={60}
            step={1}
            onChange={setMissedPerWeek}
            color="#dc2626"
          />
          <SliderInput
            label="Would have enrolled"
            hint="If someone had answered"
            suffix="%"
            value={enrollPct}
            min={2}
            max={30}
            step={1}
            onChange={setEnrollPct}
            color="#dc2626"
          />
          <SliderInput
            label="Value of one student"
            hint="What a student pays you over their time with you"
            prefix="$"
            value={studentValue}
            min={500}
            max={6000}
            step={100}
            onChange={setStudentValue}
            color="#d4a017"
          />
        </div>

        {/* Formula strip */}
        <div className="px-6 py-6 border-b border-white/5 bg-black/30">
          <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-4">◈ The formula, one week at a time</div>
          <div className="flex flex-wrap items-center justify-center gap-3 md:gap-4 font-heading text-2xl md:text-4xl">
            <FormulaTerm value={`${missedPerWeek}`} label="missed calls" />
            <span className="text-gray-600">×</span>
            <FormulaTerm value={`${enrollPct}%`} label="would enroll" />
            <span className="text-gray-600">×</span>
            <FormulaTerm value={money(studentValue)} label="per student" />
            <span className="text-gray-600">=</span>
            <FormulaTerm
              value={money(animatedWeekly)}
              label={mode === 'voicemail' ? 'walks out every week' : 'answered every week'}
              emphasis={tone}
            />
          </div>
        </div>

        {/* Voicemail pile */}
        <div className="p-6 border-b border-white/5">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
            <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">
              One week of missed calls · {highlighted} would-be {highlighted === 1 ? 'student' : 'students'} among them
            </div>
            <div className="grid grid-cols-2 rounded border border-white/10 overflow-hidden">
              <button
                onClick={() => setMode('voicemail')}
                className={`px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest transition-colors ${mode === 'voicemail' ? 'bg-dojo-red/15 text-dojo-red' : 'text-gray-600 hover:text-gray-400'}`}
              >
                ✕ Voicemail
              </button>
              <button
                onClick={() => setMode('answered')}
                className={`px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest transition-colors ${mode === 'answered' ? 'bg-green-500/15 text-green-400' : 'text-gray-600 hover:text-gray-400'}`}
              >
                ✓ Every call answered
              </button>
            </div>
          </div>

          <div className="grid grid-cols-[1fr_auto] gap-4 items-center">
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: missedPerWeek }).map((_, i) => {
                const student = i < highlighted;
                const cls = mode === 'voicemail'
                  ? student
                    ? 'border-dojo-red bg-dojo-red/20 text-dojo-red translate-x-1'
                    : 'border-white/10 bg-white/5 text-gray-600'
                  : student
                    ? 'border-dojo-gold bg-dojo-gold/20 text-dojo-gold'
                    : 'border-green-500/30 bg-green-500/10 text-green-400';
                return (
                  <div
                    key={i}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center text-xs transition-all duration-500 ${cls}`}
                    style={{ transitionDelay: `${Math.min(i, 20) * 20}ms` }}
                    title={student ? 'Would-be student' : 'Missed call'}
                  >
                    {mode === 'voicemail' ? (student ? '→' : '☎') : student ? '🥋' : '✓'}
                  </div>
                );
              })}
            </div>
            <div className={`w-32 md:w-40 rounded-xl border p-3 text-center transition-colors duration-500 ${mode === 'voicemail' ? 'border-dojo-red/30 bg-dojo-red/5' : 'border-dojo-gold/30 bg-dojo-gold/5'}`}>
              <div className="text-2xl mb-1">{mode === 'voicemail' ? '🏫' : '🥋'}</div>
              <div className={`text-[9px] font-mono uppercase tracking-widest ${mode === 'voicemail' ? 'text-dojo-red' : 'text-dojo-gold'}`}>
                {mode === 'voicemail' ? 'The next school on Google' : 'Your mat'}
              </div>
            </div>
          </div>
          <p className="mt-4 text-xs text-gray-500 max-w-2xl">
            {mode === 'voicemail'
              ? 'Parents rarely leave a voicemail. They call the next school, and whoever answers first usually books the trial.'
              : "Answering doesn't enroll anyone by itself. Your coaching does that. Answering just gets them onto your mat instead of somebody else's."}
          </p>
        </div>

        {/* Results */}
        <div className="p-6 md:p-8">
          <div className="grid md:grid-cols-3 gap-4">
            <ResultCard
              label={mode === 'voicemail' ? 'Walking out each week' : 'Back in play each week'}
              value={money(animatedWeekly)}
              sub={`${studentsPerWeek.toFixed(1)} would-be students`}
              tone={tone}
            />
            <ResultCard
              label={mode === 'voicemail' ? 'Walking out each month' : 'Back in play each month'}
              value={money(animatedMonthly)}
              sub="4.3 weeks of missed calls"
              tone={tone}
            />
            <ResultCard
              label={mode === 'voicemail' ? 'Walking out each year' : 'Back in play each year'}
              value={money(animatedYearly)}
              sub="52 weeks. It adds up quietly."
              tone={tone}
              big
            />
          </div>

          <div className="mt-6 grid md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-black/40 border border-white/5 p-5">
              <div className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest mb-2">The floor</div>
              <div className="text-white text-sm leading-relaxed">
                Forget the slider math. If answering the phone books just <strong>one extra family a month</strong>, that's{' '}
                <span className="font-heading text-2xl text-dojo-gold align-middle">{money(oneFamilyAMonth)}</span> a year.
              </div>
            </div>
            <div className="rounded-xl bg-black/40 border border-white/5 p-5">
              <div className="text-[10px] font-mono text-dojo-red uppercase tracking-widest mb-2">The hard truth</div>
              <div className="text-white text-sm leading-relaxed">
                You're already paying for this problem. You paid for the ads, the website, and the reviews that made the phone ring. The only question is whether you can see it.
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-dojo-red/20 bg-gradient-to-br from-dojo-red/5 via-transparent to-dojo-gold/5 p-6 text-center">
            <div className="text-[10px] font-mono text-dojo-red uppercase tracking-widest mb-2">Run it on your real numbers</div>
            <div className="text-white font-heading text-xl md:text-2xl mb-3">How many calls did you miss last week?</div>
            <div className="text-gray-400 text-sm max-w-xl mx-auto">
              Pull your missed-call report, or just give us your best guess, and use the form at the top of this page. We'll show you exactly where students are leaking.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function FormulaTerm({ value, label, emphasis }: { value: string; label: string; emphasis?: 'red' | 'green' }) {
  const color = emphasis === 'red' ? '#dc2626' : emphasis === 'green' ? '#22c55e' : '#ffffff';
  return (
    <div className="text-center">
      <div style={{ color, textShadow: emphasis ? `0 0 18px ${color}60` : undefined }}>{value}</div>
      <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mt-1">{label}</div>
    </div>
  );
}

function SliderInput({
  label, hint, value, min, max, step, onChange, color, prefix = '', suffix = '',
}: {
  label: string; hint: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; color: string; prefix?: string; suffix?: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <label className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">{label}</label>
        <span className="font-heading text-2xl text-white">{prefix}{value.toLocaleString()}{suffix}</span>
      </div>
      <div className="text-[10px] text-gray-600 mb-2">{hint}</div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="w-full h-2 rounded-full appearance-none cursor-pointer bg-dojo-carbon
                   [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5
                   [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full
                   [&::-webkit-slider-thumb]:cursor-pointer
                   [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:w-5
                   [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full
                   [&::-moz-range-thumb]:border-0"
        style={{
          background: `linear-gradient(to right, ${color}80 0%, ${color} ${pct}%, #1a1a1a ${pct}%, #1a1a1a 100%)`,
        }}
      />
      <style>{`input[type=range]::-webkit-slider-thumb { background: ${color}; box-shadow: 0 0 12px ${color}90; }
               input[type=range]::-moz-range-thumb { background: ${color}; box-shadow: 0 0 12px ${color}90; }`}</style>
    </div>
  );
}

function ResultCard({
  label, value, sub, tone, big = false,
}: {
  label: string; value: string; sub: string; tone: 'red' | 'green'; big?: boolean;
}) {
  const color = tone === 'red' ? '#dc2626' : '#22c55e';
  return (
    <div
      className="rounded-xl p-5 border transition-all duration-500"
      style={{
        background: tone === 'red' ? 'rgba(220,38,38,0.05)' : 'rgba(34,197,94,0.05)',
        borderColor: tone === 'red' ? 'rgba(220,38,38,0.2)' : 'rgba(34,197,94,0.2)',
        transform: big ? 'scale(1.02)' : 'scale(1)',
      }}
    >
      <div className="text-[9px] font-mono uppercase tracking-widest mb-2" style={{ color }}>{label}</div>
      <div className={`font-heading ${big ? 'text-4xl md:text-5xl' : 'text-3xl'}`} style={{ color, textShadow: `0 0 20px ${color}50` }}>
        {value}
      </div>
      <div className="text-[10px] text-gray-500 mt-2">{sub}</div>
    </div>
  );
}
