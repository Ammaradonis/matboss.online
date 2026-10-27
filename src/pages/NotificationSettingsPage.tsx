import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AdminShell, card, ConfirmButton, errorText, field, kicker, primaryButton, quietButton, secondaryButton, useNotice } from '../components/admin/AdminUi';
import { notificationsRequest, type HolidayPreview, type SettingsPayload } from '../lib/notificationsApi';
import {
  CATEGORIES, CATEGORY_LABELS, DELIVERY_LABELS, DELIVERY_MODES, describeOffset, HOLIDAY_TYPE_LABELS, HOLIDAY_TYPES,
  parseNotificationSettings, SEVERITIES, SEVERITY_LABELS, SHOPPING_REGION_LABELS, SHOPPING_REGIONS, VIENNA_CALENDAR,
  type DeliveryMode, type HolidayCalendarConfig, type HolidayType, type NotificationSettings, type Severity, type ShoppingRegion,
} from '../lib/notificationModel';

// /admin/notification-settings: how each kind of alert reaches the phone,
// quiet hours, the daily digest, escalation, limits, call and watch-window
// reminders, holiday calendars, email fallback and lock-screen privacy.

const OFFSET_CHOICES = [10080, 2880, 1440, 720, 240, 120, 60, 30, 15, 10, 5];
const label = 'text-xs text-gray-400';

