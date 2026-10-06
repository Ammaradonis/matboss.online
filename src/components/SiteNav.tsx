import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SITE_PAGES } from '../data/sitePages';

/**
 * The site nav bar.
 *
 * Carries the nine deep pages plus the two destinations that already existed:
 * the booking anchor (`/#booking`) and the pricing page. It deliberately does
 * NOT alter where any existing homepage button points — it only adds
 * navigation. See `src/data/sitePages.ts`.
 */
export default function SiteNav() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const onHome = pathname === '/' || pathname === '/homepage';
  const bookingHref = onHome ? '#booking' : '/#booking';

  const isActive = (path: string) => pathname === path || pathname.startsWith(`${path}/`);

  return (
    <nav className="sticky top-0 z-50 border-b border-white/10 bg-dojo-black/92 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-3 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-3">
          {/* Brand */}
          <Link to="/" className="flex flex-shrink-0 items-center gap-2" aria-label="MatBoss home">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-dojo-red">
              <span className="font-heading text-sm text-white">M</span>
            </span>
            <span className="font-heading text-base tracking-wider text-white">MatBoss</span>
          </Link>

          {/* Desktop links */}
          <ul className="hidden items-center gap-x-0.5 xl:flex">
            {SITE_PAGES.map((page) => (
              <li key={page.path}>
                <Link
                  to={page.path}
                  title={page.blurb}
                  aria-current={isActive(page.path) ? 'page' : undefined}
                  className={`whitespace-nowrap rounded-md px-2 py-2 text-[12px] font-medium transition-colors ${
                    isActive(page.path)
                      ? 'text-dojo-gold'
                      : 'text-gray-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {page.short}
                </Link>
              </li>
            ))}
          </ul>

          {/* Right side */}
          <div className="flex flex-shrink-0 items-center gap-2">
            <Link
              to="/pricing"
              className="hidden rounded-md px-2 py-2 text-[12px] font-medium text-gray-400 transition-colors hover:text-white lg:inline-block"
            >
              Pricing
            </Link>
            <a
              href={bookingHref}
              className="hidden rounded-lg bg-dojo-red px-3.5 py-2 text-[12px] font-heading tracking-wider text-white transition-colors hover:bg-dojo-crimson sm:inline-block"
            >
              Free Diagnosis Call
            </a>

            {/* Mobile toggle */}
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls="site-nav-drawer"
              aria-label={open ? 'Close menu' : 'Open menu'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-gray-300 transition-colors hover:border-white/25 hover:text-white xl:hidden"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                {open ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile drawer */}
      <div
        id="site-nav-drawer"
        hidden={!open}
        className="max-h-[calc(100vh-3.5rem)] overflow-y-auto overscroll-contain border-t border-white/10 bg-dojo-black/98 xl:hidden"
      >
        <ul className="mx-auto grid max-w-7xl gap-1 px-3 pb-6 pt-3 sm:grid-cols-2 sm:px-6">
          {SITE_PAGES.map((page) => (
            <li key={page.path}>
              <Link
                to={page.path}
                className={`block rounded-lg border px-3 py-2.5 transition-colors ${
                  isActive(page.path)
                    ? 'border-dojo-gold/30 bg-dojo-gold/10'
                    : 'border-white/5 bg-white/[0.02] hover:border-white/15'
                }`}
              >
                <span className="block text-sm font-semibold text-white">{page.label}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-gray-500">{page.blurb}</span>
              </Link>
            </li>
          ))}
          <li className="sm:col-span-2">
            <div className="mt-1 flex flex-col gap-2 sm:flex-row">
              <Link
                to="/pricing"
                className="flex-1 rounded-lg border border-white/10 px-3 py-2.5 text-center text-sm font-medium text-gray-200 hover:border-white/25"
              >
                Pricing
              </Link>
              <a
                href={bookingHref}
                className="flex-1 rounded-lg bg-dojo-red px-3 py-2.5 text-center font-heading tracking-wider text-white hover:bg-dojo-crimson"
              >
                Free Diagnosis Call
              </a>
            </div>
          </li>
        </ul>
      </div>
    </nav>
  );
}
