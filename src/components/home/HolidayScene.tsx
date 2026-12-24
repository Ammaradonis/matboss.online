import { useEffect, useRef } from 'react';
import type { HolidayLookId } from '../../lib/holidayLooks';

// Scenery for the homepage's Christmas looks. All of it is decoration: hidden from
// screen readers, never clickable, and outside the page's layout.

const FLAKES: Partial<Record<HolidayLookId, { count: number; rise: boolean; color: string }>> = {
  snowfall: { count: 90, rise: false, color: '255,255,255' },
  aurora: { count: 30, rise: false, color: '220,240,255' },
  fireside: { count: 35, rise: true, color: '255,150,50' },
};

/** Falling snow or rising embers over the whole window; a still frame with reduced motion. */
function Flakes({ count, rise, color }: { count: number; rise: boolean; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let last = performance.now();
    // Positions are fractions of the window, so a resize keeps the spread.
    const total = window.innerWidth < 640 ? Math.ceil(count / 2) : count;
    const flakes = Array.from({ length: total }, () => ({
      x: Math.random(), y: Math.random(), size: 0.8 + Math.random() * 2.2,
      speed: 0.03 + Math.random() * 0.06, phase: Math.random() * 6.28, alpha: 0.25 + Math.random() * 0.45,
    }));

    const draw = (time: number) => {
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        ctx.fillStyle = `rgba(${color},${f.alpha})`;
        ctx.beginPath();
        ctx.arc(f.x * width + Math.sin(time / 1800 + f.phase) * 14, f.y * height, f.size, 0, 6.29);
        ctx.fill();
      }
    };
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      draw(last);
    };
    const tick = (time: number) => {
      const seconds = Math.min((time - last) / 1000, 0.1);
      last = time;
      for (const f of flakes) {
        f.y += (rise ? -1 : 1) * f.speed * seconds;
        if (f.y > 1.02) f.y = -0.02;
        if (f.y < -0.02) f.y = 1.02;
      }
      draw(time);
      frame = requestAnimationFrame(tick);
    };

    resize();
    window.addEventListener('resize', resize);
    if (!still) frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, [count, rise, color]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 h-full w-full" />;
}

const STARS = Array.from({ length: 60 }, (_, i) => ({ x: (i * 61.8) % 100, y: (i * 37.3) % 70, r: 0.6 + (i % 3) * 0.5 }));

/** Fixed layer behind the content, plus snow or embers in front of it. */
export function HolidayBackdrop({ look }: { look: HolidayLookId }) {
  const flakes = FLAKES[look];
  return (
    <>
      <div aria-hidden="true" className="holiday-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        {look === 'aurora' && (
          <>
            <svg className="absolute inset-0 h-full w-full">
              {STARS.map((s, i) => <circle key={i} cx={`${s.x}%`} cy={`${s.y}%`} r={s.r} fill="#fff" opacity={0.25 + (i % 4) * 0.15} />)}
            </svg>
            <div className="aurora-band aurora-band-a" />
            <div className="aurora-band aurora-band-b" />
            <svg className="absolute bottom-0 h-28 w-full sm:h-40" preserveAspectRatio="xMidYMax slice" viewBox="0 0 1600 160">
              {Array.from({ length: 34 }, (_, i) => {
                const x = i * 50 - 20;
                const h = 70 + ((i * 47) % 70);
                return <path key={i} fill="#030611" d={`M${x} 160 L${x + 18} ${160 - h * 0.45} H${x + 8} L${x + 26} ${160 - h * 0.75} H${x + 18} L${x + 34} ${160 - h} L${x + 50} ${160 - h * 0.75} H${x + 42} L${x + 60} ${160 - h * 0.45} H${x + 50} L${x + 68} 160 Z`} />;
              })}
            </svg>
          </>
        )}
      </div>
      {flakes && <Flakes {...flakes} />}
    </>
  );
}

const SEGMENTS = Array.from({ length: 12 }, (_, i) => i);
const BULBS = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f472b6'];

