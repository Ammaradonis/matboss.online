import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import type {
  DemoActiveFilters,
  DemoBookingConfig,
  DemoBookingForm,
  DemoBookingRecord,
  DemoClassSlotRule,
  DemoPreferredContact,
  DemoTimeSlot,
  DemoWeekday,
} from '../../types/demoBooking';
import {
  formatClock,
  formatDateStr,
  formatLongDate,
  formatTimeRange,
  generateMonthSlots,
  getDerivedFilterOptions,
  loadBookings,
  loadConfig,
  newSlotRule,
  saveBooking,
  saveConfig,
} from '../../lib/demoBookingEngine';
import {
  DEMO_AGE_GROUPS,
  DEMO_CLASS_TYPES,
  DEMO_CUSTOM_AUDIENCES,
  DEMO_US_TIMEZONES,
  DEMO_WEEKDAY_LABEL,
  DEMO_WEEKDAY_ORDER,
  MONDAY_FIRST_HEADERS,
  MONTH_NAMES,
} from '../../lib/demoBookingConstants';

// ─── half-hour grid ───────────────────────────────────────────────────────────

const HALF_HOUR_GRID: readonly string[] = (() => {
  const arr: string[] = [];
  for (let h = 6; h <= 22; h++) {
    for (const m of [0, 30]) {
      if (h === 22 && m === 30) break;
      arr.push(`${h < 10 ? `0${h}` : h}:${m === 0 ? '00' : '30'}`);
    }
  }
  return arr;
})();

function nextHalfHourAfter(start: string): string {
  const idx = HALF_HOUR_GRID.indexOf(start);
  if (idx === -1 || idx === HALF_HOUR_GRID.length - 1) return start;
  return HALF_HOUR_GRID[idx + 1];
}

// ─── calendar grid math ───────────────────────────────────────────────────────

type CalendarCell = {
  date: Date;
  dateStr: string;
  isCurrentMonth: boolean;
};

