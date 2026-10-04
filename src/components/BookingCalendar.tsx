import { useState, useEffect, useMemo, useRef } from 'react';
import type { TimeSlot, CalendarDay, BookingConfirmation } from '../types';
import { fetchAvailability, type Availability } from '../lib/api';
import { DEFAULT_BOOKING_POLICY, filterBookableSlots, type BookingPolicy } from '../lib/bookingRules';
import {
  COMMON_TIME_ZONES,
  describeTimeZone,
  formatClock,
  formatDateLabel,
  formatZonedClock,
  formatUtcOffset,
  getBrowserTimeZone,
  getZonedParts,
  resetVisitorTimeZone,
  setVisitorTimeZone,
  toVisitorSlot,
  useVisitorTimeZone,
  type TimeZoneSource,
  type VisitorSlot,
} from '../lib/timezone';
import BookingModal from './BookingModal';
import BookingSuccess from './BookingSuccess';
import BookingActivity, { timeAgo } from './BookingActivity';

const DAYS = [
  { mobile: 'MO', desktop: 'MON' },
  { mobile: 'TU', desktop: 'TUE' },
  { mobile: 'WE', desktop: 'WED' },
  { mobile: 'TH', desktop: 'THU' },
  { mobile: 'FR', desktop: 'FRI' },
  { mobile: 'SA', desktop: 'SAT' },
  { mobile: 'SU', desktop: 'SUN' },
];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SOURCE_LABEL: Record<TimeZoneSource, string> = {
  ip: 'Detected from your location',
  browser: "Taken from your device's clock",
  manual: 'Chosen by you',
  default: 'Default time zone',
};

function shiftMonth(year: number, month: number, delta: number) {
  const index = year * 12 + month + delta;
  return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
}

