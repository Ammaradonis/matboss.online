import { Link } from 'react-router-dom';
import { EDITION_NAMES, SALES_PAGE_EDITIONS } from '../../data/sitePages';

const EDITION_COLORS = ['text-gray-200', 'text-dojo-gold', 'text-red-400'];

/** The complete thirty-link sales-page index, with editions grouped by topic. */
export default function HomeNextSteps() {
  return (
    <section aria-labelledby="website-navigation-heading" className="relative overflow-hidden px-4 py-16 md:py-20">
      <div className="reveal mx-auto max-w-5xl">
        <div className="mb-10 text-center">
          <span className="mb-3 inline-block rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-gray-400">10 topics · 30 pages</span>
          <h2 id="website-navigation-heading" className="font-heading text-2xl tracking-wide text-white sm:text-3xl md:text-4xl">Website Navigation</h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-gray-400 sm:text-base">Pick the question you have. Read the original page, its 2.0 edition or the new 3.0 edition.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {SALES_PAGE_EDITIONS.map(({ original, v2, v3 }, i) => (
            <div key={original.path} className="rounded-xl border border-white/10 bg-dojo-dark/60 p-5">
              <span className="font-mono text-[10px] tracking-widest text-dojo-red">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="mt-2 font-heading text-xl tracking-wide text-white">{original.short}</h3>
              <div className="mt-4 grid gap-3">
                {[original, v2, v3].map((page, index) => (
                  <Link key={page.path} to={page.path} aria-label={`${original.short} — ${EDITION_NAMES[index]}`} className="group rounded-lg border border-white/10 px-4 py-3 transition-colors hover:border-dojo-gold/40">
                    <span className={`block text-sm font-semibold ${EDITION_COLORS[index]}`}>{EDITION_NAMES[index]} <span aria-hidden="true">↗</span></span>
                    <span className="mt-1 block text-xs leading-relaxed text-gray-400">{page.blurb}</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
