import { Link } from 'react-router-dom';
import { SITE_PAGES } from '../../data/sitePages';

/**
 * The nine-page index rendered on the homepage.
 *
 * This is the nav bar's companion: the nav gives one-word labels, this section
 * gives each page a sentence so a visitor can pick the one that matches the
 * question he is actually asking. It links out; it never redirects anything
 * that already exists.
 */
export default function HomeNextSteps() {
  return (
    <section className="relative overflow-hidden px-4 py-16 md:py-20">
      <div className="pointer-events-none absolute right-0 top-1/4 h-[420px] w-[420px] rounded-full bg-dojo-gold/3 blur-[140px]" />

      <div className="reveal mx-auto max-w-5xl">
        <div className="mb-10 text-center">
          <span className="mb-3 inline-block rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-gray-400">
            Nine pages · no filler
          </span>
          <h2 className="mx-auto max-w-3xl font-heading text-2xl leading-tight tracking-wide text-white sm:text-3xl md:text-4xl">
            Pick the question you actually have.
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-gray-400 sm:text-base">
            Each of these pages answers one thing properly, including the ones where the honest answer is
            that you do not need us yet.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SITE_PAGES.map((page, i) => (
            <Link
              key={page.path}
              to={page.path}
              className="group flex flex-col rounded-xl border border-white/5 bg-dojo-dark/60 p-5 transition-all duration-200 hover:border-dojo-red/25 hover:bg-dojo-dark/80"
            >
              <span className="mb-2 font-mono text-[10px] font-bold tracking-widest text-dojo-red">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="mb-1.5 flex items-start justify-between gap-3">
                <span className="font-heading text-lg leading-snug tracking-wider text-white">
                  {page.label}
                </span>
                <svg
                  className="mt-0.5 h-4 w-4 flex-shrink-0 text-gray-600 transition-all group-hover:translate-x-0.5 group-hover:text-dojo-red"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14m-7-7l7 7-7 7" />
                </svg>
              </span>
              <span className="text-xs leading-relaxed text-gray-500">{page.blurb}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
