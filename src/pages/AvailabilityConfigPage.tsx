import { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import SEO from '../components/SEO';
import AdminNav from '../components/admin/AdminNav';
import AdminUnlockForm from '../components/admin/AdminUnlockForm';
import { registerAdminApp } from '../lib/adminApp';
import { adminRequest, useAdminSessionState } from '../lib/adminSession';
import {
  bookableRange,
  convertSchedule,
  parseAvailabilityConfig,
  slotStartsBetween,
  SLOT_DURATIONS,
  timeToMinutes,
  minutesToTime,
  type AvailabilityConfig,
  type DayKey,
  type TimeBlock,
  CALENDAR_STYLES,
  type CalendarStyle,
} from '../lib/availability';
import {
  COMMON_TIME_ZONES,
  describeTimeZone,
  formatClock,
  formatDateLabel,
  formatUtcOffset,
  formatZonedClock,
  getBrowserTimeZone,
  getZonedParts,
  useNow,
} from '../lib/timezone';

interface StoredAvailability {
  config: AvailabilityConfig;
  saved: boolean;
  updatedAt: string | null;
  defaults: AvailabilityConfig;
  canSave: boolean;
}

const WEEK: Array<{ key: DayKey; label: string }> = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
];

const card = 'rounded-[1.75rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl sm:p-6';
const kicker = 'text-[11px] font-mono uppercase tracking-[0.3em]';

const STYLE_COPY: Record<CalendarStyle, { title: string; body: string }> = {
  fomo: {
    title: 'FOMO',
    body: 'Live demand on every visit: recent bookings by style and city, people viewing now, "someone is booking this time", last open times and a countdown to the next one. With invented proof on (below) it also shows generated names, bookings and viewers.',
  },
  standard: {
    title: 'Standard',
    body: 'Open times plus a short summary of confirmed bookings. Always honest, whatever the invented-proof setting says.',
  },
};
const field =
  'rounded-xl border border-white/10 bg-dojo-carbon px-3 py-2 text-sm text-white outline-none transition-colors focus:border-dojo-red/60';
const primaryButton =
  'inline-flex items-center justify-center rounded-2xl border border-dojo-red/30 bg-dojo-red px-5 py-3 font-heading text-lg tracking-wider text-white transition-all hover:border-dojo-red hover:bg-dojo-crimson disabled:cursor-not-allowed disabled:opacity-50';
const secondaryButton =
  'inline-flex items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm text-white transition-all hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-50';
const linkButton = 'text-xs text-dojo-red underline underline-offset-2 transition-colors hover:text-white';

function allTimeZones(): string[] {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
  return Array.from(new Set([...supported, 'UTC'])).sort();
}

function zoneLabel(zone: string, now: Date): string {
  return `${zone.replace(/_/g, ' ')} (UTC${formatUtcOffset(now, zone)})`;
}

// Time inputs can't show 24:00, so midnight as an end time is entered as 00:00.
const toEndInput = (end: string) => (end === '24:00' ? '00:00' : end);
const fromEndInput = (value: string) => (value === '00:00' ? '24:00' : value);

function nextBlock(blocks: TimeBlock[]): TimeBlock {
  const last = blocks[blocks.length - 1];
  const start = last ? Math.min(timeToMinutes(last.end), 23 * 60) : 9 * 60;
  return { start: minutesToTime(start), end: minutesToTime(Math.min(start + 60, 24 * 60)) };
}

