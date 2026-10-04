import { LockerIcon } from './SlotStateBadge';

// Shown when the countdown runs out on the details step. The visitor is returned
// to the day they were looking at, that slot is marked "Too late" for good, and
// they choose another time.

export default function BookingExpired({
  dateLabel, timeLabel, onPickAnother,
}: {
  dateLabel: string;
  timeLabel: string | null;
  onPickAnother: () => void;
}) {
  return (
    <section
      aria-label="Booking expired"
      role="alert"
      className="bg-dojo-dark border border-dojo-red/40 rounded-[1.75rem] w-full red-glow overflow-hidden"
    >
      <div className="flex flex-col items-center px-5 py-8 text-center sm:px-8 sm:py-10">
        <span className="flex h-20 w-20 items-center justify-center rounded-full border border-amber-400/40 bg-amber-400/10">
          <LockerIcon className="h-10 w-10 text-amber-300" />
        </span>
        <h3 className="mt-5 font-heading text-2xl tracking-wide text-white sm:text-3xl">Sorry, you were too late.</h3>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-gray-300 sm:text-base">
          Someone else took <span className="font-semibold text-white">{timeLabel ?? 'that time'}</span> on{' '}
          <span className="font-semibold text-white">{dateLabel}</span>. It is no longer available to you.
        </p>
        <p className="mt-2 text-sm text-gray-400">Feel free to pick another slot.</p>
        <button
          type="button"
          onClick={onPickAnother}
          className="mt-6 inline-flex items-center justify-center rounded-2xl border border-dojo-red/30 bg-dojo-red px-6 py-3 font-heading text-lg tracking-wider text-white transition-all hover:border-dojo-red hover:bg-dojo-crimson"
        >
          Pick another time
        </button>
      </div>
    </section>
  );
}
