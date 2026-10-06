import { RevenueChart, RevenueDiagram, RevenueInteractive } from './visuals/RevenueMathVisuals';
import { useVisitorCurrency } from '../lib/currency';
import { Link } from 'react-router-dom';

export default function SectionRevenueMath() {
  const { symbol } = useVisitorCurrency();
  const rows = [
    { metric: 'Calls missed in a week', value: '4', highlight: false },
    { metric: 'Calls missed in a month', value: '17', highlight: false },
    { metric: 'Value of one student', value: `${symbol}1,980`, highlight: false },
    { metric: 'Would have enquired about a trial', value: '4–5', highlight: false },
    { metric: 'Would have signed up', value: '2', highlight: false },
    { metric: 'Walking out every month', value: `${symbol}3,960`, highlight: true },
    { metric: 'Over a year', value: `${symbol}47,520`, highlight: true },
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
            Most Owners Can Tell You What Their Software Costs.
            <span className="text-dojo-red"> Almost None Can Tell You What Their Phone Costs.</span>
          </h2>

          <p className="text-gray-400 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            The phone never sends an invoice. It just quietly sends families somewhere else. You already paid
            for these leads — the ads, the website, the reviews that made the phone ring. This isn't about
            buying more. It's about answering what you already earned.
          </p>
        </div>

        {/* Missed-call math table */}
        <div className="max-w-2xl mx-auto">
          <div className="bg-dojo-dark/60 border border-white/5 rounded-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-white/5 bg-dojo-carbon/50">
              <h3 className="text-xs font-mono text-gray-500 uppercase tracking-widest">
                The Missed-Call Math · Illustrative Example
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

          <p className="mt-3 text-center text-[11px] leading-relaxed text-gray-600">
            Illustrative arithmetic, not a MatBoss result and not an industry average. Swap in your tuition
            and your own missed-call count — the conclusion should be yours, not ours.
          </p>

          {/* Bottom CTA */}
          <div className="mt-8 text-center">
            <div className="inline-block p-5 rounded-xl bg-dojo-dark/80 border border-dojo-gold/20">
              <p className="text-lg md:text-xl font-heading tracking-wider text-white mb-2">
                One recovered student pays for the year.
              </p>
              <p className="text-sm text-gray-400">
                Everything after that is yours. Run the arithmetic with your own tuition, your own retention
                and your own missed-call count.
              </p>
              <Link
                to="/revenue-math"
                className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-dojo-gold transition-colors hover:text-white"
              >
                Open the calculator
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14m-7-7l7 7-7 7" />
                </svg>
              </Link>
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
