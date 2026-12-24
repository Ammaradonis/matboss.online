import { formatZonedClock, useNow, useVisitorTimeZone } from '../lib/timezone';

export default function AnnouncementBar({ christmas = false }: { christmas?: boolean }) {
  const { timeZone } = useVisitorTimeZone();
  const now = useNow(30_000);
  const clock = formatZonedClock(now, timeZone);
  const hour = Number((clock.split(':')[0] ?? '').replace(/\D/g, '')) || 0;
  const isPm = /pm/i.test(clock);
  const hour24 = isPm ? (hour === 12 ? 12 : hour + 12) : hour === 12 ? 0 : hour;
  // The window this whole product exists for: parents calling after work,
  // while the owner is on the mat.
  const inPeakWindow = hour24 >= 16 && hour24 < 21;

  return (
    <div className="announcement-bar px-3 py-2.5 text-center shadow-[0_1px_0_rgba(255,255,255,0.06)] sm:px-4">
      <p className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] font-semibold leading-relaxed tracking-wide text-white sm:text-sm">
        <span className="inline-block animate-pulse" aria-hidden="true">
          {christmas ? <>&#10052;</> : <>&#9888;</>}
        </span>
        {christmas ? (
          <>
            Merry Christmas from MatBoss. It&rsquo;s {clock} where you are, and parents still call.{' '}
          </>
        ) : inPeakWindow ? (
          <>
            It&rsquo;s {clock} where you are. This is peak call time — and peak class time.{' '}
          </>
        ) : (
          <>
            It&rsquo;s {clock} where you are. The calls still come at 6:40pm, while you teach.{' '}
          </>
        )}
        <a
          href="#booking"
          className="inline-flex items-center font-bold underline underline-offset-2 transition-colors hover:text-dojo-gold"
        >
          Book your free Leakage Diagnosis Call
        </a>
      </p>
    </div>
  );
}
