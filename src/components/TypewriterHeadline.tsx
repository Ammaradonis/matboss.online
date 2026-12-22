import { useEffect, useRef, useState } from 'react';

interface Props {
  /** Typed one after another, in a new random order each round. */
  texts: string[];
  /** The headline screen readers and search engines get: it does not change. */
  label: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
  /** How long each headline stays, typing included (ms). */
  interval?: number;
  /** Share of the interval the longest headline takes to type; the rest of the beat it stands complete. */
  typeShare?: number;
}

function shuffled(items: string[], notFirst?: string): string[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (a.length > 1 && a[0] === notFirst) [a[0], a[1]] = [a[1], a[0]];
  return a;
}

export default function TypewriterHeadline({
  texts,
  label,
  as: Tag = 'h2',
  className = '',
  interval = 1700,
  typeShare = 0.45,
}: Props) {
  const [text, setText] = useState('');
  const [typed, setTyped] = useState(0);
  const paused = useRef(false);
  const box = useRef<HTMLElement>(null);

  // One speed for every headline: the longest is fully typed after `typeShare` of the beat (about 11 ms a
  // character for 64 characters in 1.7 s, twice as fast as the old 22 ms).
  const longest = Math.max(1, ...texts.map((t) => t.length));
  const msPerChar = Math.min(22, (interval * typeShare) / longest);

  useEffect(() => {
    if (!texts.length) return;
    // Types and rotates whatever the visitor's reduced-motion setting, as the single typed headline before it
    // did (Windows with animation effects off reports "reduce"); the cursor stops blinking there (index.css).
    let order = shuffled(texts);
    let i = 0;
    let current = order[0];
    let beatStart = performance.now();
    let pausedAt: number | null = null;
    let raf = 0;
    setText(current);
    setTyped(0);

    const tick = (now: number) => {
      if (paused.current) {
        pausedAt ??= now;
      } else {
        if (pausedAt !== null) {
          beatStart += now - pausedAt;
          pausedAt = null;
        }
        if (now - beatStart >= interval) {
          i += 1;
          // Every stored headline has been shown: a new round starts at once, in a new random order, never
          // opening with the headline just shown. The rotation never ends.
          if (i >= order.length) {
            order = shuffled(texts, current);
            i = 0;
          }
          current = order[i];
          beatStart = now;
          setText(current);
        }
        setTyped(Math.min(current.length, Math.floor((now - beatStart) / msPerChar)));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    // Off screen, nothing is typed (and nothing is redrawn).
    let offscreen = false;
    let hovered = false;
    const sync = () => { paused.current = offscreen || hovered; };
    const seen = new IntersectionObserver(([entry]) => { offscreen = !entry.isIntersecting; sync(); });
    const el = box.current;
    const enter = () => { hovered = true; sync(); };
    const leave = () => { hovered = false; sync(); };
    if (el) {
      seen.observe(el);
      // Hovering holds the headline still, so it can be read.
      el.addEventListener('pointerenter', enter);
      el.addEventListener('pointerleave', leave);
    }
    return () => {
      cancelAnimationFrame(raf);
      seen.disconnect();
      el?.removeEventListener('pointerenter', enter);
      el?.removeEventListener('pointerleave', leave);
    };
  }, [texts, interval, msPerChar]);

  return (
    <Tag ref={box as never} className={`font-heading tracking-wide ${className}`}>
      <span className="sr-only">{label}</span>
      {/* Every headline sits invisibly in the same grid cell, so the block is as tall as the tallest one and
          nothing below it moves when the headline changes. */}
      <span aria-hidden="true" className="grid">
        {texts.map((t) => (
          <span key={t} className="invisible col-start-1 row-start-1">
            {t}
            <span className="typewriter-cursor" style={{ height: '0.9em' }} />
          </span>
        ))}
        <span className="col-start-1 row-start-1">
          {text.slice(0, typed)}
          <span className="typewriter-cursor" style={{ height: '0.9em' }} />
        </span>
      </span>
    </Tag>
  );
}
