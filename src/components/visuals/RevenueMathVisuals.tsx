import { useEffect, useRef, useState } from 'react';
import { useVisitorCurrency } from '../../lib/currency';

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

/* ─── CHART: A Month Of Calls, Followed To The End ─── */
export function RevenueChart() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.3);

  // Waterfall: starts with every call that came in, subtracts at each leak (illustrative month)
  const bars = [
    { label: 'Calls that came in', value: 60, running: 60, type: 'total' as const },
    { label: 'Rang during class', value: -18, running: 42, type: 'loss' as const },
    { label: 'Rang after close', value: -12, running: 30, type: 'loss' as const },
    { label: 'Callback came too late', value: -6, running: 24, type: 'loss' as const },
    { label: "Booked, then didn't show", value: -8, running: 16, type: 'loss' as const },
    { label: 'Walked onto your mat', value: 16, running: 16, type: 'result' as const },
  ];

  const maxVal = 60;
  const lost = bars.filter((b) => b.type === 'loss').reduce((s, b) => s + Math.abs(b.value), 0);

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-red uppercase tracking-widest">
          Chart — A Month Of Calls, Followed To The End
        </span>
      </div>
      <div className="bg-dojo-dark/80 border border-dojo-red/20 rounded-2xl p-6 md:p-8">
        <div className="space-y-4">
          {bars.map((b, i) => {
            const isLoss = b.type === 'loss';
            const isResult = b.type === 'result';
            const barWidth = (Math.abs(isLoss ? b.value : b.running) / maxVal) * 100;
            const offset = isLoss ? (b.running / maxVal) * 100 : 0;

            return (
              <div
                key={b.label}
                className="transition-all duration-700"
                style={{
                  opacity: visible ? 1 : 0,
                  transform: visible ? 'translateY(0)' : 'translateY(20px)',
                  transitionDelay: `${i * 150}ms`,
                }}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-xs ${isResult ? 'text-green-400' : isLoss ? 'text-gray-400' : 'text-white'}`}>
                    {b.label}
                  </span>
                  <span className={`text-xs font-mono font-bold ${
                    isResult ? 'text-green-400' : isLoss ? 'text-dojo-red' : 'text-dojo-gold'
                  }`}>
                    {isLoss ? '−' : ''}{Math.abs(b.value)} calls
                  </span>
                </div>
                <div className="h-8 rounded-lg bg-dojo-carbon relative overflow-hidden">
                  {isLoss && (
                    <div
                      className="absolute top-0 left-0 h-full rounded-lg bg-white/[0.02]"
                      style={{ width: `${((b.running + Math.abs(b.value)) / maxVal) * 100}%` }}
                    />
                  )}
                  <div
                    className="absolute top-0 h-full rounded-lg transition-all duration-1000 ease-out"
                    style={{
                      left: `${offset}%`,
                      width: visible ? `${barWidth}%` : '0%',
                      transitionDelay: `${i * 150 + 200}ms`,
                      background: isResult
                        ? 'linear-gradient(90deg, rgba(34,197,94,0.5), rgba(34,197,94,0.2))'
                        : isLoss
                          ? 'linear-gradient(90deg, rgba(220,38,38,0.5), rgba(220,38,38,0.2))'
                          : 'linear-gradient(90deg, rgba(212,160,23,0.5), rgba(212,160,23,0.2))',
                      borderLeft: `3px solid ${isResult ? '#22c55e' : isLoss ? '#dc2626' : '#d4a017'}`,
                    }}
                  />
                  {isLoss && (
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      {[0, 1].map((d) => (
                        <div key={d} className="w-1 h-4 rounded-full bg-dojo-red/30 animate-pulse" style={{ animationDelay: `${d * 400}ms` }} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-dojo-red/10 border border-dojo-red/20 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Lost Before The Mat</div>
            <div className="font-heading text-3xl text-dojo-red" style={{ textShadow: '0 0 15px rgba(220,38,38,0.4)' }}>
              {lost} calls
            </div>
            <div className="text-[9px] text-gray-600">every one already paid for</div>
          </div>
          <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/20 text-center">
            <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Reached Your Mat</div>
            <div className="font-heading text-3xl text-green-400">16</div>
            <div className="text-[9px] text-gray-600">{Math.round((16 / maxVal) * 100)}% of the calls that came in</div>
          </div>
        </div>
        <p className="mt-4 text-center text-[10px] text-gray-600">Illustrative month. Every red bar is a phone call somebody paid to create.</p>
      </div>
    </div>
  );
}

/* ─── DIAGRAM: The Four Leaks ─── */
export function RevenueDiagram() {
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);

  const pipes = [
    { label: 'CALLS IN', width: 100, leak: 50, leakLabel: 'missed calls', amount: '60 calls' },
    { label: 'ANSWERED', width: 50, leak: 20, leakLabel: 'slow callback', amount: '30' },
    { label: 'TRIAL BOOKED', width: 40, leak: 33, leakLabel: 'no reminder, no-show', amount: '24' },
    { label: 'SHOWED UP', width: 27, leak: 38, leakLabel: 'no follow-up', amount: '16' },
    { label: 'ENROLLED', width: 17, leak: 0, leakLabel: '', amount: '10' },
  ];

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-red uppercase tracking-widest">
          Diagram — The Four Leaks Between The Ring And The Mat
        </span>
      </div>
      <div className="bg-dojo-dark/80 border border-white/5 rounded-2xl p-6 md:p-8">
        <div className="max-w-2xl mx-auto space-y-1">
          {pipes.map((p, i) => {
            const isLast = i === pipes.length - 1;
            const rgb = isLast ? '34,197,94' : '212,160,23';
            return (
              <div key={p.label} className="relative">
                <div className="flex items-center gap-3">
                  <div className="w-16 text-right">
                    <span className="text-[9px] font-mono text-gray-500">{p.amount}</span>
                  </div>
                  <div className="flex-1 flex justify-center">
                    <div
                      className="h-12 rounded-lg relative overflow-hidden transition-all duration-1000 ease-out"
                      style={{
                        width: visible ? `${p.width}%` : '0%',
                        minWidth: visible ? '5.5rem' : 0,
                        transitionDelay: `${i * 200}ms`,
                        background: `linear-gradient(180deg, rgba(${rgb},0.2) 0%, rgba(${rgb},0.05) 100%)`,
                        borderLeft: `2px solid rgba(${rgb},0.4)`,
                        borderRight: `2px solid rgba(${rgb},0.4)`,
                      }}
                    >
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-[10px] font-mono text-white uppercase tracking-widest">{p.label}</span>
                      </div>
                      <div
                        className="absolute inset-0 opacity-30"
                        style={{
                          background: 'repeating-linear-gradient(180deg, transparent 0px, transparent 4px, rgba(255,255,255,0.05) 4px, rgba(255,255,255,0.05) 8px)',
                          animation: visible ? 'pipeFlow 1.5s linear infinite' : 'none',
                        }}
                      />
                    </div>
                  </div>
                  <div className="w-28">
                    {p.leak > 0 && (
                      <span
                        className="text-[9px] font-mono text-dojo-red transition-all duration-500"
                        style={{ opacity: visible ? 1 : 0, transitionDelay: `${i * 200 + 400}ms` }}
                      >
                        Leak #{i + 1}: {p.leakLabel}
                      </span>
                    )}
                  </div>
                </div>

                {p.leak > 0 && (
                  <div
                    className="flex justify-end pr-[15%] gap-2 h-4 items-center transition-all duration-500"
                    style={{ opacity: visible ? 1 : 0, transitionDelay: `${i * 200 + 300}ms` }}
                  >
                    {Array.from({ length: Math.min(Math.floor(p.leak / 10), 4) }).map((_, d) => (
                      <div
                        key={d}
                        className="w-0.5 h-3 rounded-full bg-dojo-red/40 animate-pulse"
                        style={{ animationDelay: `${d * 200}ms` }}
                      />
                    ))}
                    <span className="text-[8px] font-mono text-dojo-red/50 ml-1">-{p.leak}%</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-6 p-3 rounded-xl bg-dojo-red/10 border border-dojo-red/20 text-center">
          <p className="text-sm text-gray-300">
            Your pipeline has <strong className="text-dojo-red font-heading">4 active leaks</strong>.
            MatBoss seals every one, starting with the ringing phone.
          </p>
          <p className="mt-1 text-[10px] text-gray-600">Illustrative numbers. The bigger the first leak, the bigger the win.</p>
        </div>
      </div>
    </div>
  );
}

/* ─── INTERACTIVE: What One Extra Family A Month Is Worth ─── */
export function RevenueInteractive() {
  const [membershipPrice, setMembershipPrice] = useState(150);
  const [monthsStayed, setMonthsStayed] = useState(14);
  const [familiesPerMonth, setFamiliesPerMonth] = useState(1);
  const [animatedValue, setAnimatedValue] = useState(0);
  const { symbol } = useVisitorCurrency();
  const { ref, visible } = useReveal<HTMLDivElement>(0.2);

  // One new student per family added each month; each stays `monthsStayed` months.
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const monthlyAdded = months.map((m) => membershipPrice * familiesPerMonth * Math.min(m, monthsStayed));
  const firstYear = monthlyAdded.reduce((a, b) => a + b, 0);
  const lifetimeValue = familiesPerMonth * 12 * membershipPrice * monthsStayed;
  const maxBar = Math.max(...monthlyAdded, 1);

  useEffect(() => {
    if (!visible) return;
    const target = lifetimeValue;
    const steps = 40;
    let current = 0;
    const iv = setInterval(() => {
      current += target / steps;
      if (current >= target) {
        setAnimatedValue(target);
        clearInterval(iv);
      } else {
        setAnimatedValue(Math.round(current));
      }
    }, 1500 / steps);
    return () => clearInterval(iv);
  }, [visible, lifetimeValue]);

  return (
    <div ref={ref} className="mt-12">
      <div className="text-center mb-4">
        <span className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest">
          Interactive — What One Extra Family A Month Is Worth
        </span>
      </div>
      <div
        className="bg-dojo-dark/80 border border-dojo-gold/20 rounded-2xl p-6 md:p-8 transition-all duration-700"
        style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(30px)' }}
      >
        <div className="grid md:grid-cols-3 gap-6 mb-8">
          <div>
            <label className="block text-xs font-mono text-gray-500 uppercase tracking-widest mb-2">
              Monthly membership
            </label>
            <div className="flex items-center gap-3">
              <input
                type="range" min={80} max={300} step={10} value={membershipPrice}
                onChange={(e) => setMembershipPrice(Number(e.target.value))}
                className="flex-1 h-2 rounded-full appearance-none cursor-pointer bg-dojo-carbon
                           [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5
                           [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full
                           [&::-webkit-slider-thumb]:bg-dojo-gold [&::-webkit-slider-thumb]:shadow-[0_0_12px_rgba(212,160,23,0.6)]
                           [&::-webkit-slider-thumb]:cursor-pointer"
              />
              <span className="font-heading text-2xl text-dojo-gold w-16 text-center">{symbol}{membershipPrice}</span>
            </div>
          </div>
          <div>
            <label className="block text-xs font-mono text-gray-500 uppercase tracking-widest mb-2">
              Months a student stays
            </label>
            <div className="flex items-center gap-3">
              <input
                type="range" min={4} max={36} value={monthsStayed}
                onChange={(e) => setMonthsStayed(Number(e.target.value))}
                className="flex-1 h-2 rounded-full appearance-none cursor-pointer bg-dojo-carbon
                           [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5
                           [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full
                           [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_0_12px_rgba(255,255,255,0.4)]
                           [&::-webkit-slider-thumb]:cursor-pointer"
              />
              <span className="font-heading text-2xl text-white w-12 text-center">{monthsStayed}</span>
            </div>
          </div>
          <div>
            <span className="block text-xs font-mono text-gray-500 uppercase tracking-widest mb-2">
              Extra families per month
            </span>
            <div className="grid grid-cols-3 rounded-lg border border-white/10 overflow-hidden">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  onClick={() => setFamiliesPerMonth(n)}
                  className={`py-2 font-heading text-xl transition-colors ${familiesPerMonth === n ? 'bg-green-500/15 text-green-400' : 'text-gray-600 hover:text-gray-400'}`}
                >
                  +{n}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Monthly revenue added, month by month */}
        <div className="mb-8 rounded-xl bg-dojo-carbon/50 border border-white/5 p-4">
          <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-3">Monthly revenue added, months 1–12</div>
          <div className="flex items-end gap-1.5 h-32">
            {monthlyAdded.map((v, i) => (
              <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
                <div
                  className="w-full rounded-t transition-all duration-700 ease-out"
                  style={{
                    height: visible ? `${(v / maxBar) * 100}%` : '0%',
                    transitionDelay: `${i * 60}ms`,
                    background: 'linear-gradient(180deg, rgba(34,197,94,0.6), rgba(34,197,94,0.15))',
                  }}
                />
                <span className="mt-1 text-[8px] font-mono text-gray-600">M{i + 1}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="text-center mb-8 p-6 rounded-xl bg-gradient-to-br from-green-500/10 to-dojo-gold/5 border border-green-500/20">
          <div className="text-xs font-mono text-green-500 uppercase tracking-widest mb-2">
            Lifetime value of one year of extra families
          </div>
          <div
            className="font-heading text-6xl md:text-7xl text-green-400"
            style={{ textShadow: '0 0 30px rgba(34,197,94,0.4)' }}
          >
            {symbol}{animatedValue.toLocaleString()}
          </div>
          <div className="text-sm text-gray-400 mt-2">
            {familiesPerMonth * 12} new students × {symbol}{membershipPrice}/month × {monthsStayed} months
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-xl bg-dojo-carbon border border-white/5 text-center">
            <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mb-1">Added By Month 12</div>
            <div className="font-heading text-xl text-green-400">{symbol}{monthlyAdded[11].toLocaleString()}</div>
            <div className="text-[8px] text-gray-600">in monthly revenue</div>
          </div>
          <div className="p-3 rounded-xl bg-dojo-carbon border border-white/5 text-center">
            <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mb-1">First-Year Revenue</div>
            <div className="font-heading text-xl text-dojo-gold">{symbol}{firstYear.toLocaleString()}</div>
            <div className="text-[8px] text-gray-600">collected in months 1–12</div>
          </div>
          <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-center">
            <div className="text-[9px] font-mono text-green-500 uppercase tracking-widest mb-1">Break-Even</div>
            <div className="font-heading text-xl text-green-400">1 student</div>
            <div className="text-[8px] text-gray-600">a month pays for the system</div>
          </div>
        </div>
      </div>
    </div>
  );
}
