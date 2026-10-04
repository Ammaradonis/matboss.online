import { RevenueChart, RevenueDiagram, RevenueInteractive } from './visuals/RevenueMathVisuals';
import { useVisitorCurrency } from '../lib/currency';

export default function SectionRevenueMath() {
  const { symbol } = useVisitorCurrency();
  const rows = [
    { metric: 'Calls missed per week', value: '15', highlight: false },
    { metric: 'Callers who would have enrolled', value: '1 in 10', highlight: false },
    { metric: 'Value of one student', value: `${symbol}2,000`, highlight: false },
    { metric: 'Students lost per week', value: '1.5', highlight: false },
    { metric: 'Walking out every week', value: `${symbol}3,000`, highlight: true },
    { metric: 'Even one missed family a month', value: `${symbol}24,000 a year`, highlight: true },
  ];

  return (
    <section className="py-20 md:py-28 px-4 relative overflow-hidden">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-dojo-red/3 rounded-full blur-[150px] pointer-events-none" />

      <div className="max-w-5xl mx-auto reveal">
        <div className="text-center mb-12">
          <span className="inline-block px-3 py-1 rounded-full bg-dojo-red/10 border border-dojo-red/20
                           text-[10px] font-mono text-dojo-red uppercase tracking-widest mb-4">
            Problem #3 · The Math Nobody Runs
          </span>

          <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide mb-4 leading-tight max-w-3xl mx-auto">
            Most Owners Calculate The Cost Of Software.
            <span className="text-dojo-red"> Few Calculate The Cost Of Missed Calls.</span>
          </h2>

          <p className="text-gray-400 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            You're already paying for this problem. You paid for the ads, the website, and the reviews
            that made the phone ring. This isn't about getting more leads. It's about keeping the ones
            you already earned.
          </p>
        </div>

        {/* Missed-call math table */}
        <div className="max-w-2xl mx-auto">
          <div className="bg-dojo-dark/60 border border-white/5 rounded-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-white/5 bg-dojo-carbon/50">
              <h3 className="text-xs font-mono text-gray-500 uppercase tracking-widest">
                The Missed-Call Math · Worked Example
              </h3>
            </div>

            <div className="divide-y divide-white/5">
              {rows.map((row) => (
                <div
                  key={row.metric}
                  className={`flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                    row.highlight ? 'bg-dojo-red/5' : ''
                  }`}
                >
                  <span className={`text-sm ${row.highlight ? 'text-white font-semibold' : 'text-gray-400'}`}>
                    {row.metric}
                  </span>
                  <span
                    className={`text-sm font-mono font-bold ${
                      row.highlight ? 'text-dojo-red text-base' : 'text-white'
                    }`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom CTA */}
          <div className="mt-8 text-center">
            <div className="inline-block p-5 rounded-xl bg-dojo-dark/80 border border-dojo-gold/20">
              <p className="text-lg md:text-xl font-heading tracking-wider text-white mb-2">
                One extra student a month pays for the system.
              </p>
              <p className="text-sm text-gray-400">
                If MatBoss books one extra family a month, what's that worth to you over a year?
                Run your own numbers below.
              </p>
            </div>
          </div>
        </div>
        <RevenueChart />
        <RevenueDiagram />
        <RevenueInteractive />
      </div>
    </section>
  );
}
