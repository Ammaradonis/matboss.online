import { CityChart, CityDiagram, CityInteractive } from './visuals/CityAuthorityVisuals';
import { useVisitorCurrency } from '../lib/currency';

export default function SectionCityAuthority() {
  const { symbol } = useVisitorCurrency();
  const insights = [
    {
      stat: '1st',
      label: 'The school that answers first',
      detail:
        'A parent looking for classes often calls three to five schools. The one that picks up is usually the one that books the trial.',
    },
    {
      stat: '8 PM',
      label: "Your competitor closes. You don't.",
      detail:
        "Parents research classes after work and after bedtime. An answer at 9 PM is an advantage most schools simply can't offer.",
    },
    {
      stat: `${symbol}0`,
      label: 'New ad spend required',
      detail:
        "Most schools don't need more marketing. They need fewer missed opportunities. Stop losing the leads you already pay for.",
    },
  ];

  return (
    <section className="py-20 md:py-28 px-4 relative overflow-hidden">
      <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-dojo-red/3 rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-5xl mx-auto reveal">
        <div className="text-center mb-12">
          <span className="inline-block px-3 py-1 rounded-full bg-dojo-red/10 border border-dojo-red/20
                           text-[10px] font-mono text-dojo-red uppercase tracking-widest mb-4">
            The Shift · Speed Wins
          </span>

          <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide mb-4 leading-tight max-w-3xl mx-auto">
            Schools Used To Compete On Location.
            <span className="text-dojo-red"> Now They Compete On Speed.</span>
          </h2>

          <p className="text-gray-400 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            For years, growth came from location, reputation, and advertising. Today, parents compare
            schools this week, not next year, and they expect an answer now. If your school replies
            tomorrow and another replies in thirty seconds, who books the trial?
          </p>
        </div>

        {/* Insight Cards */}
        <div className="grid gap-4 md:grid-cols-3 md:gap-6 mb-12">
          {insights.map((insight) => (
            <div
              key={insight.label}
              className="p-6 rounded-xl bg-dojo-dark/60 border border-white/5
                         hover:border-dojo-red/20 transition-all duration-300 group"
            >
              <div className="text-4xl md:text-5xl font-heading text-dojo-red mb-1
                              group-hover:text-dojo-gold transition-colors duration-300">
                {insight.stat}
              </div>
              <div className="text-sm font-semibold text-white mb-3">{insight.label}</div>
              <p className="text-xs text-gray-500 leading-relaxed">{insight.detail}</p>
            </div>
          ))}
        </div>

        {/* Positioning Block */}
        <div className="bg-dojo-dark/80 border border-dojo-red/15 rounded-2xl p-6 md:p-8">
          <div className="grid md:grid-cols-5 gap-6 items-center">
            <div className="md:col-span-3">
              <h3 className="font-heading text-xl md:text-2xl tracking-wider text-white mb-3">
                Your Coaching Already Converts.
              </h3>
              <p className="text-sm text-gray-400 leading-relaxed mb-4">
                Your coaching is already excellent. Your community is already strong. The problem isn't
                the product. It's that potential students can't always reach you when they call.
              </p>
              <p className="text-sm text-gray-400 leading-relaxed mb-4">
                The next generation of successful schools will combine great instruction with great
                systems. They won't win because they have AI. They'll win because they never let a
                prospect slip through the cracks.
              </p>
              <p className="text-sm text-gray-300 font-medium">
                That's what MatBoss builds for your school. Not more leads. A system that answers
                every one you already have.
              </p>
            </div>

            <div className="md:col-span-2 flex flex-col items-center">
              <div className="w-full max-w-[200px] aspect-square rounded-full border-2 border-dojo-red/20
                              flex flex-col items-center justify-center text-center p-6
                              bg-gradient-to-br from-dojo-red/5 to-transparent">
                <div className="text-5xl font-heading text-dojo-red">1st</div>
                <div className="text-xs text-gray-500 uppercase tracking-widest mt-1">To Answer</div>
                <div className="mt-3 flex h-2 w-24 overflow-hidden rounded-sm border border-white/20" aria-hidden="true">
                  <div className="flex-1 bg-dojo-black" />
                  <div className="w-1/4 bg-dojo-red" />
                </div>
                <div className="text-[10px] text-gray-600 mt-2">Books the trial</div>
              </div>

              <a
                href="#booking"
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-dojo-red px-6 py-3 text-sm font-heading tracking-wider text-white transition-all duration-200 hover:bg-dojo-crimson red-glow-hover sm:w-auto"
              >
                <span>Book Your Diagnosis Call</span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14m-7-7l7 7-7 7" />
                </svg>
              </a>
            </div>
          </div>
        </div>
        <CityChart />
        <CityDiagram />
        <CityInteractive />
      </div>
    </section>
  );
}
