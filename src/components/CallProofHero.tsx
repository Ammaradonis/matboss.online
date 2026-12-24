import { useEffect, useReducer, useRef, useState } from 'react';
import { CallProofPlayer, type CalledAt, type Clip, type Manifest, type School } from '../lib/callProofPlayer';

// Real calls with martial arts schools as a montage: Ammar's question, the owner's answer, the next call. Over his
// portrait, a ball of live audio waves that changes color on every new clip, word-for-word captions timed to the
// audio, the school's details and the minute the call was made. The clips, captions, music and manifest.json are
// published from the review
// dashboard on the Hetzner server to the matboss-hero R2 bucket and served by the matboss-hero Worker
// (hero-pipeline/ in this repo). Renders nothing until there is at least one approved pair.

const BASE = (
  (import.meta.env.VITE_CALL_PROOF_BASE as string | undefined) || 'https://matboss-hero.ammar-webalchemist.workers.dev'
).replace(/\/+$/, '');

// One palette per clip, in turn, so two clips in a row never share a color: core, middle, tips.
const PALETTES: [string, string, string][] = [
  ['#22d3ee', '#6366f1', '#e879f9'], // cyan, indigo, fuchsia
  ['#facc15', '#f97316', '#f43f5e'], // amber, orange, rose
  ['#a3e635', '#10b981', '#06b6d4'], // lime, emerald, cyan
  ['#f472b6', '#c026d3', '#7c3aed'], // pink, fuchsia, violet
  ['#fde047', '#d4a017', '#dc2626'], // MatBoss gold to red
  ['#5eead4', '#3b82f6', '#a855f7'], // teal, blue, purple
  ['#fb7185', '#e11d48', '#f59e0b'], // coral, crimson, amber
  ['#67e8f9', '#22c55e', '#facc15'], // ice, green, yellow
];

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PAL_RGB: RGB[][] = PALETTES.map((p) => p.map(hex));
const rgba = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

type Load = { status: 'loading' } | { status: 'ready'; manifest: Manifest } | { status: 'empty' };

function useManifest(): Load {
  const [state, setState] = useState<Load>({ status: 'loading' });
  useEffect(() => {
    const ac = new AbortController();
    fetch(`${BASE}/manifest.json`, { signal: ac.signal, mode: 'cors', credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : null))
      .then((m: Manifest | null) => {
        if (m && Array.isArray(m.pairs) && m.pairs.length > 0) setState({ status: 'ready', manifest: m });
        else setState({ status: 'empty' });
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name !== 'AbortError') setState({ status: 'empty' });
      });
    return () => ac.abort();
  }, []);
  return state;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

// Which markets the live pairs come from (U.S. Conquest, The Official UK), for the badge and the copy.
function markets(manifest: Manifest | null): { badge: string; where: string } {
  const set = new Set(manifest?.stats?.countries ?? manifest?.pairs.map((p) => p.school?.country || 'US') ?? ['US']);
  const uk = set.has('UK');
  const us = set.has('US') || !uk;
  if (us && uk) return { badge: 'U.S. & UK martial arts schools', where: 'across the U.S. and the UK' };
  if (uk) return { badge: 'UK martial arts schools', where: 'across the UK' };
  return { badge: 'U.S. martial arts schools', where: 'across the U.S.' };
}

// --- the ball ---------------------------------------------------------------------------------------------

interface Orb {
  bands: Float32Array; // what the player reports, low to high
  bars: Float32Array; // smoothed, one per bar around the ball
  pal: RGB[]; // drawn now
  from: RGB[]; // palette the last change started from
  plays: number; // clip counter the palette belongs to
  changedAt: number;
  energy: number;
}