/** One 240px tile, repeated across the page. Nothing hangs lower than 38px, so it clears the hero text. */
function Tile({ look, index }: { look: HolidayLookId; index: number }) {
  if (look === 'snowfall') {
    return (
      <>
        <path fill="#dbeafe" d="M0 0H240V11Q232 14 226 11L220 30L214 12Q204 17 196 12L190 22L185 12Q170 18 158 12L150 37L143 13Q130 18 120 12L114 25L108 12Q96 17 84 12L77 33L70 12Q58 17 46 12L41 21L36 12Q24 17 16 12L10 28L5 12Q2 13 0 11Z" />
        <path fill="#fff" d="M0 0H240V7Q210 13 180 7T120 7T60 7T0 7Z" />
      </>
    );
  }
  if (look === 'lights') {
    return (
      <>
        <path d="M0 4Q120 30 240 4" fill="none" stroke="#3f6b4b" strokeWidth="2" />
        {[24, 72, 120, 168, 216].map((x, i) => {
          const y = 4 + 26 * 2 * (x / 240) * (1 - x / 240);
          const color = BULBS[(i + index) % BULBS.length];
          return (
            <g key={x} className="holiday-bulb" style={{ animationDelay: `${((i * 7 + index * 3) % 10) * -0.24}s` }}>
              <circle cx={x} cy={y + 11} r="11" fill={color} opacity="0.25" />
              <rect x={x - 2.5} y={y} width="5" height="5" fill="#64748b" />
              <path d={`M${x - 4} ${y + 5}Q${x - 7} ${y + 13} ${x} ${y + 20}Q${x + 7} ${y + 13} ${x + 4} ${y + 5}Z`} fill={color} />
            </g>
          );
        })}
      </>
    );
  }
  if (look === 'evergreen') {
    return (
      <>
        {Array.from({ length: 40 }, (_, i) => {
          const x = i * 6 + 3;
          const y = 4 + 12 * Math.sin((x / 240) * Math.PI);
          return <path key={i} d={`M${x - 8} ${y - 5}L${x + 8} ${y + 9}M${x + 8} ${y - 5}L${x - 8} ${y + 9}M${x} ${y - 6}V${y + 11}`} stroke={['#14532d', '#166534', '#1f7a43'][i % 3]} strokeWidth="2.5" strokeLinecap="round" />;
        })}
        {[[40, '#eab308'], [120, '#dc2626'], [200, '#eab308']].map(([x, color]) => {
          const y = 18 + 12 * Math.sin((Number(x) / 240) * Math.PI);
          return (
            <g key={x}>
              <circle cx={x} cy={y} r="7" fill={String(color)} />
              <circle cx={Number(x) - 2.5} cy={y - 2.5} r="2" fill="#fff" opacity="0.7" />
            </g>
          );
        })}
      </>
    );
  }
  if (look === 'fireside') {
    return (
      <>
        <rect width="240" height="8" fill="#5b3216" />
        <rect y="8" width="240" height="3" fill="#33190a" />
        {[50, 170].map((x, i) => (
          <g key={x} transform={`translate(${x} 9)`}>
            <path d="M0 5H13V16Q14 18 20 19Q25 21 23 25Q21 28 14 28H7Q0 28 0 20Z" fill={(i + index) % 2 ? '#166534' : '#b91c1c'} />
            <rect x="-2" width="17" height="7" rx="3" fill="#fff7ed" />
          </g>
        ))}
      </>
    );
  }
  return null;
}

const TILED: HolidayLookId[] = ['snowfall', 'lights', 'evergreen', 'fireside'];

/** Hangs from the top edge of the hero. */
export function HolidayTopper({ look }: { look: HolidayLookId }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-40 overflow-hidden">
      {TILED.includes(look) && (
        <div className="flex">
          {SEGMENTS.map((i) => <svg key={i} width="240" height="40" viewBox="0 0 240 40" className="shrink-0"><Tile look={look} index={i} /></svg>)}
        </div>
      )}
      {look === 'candy' && <div className="holiday-stripes h-3 w-full" />}
      {look === 'gift' && (
        <>
          <div className="holiday-ribbon absolute inset-x-0 top-2.5 h-3" />
          <svg viewBox="0 0 120 60" className="absolute left-1/2 top-0 h-9 -translate-x-1/2 drop-shadow-lg">
            <path d="M54 32L34 58L46 55L50 60L62 36ZM66 32L86 58L74 55L70 60L58 36Z" fill="#c9971c" />
            <path d="M60 28Q30 -8 12 10Q0 28 14 40Q34 48 60 28Z" fill="#f5c542" />
            <path d="M60 28Q90 -8 108 10Q120 28 106 40Q86 48 60 28Z" fill="#f5c542" />
            <path d="M54 27Q32 8 22 18Q18 28 24 32Q38 36 54 27ZM66 27Q88 8 98 18Q102 28 96 32Q82 36 66 27Z" fill="#b7820f" />
            <rect x="50" y="18" width="20" height="20" rx="6" fill="#fde68a" />
          </svg>
        </>
      )}
    </div>
  );
}