function sameConfig(a: AvailabilityConfig, b: AvailabilityConfig): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export default function AvailabilityConfigPage() {
  const session = useAdminSessionState();
  const unlocked = session === 'unlocked';
  const now = useNow(30_000);
  const [stored, setStored] = useState<StoredAvailability | null>(null);
  const [draft, setDraft] = useState<AvailabilityConfig | null>(null);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [zoneSwitch, setZoneSwitch] = useState<{ converted: AvailabilityConfig; kept: AvailabilityConfig; mode: 'converted' | 'kept' } | null>(null);
  const [newBlackout, setNewBlackout] = useState('');
  const [viewerZone, setViewerZone] = useState(() => getBrowserTimeZone() ?? 'America/Los_Angeles');
  const [previewDays, setPreviewDays] = useState(7);

  useEffect(() => {
    void registerAdminApp();
  }, []);

  useEffect(() => {
    if (!unlocked) {
      setStored(null);
      setDraft(null);
      return;
    }
    let cancelled = false;
    setLoadError('');
    adminRequest<StoredAvailability>('admin-availability', { action: 'get' })
      .then((result) => {
        if (cancelled) return;
        setStored(result);
        setDraft(result.config);
      })
      .catch((error) => !cancelled && setLoadError(error instanceof Error ? error.message : 'Could not load the schedule'));
    return () => {
      cancelled = true;
    };
  }, [unlocked]);

  const zones = useMemo(allTimeZones, []);
  const parsed = useMemo(() => (draft ? parseAvailabilityConfig(draft) : null), [draft]);
  const dirty = Boolean(draft && stored && !sameConfig(draft, stored.config));

  const preview = useMemo(() => {
    if (!parsed?.ok) return null;
    const config = parsed.config;
    const { from, to } = bookableRange(config, now);
    const until = new Date(Math.min(to.getTime(), now.getTime() + previewDays * 86_400_000));
    const byDay = new Map<string, string[]>();
    const starts = from < until ? slotStartsBetween(config, from, until) : [];
    for (const start of starts) {
      const local = getZonedParts(start, viewerZone);
      byDay.set(local.dateStr, [...(byDay.get(local.dateStr) ?? []), formatClock(local.time24)]);
    }
    return { total: starts.length, days: [...byDay.entries()] };
  }, [parsed, now, previewDays, viewerZone]);

  const update = (change: (config: AvailabilityConfig) => AvailabilityConfig) => {
    setDraft((current) => (current ? change(current) : current));
    setMessage(null);
  };

  const updateDay = (key: DayKey, change: (day: AvailabilityConfig['weekly_schedule'][DayKey]) => AvailabilityConfig['weekly_schedule'][DayKey]) =>
    update((config) => ({ ...config, weekly_schedule: { ...config.weekly_schedule, [key]: change(config.weekly_schedule[key]) } }));

  const changeZone = (zone: string) => {
    if (!draft || zone === draft.timezone) return;
    const converted = convertSchedule(draft, zone, now);
    setZoneSwitch({ converted, kept: { ...draft, timezone: zone }, mode: 'converted' });
    setDraft(converted);
    setMessage(null);
  };

  const copyMondayToWeekdays = () => update((config) => {
    const monday = config.weekly_schedule.monday;
    const weekly = { ...config.weekly_schedule };
    for (const key of ['tuesday', 'wednesday', 'thursday', 'friday'] as DayKey[]) {
      weekly[key] = { enabled: monday.enabled, blocks: monday.blocks.map((block) => ({ ...block })) };
    }
    return { ...config, weekly_schedule: weekly };
  });

  const addBlackout = () => {
    if (!newBlackout) return;
    update((config) => ({ ...config, blackout_dates: [...new Set([...config.blackout_dates, newBlackout])].sort() }));
    setNewBlackout('');
  };

  const save = async () => {
    if (!parsed?.ok) return;
    setSaving(true);
    setMessage(null);
    try {
      const result = await adminRequest<StoredAvailability>('admin-availability', { action: 'save', config: parsed.config });
      setStored(result);
      setDraft(result.config);
      setZoneSwitch(null);
      setMessage({ tone: 'ok', text: 'Saved. The homepage calendar shows the new times within about 10 seconds.' });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Saving failed' });
    } finally {
      setSaving(false);
    }
  };

  const today = draft ? getZonedParts(now, draft.timezone).dateStr : '';
  const viewerZones = Array.from(new Set([viewerZone, ...(draft ? [draft.timezone] : []), ...COMMON_TIME_ZONES]));

  return (
    <div className="min-h-screen overflow-x-hidden bg-dojo-black pb-32 text-white">
      <SEO
        title="Admin - Availability"
        description="Protected MatBoss admin page for the booking calendar's availability."
        canonical="/admin/availability-config"
        noindex
      />
      <Helmet>
        <link rel="manifest" href="/admin.webmanifest" />
        <meta name="theme-color" content="#0a0a0a" />
      </Helmet>

      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(212,160,23,0.12),transparent_30%),radial-gradient(circle_at_top_right,rgba(220,38,38,0.18),transparent_28%)]" />

      <main className="relative mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <AdminNav />

        <header className="mb-6">
          <p className={`${kicker} text-dojo-gold`}>Booking calendar</p>
          <h1 className="mt-2 font-heading text-4xl leading-none tracking-wide sm:text-5xl">Availability.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-gray-400">
            Set when owners can book a Leakage Diagnosis call. Enter hours in any time zone you like. The homepage
            calendar converts every open slot to each visitor's own time zone.
          </p>
        </header>

        {!unlocked && <AdminUnlockForm />}
        {unlocked && loadError && <p className="text-sm text-red-300">{loadError}</p>}
        {unlocked && !draft && !loadError && <p className="text-sm text-gray-400">Loading the schedule…</p>}

        {draft && stored && (
          <div className="space-y-5">
            {/* Time zone */}
            <section className={card}>
              <p className={`${kicker} text-gray-400`}>Schedule time zone</p>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                <label htmlFor="schedule-zone" className="sr-only">Schedule time zone</label>
                <select id="schedule-zone" value={draft.timezone} onChange={(e) => changeZone(e.target.value)} className={`${field} min-w-0 sm:flex-1`}>
                  <optgroup label="Common">
                    {COMMON_TIME_ZONES.map((zone) => <option key={zone} value={zone}>{zoneLabel(zone, now)}</option>)}
                  </optgroup>
                  <optgroup label="All time zones">
                    {zones.map((zone) => <option key={zone} value={zone}>{zoneLabel(zone, now)}</option>)}
                  </optgroup>
                </select>
                <p className="text-xs text-gray-400">
                  Now there: <span className="text-white">{formatZonedClock(now, draft.timezone)}</span>{' '}
                  {describeTimeZone(draft.timezone, now).shortName}
                </p>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-gray-500">
                Weekly hours and blackout dates below are read in this zone, including its daylight-saving changes.
              </p>
              {zoneSwitch && (
                <div className="mt-3 rounded-2xl border border-dojo-gold/25 bg-dojo-gold/10 p-3 text-xs leading-relaxed text-gray-200">
                  {zoneSwitch.mode === 'converted' ? (
                    <>
                      Hours were converted to {draft.timezone.replace(/_/g, ' ')} so the real open times stay the same
                      (using this week's offsets).{' '}
                      <button type="button" className={linkButton} onClick={() => { setDraft(zoneSwitch.kept); setZoneSwitch({ ...zoneSwitch, mode: 'kept' }); }}>
                        Keep the original clock times instead
                      </button>
                    </>
                  ) : (
                    <>
                      Clock times were kept, so they now mean {draft.timezone.replace(/_/g, ' ')} time.{' '}
                      <button type="button" className={linkButton} onClick={() => { setDraft(zoneSwitch.converted); setZoneSwitch({ ...zoneSwitch, mode: 'converted' }); }}>
                        Convert them instead
                      </button>
                    </>
                  )}
                </div>
              )}
            </section>

            {/* Rules */}
            <section className={card}>
              <p className={`${kicker} text-gray-400`}>Booking rules</p>
              <div className="mt-3 grid gap-4 sm:grid-cols-3">
                <label className="block text-xs text-gray-400">
                  Call length
                  <select
                    value={draft.slot_duration_minutes}
                    onChange={(e) => update((c) => ({ ...c, slot_duration_minutes: Number(e.target.value) }))}
                    className={`${field} mt-1 w-full`}
                  >
                    {Array.from(new Set([...SLOT_DURATIONS, draft.slot_duration_minutes])).sort((a, b) => a - b).map((minutes) => (
                      <option key={minutes} value={minutes}>{minutes} minutes</option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs text-gray-400">
                  Minimum notice (hours)
                  <input
                    type="number" min={0} max={720} inputMode="numeric"
                    value={draft.min_notice_hours}
                    onChange={(e) => update((c) => ({ ...c, min_notice_hours: e.target.value === '' ? ('' as unknown as number) : Number(e.target.value) }))}
                    className={`${field} mt-1 w-full`}
                  />
                </label>
                <label className="block text-xs text-gray-400">
                  Booking window (days ahead)
                  <input
                    type="number" min={1} max={365} inputMode="numeric"
                    value={draft.booking_window_days}
                    onChange={(e) => update((c) => ({ ...c, booking_window_days: e.target.value === '' ? ('' as unknown as number) : Number(e.target.value) }))}
                    className={`${field} mt-1 w-full`}
                  />
                </label>
              </div>
            </section>

            {/* Calendar style */}
            <section className={card}>
              <p className={`${kicker} text-gray-400`}>Homepage calendar style</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {CALENDAR_STYLES.map((style) => (
                  <label
                    key={style}
                    className={`flex cursor-pointer gap-3 rounded-2xl border p-3 transition-colors ${draft.calendar_style === style ? 'border-dojo-red bg-dojo-red/10' : 'border-white/10 hover:border-white/20'}`}
                  >
                    <input
                      type="radio" name="calendar-style" value={style}
                      checked={draft.calendar_style === style}
                      onChange={() => update((c) => ({ ...c, calendar_style: style }))}
                      className="mt-1 h-4 w-4 shrink-0 accent-dojo-red"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-white">{STYLE_COPY[style].title}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-gray-400">{STYLE_COPY[style].body}</span>
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs text-gray-500">
                Preview either style without saving: <span className="font-mono text-gray-400">/homepage?calendar=fomo</span> or{' '}
                <span className="font-mono text-gray-400">?calendar=standard</span>.
              </p>

              {/* Invented proof. Off means the FOMO style shows only real activity. */}
              <label className={`mt-4 flex cursor-pointer gap-3 rounded-2xl border p-3 transition-colors ${draft.synthetic_proof ? 'border-amber-400/40 bg-amber-400/5' : 'border-white/10 hover:border-white/20'}`}>
                <input
                  type="checkbox"
                  checked={draft.synthetic_proof}
                  onChange={(e) => update((c) => ({ ...c, synthetic_proof: e.target.checked }))}
                  className="mt-1 h-4 w-4 shrink-0 accent-amber-400"
                />
                <span>
                  <span className="block text-sm font-semibold text-white">Invented activity (FOMO style)</span>
                  <span className="mt-1 block text-xs leading-relaxed text-gray-400">
                    Made up in the visitor&rsquo;s browser: names that change every 1.5 seconds, &ldquo;booked 3 minutes ago&rdquo;,
                    &ldquo;2 MMA schools in Dallas are viewing this&rdquo;, schools that booked in the last week. Their town and
                    state come from their IP, so the lines look local. <strong className="text-amber-200">None of it is real</strong>:
                    no visitor, booking, school or call described exists.
                  </span>
                  <span className="mt-2 block text-xs leading-relaxed text-amber-200/90">
                    Fake demand claims can be illegal advertising in the US (FTC 16 CFR Part 255) and the UK (CAP Code).
                    Untick this, or set <span className="font-mono">MATBOSS_SYNTHETIC_PROOF=off</span> in the site environment,
                    to show only real bookings and real viewers. Details in ADMIN-GUIDE.md.
                  </span>
                </span>
              </label>

              {/* How heavy the availability fog is. Only affects the FOMO style. */}
              <div className="mt-3 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
                <label className="block text-xs text-gray-400">
                  Times shown as taken ({draft.fog_density_percent}%)
                  <input
                    type="range" min={40} max={95} step={5}
                    value={draft.fog_density_percent}
                    onChange={(e) => update((c) => ({ ...c, fog_density_percent: Number(e.target.value) }))}
                    className="mt-2 w-full accent-amber-400"
                  />
                  <span className="mt-1 block text-[11px] leading-relaxed text-gray-500">
                    Higher means a busier-looking, scarcer week. Affects every day.
                  </span>
                </label>
                <label className="block text-xs text-gray-400">
                  Times kept genuinely open each day
                  <input
                    type="number" min={1} max={6} inputMode="numeric"
                    value={draft.fog_min_available}
                    onChange={(e) => update((c) => ({ ...c, fog_min_available: e.target.value === '' ? ('' as unknown as number) : Number(e.target.value) }))}
                    className={`${field} mt-2 w-full`}
                  />
                  <span className="mt-1 block text-[11px] leading-relaxed text-gray-500">
                    Your schedule has about 8&ndash;10 times a day. Keep at least this many
                    bookable, or a day can look broken instead of busy.
                  </span>
                </label>
              </div>
            </section>

            {/* Weekly hours */}
            <section className={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={`${kicker} text-gray-400`}>Weekly hours · {describeTimeZone(draft.timezone, now).shortName}</p>
                <button type="button" className={linkButton} onClick={copyMondayToWeekdays}>Copy Monday to Tue–Fri</button>
              </div>
              <ul className="mt-3 divide-y divide-white/5">
                {WEEK.map(({ key, label }) => {
                  const day = draft.weekly_schedule[key];
                  return (
                    <li key={key} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start">
                      <label className="flex w-36 shrink-0 items-center gap-3 pt-2 text-sm">
                        <input
                          type="checkbox"
                          checked={day.enabled}
                          onChange={(e) => updateDay(key, (d) => ({
                            enabled: e.target.checked,
                            blocks: e.target.checked && d.blocks.length === 0 ? [nextBlock([])] : d.blocks,
                          }))}
                          className="h-4 w-4 accent-dojo-red"
                        />
                        <span className={day.enabled ? 'text-white' : 'text-gray-500'}>{label}</span>
                      </label>
                      <div className="flex-1 space-y-2">
                        {!day.enabled && <p className="pt-2 text-xs text-gray-600">Closed</p>}
                        {day.enabled && day.blocks.map((block, index) => (
                          <div key={index} className="flex flex-wrap items-center gap-2">
                            <input
                              type="time" step={300} aria-label={`${label} block ${index + 1} start`}
                              value={block.start}
                              onChange={(e) => updateDay(key, (d) => ({ ...d, blocks: d.blocks.map((b, i) => (i === index ? { ...b, start: e.target.value } : b)) }))}
                              className={`${field} w-[7.25rem]`}
                            />
                            <span className="text-gray-500">to</span>
                            <input
                              type="time" step={300} aria-label={`${label} block ${index + 1} end`}
                              value={toEndInput(block.end)}
                              onChange={(e) => updateDay(key, (d) => ({ ...d, blocks: d.blocks.map((b, i) => (i === index ? { ...b, end: fromEndInput(e.target.value) } : b)) }))}
                              className={`${field} w-[7.25rem]`}
                            />
                            <button
                              type="button" aria-label={`Remove ${label} block ${index + 1}`}
                              onClick={() => updateDay(key, (d) => {
                                const blocks = d.blocks.filter((_, i) => i !== index);
                                return { enabled: blocks.length > 0, blocks };
                              })}
                              className="rounded-lg px-2 py-1 text-gray-500 transition-colors hover:text-red-300"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                        {day.enabled && (
                          <button type="button" className={linkButton} onClick={() => updateDay(key, (d) => ({ ...d, blocks: [...d.blocks, nextBlock(d.blocks)] }))}>
                            + Add hours
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-[11px] text-gray-600">An end time of 00:00 means midnight.</p>
            </section>

            {/* Blackout dates */}
            <section className={card}>
              <p className={`${kicker} text-gray-400`}>Blackout dates</p>
              <p className="mt-1 text-xs text-gray-500">No calls on these days ({draft.timezone.replace(/_/g, ' ')} dates).</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label htmlFor="new-blackout" className="sr-only">Add a blackout date</label>
                <input id="new-blackout" type="date" value={newBlackout} min={today} onChange={(e) => setNewBlackout(e.target.value)} className={field} />
                <button type="button" className={secondaryButton} onClick={addBlackout} disabled={!newBlackout}>Add date</button>
                {draft.blackout_dates.some((date) => date < today) && (
                  <button type="button" className={linkButton} onClick={() => update((c) => ({ ...c, blackout_dates: c.blackout_dates.filter((d) => d >= today) }))}>
                    Remove past dates
                  </button>
                )}
              </div>
              {draft.blackout_dates.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {draft.blackout_dates.map((date) => (
                    <li key={date} className={`flex items-center gap-2 rounded-full border border-white/10 bg-black/25 py-1 pl-3 pr-1 text-xs ${date < today ? 'text-gray-600' : 'text-gray-200'}`}>
                      {formatDateLabel(date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                      <button
                        type="button" aria-label={`Remove ${date}`}
                        onClick={() => update((c) => ({ ...c, blackout_dates: c.blackout_dates.filter((d) => d !== date) }))}
                        className="rounded-full px-2 py-0.5 text-gray-500 hover:text-red-300"
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Preview */}
            <section className={`${card} border-dojo-gold/20`}>
              <p className={`${kicker} text-dojo-gold`}>What visitors see</p>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-gray-400">
                  <span className="shrink-0">A visitor in</span>
                  <select value={viewerZone} onChange={(e) => setViewerZone(e.target.value)} className={`${field} min-w-0 flex-1`}>
                    {viewerZones.map((zone) => <option key={zone} value={zone}>{zoneLabel(zone, now)}</option>)}
                  </select>
                </label>
                <div className="flex rounded-xl border border-white/10 p-0.5 text-xs">
                  {[7, 14].map((days) => (
                    <button
                      key={days} type="button" onClick={() => setPreviewDays(days)}
                      className={`rounded-lg px-3 py-1.5 ${previewDays === days ? 'bg-white/10 text-white' : 'text-gray-500'}`}
                    >
                      Next {days} days
                    </button>
                  ))}
                </div>
              </div>
              {!preview && <p className="mt-4 text-sm text-red-300">Fix the error below to see the preview.</p>}
              {preview && (
                <>
                  <p className="mt-4 text-sm text-gray-300">
                    <span className="font-heading text-2xl text-white">{preview.total}</span> open slots, shown in{' '}
                    {describeTimeZone(viewerZone, now).longName}. Slots within {draft.min_notice_hours} {Number(draft.min_notice_hours) === 1 ? 'hour' : 'hours'} of now are hidden.
                  </p>
                  {preview.days.length === 0 && <p className="mt-3 text-sm text-gray-500">No open slots in this period.</p>}
                  <ul className="mt-3 space-y-2">
                    {preview.days.map(([date, times]) => (
                      <li key={date} className="rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
                        <p className="text-xs font-medium text-gray-300">
                          {formatDateLabel(date, { weekday: 'long', month: 'short', day: 'numeric' })}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-gray-500">{times.join(' · ')}</p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <button
              type="button"
              className={linkButton}
              onClick={() => { update(() => stored.defaults); setZoneSwitch(null); }}
            >
              Load the default schedule (availability-config.json)
            </button>
          </div>
        )}
      </main>

      {draft && stored && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-dojo-black/95 px-4 py-3 backdrop-blur-xl">
          <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 text-xs" role="status">
              {parsed && !parsed.ok && <span className="text-red-300">{parsed.error}</span>}
              {parsed?.ok && message && <span className={message.tone === 'ok' ? 'text-green-300' : 'text-red-300'}>{message.text}</span>}
              {parsed?.ok && !message && (
                <span className="text-gray-400">
                  {dirty ? 'Unsaved changes.' : stored.saved && stored.updatedAt
                    ? `Saved ${new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(stored.updatedAt))}.`
                    : 'Using the default schedule. Save to make it yours.'}
                  {!stored.canSave && ' Saving needs the database to be configured.'}
                </span>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button" className={secondaryButton} disabled={!dirty || saving}
                onClick={() => { setDraft(stored.config); setZoneSwitch(null); setMessage(null); }}
              >
                Discard
              </button>
              <button type="button" className={primaryButton} disabled={!dirty || saving || !parsed?.ok || !stored.canSave} onClick={save}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
