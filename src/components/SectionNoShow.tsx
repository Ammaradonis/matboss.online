import { useEffect, useRef, useState } from 'react';
import { NoShowChart, NoShowDiagram, NoShowInteractive } from './visuals/NoShowVisuals';

const EVENING_CALLS = 6;

export default function SectionNoShow() {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const animated = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !animated.current) {
          animated.current = true;
          let current = 0;
          const interval = setInterval(() => {
            current += 1;
            setCount(current);
            if (current >= EVENING_CALLS) clearInterval(interval);
          }, 280);
        }
      },
      { threshold: 0.3 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={ref} className="py-20 md:py-28 px-4 relative overflow-hidden">
      {/* Background accent */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-dojo-red/3 rounded-full blur-[150px] pointer-events-none" />

      <div className="max-w-5xl mx-auto reveal">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          {/* Left: Content */}
          <div>
            <span className="inline-block px-3 py-1 rounded-full bg-dojo-red/10 border border-dojo-red/20
                             text-[10px] font-mono text-dojo-red uppercase tracking-widest mb-4">
              Problem #1 · Missed Calls
            </span>

            <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide mb-4 leading-tight">
              Parents Call When You're Busiest.
              <span className="text-dojo-red"> That's Exactly When You Miss Them.</span>
            </h2>

            <p className="text-gray-400 leading-relaxed mb-6">
              Picture a normal weeknight. Coach Mike teaches from 5 PM to 9 PM. While he's on the
              mat, his phone rings six times. Three of those callers are parents looking for kids'
              classes. Two of them join another school that week. One never calls back.
            </p>

            <p className="text-gray-400 leading-relaxed mb-6">
              Or picture one parent. They search "karate near me" at 8:47 PM, call the first school
              on the map, and nobody answers. They move on, and you never even knew they existed.
              That's not a marketing problem. It's a <strong className="text-white">response problem</strong>.
            </p>

            <div className="flex items-center gap-4 p-4 rounded-xl bg-dojo-red/5 border border-dojo-red/15">
              <div className="w-10 h-10 rounded-full bg-dojo-red/20 flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5 text-dojo-red" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
              </div>
              <p className="text-sm text-gray-300">
                When parents call about classes for their kids, do they leave a voicemail, or do they
                call the next school? <strong className="text-white">Voicemail records the lead. It doesn't keep it.</strong>
              </p>
            </div>
          </div>

          {/* Right: Visual Stat */}
          <div className="flex flex-col items-center justify-center">
            <div className="relative">
              <div className="stat-number text-center">{count}</div>
              <div className="text-sm text-gray-500 text-center mt-2 font-medium">
                Calls Missed In One Evening
              </div>
              <div className="text-xs text-gray-600 text-center mt-1">
                5 PM – 9 PM, one coach on the mat
              </div>

              {/* Visual ring: one dot per call that rang out */}
              <svg className="absolute -inset-8 md:-inset-12 w-[calc(100%+4rem)] md:w-[calc(100%+6rem)] h-[calc(100%+4rem)] md:h-[calc(100%+6rem)]" viewBox="0 0 200 200">
                <circle cx="100" cy="100" r="90" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="2" />
                <circle
                  cx="100" cy="100" r="90" fill="none"
                  stroke="rgba(220,38,38,0.4)" strokeWidth="3"
                  strokeDasharray={`${(count / EVENING_CALLS) * 565} 565`}
                  strokeLinecap="round"
                  transform="rotate(-90 100 100)"
                  style={{ transition: 'stroke-dasharray 0.3s ease-out' }}
                />
                {Array.from({ length: EVENING_CALLS }).map((_, i) => {
                  const angle = ((i * 360) / EVENING_CALLS - 90) * (Math.PI / 180);
                  const lit = i < count;
                  return (
                    <circle
                      key={i}
                      cx={100 + 90 * Math.cos(angle)}
                      cy={100 + 90 * Math.sin(angle)}
                      r={lit ? 5 : 3}
                      fill={lit ? '#dc2626' : 'rgba(255,255,255,0.1)'}
                      style={{ transition: 'all 0.3s ease-out', filter: lit ? 'drop-shadow(0 0 4px rgba(220,38,38,0.8))' : 'none' }}
                    />
                  );
                })}
              </svg>
            </div>

            <div className="mt-12 grid grid-cols-2 gap-4 w-full max-w-xs">
              <div className="text-center p-3 rounded-lg bg-dojo-carbon border border-white/5">
                <div className="text-xl font-heading text-dojo-red">3</div>
                <div className="text-[9px] text-gray-500 uppercase tracking-wider mt-1">Parents Asking About Kids' Classes</div>
              </div>
              <div className="text-center p-3 rounded-lg bg-dojo-carbon border border-white/5">
                <div className="text-xl font-heading text-dojo-gold">0</div>
                <div className="text-[9px] text-gray-500 uppercase tracking-wider mt-1">Trials Booked From Them</div>
              </div>
            </div>
          </div>
        </div>
        <NoShowChart />
        <NoShowDiagram />
        <NoShowInteractive />
      </div>
    </section>
  );
}
