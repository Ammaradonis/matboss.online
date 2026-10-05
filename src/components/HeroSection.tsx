import TypewriterHeadline from './TypewriterHeadline';
import FrontDeskDemo from './FrontDeskDemo';
import BookingCalendar from './BookingCalendar';
import DojoBackground from './DojoBackground';
import { HeroChart, HeroDiagram, HeroInteractive } from './visuals/HeroVisuals';
import { useVisitorCurrency } from '../lib/currency';

export default function HeroSection() {
  const { symbol } = useVisitorCurrency();
  const proofStats = [
    {
      value: '5–9 PM',
      label: 'When parents call. When you teach.',
      accent: 'text-dojo-red',
    },
    {
      value: '1st',
      label: 'School to answer usually books the trial',
      accent: 'text-dojo-gold',
    },
    {
      value: `${symbol}0`,
      label: 'Extra Ad Spend Required',
      accent: 'text-white',
    },
  ];

  return (
    <section className="relative min-h-[calc(100svh-3.75rem)] overflow-hidden gi-texture md:min-h-screen">
      {/* Background Effects */}
      <DojoBackground />

      {/* Radial gradient overlays */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[600px] bg-dojo-red/5 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-dojo-gold/3 rounded-full blur-[100px]" />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-4 pt-10 pb-16 sm:px-6 md:pt-12 md:pb-24">
        {/* Badge */}
        <div className="text-center mb-5 sm:mb-6">
          <span className="inline-flex items-center justify-center gap-2 rounded-full border border-dojo-red/20 bg-dojo-red/10 px-3 py-2 text-center text-[10px] font-mono font-bold leading-relaxed tracking-wider text-dojo-red sm:px-4 sm:py-1.5 sm:text-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-dojo-red animate-pulse" />
            ENROLLMENT AUTOMATION FOR MARTIAL ARTS SCHOOLS
          </span>
        </div>

        {/* Headline */}
        <div className="text-center mb-5">
          <TypewriterHeadline
            text="Your Next Black Belt Is Calling While You Teach."
            as="h1"
            className="text-[2.85rem] leading-[0.95] text-white sm:text-5xl md:text-6xl lg:text-7xl"
            speed={35}
            delay={400}
          />
        </div>

        {/* Subheadline */}
        <p className="text-center text-[15px] text-gray-400 sm:text-base md:text-lg max-w-2xl mx-auto mb-6 leading-relaxed">
          Every missed call is a parent who dials the next school on Google.
          MatBoss answers immediately, books the trial, and follows up automatically,
          so you stop losing students while you're on the mat.
        </p>

        {/* Value Prop Chips */}
        <div className="mb-10 flex flex-wrap justify-center gap-2.5 md:mb-12">
          {[
            'Every Call Answered',
            'Trials Booked During Class',
            'Reminders & No-Show Recovery',
            'Keeps Your Front Desk',
            'Works With Your Existing Software',
          ].map((chip) => (
            <span
              key={chip}
              className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-gray-300 sm:text-xs"
            >
              {chip}
            </span>
          ))}
        </div>

        {/* Test the front desk agent — US or UK, chosen from the visitor's IP country */}
        <div className="mb-10 md:mb-12">
          <FrontDeskDemo />
        </div>

        {/* Calendar Section */}
        <div className="max-w-xl mx-auto">
          <div className="text-center mb-5">
            <h2 className="font-heading text-lg tracking-wider text-dojo-gold mb-1 sm:text-xl md:text-2xl">
              Book Your Free Leakage Diagnosis Call
            </h2>
            <p className="text-[11px] text-gray-500 sm:text-xs leading-relaxed">
              30 minutes with Ammar Alkheder, Founder. Bring last week's missed-call count, and we'll show you exactly where students are leaking.
            </p>
          </div>

          <BookingCalendar />
        </div>

        {/* Trust Indicators */}
        <div className="mt-10 grid gap-3 text-center sm:mt-12 sm:grid-cols-3 sm:gap-4">
          {proofStats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-white/5 bg-dojo-dark/55 px-4 py-4 backdrop-blur-sm"
            >
              <div className={`text-2xl font-heading sm:text-3xl ${stat.accent}`}>{stat.value}</div>
              <div className="mt-1 text-[10px] uppercase tracking-[0.22em] text-gray-500">
                {stat.label}
              </div>
            </div>
          ))}
        </div>
        <HeroChart />
        <HeroDiagram />
        <HeroInteractive />
      </div>
    </section>
  );
}