function drawOrb(
  g: CanvasRenderingContext2D,
  S: number,
  o: Orb,
  live: boolean,
  progress: number,
  now: number,
  calm: boolean,
): void {
  const c = S / 2;
  const n = o.bars.length;
  const B = o.bands.length;
  const since = now - o.changedAt;

  // Levels: lows at the bottom of the ball, highs at the top, the same on both sides.
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const m = i / n;
    const d = m <= 0.5 ? m * 2 : (1 - m) * 2;
    const x = d * (B - 1);
    const k = Math.floor(x);
    const raw = live ? o.bands[k] * (1 - (x - k)) + (o.bands[Math.min(B - 1, k + 1)] || 0) * (x - k) : 0;
    const flutter = live && !calm ? 0.88 + 0.12 * Math.sin(i * 1.7 + now / 140) : 1;
    const idle = calm ? 0.05 : 0.035 + 0.045 * (0.5 + 0.5 * Math.sin((i / n) * Math.PI * 6 - now / 650));
    const target = Math.max(idle, raw * flutter);
    o.bars[i] += (target - o.bars[i]) * (target > o.bars[i] ? 0.55 : 0.13);
    sum += o.bars[i];
  }
  const level = sum / n;
  o.energy += (level - o.energy) * 0.2;

  const R0 = S * 0.245;
  const kick = calm ? 0 : Math.max(0, 1 - since / 420);
  const r = R0 * (1 + 0.1 * Math.min(1, o.energy * 1.6) + 0.07 * kick);
  const ri = R0 * 1.2;
  const L = S * 0.462 - ri;
  const [c0, c1, c2] = o.pal;

  g.clearRect(0, 0, S, S);

  // Halo.
  const halo = g.createRadialGradient(c, c, r * 0.6, c, c, S * 0.5);
  halo.addColorStop(0, rgba(c1, 0.22 + 0.4 * Math.min(1, o.energy * 1.8) + 0.25 * kick));
  halo.addColorStop(0.55, rgba(c2, 0.08));
  halo.addColorStop(1, rgba(c2, 0));
  g.fillStyle = halo;
  g.fillRect(0, 0, S, S);

  // Bars: one path, one stroke, so the glow is computed once.
  g.lineCap = 'round';
  g.lineWidth = Math.max(1.5, ((2 * Math.PI * ri) / n) * 0.52);
  const anyG = g as CanvasRenderingContext2D & {
    createConicGradient?: (start: number, x: number, y: number) => CanvasGradient;
  };
  let stroke: CanvasGradient;
  if (typeof anyG.createConicGradient === 'function') {
    stroke = anyG.createConicGradient(Math.PI / 2, c, c);
    stroke.addColorStop(0, rgba(c0));
    stroke.addColorStop(0.25, rgba(c1));
    stroke.addColorStop(0.5, rgba(c2));
    stroke.addColorStop(0.75, rgba(c1));
    stroke.addColorStop(1, rgba(c0));
  } else {
    stroke = g.createRadialGradient(c, c, ri, c, c, ri + L);
    stroke.addColorStop(0, rgba(c0));
    stroke.addColorStop(0.6, rgba(c1));
    stroke.addColorStop(1, rgba(c2));
  }
  g.strokeStyle = stroke;
  g.shadowColor = rgba(c1, 0.9);
  g.shadowBlur = calm ? 0 : S * 0.035;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 + (i / n) * Math.PI * 2;
    const len = 2 + Math.pow(o.bars[i], 0.85) * L;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    g.moveTo(c + cos * ri, c + sin * ri);
    g.lineTo(c + cos * (ri + len), c + sin * (ri + len));
  }
  g.stroke();
  g.shadowBlur = 0;

  // The ball.
  const body = g.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.05, c, c, r * 1.05);
  body.addColorStop(0, rgba(mix(c0, WHITE, 0.55)));
  body.addColorStop(0.32, rgba(c0));
  body.addColorStop(0.72, rgba(c1));
  body.addColorStop(1, rgba(mix(c2, BLACK, 0.35)));
  g.fillStyle = body;
  g.shadowColor = rgba(c1, 0.8);
  g.shadowBlur = calm ? 0 : S * 0.06;
  g.beginPath();
  g.arc(c, c, r, 0, Math.PI * 2);
  g.fill();
  g.shadowBlur = 0;
  // Sheen and rim.
  const sheen = g.createRadialGradient(c - r * 0.38, c - r * 0.45, 0, c - r * 0.38, c - r * 0.45, r * 0.6);
  sheen.addColorStop(0, 'rgba(255,255,255,0.45)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.beginPath();
  g.arc(c, c, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.18)';
  g.lineWidth = Math.max(1, S * 0.004);
  g.stroke();

  // The clip's progress, around the outside.
  const pr = S * 0.488;
  g.lineWidth = Math.max(1.5, S * 0.007);
  g.strokeStyle = 'rgba(255,255,255,0.08)';
  g.beginPath();
  g.arc(c, c, pr, 0, Math.PI * 2);
  g.stroke();
  if (progress > 0) {
    g.strokeStyle = rgba(c0, 0.9);
    g.beginPath();
    g.arc(c, c, pr, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    g.stroke();
  }

  // A new clip: a shock ring in the new color.
  if (!calm && since < 650) {
    const t = since / 650;
    const ease = 1 - Math.pow(1 - t, 3);
    g.strokeStyle = rgba(c0, 0.75 * (1 - t));
    g.lineWidth = Math.max(1, S * 0.012 * (1 - t));
    g.beginPath();
    g.arc(c, c, r + (S * 0.5 - r) * ease, 0, Math.PI * 2);
    g.stroke();
  }
}

// --- the page section -------------------------------------------------------------------------------------

function calledText(at: CalledAt): string {
  return `Called on a ${at.weekday} ${at.part}, ${at.time}${at.zone ? ` ${at.zone}` : ''}`;
}

/**
 * Words light up this much before their start. The times are measured on each clip's audio (forced alignment, a
 * median 7 ms from where the speech begins); the rest is the frame or two the highlight takes to reach the screen.
 */
const CAPTION_LEAD = 0.04;

/**
 * The caption: the approved text, word for word. Each word lights up when it is heard (its start on the clip, from
 * the manifest), words already said stay white, words to come are dim.
 */
function Caption({ clip, spoken, accent, overlay }: { clip: Clip; spoken: number; accent: string; overlay?: boolean }) {
  const words = clip.captions?.length ? clip.captions : null;
  return (
    <p
      aria-hidden="true"
      className={`cp-in font-bold leading-[1.22] tracking-[-0.01em] ${
        overlay
          ? 'text-[1.3rem] text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.9),0_0_2px_rgba(0,0,0,0.9)]'
          : 'text-2xl text-white lg:text-[1.6rem] xl:text-[1.85rem]'
      }`}
    >
      {words
        ? words.map(([, , word], i) => (
            <span
              key={i}
              className={i < spoken ? 'text-white' : i === spoken ? '' : overlay ? 'text-white/45' : 'text-white/30'}
              style={i === spoken ? { color: accent } : undefined}
            >
              {word}
              {i < words.length - 1 ? ' ' : ''}
            </span>
          ))
        : clip.text}
    </p>
  );
}

function SchoolCard({ school, called, accent }: { school: School | null; called: CalledAt | null; accent: string }) {
  if (!school) return null;
  return (
    <div className="cp-in">
      <div className="font-heading text-[1.4rem] leading-none tracking-wide text-white sm:text-[2rem]">{school.name}</div>
      <div className="mt-1.5 text-[12px] leading-snug text-gray-300 sm:text-sm sm:leading-relaxed">
        {[school.phone, school.address].filter(Boolean).join(' · ')}
      </div>
      {called ? (
        <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span
            className="inline-flex items-center gap-1.5 text-[13px] font-bold leading-snug transition-colors duration-300 sm:text-sm"
            style={{ color: accent }}
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
              <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.6a1 1 0 0 1-.25 1z" />
            </svg>
            {calledText(called)}
          </span>
          <span className="font-mono text-[11px] uppercase tracking-wider text-gray-500">{called.date}</span>
        </div>
      ) : null}
    </div>
  );
}

const IconSound = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none" />
    {on ? (
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" strokeLinecap="round" />
    ) : (
      <path d="m16 9 5 6m0-6-5 6" strokeLinecap="round" />
    )}
  </svg>
);