function Section({ title, kickerText, children }: { title: string; kickerText: string; children: ReactNode }) {
  return (
    <section className={card}>
      <p className={`${kicker} text-dojo-gold`}>{kickerText}</p>
      <h2 className="mt-2 font-heading text-2xl tracking-wide sm:text-3xl">{title}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function OffsetsEditor({ offsets, onChange, what }: { offsets: number[]; onChange: (next: number[]) => void; what: string }) {
  const [adding, setAdding] = useState('');
  return (
    <div>
      <ul className="flex flex-wrap gap-2">
        {offsets.map((offset) => (
          <li key={offset} className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] py-1 pl-3 pr-1 text-xs text-gray-200">
            {describeOffset(offset)} before
            <button type="button" aria-label={`Remove the ${describeOffset(offset)} reminder`} className="rounded-full px-2 text-gray-400 hover:text-red-300"
              onClick={() => onChange(offsets.filter((o) => o !== offset))}>×</button>
          </li>
        ))}
        {offsets.length === 0 && <li className="text-xs text-gray-500">No {what} reminders.</li>}
      </ul>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className={label}>
          Add a reminder
          <select className={`${field} mt-1`} value={adding} onChange={(e) => setAdding(e.target.value)}>
            <option value="">Choose…</option>
            {OFFSET_CHOICES.filter((o) => !offsets.includes(o)).map((o) => <option key={o} value={o}>{describeOffset(o)} before</option>)}
          </select>
        </label>
        <button type="button" className={quietButton} disabled={!adding || offsets.length >= 6}
          onClick={() => { onChange([...offsets, Number(adding)].sort((a, b) => b - a)); setAdding(''); }}>Add</button>
      </div>
    </div>
  );
}

function CalendarEditor({ calendar, countries, onChange, onRemove }: {
  calendar: HolidayCalendarConfig; countries: { code: string; name: string }[];
  onChange: (next: HolidayCalendarConfig) => void; onRemove: () => void;
}) {
  const [states, setStates] = useState<{ code: string; name: string }[]>([]);
  const [preview, setPreview] = useState<HolidayPreview | null>(null);
  const [previewError, setPreviewError] = useState('');
  useEffect(() => {
    let active = true;
    notificationsRequest<{ states: { code: string; name: string }[] }>('holiday-states', { country: calendar.country })
      .then((r) => active && setStates(r.states)).catch(() => active && setStates([]));
    return () => { active = false; };
  }, [calendar.country]);
  const set = <K extends keyof HolidayCalendarConfig>(key: K, value: HolidayCalendarConfig[K]) => onChange({ ...calendar, [key]: value });
  const toggleType = (type: HolidayType) => set('types', calendar.types.includes(type) ? calendar.types.filter((t) => t !== type) : [...calendar.types, type]);
  const showPreview = async () => {
    setPreviewError('');
    try {
      setPreview(await notificationsRequest<HolidayPreview>('holiday-preview', { calendar }));
    } catch (err) {
      setPreviewError(errorText(err));
    }
  };
  return (
    <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className={label}>
          Country
          <select className={`${field} mt-1`} value={calendar.country} onChange={(e) => onChange({ ...calendar, country: e.target.value, region: '' })}>
            {countries.length === 0 && <option value={calendar.country}>{calendar.country}</option>}
            {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </label>
        <label className={label}>
          State or region
          <select className={`${field} mt-1`} value={calendar.region} onChange={(e) => set('region', e.target.value)}>
            <option value="">Whole country</option>
            {states.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
          </select>
        </label>
        <label className={label}>Name<input className={`${field} mt-1`} value={calendar.label} maxLength={60} onChange={(e) => set('label', e.target.value)} /></label>
        <label className={label}>Remind this many days before<input type="number" min={0} max={60} className={`${field} mt-1`} value={calendar.daysAhead} onChange={(e) => set('daysAhead', Number(e.target.value))} /></label>
        <label className={label}>At (local time)<input type="time" className={`${field} mt-1`} value={calendar.sendAt} onChange={(e) => set('sendAt', e.target.value)} /></label>
        <label className={label}>Last holiday to remind about (optional)<input type="date" className={`${field} mt-1`} value={calendar.until ?? ''} onChange={(e) => set('until', e.target.value || null)} /></label>
      </div>
      <fieldset className="mt-3">
        <legend className={label}>Include</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {HOLIDAY_TYPES.map((type) => (
            <label key={type} className="flex items-center gap-2 text-sm text-gray-200">
              <input type="checkbox" checked={calendar.types.includes(type)} onChange={() => toggleType(type)} />
              {HOLIDAY_TYPE_LABELS[type]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        <label className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" checked={calendar.skipSundays} onChange={(e) => set('skipSundays', e.target.checked)} />No reminders for, or on, Sundays</label>
        <label className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" checked={calendar.enabled} onChange={(e) => set('enabled', e.target.checked)} />On</label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={quietButton} onClick={() => void showPreview()}>Preview</button>
        <ConfirmButton label="Remove calendar" title="Remove this holiday calendar?" confirmLabel="Remove" onConfirm={onRemove}
          message="Its reminders stop once you save. Reminders already sent stay in the notification center." />
      </div>
      {previewError && <p className="mt-2 text-xs text-red-300">{previewError}</p>}
      {preview && (
        <div className="mt-3 text-xs">
          <p className="text-gray-500">Times in {preview.timeZone.replace(/_/g, ' ')}. Reminder dates follow your settings above.</p>
          <ul className="mt-1 divide-y divide-white/5">
            {preview.holidays.map((h) => (
              <li key={`${h.date}-${h.name}`} className="flex flex-wrap gap-x-3 py-1">
                <span className="w-24 font-mono text-dojo-gold">{h.date}</span>
                <span className="text-gray-200">{h.name}{h.localName !== h.name ? ` · ${h.localName}` : ''}</span>
                <span className="text-gray-500">{h.sunday ? 'Sunday: no reminder' : `reminder ${h.remindOn}`}{h.note ? ` · ${h.note}` : ''}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Settings() {
  const [payload, setPayload] = useState<SettingsPayload | null>(null);
  const [draft, setDraft] = useState<NotificationSettings | null>(null);
  const [countries, setCountries] = useState<{ code: string; name: string }[]>([]);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const { setNotice, view } = useNotice();
  const zones = useMemo(() => (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [], []);

  const load = useCallback(async () => {
    try {
      const result = await notificationsRequest<SettingsPayload>('settings');
      setPayload(result);
      setDraft(result.settings);
    } catch (err) {
      setLoadError(errorText(err));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    notificationsRequest<{ countries: { code: string; name: string }[] }>('holiday-countries').then((r) => setCountries(r.countries)).catch(() => {});
  }, []);

  if (loadError) return <p className="text-sm text-red-300">{loadError}</p>;
  if (!draft || !payload) return <p className="text-sm text-gray-500" role="status">Loading settings…</p>;

  const update = <K extends keyof NotificationSettings>(key: K, value: NotificationSettings[K]) => setDraft({ ...draft, [key]: value });
  const dirty = JSON.stringify(draft) !== JSON.stringify(payload.settings);
  const save = async () => {
    const parsed = parseNotificationSettings(draft);
    if (!parsed.ok) {
      setNotice({ tone: 'error', text: parsed.error });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const result = await notificationsRequest<SettingsPayload>('save-settings', { settings: parsed.settings });
      setPayload(result);
      setDraft(result.settings);
      setNotice({ tone: 'ok', text: 'Saved. The new settings apply to the next alert.' });
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <section className={card}>
        <p className={`${kicker} text-dojo-gold`}>Alert settings</p>
        <h1 className="mt-2 font-heading text-4xl tracking-wide sm:text-5xl">What reaches your phone, and when.</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-400">
          Every alert is kept in the notification center. These settings decide which ones also ping the phone, which wait for
          the daily digest, and which stay in the app. {payload.saved ? `Last saved ${new Date(payload.updatedAt!).toLocaleString('en-US')}.` : 'Using the defaults.'}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className={label}>
            Your time zone
            <select className={`${field} mt-1`} value={draft.timeZone} onChange={(e) => update('timeZone', e.target.value)}>
              {(zones.length ? zones : [draft.timeZone]).map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
            </select>
          </label>
          <label className={label}>
            On the lock screen
            <select className={`${field} mt-1`} value={draft.lockScreen} onChange={(e) => update('lockScreen', e.target.value as NotificationSettings['lockScreen'])}>
              <option value="private">No names or customer details (recommended)</option>
              <option value="detailed">Full details</option>
            </select>
          </label>
          <label className={label}>
            Your shopping region (for Apple & Samsung)
            <select className={`${field} mt-1`} value={draft.shoppingRegion} onChange={(e) => update('shoppingRegion', e.target.value as ShoppingRegion)}>
              {SHOPPING_REGIONS.map((r) => <option key={r} value={r}>{SHOPPING_REGION_LABELS[r]}</option>)}
            </select>
          </label>
        </div>
      </section>

      <Section kickerText="Routing" title="Each kind of alert.">
        <ul className="divide-y divide-white/5">
          <li className="hidden grid-cols-[1fr_14rem_12rem] gap-3 pb-2 text-xs text-gray-500 md:grid">
            <span>Category</span><span>Delivery</span><span>Only from severity</span>
          </li>
          {CATEGORIES.map((category) => (
            <li key={category} className="grid grid-cols-2 gap-2 py-3 md:grid-cols-[1fr_14rem_12rem] md:items-center md:gap-3">
              <span className="col-span-2 text-sm text-gray-200 md:col-span-1">{CATEGORY_LABELS[category]}</span>
              <select aria-label={`${CATEGORY_LABELS[category]} delivery`} className={field} value={draft.categories[category].delivery}
                onChange={(e) => update('categories', { ...draft.categories, [category]: { ...draft.categories[category], delivery: e.target.value as DeliveryMode } })}>
                {DELIVERY_MODES.map((mode) => <option key={mode} value={mode}>{DELIVERY_LABELS[mode]}</option>)}
              </select>
              <select aria-label={`${CATEGORY_LABELS[category]} minimum severity`} className={field} value={draft.categories[category].minSeverity}
                onChange={(e) => update('categories', { ...draft.categories, [category]: { ...draft.categories[category], minSeverity: e.target.value as Severity } })}>
                {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABELS[s]} and up</option>)}
              </select>
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-500">Critical alerts, such as a preorder opening on an official page, always push right away, even for categories set to the digest.</p>
      </Section>

      <Section kickerText="Timing" title="Quiet hours, digest and repeats.">
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="flex items-center gap-2 text-sm text-gray-200 sm:col-span-4">
            <input type="checkbox" checked={draft.quietHours.enabled} onChange={(e) => update('quietHours', { ...draft.quietHours, enabled: e.target.checked })} />
            Quiet hours: hold alerts and send them when the quiet hours end
          </label>
          <label className={label}>From<input type="time" className={`${field} mt-1`} value={draft.quietHours.start} onChange={(e) => update('quietHours', { ...draft.quietHours, start: e.target.value })} /></label>
          <label className={label}>Until<input type="time" className={`${field} mt-1`} value={draft.quietHours.end} onChange={(e) => update('quietHours', { ...draft.quietHours, end: e.target.value })} /></label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-gray-200 sm:col-span-2">
            <input type="checkbox" checked={draft.quietHours.allowCritical} onChange={(e) => update('quietHours', { ...draft.quietHours, allowCritical: e.target.checked })} />
            Critical alerts still come through
          </label>
          <label className={label}>Daily digest at<input type="time" className={`${field} mt-1`} value={draft.digest.time} onChange={(e) => update('digest', { time: e.target.value })} /></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="flex items-center gap-2 text-sm text-gray-200 sm:col-span-4">
            <input type="checkbox" checked={draft.escalation.enabled} onChange={(e) => update('escalation', { ...draft.escalation, enabled: e.target.checked })} />
            Repeat important alerts until you open or acknowledge them
          </label>
          <label className={label}>
            For
            <select className={`${field} mt-1`} value={draft.escalation.minSeverity} onChange={(e) => update('escalation', { ...draft.escalation, minSeverity: e.target.value as Severity })}>
              {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABELS[s]} and up</option>)}
            </select>
          </label>
          <label className={label}>Every (minutes)<input type="number" min={5} max={1440} className={`${field} mt-1`} value={draft.escalation.afterMinutes} onChange={(e) => update('escalation', { ...draft.escalation, afterMinutes: Number(e.target.value) })} /></label>
          <label className={label}>At most (times)<input type="number" min={1} max={5} className={`${field} mt-1`} value={draft.escalation.maxRepeats} onChange={(e) => update('escalation', { ...draft.escalation, maxRepeats: Number(e.target.value) })} /></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={label}>Alerts per source per hour<input type="number" min={1} max={60} className={`${field} mt-1`} value={draft.limits.perSourcePerHour} onChange={(e) => update('limits', { ...draft.limits, perSourcePerHour: Number(e.target.value) })} /></label>
          <label className={label}>Cooldown before an updated alert pushes again (minutes)<input type="number" min={0} max={1440} className={`${field} mt-1`} value={draft.limits.cooldownMinutes} onChange={(e) => update('limits', { ...draft.limits, cooldownMinutes: Number(e.target.value) })} /></label>
          <label className={label}>Treat repeats as one alert for (days)<input type="number" min={1} max={90} className={`${field} mt-1`} value={draft.limits.dedupeDays} onChange={(e) => update('limits', { ...draft.limits, dedupeDays: Number(e.target.value) })} /></label>
        </div>
      </Section>

      <Section kickerText="Reminders" title="Calls and watch windows.">
        <label className="flex items-center gap-2 text-sm text-gray-200">
          <input type="checkbox" checked={draft.meetingReminders.enabled} onChange={(e) => update('meetingReminders', { ...draft.meetingReminders, enabled: e.target.checked })} />
          Remind me before booked calls
        </label>
        <OffsetsEditor what="call" offsets={draft.meetingReminders.offsets} onChange={(offsets) => update('meetingReminders', { ...draft.meetingReminders, offsets })} />
        <label className="flex items-center gap-2 text-sm text-gray-200">
          <input type="checkbox" checked={draft.watchReminders.enabled} onChange={(e) => update('watchReminders', { ...draft.watchReminders, enabled: e.target.checked })} />
          Remind me before confirmed preorder and launch windows
        </label>
        <OffsetsEditor what="watch window" offsets={draft.watchReminders.offsets} onChange={(offsets) => update('watchReminders', { ...draft.watchReminders, offsets })} />
      </Section>

      <Section kickerText="Holidays" title="Holiday calendars.">
        <p className="text-xs leading-relaxed text-gray-500">
          Dates come from the {payload.holidayData.name} library ({payload.holidayData.version}), maintained open data updated with
          each release. Regional rules can lag a change in law, and one-off holidays may be missing, so check anything that
          matters against an official source. Reminders are keyed by calendar, date and holiday, so a data update never
          sends one twice.
        </p>
        {draft.holidays.map((calendar, index) => (
          <CalendarEditor key={`${calendar.id}-${index}`} calendar={calendar} countries={countries}
            onChange={(next) => update('holidays', draft.holidays.map((c, i) => (i === index ? { ...next, id: `${next.country}${next.region ? `-${next.region}` : ''}` } : c)))}
            onRemove={() => update('holidays', draft.holidays.filter((_, i) => i !== index))} />
        ))}
        <button type="button" className={secondaryButton} disabled={draft.holidays.length >= 6}
          onClick={() => update('holidays', [...draft.holidays, { ...VIENNA_CALENDAR, id: 'DE', country: 'DE', region: '', label: 'Germany', types: ['public'], until: null }])}>
          Add a calendar
        </button>
      </Section>

      <Section kickerText="Fallback" title="Email when the phone misses one.">
        <label className="flex items-center gap-2 text-sm text-gray-200">
          <input type="checkbox" checked={draft.email.enabled} onChange={(e) => update('email', { ...draft.email, enabled: e.target.checked })} />
          Email important alerts that reached no phone
        </label>
        <label className={`${label} block max-w-xs`}>
          From severity
          <select className={`${field} mt-1`} value={draft.email.minSeverity} onChange={(e) => update('email', { ...draft.email, minSeverity: e.target.value as Severity })}>
            {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABELS[s]} and up</option>)}
          </select>
        </label>
        <p className={`text-xs ${payload.emailConfigured ? 'text-green-300' : 'text-amber-200'}`}>
          {payload.emailConfigured
            ? 'Email is configured on the server.'
            : 'Not configured yet: set ADMIN_ALERT_EMAIL (where to send) in Netlify, next to the existing Resend or SMTP settings.'}
        </p>
      </Section>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-dojo-black/90 p-3 backdrop-blur-xl">
        <button type="button" className={primaryButton} disabled={!dirty || saving || !payload.canSave} onClick={() => void save()}>
          {saving ? 'Saving…' : dirty ? 'Save settings' : 'Saved'}
        </button>
        <button type="button" className={quietButton} disabled={!dirty || saving} onClick={() => setDraft(payload.settings)}>Undo changes</button>
        <ConfirmButton label="Back to defaults" title="Go back to the default settings?" confirmLabel="Use defaults"
          message="This fills in the defaults (Vienna holidays until 2028, reminders a day, an hour and 15 minutes before calls, website changes in the digest). Nothing is saved until you press Save."
          onConfirm={() => setDraft(payload.defaults)} />
        {view}
      </div>
    </div>
  );
}

export default function NotificationSettingsPage() {
  return (
    <AdminShell title="Admin - Alert settings" description="MatBoss admin notification settings." canonical="/admin/notification-settings">
      {() => <Settings />}
    </AdminShell>
  );
}