function buildCalendarCells(year: number, month: number): CalendarCell[] {
  const firstOfMonth = new Date(year, month, 1);
  let startDow = firstOfMonth.getDay() - 1;
  if (startDow < 0) startDow = 6;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const prevMonthLast = new Date(year, month, 0).getDate();

  const cells: CalendarCell[] = [];
  for (let i = startDow - 1; i >= 0; i--) {
    const d = new Date(year, month - 1, prevMonthLast - i);
    cells.push({ date: d, dateStr: formatDateStr(d), isCurrentMonth: false });
  }
  for (let day = 1; day <= lastDay; day++) {
    const d = new Date(year, month, day);
    cells.push({ date: d, dateStr: formatDateStr(d), isCurrentMonth: true });
  }
  const remaining = 42 - cells.length;
  for (let i = 1; i <= remaining; i++) {
    const d = new Date(year, month + 1, i);
    cells.push({ date: d, dateStr: formatDateStr(d), isCurrentMonth: false });
  }
  return cells;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function generateBookingId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `bk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

// ─── main component ───────────────────────────────────────────────────────────

export default function UltimateBookingSystemDemo() {
  const [config, setConfig] = useState<DemoBookingConfig>(() => loadConfig());
  const [bookings, setBookings] = useState<DemoBookingRecord[]>(() => loadBookings());
  const [activeWeekday, setActiveWeekday] = useState<DemoWeekday>('monday');
  const [filters, setFilters] = useState<DemoActiveFilters>({
    classType: '',
    instructor: '',
    ageGroup: '',
    customAudience: '',
  });

  const initialNow = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState<number>(initialNow.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialNow.getMonth());

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<DemoTimeSlot | null>(null);

  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // debounced persistence
  useEffect(() => {
    const id = window.setTimeout(() => saveConfig(config), 150);
    return () => window.clearTimeout(id);
  }, [config]);

  // derived data
  const filterOptions = useMemo(() => getDerivedFilterOptions(config), [config]);

  const effectiveFilters = useMemo<DemoActiveFilters>(() => {
    const norm = (val: string, opts: readonly string[]): string => {
      if (!val) return '';
      const match = opts.find(o => o.toLowerCase() === val.toLowerCase());
      return match ?? '';
    };
    return {
      classType: norm(filters.classType, filterOptions.classTypes),
      instructor: norm(filters.instructor, filterOptions.instructors),
      ageGroup: norm(filters.ageGroup, filterOptions.ageGroups),
      customAudience: norm(filters.customAudience, filterOptions.customAudiences),
    };
  }, [filters, filterOptions]);

  const monthResult = useMemo(
    () =>
      generateMonthSlots({
        year: viewYear,
        month: viewMonth,
        config,
        filters: effectiveFilters,
        bookings,
      }),
    [viewYear, viewMonth, config, effectiveFilters, bookings]
  );

  // selected date may become stale when config or filters change
  useEffect(() => {
    if (selectedDate && !monthResult.availableDates.has(selectedDate)) {
      setSelectedDate(null);
    }
  }, [selectedDate, monthResult.availableDates]);

  // bound month navigation: current month → +11
  const baseMonthIndex = initialNow.getFullYear() * 12 + initialNow.getMonth();
  const currentMonthIndex = viewYear * 12 + viewMonth;
  const canPrev = currentMonthIndex > baseMonthIndex;
  const canNext = currentMonthIndex < baseMonthIndex + 11;

  const navigateMonth = useCallback(
    (delta: number) => {
      const next = currentMonthIndex + delta;
      if (next < baseMonthIndex || next > baseMonthIndex + 11) return;
      setViewYear(Math.floor(next / 12));
      setViewMonth(next % 12);
      setSelectedDate(null);
    },
    [currentMonthIndex, baseMonthIndex]
  );

  // ── admin handlers
  const dayRule = config.weeklyRules[activeWeekday];

  const updateDay = useCallback(
    (day: DemoWeekday, fn: (prev: DemoBookingConfig['weeklyRules'][DemoWeekday]) => DemoBookingConfig['weeklyRules'][DemoWeekday]) => {
      setConfig(prev => ({
        ...prev,
        weeklyRules: { ...prev.weeklyRules, [day]: fn(prev.weeklyRules[day]) },
      }));
    },
    []
  );

  const setSlot = useCallback(
    (slotId: string, fn: (s: DemoClassSlotRule) => DemoClassSlotRule) => {
      updateDay(activeWeekday, d => ({
        ...d,
        slots: d.slots.map(s => (s.id === slotId ? fn(s) : s)),
      }));
    },
    [activeWeekday, updateDay]
  );

  const removeSlot = useCallback(
    (slotId: string) => {
      updateDay(activeWeekday, d => ({ ...d, slots: d.slots.filter(s => s.id !== slotId) }));
    },
    [activeWeekday, updateDay]
  );

  const addSlot = useCallback(() => {
    updateDay(activeWeekday, d => ({ ...d, slots: [...d.slots, newSlotRule()] }));
  }, [activeWeekday, updateDay]);

  const toggleEnabled = useCallback(
    (checked: boolean) => {
      updateDay(activeWeekday, d => ({ ...d, enabled: checked }));
    },
    [activeWeekday, updateDay]
  );

  // ── booking
  const handleSubmitBooking = useCallback(
    (form: DemoBookingForm): DemoBookingRecord | null => {
      if (!selectedSlot) return null;
      const record: DemoBookingRecord = {
        id: generateBookingId(),
        slotId: selectedSlot.id,
        slotDate: selectedSlot.date,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
        classType: selectedSlot.classType,
        instructor: selectedSlot.instructor,
        ageGroup: selectedSlot.ageGroup,
        customAudience: selectedSlot.customAudience,
        form,
        createdAt: new Date().toISOString(),
      };
      saveBooking(record);
      setBookings(prev => [...prev, record]);
      return record;
    },
    [selectedSlot]
  );

  const pushSlot = useCallback(
    (slotId: string) => {
      setSlot(slotId, s => ({ ...s, isDraft: false }));
    },
    [setSlot]
  );

  const monthLabel = `${MONTH_NAMES[viewMonth]} ${viewYear}`;

  const localTime = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: config.timeZone,
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(now);
    } catch {
      return new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(now);
    }
  }, [config.timeZone, now]);

  return (
    <section className="relative bg-dojo-black py-20 border-t border-b border-dojo-red/10">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-10 right-10 w-[420px] h-[420px] bg-dojo-red/5 rounded-full blur-[140px]" />
        <div className="absolute bottom-10 left-10 w-[360px] h-[360px] bg-dojo-gold/5 rounded-full blur-[120px]" />
      </div>

      <div className="relative max-w-6xl mx-auto px-4">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-3 mb-5">
            <div className="h-px w-12 bg-dojo-red/50" />
            <span className="text-[10px] font-mono text-dojo-red uppercase tracking-[0.3em]">
              ◆ The Ultimate Booking System ◆
            </span>
            <div className="h-px w-12 bg-dojo-red/50" />
          </div>
          <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide leading-tight">
            BUILD YOUR SCHEDULE.
            <br />
            <span className="text-dojo-red">WATCH IT BOOK ITSELF.</span>
          </h2>
          <p className="text-gray-400 max-w-2xl mx-auto mt-5 text-sm leading-relaxed">
            Configure availability on the left. Filter and book on the right. Every edit propagates in real time — no save button, no reload, zero network calls.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <AdminPanel
            config={config}
            activeWeekday={activeWeekday}
            dayRule={dayRule}
            onSchoolNameChange={(v) => setConfig(prev => ({ ...prev, schoolName: v }))}
            onTimeZoneChange={(v) => setConfig(prev => ({ ...prev, timeZone: v }))}
            onActiveWeekdayChange={setActiveWeekday}
            onToggleEnabled={toggleEnabled}
            onUpdateSlot={setSlot}
            onRemoveSlot={removeSlot}
            onAddSlot={addSlot}
            onPushSlot={pushSlot}
          />

          <SchedulePanel
            config={config}
            now={now}
            monthLabel={monthLabel}
            viewYear={viewYear}
            viewMonth={viewMonth}
            canPrev={canPrev}
            canNext={canNext}
            onNavigateMonth={navigateMonth}
            filterOptions={filterOptions}
            effectiveFilters={effectiveFilters}
            onFilterChange={(key, value) => setFilters(prev => ({ ...prev, [key]: value }))}
            availableDates={monthResult.availableDates}
            slotsByDate={monthResult.slotsByDate}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onSelectSlot={setSelectedSlot}
            timeZone={config.timeZone}
            localTime={localTime}
          />
        </div>
      </div>

      {selectedSlot && (
        <DemoBookingModal
          slot={selectedSlot}
          onClose={() => setSelectedSlot(null)}
          onSubmitBooking={handleSubmitBooking}
        />
      )}
    </section>
  );
}

// ─── Admin panel ──────────────────────────────────────────────────────────────

type AdminPanelProps = {
  config: DemoBookingConfig;
  activeWeekday: DemoWeekday;
  dayRule: DemoBookingConfig['weeklyRules'][DemoWeekday];
  onSchoolNameChange: (value: string) => void;
  onTimeZoneChange: (value: string) => void;
  onActiveWeekdayChange: (day: DemoWeekday) => void;
  onToggleEnabled: (checked: boolean) => void;
  onUpdateSlot: (slotId: string, fn: (s: DemoClassSlotRule) => DemoClassSlotRule) => void;
  onRemoveSlot: (slotId: string) => void;
  onAddSlot: () => void;
  onPushSlot: (slotId: string) => void;
};

function AdminPanel({
  config,
  activeWeekday,
  dayRule,
  onSchoolNameChange,
  onTimeZoneChange,
  onActiveWeekdayChange,
  onToggleEnabled,
  onUpdateSlot,
  onRemoveSlot,
  onAddSlot,
  onPushSlot,
}: AdminPanelProps) {
  const labelClass = 'block text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-1';
  const inputClass =
    'w-full rounded bg-dojo-carbon border border-white/10 px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-dojo-red transition-colors';
  const selectClass = inputClass;

  const draftSlots = dayRule.slots.filter(s => s.isDraft);
  const pushedSlots = dayRule.slots.filter(s => !s.isDraft);
  const activeDraft = draftSlots[0];

  return (
    <div className="rounded-2xl border border-dojo-red/20 bg-dojo-dark/70 backdrop-blur-sm p-5 md:p-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <p className="text-[10px] font-mono text-dojo-red uppercase tracking-[0.3em] mb-1">◆ Admin</p>
          <h3 className="font-heading text-xl text-white tracking-wider">CONFIGURE AVAILABILITY</h3>
        </div>
        <span className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">localhost</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 mb-5">
        <Field label="School Name">
          <input
            type="text"
            value={config.schoolName}
            onChange={(e) => onSchoolNameChange(e.target.value)}
            placeholder="Your dojo's name"
            className={inputClass}
          />
        </Field>
        <Field label="Time Zone">
          <select
            value={config.timeZone}
            onChange={(e) => onTimeZoneChange(e.target.value)}
            className={selectClass}
          >
            {DEMO_US_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>{tz}</option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end mb-5">
        <Field label="Day of Week">
          <select
            value={activeWeekday}
            onChange={(e) => onActiveWeekdayChange(e.target.value as DemoWeekday)}
            className={selectClass}
          >
            {DEMO_WEEKDAY_ORDER.map((wd) => (
              <option key={wd} value={wd}>{DEMO_WEEKDAY_LABEL[wd]}</option>
            ))}
          </select>
        </Field>
        <div className="flex items-center gap-3 pt-1">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dayRule.enabled}
              onChange={(e) => onToggleEnabled(e.target.checked)}
              className="peer sr-only"
            />
            <span
              className="relative h-5 w-9 rounded-full bg-dojo-carbon border border-white/10 transition-colors peer-checked:bg-dojo-red peer-checked:border-dojo-red after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4"
              aria-hidden
            />
            <span className="text-xs font-semibold uppercase tracking-widest text-gray-300">
              {dayRule.enabled ? 'Enabled' : 'Disabled'}
            </span>
          </label>
        </div>
      </div>

      <div className="border-t border-white/5 pt-4">
        <div className="flex items-center justify-between mb-3">
          <p className={labelClass}>
            {DEMO_WEEKDAY_LABEL[activeWeekday]} Slots
          </p>
          <span className="text-[10px] font-mono text-gray-500">
            {dayRule.slots.length} {dayRule.slots.length === 1 ? 'slot' : 'slots'}
          </span>
        </div>

        {!dayRule.enabled && (
          <p className="rounded border border-dojo-red/20 bg-dojo-red/5 px-3 py-2 text-xs text-gray-400 mb-3">
            {DEMO_WEEKDAY_LABEL[activeWeekday]} is disabled — these slots won't appear on the calendar.
          </p>
        )}

        <div className="mb-6">
          {activeDraft ? (
            <div className="space-y-3">
              <div className="relative pt-4 mt-2 border-t border-white/10">
                <div className="absolute -top-2.5 left-4 bg-dojo-carbon px-2 text-[9px] font-mono text-dojo-red uppercase tracking-widest">
                  Draft Configurator
                </div>
                <SlotRow
                  slot={activeDraft}
                  onUpdate={(fn) => onUpdateSlot(activeDraft.id, fn)}
                  onRemove={() => onRemoveSlot(activeDraft.id)}
                />
              </div>
              <button
                type="button"
                onClick={() => onPushSlot(activeDraft.id)}
                className="w-full rounded bg-green-600 px-4 py-3 text-xs font-semibold uppercase tracking-widest text-white shadow-md shadow-green-900/30 hover:bg-green-700 transition-colors"
              >
                Push Slot to Calendar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onAddSlot}
              className="w-full rounded border border-dojo-red bg-dojo-red px-4 py-3 text-xs font-semibold uppercase tracking-widest text-white shadow-md shadow-dojo-red/30 hover:bg-red-700 hover:border-red-700 transition-colors"
            >
              + Add New Slot
            </button>
          )}
        </div>

        <div className="space-y-3 border-t border-white/5 pt-4">
          <p className="text-[9px] font-semibold uppercase tracking-widest text-gray-600 mb-2">Pushed Slots</p>
          {pushedSlots.map((slot) => (
            <PushedSlotRow
              key={slot.id}
              slot={slot}
              onRemove={() => onRemoveSlot(slot.id)}
            />
          ))}

          {pushedSlots.length === 0 && !activeDraft && (
            <p className="text-xs text-gray-500 italic">No slots configured for {DEMO_WEEKDAY_LABEL[activeWeekday]}.</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Pushed slot row (Compact) ────────────────────────────────────────────────

type PushedSlotRowProps = {
  slot: DemoClassSlotRule;
  onRemove: () => void;
};

function PushedSlotRow({ slot, onRemove }: PushedSlotRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/5 bg-dojo-black/20 px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-mono text-dojo-red font-bold">
          {formatClock(slot.startTime)} – {formatClock(slot.endTime)}
        </span>
        <span className="text-gray-300 font-semibold">{slot.classType}</span>
        {slot.instructor && <span className="text-gray-500">· {slot.instructor}</span>}
        <span className="px-1.5 py-0.5 rounded bg-white/5 text-[9px] text-gray-400 uppercase tracking-tighter">
          {slot.ageGroup}
        </span>
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="text-gray-600 hover:text-dojo-red transition-colors"
        title="Remove slot"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

// ─── Slot row (Admin) ─────────────────────────────────────────────────────────

type SlotRowProps = {
  slot: DemoClassSlotRule;
  onUpdate: (fn: (s: DemoClassSlotRule) => DemoClassSlotRule) => void;
  onRemove: () => void;
};

function SlotRow({ slot, onUpdate, onRemove }: SlotRowProps) {
  const isCustomClassType = !DEMO_CLASS_TYPES.includes(slot.classType);
  const classTypeSelectValue = isCustomClassType ? '__custom__' : slot.classType;

  const baseInput =
    'w-full rounded bg-dojo-black/60 border border-white/10 px-2.5 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-dojo-red transition-colors';

  function handleStartChange(value: string) {
    onUpdate((s) => {
      const safeEnd = s.endTime > value ? s.endTime : nextHalfHourAfter(value);
      return { ...s, startTime: value, endTime: safeEnd };
    });
  }

  function handleClassTypeSelect(value: string) {
    if (value === '__custom__') {
      onUpdate((s) => ({ ...s, classType: '' }));
    } else {
      onUpdate((s) => ({ ...s, classType: value }));
    }
  }

  return (
    <div className="rounded-xl border border-white/5 bg-dojo-black/40 p-3">
      <div className="grid grid-cols-2 gap-2 mb-2">
        <label className="block">
          <span className="block text-[9px] font-semibold uppercase tracking-widest text-gray-500 mb-1">Start</span>
          <select
            value={slot.startTime}
            onChange={(e) => handleStartChange(e.target.value)}
            className={baseInput}
          >
            {HALF_HOUR_GRID.map((opt) => (
              <option key={opt} value={opt}>{formatClock(opt)}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-[9px] font-semibold uppercase tracking-widest text-gray-500 mb-1">End</span>
          <select
            value={slot.endTime}
            onChange={(e) => onUpdate((s) => ({ ...s, endTime: e.target.value }))}
            className={baseInput}
          >
            {HALF_HOUR_GRID.map((opt) => (
              <option key={opt} value={opt} disabled={opt <= slot.startTime}>
                {formatClock(opt)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2 mb-2">
        <label className="block">
          <span className="block text-[9px] font-semibold uppercase tracking-widest text-gray-500 mb-1">Class Type</span>
          <select
            value={classTypeSelectValue}
            onChange={(e) => handleClassTypeSelect(e.target.value)}
            className={baseInput}
          >
            {DEMO_CLASS_TYPES.map((ct) => (
              <option key={ct} value={ct}>{ct}</option>
            ))}
            <option value="__custom__">Custom…</option>
          </select>
          {isCustomClassType && (
            <input
              type="text"
              value={slot.classType}
              onChange={(e) => onUpdate((s) => ({ ...s, classType: e.target.value }))}
              placeholder="e.g., Capoeira"
              className={`${baseInput} mt-1`}
            />
          )}
        </label>
        <label className="block">
          <span className="block text-[9px] font-semibold uppercase tracking-widest text-gray-500 mb-1">Instructor</span>
          <input
            type="text"
            value={slot.instructor}
            onChange={(e) => onUpdate((s) => ({ ...s, instructor: e.target.value }))}
            placeholder="Coach name"
            className={baseInput}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="block text-[9px] font-semibold uppercase tracking-widest text-gray-500 mb-1">Age Group</span>
          <select
            value={slot.ageGroup}
            onChange={(e) => onUpdate((s) => ({ ...s, ageGroup: e.target.value }))}
            className={baseInput}
          >
            {DEMO_AGE_GROUPS.map((ag) => (
              <option key={ag} value={ag}>{ag}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-[9px] font-semibold uppercase tracking-widest text-gray-500 mb-1">Custom Audience</span>
          <select
            value={slot.customAudience}
            onChange={(e) => onUpdate((s) => ({ ...s, customAudience: e.target.value }))}
            className={baseInput}
          >
            {DEMO_CUSTOM_AUDIENCES.map((aud) => (
              <option key={aud || 'blank'} value={aud}>
                {aud === '' ? '— None —' : aud}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex items-center gap-1.5 rounded border border-dojo-red bg-dojo-red px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-white shadow-sm shadow-dojo-red/30 hover:bg-dojo-crimson hover:border-dojo-crimson transition-colors focus:outline-none focus:ring-2 focus:ring-dojo-red/50"
          aria-label="Remove slot"
        >
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3" />
          </svg>
          Remove
        </button>
      </div>
    </div>
  );
}

// ─── Field helper ─────────────────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-1">{label}</span>
      {children}
    </label>
  );
}

// ─── Schedule panel ───────────────────────────────────────────────────────────

type SchedulePanelProps = {
  config: DemoBookingConfig;
  now: Date;
  monthLabel: string;
  viewYear: number;
  viewMonth: number;
  canPrev: boolean;
  canNext: boolean;
  onNavigateMonth: (delta: number) => void;
  filterOptions: ReturnType<typeof getDerivedFilterOptions>;
  effectiveFilters: DemoActiveFilters;
  onFilterChange: (key: keyof DemoActiveFilters, value: string) => void;
  availableDates: Set<string>;
  slotsByDate: Record<string, DemoTimeSlot[]>;
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  onSelectSlot: (slot: DemoTimeSlot) => void;
  timeZone: string;
  localTime: string;
};

function SchedulePanel({
  config,
  now,
  monthLabel,
  viewYear,
  viewMonth,
  canPrev,
  canNext,
  onNavigateMonth,
  filterOptions,
  effectiveFilters,
  onFilterChange,
  availableDates,
  slotsByDate,
  selectedDate,
  onSelectDate,
  timeZone,
  localTime,
  onSelectSlot,
}: SchedulePanelProps) {
  const cells = useMemo(() => buildCalendarCells(viewYear, viewMonth), [viewYear, viewMonth]);
  const today = useMemo(() => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [now]);

  const selectedSlots = selectedDate ? slotsByDate[selectedDate] ?? [] : [];

  const filterSelectClass =
    'w-full rounded bg-white border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-dojo-red focus:ring-1 focus:ring-dojo-red/40 transition-colors';
  const filterLabelClass =
    'block text-[10px] font-semibold uppercase tracking-widest text-slate-500 mb-1';

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white/95 text-slate-900 shadow-2xl shadow-black/40 p-4 md:p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-[10px] font-mono text-dojo-red uppercase tracking-[0.3em] mb-1">◆ Schedule</p>
            <h3 className="font-heading text-xl text-slate-900 tracking-wider">{config.schoolName || 'Your School'}</h3>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <label className="block">
            <span className={filterLabelClass}>Class Type</span>
            <select
              value={effectiveFilters.classType}
              onChange={(e) => onFilterChange('classType', e.target.value)}
              className={filterSelectClass}
            >
              <option value="">All class types</option>
              {filterOptions.classTypes.map((ct) => (
                <option key={ct} value={ct}>{ct}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={filterLabelClass}>Instructor</span>
            <select
              value={effectiveFilters.instructor}
              onChange={(e) => onFilterChange('instructor', e.target.value)}
              className={filterSelectClass}
            >
              <option value="">All instructors</option>
              {filterOptions.instructors.map((it) => (
                <option key={it} value={it}>{it}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={filterLabelClass}>Age Group</span>
            <select
              value={effectiveFilters.ageGroup}
              onChange={(e) => onFilterChange('ageGroup', e.target.value)}
              className={filterSelectClass}
            >
              <option value="">All ages</option>
              {filterOptions.ageGroups.map((ag) => (
                <option key={ag} value={ag}>{ag}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={filterLabelClass}>Audience</span>
            <select
              value={effectiveFilters.customAudience}
              onChange={(e) => onFilterChange('customAudience', e.target.value)}
              className={filterSelectClass}
            >
              <option value="">All audiences</option>
              {filterOptions.customAudiences.map((au) => (
                <option key={au} value={au}>{au}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <CalendarCard
        cells={cells}
        availableDates={availableDates}
        selectedDate={selectedDate}
        today={today}
        monthLabel={monthLabel}
        canPrev={canPrev}
        canNext={canNext}
        onNavigateMonth={onNavigateMonth}
        onSelectDate={onSelectDate}
        timeZone={timeZone}
        localTime={localTime}
      />

      {selectedDate && (
        <div className="rounded-2xl bg-white/95 text-slate-900 shadow-2xl shadow-black/40 p-4 md:p-5 animate-fade-in">
          <p className="text-sm text-slate-600 mb-3">
            Available times for{' '}
            <span className="text-slate-900 font-semibold">{formatLongDate(selectedDate)}</span>
          </p>
          {selectedSlots.length === 0 ? (
            <p className="text-sm text-slate-500 italic">No slots match the current filters.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {selectedSlots.map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => onSelectSlot(slot)}
                  className="group flex flex-col items-start gap-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-dojo-red hover:bg-dojo-red/5 transition-colors"
                >
                  <span className="text-slate-900 font-semibold text-sm">
                    {formatTimeRange(slot.startTime, slot.endTime)}
                  </span>
                  <span className="text-slate-600 text-xs">
                    {slot.classType}
                    {slot.instructor ? ` · ${slot.instructor}` : ''}
                  </span>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] uppercase tracking-widest text-slate-700">
                      {slot.ageGroup}
                    </span>
                    {slot.customAudience && (
                      <span className="px-2 py-0.5 rounded-full bg-dojo-red/10 text-[10px] uppercase tracking-widest text-dojo-red">
                        {slot.customAudience}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Calendar card (light surface) ────────────────────────────────────────────

type CalendarCardProps = {
  cells: CalendarCell[];
  availableDates: Set<string>;
  selectedDate: string | null;
  today: Date;
  monthLabel: string;
  canPrev: boolean;
  canNext: boolean;
  onNavigateMonth: (delta: number) => void;
  onSelectDate: (date: string | null) => void;
  timeZone: string;
  localTime: string;
};

function CalendarCard({
  cells,
  availableDates,
  selectedDate,
  today,
  monthLabel,
  canPrev,
  canNext,
  onNavigateMonth,
  onSelectDate,
  timeZone,
  localTime,
}: CalendarCardProps) {
  return (
    <div className="rounded-2xl bg-white/95 text-slate-900 shadow-2xl shadow-black/40 p-4 md:p-6">
      <div className="flex items-center justify-between mb-4">
        <button
          type="button"
          onClick={() => onNavigateMonth(-1)}
          disabled={!canPrev}
          className="w-9 h-9 flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          aria-label="Previous month"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h4 className="text-base md:text-lg font-semibold tracking-wide text-slate-900">
          {monthLabel}
        </h4>
        <button
          type="button"
          onClick={() => onNavigateMonth(1)}
          disabled={!canNext}
          className="w-9 h-9 flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          aria-label="Next month"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-2">
        {MONDAY_FIRST_HEADERS.map((h, i) => (
          <div key={`${h}-${i}`} className="py-1 text-center text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            {h}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, i) => {
          const isAvailable = cell.isCurrentMonth && availableDates.has(cell.dateStr);
          const isSelected = cell.dateStr === selectedDate;
          const isToday = sameDay(cell.date, today);

          let cls = 'mx-auto w-9 h-9 md:w-10 md:h-10 flex items-center justify-center rounded-full text-sm transition-all';
          if (!cell.isCurrentMonth) {
            cls += ' text-slate-200 cursor-default';
          } else if (isSelected) {
            cls += ' bg-slate-900 text-white font-bold shadow-lg shadow-slate-900/30 ring-2 ring-dojo-red ring-offset-2 ring-offset-white';
          } else if (isAvailable) {
            cls += ' bg-dojo-red text-white font-semibold shadow-md shadow-dojo-red/40 hover:bg-dojo-crimson hover:scale-105 cursor-pointer';
          } else {
            cls += ' text-slate-300 cursor-default';
          }
          if (isToday && cell.isCurrentMonth && !isSelected && !isAvailable) {
            cls += ' ring-2 ring-dojo-red/60 ring-offset-2 ring-offset-white';
          }

          const interactive = cell.isCurrentMonth && isAvailable;
          return (
            <div key={i} className="flex aspect-square items-center justify-center">
              <button
                type="button"
                className={cls}
                disabled={!interactive}
                onClick={() => interactive && onSelectDate(cell.dateStr)}
                aria-label={cell.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
              >
                {cell.date.getDate()}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" strokeWidth="1.5" />
          <path strokeLinecap="round" strokeWidth="1.5" d="M12 6v6l4 2" />
        </svg>
        <span>Time zone — {timeZone}</span>
        <span className="text-slate-400">·</span>
        <span>{localTime}</span>
      </div>
    </div>
  );
}

// ─── Booking modal (scrollable, portal, success → /homepage) ──────────────────

type DemoBookingModalProps = {
  slot: DemoTimeSlot;
  onClose: () => void;
  onSubmitBooking: (form: DemoBookingForm) => DemoBookingRecord | null;
};

const EXPERIENCE_LEVELS = ['Brand new', 'Some experience', 'Competitor'] as const;
const CONTACT_METHODS: readonly DemoPreferredContact[] = ['Email', 'Phone', 'Text'] as const;

function DemoBookingModal({ slot, onClose, onSubmitBooking }: DemoBookingModalProps) {
  const navigate = useNavigate();
  const panelRef = useRef<HTMLDivElement | null>(null);

  const [form, setForm] = useState<DemoBookingForm>({
    studentName: '',
    parentOrAdultName: '',
    email: '',
    phone: '',
    age: '',
    experienceLevel: 'Brand new',
    goal: '',
    preferredContactMethod: 'Email',
  });
  const [submitted, setSubmitted] = useState(false);

  // body scroll lock
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // focus trap + Esc
  useEffect(() => {
    const root = panelRef.current;
    if (!root) return;

    const getFocusable = () =>
      Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKey);
    const focusable = getFocusable();
    focusable[0]?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  function updateField<K extends keyof DemoBookingForm>(key: K, value: DemoBookingForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function onTextChange(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmitBooking(form);
    setSubmitted(true);
    window.setTimeout(() => navigate('/homepage'), 1400);
  }

  if (typeof document === 'undefined') return null;

  const inputClass =
    'w-full rounded bg-white border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-dojo-red focus:ring-1 focus:ring-dojo-red/40 transition-colors';
  const labelClass = 'block text-[11px] font-bold uppercase tracking-widest text-slate-800 mb-1.5';

  const headerSummary = (
    <div className="flex flex-col gap-1">
      <p className="text-[10px] font-mono text-dojo-red uppercase tracking-[0.3em]">◆ Confirm Booking</p>
      <h3 className="font-heading text-xl text-slate-900 tracking-wider">{slot.classType}</h3>
      <p className="text-sm text-slate-700">{formatLongDate(slot.date)}</p>
      <p className="text-sm text-slate-600">
        {formatTimeRange(slot.startTime, slot.endTime)}
        {slot.instructor ? ` · ${slot.instructor}` : ''}
      </p>
      <div className="flex flex-wrap gap-1.5 mt-1">
        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] uppercase tracking-widest text-slate-700">
          {slot.ageGroup}
        </span>
        {slot.customAudience && (
          <span className="px-2 py-0.5 rounded-full bg-dojo-red/10 text-[10px] uppercase tracking-widest text-dojo-red">
            {slot.customAudience}
          </span>
        )}
      </div>
    </div>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-booking-modal-title"
    >
      <div
        ref={panelRef}
        className="relative w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl shadow-black/40"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-100 bg-white/95 backdrop-blur px-5 py-4">
          <div id="demo-booking-modal-title" className="min-w-0 flex-1">
            {headerSummary}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 w-8 h-8 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="Close"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {submitted ? (
          <div className="px-5 py-12 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-dojo-red/10 text-dojo-red">
              <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h4 className="font-heading text-2xl text-slate-900 tracking-wider mb-2">Booking Confirmed</h4>
            <p className="text-sm text-slate-600 mb-1">
              {slot.classType} · {formatLongDate(slot.date)}
            </p>
            <p className="text-sm text-slate-500">{formatTimeRange(slot.startTime, slot.endTime)}</p>
            <p className="mt-6 text-[10px] font-mono uppercase tracking-[0.3em] text-dojo-red">
              ◆ Redirecting…
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="px-5 py-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Student Name</span>
                <input
                  name="studentName"
                  type="text"
                  required
                  value={form.studentName}
                  onChange={onTextChange}
                  placeholder="Full name"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Parent / Adult Name</span>
                <input
                  name="parentOrAdultName"
                  type="text"
                  value={form.parentOrAdultName}
                  onChange={onTextChange}
                  placeholder="Optional if adult student"
                  className={inputClass}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Email</span>
                <input
                  name="email"
                  type="email"
                  required
                  value={form.email}
                  onChange={onTextChange}
                  placeholder="you@example.com"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Phone</span>
                <input
                  name="phone"
                  type="tel"
                  required
                  value={form.phone}
                  onChange={onTextChange}
                  placeholder="(510) 000-0000"
                  className={inputClass}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Age</span>
                <input
                  name="age"
                  type="text"
                  required
                  value={form.age}
                  onChange={onTextChange}
                  placeholder="e.g., 28"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Experience Level</span>
                <select
                  name="experienceLevel"
                  required
                  value={form.experienceLevel}
                  onChange={onTextChange}
                  className={inputClass}
                >
                  {EXPERIENCE_LEVELS.map((lv) => (
                    <option key={lv} value={lv}>{lv}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className={labelClass}>Goal or Notes</span>
              <textarea
                name="goal"
                required
                rows={3}
                value={form.goal}
                onChange={onTextChange}
                placeholder="What are you hoping to get out of this class?"
                className={`${inputClass} resize-y`}
              />
            </label>

            <fieldset>
              <legend className={labelClass}>Preferred Contact Method</legend>
              <div className="flex flex-wrap gap-2">
                {CONTACT_METHODS.map((method) => {
                  const checked = form.preferredContactMethod === method;
                  return (
                    <label
                      key={method}
                      className={`flex items-center gap-2 px-3 py-2 rounded border cursor-pointer text-xs uppercase tracking-widest font-semibold transition-colors ${
                        checked
                          ? 'border-dojo-red bg-dojo-red/10 text-dojo-red'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="preferredContactMethod"
                        value={method}
                        checked={checked}
                        onChange={() => updateField('preferredContactMethod', method)}
                        className="sr-only"
                      />
                      <span>{method}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <button
              type="submit"
              className="w-full rounded bg-dojo-red px-6 py-3 text-sm font-semibold uppercase tracking-widest text-white transition-opacity hover:opacity-90"
            >
              Confirm Booking
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