function toDateStr(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export default function BookingCalendar() {
  const tz = useVisitorTimeZone();
  const [now, setNow] = useState(() => new Date());
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<VisitorSlot | null>(null);
  const [rawSlots, setRawSlots] = useState<TimeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [policy, setPolicy] = useState<BookingPolicy>(DEFAULT_BOOKING_POLICY);
  const [showModal, setShowModal] = useState(false);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const selectedTimesRef = useRef<HTMLDivElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const monthCache = useRef(new Map<string, Promise<Availability>>());

  // "Today" and the booking window (set at /admin/availability-config) are measured in the visitor's zone.
  const today = useMemo(() => getZonedParts(now, tz.timeZone), [now, tz.timeZone]);
  const windowEnd = useMemo(
    () => getZonedParts(new Date(now.getTime() + policy.booking_window_days * 86_400_000), tz.timeZone),
    [now, tz.timeZone, policy.booking_window_days]
  );
  const maxOffset = (windowEnd.year - today.year) * 12 + (windowEnd.month - today.month);
  const { year, month } = shiftMonth(today.year, today.month - 1, monthOffset);
  const monthPrefix = toDateStr(year, month, 1).slice(0, 7);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      monthCache.current.clear();
      setReloadKey(key => key + 1);
    };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);

  // A different zone moves slots across days, so the picker starts over.
  useEffect(() => {
    setMonthOffset(0);
    setSelectedDate(null);
    setSelectedSlot(null);
    setShowModal(false);
  }, [tz.timeZone]);

  // Slots arrive by UTC month, and a visitor's month can spill into its neighbours.
  useEffect(() => {
    let cancelled = false;
    const load = (y: number, m: number) => {
      const key = `${y}-${m}`;
      let pending = monthCache.current.get(key);
      if (!pending) {
        pending = fetchAvailability(y, m);
        // A failed month is fetched again on the next try.
        pending.catch(() => monthCache.current.delete(key));
        monthCache.current.set(key, pending);
      }
      return pending;
    };

    setLoadingSlots(true);
    setLoadFailed(false);
    Promise.all([-1, 0, 1].map((delta) => {
      const target = shiftMonth(year, month, delta);
      return load(target.year, target.month);
    })).then((results) => {
      if (cancelled) return;
      const byId = new Map<number, TimeSlot>();
      results.forEach((result) => result.slots.forEach((slot) => byId.set(slot.id, slot)));
      setRawSlots([...byId.values()]);
      setPolicy(results[1].policy);
      setLoadingSlots(false);
    }, () => {
      if (cancelled) return;
      setRawSlots([]);
      setLoadFailed(true);
      setLoadingSlots(false);
    });

    return () => {
      cancelled = true;
    };
  }, [year, month, reloadKey]);

  const monthSlots = useMemo(
    () => filterBookableSlots(rawSlots, now, policy)
      .map((slot) => toVisitorSlot(slot, tz.timeZone))
      .filter((slot) => slot.localDate.startsWith(monthPrefix))
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
    [rawSlots, now, policy, tz.timeZone, monthPrefix]
  );

  const slotsByDate = useMemo(() => {
    const byDate = new Map<string, VisitorSlot[]>();
    for (const slot of monthSlots) {
      const list = byDate.get(slot.localDate) ?? [];
      list.push(slot);
      byDate.set(slot.localDate, list);
    }
    return byDate;
  }, [monthSlots]);

  useEffect(() => {
    if (!selectedSlot) return;

    const stillBookable = monthSlots.some((slot) => slot.id === selectedSlot.id);
    if (stillBookable) return;

    setSelectedSlot(null);
    setShowModal(false);
  }, [monthSlots, selectedSlot]);

  // Build calendar grid
  const bookedByDate = useMemo(() => {
    const counts = new Map<string, number>();
    rawSlots.filter(slot => slot.is_booked).forEach(slot => {
      const date = toVisitorSlot(slot, tz.timeZone).localDate;
      counts.set(date, (counts.get(date) ?? 0) + 1);
    });
    return counts;
  }, [rawSlots, tz.timeZone]);

  const calendarDays: CalendarDay[] = useMemo(() => {
    const days: CalendarDay[] = [];
    const padDay = (d: Date): CalendarDay => ({
      date: d,
      dateStr: toDateStr(d.getFullYear(), d.getMonth(), d.getDate()),
      isCurrentMonth: false,
      isToday: false,
      hasSlots: false,
      slotCount: 0,
    });

    // getDay() returns 0 for Sunday. We want Monday=0.
    let startDow = new Date(year, month, 1).getDay() - 1;
    if (startDow < 0) startDow = 6;

    const prevMonthLast = new Date(year, month, 0).getDate();
    for (let i = startDow - 1; i >= 0; i--) {
      days.push(padDay(new Date(year, month - 1, prevMonthLast - i)));
    }

    const lastDay = new Date(year, month + 1, 0).getDate();
    for (let day = 1; day <= lastDay; day++) {
      const dateStr = toDateStr(year, month, day);
      const slotCount = slotsByDate.get(dateStr)?.length ?? 0;
      days.push({
        date: new Date(year, month, day),
        dateStr,
        isCurrentMonth: true,
        isToday: dateStr === today.dateStr,
        hasSlots: slotCount > 0 && dateStr >= today.dateStr,
        slotCount,
        bookedCount: bookedByDate.get(dateStr) ?? 0,
      });
    }

    const remaining = 42 - days.length;
    for (let i = 1; i <= remaining; i++) {
      days.push(padDay(new Date(year, month + 1, i)));
    }

    return days;
  }, [year, month, slotsByDate, bookedByDate, today.dateStr]);

  const selectedDateSlots = selectedDate ? slotsByDate.get(selectedDate) ?? [] : [];
  const selectedBookedSlots = selectedDate ? rawSlots.filter(slot => slot.is_booked)
    .map(slot => toVisitorSlot(slot, tz.timeZone)).filter(slot => slot.localDate === selectedDate)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()) : [];

  useEffect(() => {
    if (!selectedDate || typeof window === 'undefined' || window.innerWidth >= 640) return;

    const timeoutId = window.setTimeout(() => {
      selectedTimesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 120);

    return () => window.clearTimeout(timeoutId);
  }, [selectedDate]);

  function navigateMonth(delta: number) {
    const next = monthOffset + delta;
    if (next < 0 || next > maxOffset) return;

    setMonthOffset(next);
    setSelectedDate(null);
    setSelectedSlot(null);
  }

  function handleDayClick(day: CalendarDay) {
    if (!day.isCurrentMonth || (!day.hasSlots && !day.bookedCount)) return;
    setSelectedDate(day.dateStr);
    setSelectedSlot(null);
  }

  function handleSlotClick(slot: VisitorSlot) {
    setSelectedSlot(slot);
    setShowModal(true);
  }

  function handleBookingComplete(conf: BookingConfirmation) {
    monthCache.current.clear();
    setReloadKey(key => key + 1);
    setShowModal(false);
    setConfirmation(conf);
  }

  if (confirmation) {
    return (
      <BookingSuccess
        confirmation={confirmation}
        timezone={tz.timeZone}
        onReset={() => setConfirmation(null)}
      />
    );
  }

  const loading = loadingSlots || !tz.detected;
  const zone = describeTimeZone(tz.timeZone, now);
  const browserZone = getBrowserTimeZone();
  const zoneOptions = Array.from(new Set([tz.timeZone, ...(browserZone ? [browserZone] : []), ...COMMON_TIME_ZONES]));

  const formattedSelectedDate = selectedDate
    ? formatDateLabel(selectedDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    : null;

  return (
    <div id="booking" className="w-full max-w-lg mx-auto scroll-mt-32">
      <BookingActivity />
      <div hidden={showModal} ref={calendarRef} tabIndex={-1} className="booking-calendar-step outline-none">
      {/* Calendar Card */}
      <div className="bg-dojo-dark/80 backdrop-blur-sm border border-dojo-red/20 rounded-[1.75rem] p-4 sm:p-5 md:p-6 red-glow">
        {/* Month Navigation */}
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => navigateMonth(-1)}
            disabled={monthOffset === 0}
            className="w-10 h-10 flex items-center justify-center rounded-full
                       text-gray-400 hover:text-white hover:bg-dojo-red/20
                       transition-all duration-200 disabled:opacity-30 disabled:hover:bg-transparent"
            aria-label="Previous month"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          <h3 className="text-base sm:text-lg md:text-xl font-heading tracking-wider text-white">
            {MONTH_NAMES[month]} {year}
          </h3>

          <button
            onClick={() => navigateMonth(1)}
            disabled={monthOffset >= maxOffset}
            className="w-10 h-10 flex items-center justify-center rounded-full
                       text-gray-400 hover:text-white hover:bg-dojo-red/20
                       transition-all duration-200 disabled:opacity-30 disabled:hover:bg-transparent"
            aria-label="Next month"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>

        <p className="mb-4 text-center text-[11px] leading-relaxed text-gray-500 sm:text-xs">
          Tap a highlighted date to see open times, already converted to your time zone.
        </p>

        {/* Day Headers */}
        <div className="grid grid-cols-7 gap-1.5 mb-2 sm:gap-1">
          {DAYS.map((day) => (
            <div
              key={day.desktop}
              className="py-1 text-center text-[10px] font-semibold text-gray-500 sm:text-xs"
            >
              <span className="sm:hidden">{day.mobile}</span>
              <span className="hidden sm:inline">{day.desktop}</span>
            </div>
          ))}
        </div>

        {loadFailed && !loading && (
          <div role="alert" className="mb-3 rounded-xl border border-dojo-red/30 bg-dojo-red/10 px-4 py-3 text-center text-xs text-gray-300">
            Open times could not be loaded right now.{' '}
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="text-dojo-red underline underline-offset-2 transition-colors hover:text-white"
            >
              Try again
            </button>
          </div>
        )}

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-1">
          {loading
            ? Array.from({ length: 35 }).map((_, i) => (
                <div key={i} className="flex aspect-square items-center justify-center">
                  <div className="h-8 w-8 rounded-xl bg-dojo-carbon animate-pulse sm:h-9 sm:w-9" />
                </div>
              ))
            : calendarDays.map((day, i) => {
                const isSelected = day.dateStr === selectedDate;

                let cls = 'calendar-day';
                if (!day.isCurrentMonth) cls += ' other-month';
                else if (day.hasSlots) cls += ' available';
                else if (day.bookedCount) cls += ' booked-date';
                else cls += ' unavailable';
                if (isSelected) cls += ' selected';
                if (day.isToday) cls += ' today';

                return (
                  <div key={i} className="flex aspect-square items-center justify-center">
                    <button
                      className={cls}
                      onClick={() => handleDayClick(day)}
                      disabled={!day.isCurrentMonth || (!day.hasSlots && !day.bookedCount)}
                      aria-label={`${day.date.toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                      })}${day.hasSlots ? `, ${day.slotCount} slots available` : day.bookedCount ? ', fully booked' : ', unavailable'}`}
                    >
                      {day.date.getDate()}
                    </button>
                  </div>
                );
              })}
        </div>

        {/* Timezone */}
        <div className="mt-4 border-t border-white/5 pt-3 text-xs text-gray-500">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="10" strokeWidth="1.5" />
              <path strokeLinecap="round" strokeWidth="1.5" d="M12 6v6l4 2" />
            </svg>
            {tz.detected ? (
              <>
                <span>
                  Times in <span className="text-gray-300">{zone.longName}</span> ({zone.city}) · now{' '}
                  <span className="text-gray-300">{formatZonedClock(now, tz.timeZone)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setPickerOpen((open) => !open)}
                  className="text-dojo-red underline underline-offset-2 transition-colors hover:text-white"
                  aria-expanded={pickerOpen}
                  aria-controls="booking-timezone"
                >
                  {pickerOpen ? 'Close' : 'Change'}
                </button>
              </>
            ) : (
              <span>Detecting your time zone…</span>
            )}
          </div>
          {tz.detected && (
            <p className="mt-1 pl-5 text-[10px] text-gray-500">{SOURCE_LABEL[tz.source]}. Clock changes are applied to each appointment date. Check your zone if using a VPN.</p>
          )}
          {pickerOpen && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label htmlFor="booking-timezone" className="sr-only">Time zone</label>
              <select
                id="booking-timezone"
                value={tz.timeZone}
                onChange={(e) => {
                  setVisitorTimeZone(e.target.value);
                  setPickerOpen(false);
                }}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-dojo-carbon px-3 py-2 text-xs text-white focus:border-dojo-red/50 focus:outline-none"
              >
                {zoneOptions.map((option) => (
                  <option key={option} value={option}>
                    {option.replace(/_/g, ' ')} ({describeTimeZone(option, now).shortName})
                  </option>
                ))}
              </select>
              {tz.source === 'manual' && (
                <button
                  type="button"
                  onClick={() => {
                    resetVisitorTimeZone();
                    setPickerOpen(false);
                  }}
                  className="text-[11px] text-gray-400 underline underline-offset-2 hover:text-white"
                >
                  Use detected zone
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Time Slots */}
      {selectedDate && (
        <div id="booking-times" ref={selectedTimesRef} className="mt-4 animate-fade-in scroll-mt-32">
          <div className="bg-dojo-dark/60 backdrop-blur-sm border border-dojo-red/10 rounded-2xl p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-gray-400 font-medium">
                Available times for{' '}
                <span className="text-white">{formattedSelectedDate}</span>
              </p>
              <span className="inline-flex w-fit items-center rounded-full border border-dojo-red/20 bg-dojo-red/10 px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-dojo-red">
                {selectedDateSlots.length} {selectedDateSlots.length === 1 ? 'slot' : 'slots'} open
              </span>
            </div>

            {selectedDateSlots.length === 0 ? (
              <p className="text-sm text-gray-500 italic">No available slots for this date.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {selectedDateSlots.map((slot) => (
                  <button
                    key={slot.id}
                    className={`time-slot ${selectedSlot?.id === slot.id ? 'selected' : ''}`}
                    onClick={() => handleSlotClick(slot)}
                  >
                    {formatClock(slot.localStart)}
                    <span className="mt-1 block text-[10px] font-normal text-gray-400">
                      {describeTimeZone(tz.timeZone, slot.startsAt).shortName} · UTC{formatUtcOffset(slot.startsAt, tz.timeZone)}
                    </span>
                    <span className="mt-1 block text-[10px] text-emerald-400">Available · {Math.round((slot.endsAt.getTime() - slot.startsAt.getTime()) / 60000)} min</span>
                  </button>
                ))}
              </div>
            )}
            {selectedBookedSlots.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {selectedBookedSlots.map(slot => <button type="button" key={slot.id} disabled className="time-slot opacity-50 cursor-not-allowed">
                <span className="line-through">{formatClock(slot.localStart)}</span>
                <span className="mt-1 block text-[10px]">{describeTimeZone(tz.timeZone, slot.startsAt).shortName}</span>
                <span className="mt-1 block text-[10px]">Booked{slot.booked_at ? ` ${timeAgo(slot.booked_at, now.getTime())}` : ''}</span>
              </button>)}
            </div>}
            <p className="mt-3 text-[10px] text-gray-500">Each time shows the offset on that date, including seasonal clock changes.</p>
          </div>
        </div>
      )}

      <button type="button" className="mt-4 text-sm text-gray-400 hover:text-white disabled:opacity-40"
        disabled={!selectedDate && monthOffset === 0}
        onClick={() => selectedDate ? setSelectedDate(null) : navigateMonth(-1)}>
        <span aria-hidden="true">←</span> Back{selectedDate ? ' to dates' : ' to previous month'}
      </button>
      </div>
      {/* Inline details step, entering from the right. Keep the draft when going back. */}
      {selectedSlot && (
        <div hidden={!showModal} className="booking-details-step">
        <BookingModal
          active={showModal}
          slot={selectedSlot}
          timezone={tz.timeZone}
          onClose={() => {
            setShowModal(false);
            window.setTimeout(() => calendarRef.current?.focus(), 0);
          }}
          onComplete={handleBookingComplete}
        />
        </div>
      )}
    </div>
  );
}
