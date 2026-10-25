import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../SEO';
import SiteNav from '../SiteNav';
import Footer from '../Footer';
import BookingCalendar from '../BookingCalendar';
import Blocks from './Blocks';
import { useReveal } from '../../hooks/useReveal';
import { PAGE_CONTENT } from '../../data/pageContent';
import { SITE_PAGES, V2_SITE_PAGES, V3_SITE_PAGES } from '../../data/sitePages';

/**
 * Renders the original deep pages and separate 2.0 and 3.0 editions from `PAGE_CONTENT`.
 *
 * Each page carries its own booking section so every route has a real
 * `#booking` anchor, the same one the homepage CTAs point at. The nav is
 * rendered here so both editions are reachable from every content route.
 */
export default function ContentPage({ path }: { path: string }) {
  const content = PAGE_CONTENT[path];
  const containerRef = useReveal<HTMLDivElement>([path]);
  useEffect(() => {
    if (content?.edition && !window.location.hash) window.scrollTo(0, 0);
  }, [path, content]);

  if (!content) {
    return (
      <div className="min-h-screen bg-dojo-black dojo-mat-bg">
        <SiteNav />
        <div className="mx-auto max-w-3xl px-4 py-24 text-center">
          <h1 className="mb-3 font-heading text-3xl tracking-wide text-white">Page not found</h1>
          <p className="mb-6 text-sm text-gray-400">That page is not one of ours. Head back to the homepage.</p>
          <Link to="/" className="text-dojo-red hover:underline">
            Return home
          </Link>
        </div>
        <Footer />
      </div>
    );
  }

  // "Next up" stays inside the edition the reader is browsing.
  const sequence = [SITE_PAGES, V2_SITE_PAGES, V3_SITE_PAGES].find((pages) => pages.some((p) => p.path === path)) ?? SITE_PAGES;
  const index = sequence.findIndex((p) => p.path === path);
  const next = sequence[(index + 1) % sequence.length];

  return (
    <div ref={containerRef} className="min-h-screen bg-dojo-black dojo-mat-bg">
      <SEO
        title={content.seoTitle}
        description={content.seoDescription}
        canonical={content.path}
        breadcrumbs={[
          { name: 'Home', url: '/' },
          { name: content.label, url: content.path },
        ]}
        faq={content.faq}
      />
      <SiteNav />

      {/* Hero */}
      <header className="relative overflow-hidden gi-texture px-4 pt-12 pb-10 md:pt-16 md:pb-14">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-0 h-[420px] w-[700px] -translate-x-1/2 rounded-full bg-dojo-red/5 blur-[120px]" />
        </div>

        <div className="relative mx-auto max-w-5xl">
          <nav aria-label="Breadcrumb" className="mb-5">
            <ol className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-gray-600">
              <li>
                <Link to="/" className="transition-colors hover:text-gray-300">
                  Home
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li className="text-dojo-red">{content.label}</li>
            </ol>
          </nav>

          {content.edition && (
            <div className="mb-5 flex flex-wrap gap-x-5 gap-y-2">
              <Link to={content.edition.originalPath} className="block w-fit text-xs text-gray-400 underline underline-offset-4 hover:text-white">
                Read the original version
              </Link>
              {content.edition.previousEditionPath && (
                <Link to={content.edition.previousEditionPath} className="block w-fit text-xs text-gray-400 underline underline-offset-4 hover:text-white">
                  Read the 2.0 edition
                </Link>
              )}
            </div>
          )}

          <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-dojo-red/20 bg-dojo-red/10 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-dojo-red">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-dojo-red" />
            {content.eyebrow}
          </span>

          <h1 className="max-w-4xl font-heading text-[2.1rem] leading-[1.02] tracking-wide text-white sm:text-4xl md:text-5xl lg:text-6xl">
            {content.h1}
          </h1>

          <p className="mt-5 max-w-3xl text-sm leading-relaxed text-gray-400 sm:text-base md:text-lg">
            {content.lede}
          </p>

          {content.chips && content.chips.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2">
              {content.chips.map((chip) => (
                <li
                  key={chip}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-gray-300 sm:text-xs"
                >
                  {chip}
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>

      <div className="section-divider" />

      {/* Body */}
      <article>
        <Blocks blocks={content.blocks} />
      </article>

      {/* BookingCalendar owns the #booking anchor; do not duplicate its id here. */}
      <div className="section-divider" />
      <section className="px-4 py-16 md:py-20">
        <div className="mx-auto max-w-xl">
          <div className="mb-5 text-center">
            <h2 className="mb-1 font-heading text-xl tracking-wider text-dojo-gold sm:text-2xl">
              {content.edition?.bookingTitle ?? 'Book Your Free Leakage Diagnosis Call'}
            </h2>
            <p className="text-[11px] leading-relaxed text-gray-500 sm:text-xs">
              {content.edition?.bookingBody ?? '30 minutes with Ammar Alkheder, Founder. Bring last week’s missed-call count, and we’ll show you exactly where students are leaking.'}
            </p>
          </div>
          <BookingCalendar />
        </div>
      </section>

      {/* Next page */}
      <div className="section-divider" />
      <section className="px-4 py-10">
        <div className="mx-auto max-w-5xl">
          <Link
            to={next.path}
            className="group flex flex-col gap-2 rounded-2xl border border-white/5 bg-dojo-dark/60 p-5 transition-colors hover:border-dojo-red/25 sm:flex-row sm:items-center sm:justify-between"
          >
            <span>
              <span className="mb-1 block font-mono text-[10px] uppercase tracking-widest text-gray-600">
                Next up
              </span>
              <span className="block font-heading text-lg tracking-wider text-white">{next.label}</span>
              <span className="mt-1 block text-xs leading-relaxed text-gray-500">{next.blurb}</span>
            </span>
            <svg
              className="h-5 w-5 flex-shrink-0 text-dojo-red transition-transform group-hover:translate-x-1"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14m-7-7l7 7-7 7" />
            </svg>
          </Link>
        </div>
      </section>

      <Footer />
    </div>
  );
}
