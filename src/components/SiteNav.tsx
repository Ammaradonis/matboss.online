import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { EDITION_NAMES, SALES_PAGE_EDITIONS } from '../data/sitePages';

/** Ten topics, each with an original, a 2.0 and a 3.0 edition, on every screen size. */
export default function SiteNav() {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const onHome = pathname === '/' || pathname === '/homepage';
  const bookingHref = onHome ? '#booking' : '/#booking';
  const current = SALES_PAGE_EDITIONS.flatMap(({ original, v2, v3 }) => [original, v2, v3]).find((page) => page.path === pathname);

  return (
    <nav ref={navRef} aria-label="Main navigation" className="sticky top-0 z-50 border-b border-white/10 bg-dojo-black/95 backdrop-blur-md">
      <div className="mx-auto flex min-h-14 max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:px-6">
        <Link to="/" aria-label="MatBoss home" className="flex shrink-0 items-center gap-2">
          <span className="brand-mark flex h-7 w-7 items-center justify-center rounded-lg bg-dojo-red font-heading text-sm text-white">M</span>
          <span className="font-heading text-base tracking-wider text-white">MatBoss</span>
        </Link>
        {current && <span className="hidden truncate text-xs text-gray-400 md:block">{current.short}</span>}
        <div className="flex items-center gap-2 sm:gap-3">
          <a href={bookingHref} className="hidden rounded-lg bg-dojo-red px-3.5 py-2 font-heading text-xs tracking-wider text-white hover:bg-dojo-crimson sm:inline-block">Free Diagnosis Call</a>
          <button ref={toggleRef} type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls="site-nav-drawer" className="flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-xs font-medium text-gray-200 hover:border-dojo-gold/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-dojo-gold">
            Website Navigation
            <span aria-hidden="true" className="text-dojo-gold">{open ? '−' : '+'}</span>
          </button>
        </div>
      </div>
      <div id="site-nav-drawer" hidden={!open} className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-white/10 bg-dojo-black">
        <div className="mx-auto max-w-7xl px-3 py-5 sm:px-6">
          <p className="mb-4 text-xs text-gray-400">10 topics. Choose the original, the 2.0 edition or the new 3.0 edition.</p>
          <ul aria-label="Sales page editions" className="grid gap-3 md:grid-cols-2">
            {SALES_PAGE_EDITIONS.map(({ original, v2, v3 }) => (
              <li key={original.path} className="rounded-xl border border-white/10 bg-dojo-dark/60 p-3">
                <span className="mb-2 block text-sm font-semibold text-white">{original.short}</span>
                <div className="grid grid-cols-3 gap-2">
                  {[original, v2, v3].map((page, index) => (
                    <Link key={page.path} to={page.path} onClick={() => setOpen(false)} title={page.blurb} aria-label={`${original.short} — ${EDITION_NAMES[index]}`} aria-current={pathname === page.path ? 'page' : undefined} className={`rounded-lg border px-3 py-2.5 text-xs transition-colors ${pathname === page.path ? 'border-dojo-gold/50 bg-dojo-gold/10 text-dojo-gold' : 'border-white/10 text-gray-300 hover:border-white/30 hover:text-white'}`}>
                      {EDITION_NAMES[index]} <span aria-hidden="true">↗</span>
                    </Link>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <a href={bookingHref} onClick={() => setOpen(false)} className="mt-4 block rounded-lg bg-dojo-red px-4 py-3 text-center font-heading text-sm tracking-wider text-white sm:hidden">Free Diagnosis Call</a>
        </div>
      </div>
    </nav>
  );
}
