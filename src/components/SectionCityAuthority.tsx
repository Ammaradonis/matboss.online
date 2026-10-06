import { CityChart, CityDiagram, CityInteractive } from './visuals/CityAuthorityVisuals';
import { useVisitorCurrency } from '../lib/currency';

export default function SectionCityAuthority() {
  const { symbol } = useVisitorCurrency();
  const insights = [
    {
      stat: '4–8 PM',
      label: 'Peak call time is peak class time',
      detail:
        'Parents call on the way home from work and after bedtime. That is the same window you are on the mat — not a gap in your discipline, just two things happening in the same hour.',
    },
    {
      stat: '1 hour',
      label: 'How long a lead stays warm',
      detail:
        "She does not leave a voicemail and she does not call back. She taps the next school on the list and books there. The lead does not go cold over a week — it goes cold in about an hour.",
    },
    {
      stat: `${symbol}0`,
      label: 'New ad spend required',
      detail:
        "Most schools don't need more marketing. They need the phone answered. Every lead this catches was already paid for — the ads, the site, the reviews that made it ring.",
    },
  ];

  return (
    <section className="py-20 md:py-28 px-4 relative overflow-hidden">
      <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-dojo-red/3 rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-5xl mx-auto reveal">
        <div className="text-center mb-12">
          <span className="inline-block px-3 py-1 rounded-full bg-dojo-red/10 border border-dojo-red/20
                           text-[10px] font-mono text-dojo-red uppercase tracking-widest mb-4">
            The Shift · Answering Beats Advertising
          </span>

          <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide mb-4 leading-tight max-w-3xl mx-auto">
            Your Competitor Doesn't Have To Be Better.
            <span className="text-dojo-red"> He Just Has To Pick Up.</span>
          </h2>

          <p className="text-gray-400 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            Growth used to come from location, reputation and advertising. Those still matter — but they all
            end in the same place: a parent with three tabs open, deciding this week rather than next year.
            If one school answers and the other calls back tomorrow, the trial gets booked before you ever
            know there was a race.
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
                Your teaching is already good. Your room is already full of families who trust you with their
                kids. Nothing about your product needs fixing. What needs fixing is that a parent cannot
                always reach you at the moment she decides to.
              </p>
              <p className="text-sm text-gray-400 leading-relaxed mb-4">
                The schools that pull ahead over the next few years will not win because they bought AI.
                They will win because nothing gets dropped — every enquiry answered, every trial confirmed,
                every no-show rebooked. Systems, not slogans.
              </p>
              <p className="text-sm text-gray-300 font-medium">
                That is what MatBoss builds. Not more leads. A phone that answers the ones you already paid
                for.
              </p>
            </div>

            <div className="md:col-span-2 flex flex-col items-center">
              <div className="w-full max-w-[200px] aspect-square rounded-full border-2 border-dojo-red/20
                              flex flex-col items-center justify-center text-center p-6
                              bg-gradient-to-br from-dojo-red/5 to-transparent">
                <div className="text-5xl font-heading text-dojo-red">24/7</div>
                <div className="text-xs text-gray-500 uppercase tracking-widest mt-1">Answered</div>
                <div className="mt-3 flex h-2 w-24 overflow-hidden rounded-sm border border-white/20" aria-hidden="true">
                  <div className="flex-1 bg-dojo-red" />
                </div>
                <div className="text-[10px] text-gray-600 mt-2">Day or night</div>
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
