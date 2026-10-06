import { useEffect, useRef } from 'react';

/**
 * Adds `.visible` to every `.reveal` element once it scrolls into view.
 *
 * Returns a ref that must be attached to the container holding the `.reveal`
 * elements. Re-runs whenever `deps` change so that client-side route changes
 * (which swap content without remounting the document) still animate.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(deps: unknown[] = []) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) entry.target.classList.add('visible');
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
    );

    root.querySelectorAll('.reveal').forEach((el) => observer.observe(el));

    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return ref;
}