const roundBtn =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-40';

export default function CallProofHero() {
  const load = useManifest();
  if (load.status === 'empty') return null;
  return <CallProofStage manifest={load.status === 'ready' ? load.manifest : null} />;
}

function CallProofStage({ manifest }: { manifest: Manifest | null }) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<CallProofPlayer | null>(null);
  const userPaused = useRef(false);
  const visibleRef = useRef(false);
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const [spoken, setSpoken] = useState(-1);
  const calm = usePrefersReducedMotion();

  useEffect(() => {
    if (!manifest) return;
    const player = new CallProofPlayer(manifest, BASE, rerender);
    playerRef.current = player;
    rerender();
    return () => {
      player.destroy();
      playerRef.current = null;
    };
  }, [manifest]);

  // Play while at least a quarter of the hero is on screen and the tab is visible; respect a visitor's own pause.
  useEffect(() => {
    const el = sectionRef.current;
    const player = playerRef.current;
    if (!el || !player) return;
    const sync = () => {
      const show = visibleRef.current && document.visibilityState === 'visible';
      if (show && !userPaused.current) {
        if (!player.started) void player.start();
        else player.resume();
      } else if (!show) {
        player.pause();
      }
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        visibleRef.current = entry.intersectionRatio >= 0.25;
        sync();
      },
      { threshold: [0, 0.25, 0.5, 1] },
    );
    io.observe(el);
    document.addEventListener('visibilitychange', sync);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [manifest]);

  // One animation loop: the silent clock and the ball.
  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    let raf = 0;
    let size = 0;
    let lastWord = '';
    const orb: Orb = {
      bands: new Float32Array(24),
      bars: new Float32Array(96),
      pal: PAL_RGB[0].map((x) => [...x] as RGB),
      from: PAL_RGB[0],
      plays: -1,
      changedAt: -1e9,
      energy: 0,
    };
    const resize = () => {
      const css = canvas.getBoundingClientRect().width;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size = Math.max(1, Math.round(css * dpr));
      canvas.width = size;
      canvas.height = size;
      const n = css < 180 ? 60 : css < 230 ? 72 : css < 290 ? 90 : 108;
      if (orb.bars.length !== n) orb.bars = new Float32Array(n);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();
    const frame = (now: number) => {
      const player = playerRef.current;
      let live = false;
      let progress = 0;
      if (player) {
        player.tick();
        player.levels(orb.bands);
        live = !player.paused && !player.inGap && !!player.current;
        progress = player.inGap ? 1 : player.progress();
        // Captions: the word being heard now (all of them once the clip is over).
        const words = player.current?.clip.captions ?? [];
        let k = -1;
        if (player.inGap) k = words.length;
        else {
          const at = player.captionTime();
          for (let i = 0; i < words.length && words[i][0] <= at + CAPTION_LEAD; i++) k = i;
        }
        const key = `${player.plays}:${k}`;
        if (key !== lastWord) {
          lastWord = key;
          setSpoken(k);
        }
        if (player.started && player.plays !== orb.plays) {
          orb.from = orb.pal.map((x) => [...x] as RGB);
          orb.plays = player.plays;
          orb.changedAt = now;
        }
      }
      // The color change lands at once (160 ms), on the frame the new clip starts.
      const target = PAL_RGB[Math.max(0, orb.plays) % PAL_RGB.length];
      const t = Math.min(1, (now - orb.changedAt) / 160);
      orb.pal = orb.from.map((col, i) => mix(col, target[i], t));
      if (visibleRef.current || !player) drawOrb(g, size, orb, live, progress, now, calm);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [manifest, calm]);

  const player = playerRef.current;
  const seg = player?.current ?? null;
  const pair = player?.currentPair ?? null;
  const asking = (seg?.role ?? 'question') === 'question';
  const pal = PALETTES[Math.max(0, player?.plays ?? 0) % PALETTES.length];
  const seller = manifest?.seller ?? { name: 'Ammar', company: 'MatBoss' };
  const conversations = manifest?.stats?.conversations ?? 0;
  const count = conversations >= 20 ? `${Math.floor(conversations / 10) * 10}+` : '';
  const market = markets(manifest);

  const toggle = () => {
    if (!player) return;
    if (player.paused) {
      userPaused.current = false;
      if (!player.started) void player.start();
      else player.resume();
    } else {
      userPaused.current = true;
      player.pause();
    }
  };

  return (
    <section
      ref={sectionRef}
      aria-label="Real calls with martial arts school owners"
      className="relative isolate overflow-hidden bg-dojo-black"
    >
      {/* Ammar's portrait: the top of the hero on phones, the right side on large screens. */}
      <div className="relative h-[46svh] min-h-[300px] sm:h-[52svh] lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[44%]">
        <picture>
          <source
            type="image/avif"
            srcSet="/hero/herovid-600.avif 600w, /hero/herovid-900.avif 900w, /hero/herovid-1206.avif 1206w"
            sizes="(min-width: 1024px) 44vw, 100vw"
          />
          <source
            type="image/webp"
            srcSet="/hero/herovid-600.webp 600w, /hero/herovid-900.webp 900w, /hero/herovid-1206.webp 1206w"
            sizes="(min-width: 1024px) 44vw, 100vw"
          />
          <img
            src="/hero/herovid-900.webp"
            width={1206}
            height={2144}
            alt={`${seller.name}, founder of ${seller.company}`}
            decoding="async"
            {...{ fetchpriority: 'high' }}
            className="h-full w-full object-cover object-[50%_42%] sm:object-[50%_40%] lg:object-[50%_30%]"
          />
        </picture>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-dojo-black/20 via-transparent via-40% to-dojo-black lg:bg-gradient-to-r lg:from-dojo-black lg:via-dojo-black/10 lg:via-35% lg:to-transparent"
        />
        {player && !player.sound ? (
          <button
            type="button"
            onClick={() => {
              userPaused.current = false;
              player.enableSound();
            }}
            className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-dojo-red px-4 py-2.5 text-[13px] font-bold text-white shadow-lg shadow-black/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:hidden"
          >
            <span className="absolute inset-0 animate-ping rounded-full bg-dojo-red/40 motion-reduce:hidden" aria-hidden="true" />
            <span className="relative inline-flex items-center gap-1.5">
              <IconSound on={false} />
              Tap for sound
            </span>
          </button>
        ) : null}
        {/* Phones: the caption sits on the picture, like subtitles. */}
        <div className="absolute inset-x-0 bottom-0 min-h-[5.5rem] px-4 pb-2 sm:hidden">
          {seg ? <Caption key={player?.plays} clip={seg.clip} spoken={spoken} accent={pal[0]} overlay /> : null}
        </div>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 bottom-0 -z-10 h-[32rem] w-[32rem] rounded-full opacity-25 blur-[130px] transition-colors duration-300"
        style={{ backgroundColor: pal[1] }}
      />

      <div className="relative mx-auto mt-3 max-w-6xl px-4 pb-10 sm:-mt-20 sm:px-6 lg:mt-0 lg:flex lg:min-h-[min(calc(100svh-3.75rem),56rem)] lg:items-center lg:py-10">
        <div className="flex flex-col lg:max-w-[57%]">
          <div className="order-last mt-9 lg:order-first lg:mt-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-dojo-red/30 bg-dojo-red/15 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-red-300 sm:text-xs">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-dojo-red motion-reduce:animate-none" aria-hidden="true" />
              Real calls · {market.badge}
            </span>
            <p className="mt-4 font-heading text-[2.5rem] leading-[0.95] text-white sm:text-5xl lg:mt-3 lg:text-[3.1rem] xl:text-[3.2rem]">
              Your problem isn&rsquo;t rare.
              <br />
              <span className="text-dojo-gold">I hear it from owners every week.</span>
            </p>
            <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-gray-300 sm:text-base lg:mt-2 lg:text-[15px]">
              {count ? `${count} conversations` : 'Conversations'} with school owners {market.where}: my question, their
              answer, cut to the words and played at {manifest?.speed ?? 1.4}&times;.
            </p>
          </div>

          <div className="hidden min-h-[4.6rem] sm:mt-6 sm:block lg:mt-6">
            {seg ? <Caption key={player?.plays} clip={seg.clip} spoken={spoken} accent={pal[0]} /> : null}
          </div>

          <div className="flex flex-row items-center gap-3 sm:mt-2 sm:gap-8 lg:mt-4">
            <div className="relative -ml-2 aspect-square w-[40vw] max-w-[170px] shrink-0 sm:ml-0 sm:w-[250px] sm:max-w-none lg:w-[230px] xl:w-[260px]">
              <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
            </div>

            <div className="w-full min-w-0 flex-1">
              <div
                className="flex min-h-[1.5rem] items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.18em] transition-colors duration-200 sm:text-xs"
                style={{ color: pal[0] }}
              >
                {seg ? (
                  <>
                    <span className="relative flex h-2 w-2" aria-hidden="true">
                      <span
                        className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-70 motion-reduce:animate-none"
                        style={{ backgroundColor: pal[0] }}
                      />
                      <span className="relative inline-flex h-2 w-2 rounded-full" style={{ backgroundColor: pal[0] }} />
                    </span>
                    {asking ? `${seller.name} asks` : 'The owner answers'}
                  </>
                ) : null}
              </div>

              <div className="mt-1.5 min-h-[6.5rem] rounded-2xl border border-white/10 bg-black/55 p-3 backdrop-blur-md sm:mt-2 sm:min-h-[7.5rem] sm:p-5">
                {pair ? (
                  <SchoolCard key={pair.id} school={pair.school} called={pair.called} accent={pal[0]} />
                ) : (
                  <div className="animate-pulse space-y-3 motion-reduce:animate-none" aria-hidden="true">
                    <div className="h-6 w-48 rounded bg-white/10" />
                    <div className="h-4 w-full rounded bg-white/10" />
                    <div className="h-4 w-2/3 rounded bg-white/10" />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2.5 sm:mt-5">
            {player && !player.sound ? (
              <button
                type="button"
                onClick={() => {
                  userPaused.current = false;
                  player.enableSound();
                }}
                className="relative hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-dojo-red px-5 py-3 sm:inline-flex text-sm font-bold text-white shadow-lg shadow-dojo-red/30 transition hover:bg-dojo-crimson focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <span className="absolute inset-0 animate-ping rounded-full bg-dojo-red/40 motion-reduce:hidden" aria-hidden="true" />
                <span className="relative inline-flex items-center gap-2">
                  <IconSound on={false} />
                  Tap for sound
                </span>
              </button>
            ) : (
              <button type="button" aria-label="Mute" disabled={!player} onClick={() => player?.mute()} className={roundBtn}>
                <IconSound on />
              </button>
            )}
            <button
              type="button"
              aria-label={player?.paused ? 'Play' : 'Pause'}
              disabled={!player}
              onClick={toggle}
              className={roundBtn}
            >
              {player?.paused ? (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                  <path d="M8 5v14l11-7z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                  <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
                </svg>
              )}
            </button>
            <button type="button" aria-label="Next call" disabled={!player} onClick={() => player?.next()} className={roundBtn}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                <path d="M6 5v14l9-7zM16 5h3v14h-3z" />
              </svg>
            </button>
            {player && seg ? (
              <span className="ml-auto whitespace-nowrap font-mono text-[11px] uppercase tracking-wider text-gray-500">
                Call {seg.pairIndex + 1} / {player.pairs.length}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {manifest ? (
        <ul className="sr-only">
          {manifest.pairs.map((p) => (
            <li key={p.id}>
              {p.school?.name || 'A martial arts school'}
              {p.called ? `, ${calledText(p.called).toLowerCase()} on ${p.called.date}` : ''}. {seller.name} asked:{' '}
              {p.question.text} The owner answered: {p.answer.text}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
