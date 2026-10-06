import { Link } from 'react-router-dom';

/**
 * The founder line on the homepage.
 *
 * One short first-person paragraph, then a link deeper. Written to the
 * playbook's honesty rule: the composite moment is labelled as a pattern, not
 * presented as a single meeting. The long version lives on /founder.
 */
export default function HomeFounderNote() {
  return (
    <section className="relative overflow-hidden px-4 py-16 md:py-20">
      <div className="pointer-events-none absolute left-1/2 top-0 h-[380px] w-[600px] -translate-x-1/2 rounded-full bg-dojo-red/4 blur-[130px]" />

      <div className="reveal mx-auto max-w-4xl">
        <div className="rounded-2xl border border-dojo-red/15 bg-dojo-dark/70 p-6 md:p-9">
          <span className="mb-3 inline-block font-mono text-[10px] uppercase tracking-widest text-dojo-red">
            From the founder
          </span>

          <p className="mb-4 text-base leading-relaxed text-gray-300 sm:text-lg">
            I&rsquo;m Ammar Alkheder. I kept running into the same thing at the same time of day: a school
            full of people, a phone ringing in an empty office, and a parent on the other end who two
            minutes ago was going to book a trial for Thursday.
          </p>

          <p className="mb-5 text-base leading-relaxed text-gray-300 sm:text-lg">
            Nobody in that scene is doing anything wrong. The instructor is doing exactly what he is paid
            to do. That is why I built MatBoss — not because the technology is interesting, but because
            the collision is real and it costs you families you never hear about.
          </p>

          <p className="mb-6 border-l-2 border-dojo-red/40 pl-4 text-sm leading-relaxed text-gray-400">
            And in the interest of being straight with you: that evening is a composite of a pattern a lot
            of owners have described to me, not one meeting I can point to. Ask me on the call and I&rsquo;ll
            tell you the ones I have actually seen.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              to="/founder"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 px-5 py-2.5 text-sm font-medium text-gray-200 transition-colors hover:border-white/35"
            >
              Read the rest
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14m-7-7l7 7-7 7" />
              </svg>
            </Link>
            <span className="text-xs leading-relaxed text-gray-600">
              Ammar Alkheder · Founder, MatBoss
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
