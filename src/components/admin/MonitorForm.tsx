import { useMemo, useState } from 'react';
import { errorText, field, primaryButton, quietButton, secondaryButton } from './AdminUi';
import { monitorsRequest } from '../../lib/notificationsApi';
import {
  DEFAULT_MONITOR_OPTIONS, DEFAULT_MONITOR_ROUTING, MONITOR_CATEGORIES, parseMonitorInput, type MonitorInput,
} from '../../lib/monitorModel';
import { CATEGORY_LABELS, SEVERITIES, SEVERITY_LABELS, SHOPPING_REGIONS, SHOPPING_REGION_LABELS } from '../../lib/notificationModel';

// Adding or editing a website monitor, with a dry run ("Test") that fetches the
// page and shows what MatBoss reads from it before anything is saved.

export const BLANK_MONITOR: MonitorInput = {
  name: '', url: '', kind: 'auto', brand: 'other', official: true, category: 'website_change', purpose: '',
  region: 'AT', language: 'de-AT', currency: 'EUR', timeZone: 'Europe/Vienna', enabled: true, intervalMinutes: 60,
  adaptive: true, mode: 'auto', selector: null, options: DEFAULT_MONITOR_OPTIONS, routing: DEFAULT_MONITOR_ROUTING,
};

const INTERVALS = [15, 30, 60, 120, 360, 720, 1440];
const intervalLabel = (m: number) => (m < 60 ? `${m} minutes` : m < 1440 ? `${m / 60} hour${m === 60 ? '' : 's'}` : 'day');

interface Preview {
  outcome: string;
  status?: number;
  error?: string | null;
  kind?: 'page' | 'feed';
  title?: string;
  finalUrl?: string;
  durationMs?: number;
  bytes?: number;
  truncated?: boolean;
  section?: string;
  selectorMatched?: boolean | null;
  lineCount?: number;
  sampleLines?: string[];
  availability?: string;
  products?: { name: string; price: number | null; currency: string | null; availability: string | null; source: string }[];
  ctas?: { kind: string; label: string }[];
  prices?: { price: string; context: string }[];
  dates?: { kind: string; date: string; time: string | null; text: string }[];
  promos?: string[];
  links?: { path: string; label: string }[];
  items?: { title: string; publishedAt: string | null; link: string | null }[];
}

function PreviewView({ preview }: { preview: Preview }) {
  if (preview.outcome !== 'ok') {
    return <p className="text-sm text-red-300">Could not read the page ({preview.outcome}{preview.status ? `, HTTP ${preview.status}` : ''}): {preview.error}</p>;
  }
  const list = (title: string, items: string[]) => items.length > 0 && (
    <div>
      <p className="font-mono uppercase tracking-[0.2em] text-gray-500">{title}</p>
      <ul className="mt-1 space-y-0.5">{items.map((item, i) => <li key={i} className="break-words">{item}</li>)}</ul>
    </div>
  );
  return (
    <div className="space-y-3 text-xs text-gray-300">
      <p className="text-sm text-white">
        {preview.kind === 'feed' ? 'Feed' : 'Page'}: {preview.title || 'untitled'}
        <span className="ml-2 text-gray-500">{Math.round((preview.bytes ?? 0) / 1024)} KB in {preview.durationMs} ms{preview.truncated ? ' (cut at 3 MB)' : ''}</span>
      </p>
      {preview.kind === 'feed'
        ? list('Latest posts', (preview.items ?? []).map((item) => `${item.publishedAt ? `${item.publishedAt.slice(0, 10)} · ` : ''}${item.title}`))
        : (
          <>
            <p>
              Watching the {preview.section === 'selector' ? 'selected section' : preview.section === 'main' ? 'main content' : 'whole page'}
              {preview.selectorMatched === false && <span className="text-red-300"> (the selector matched nothing)</span>}
              {' '}· {preview.lineCount} lines · availability: {preview.availability?.replace('_', ' ')}
            </p>
            {list('Products', (preview.products ?? []).map((p) => `${p.name}${p.price ? ` · ${p.currency} ${p.price}` : ''}${p.availability ? ` · ${p.availability.replace('_', ' ')}` : ''}`))}
            {list('Buttons', (preview.ctas ?? []).map((c) => `${c.kind.replace('_', ' ')}: ${c.label}`))}
            {list('Prices', (preview.prices ?? []).map((p) => `${p.price} · ${p.context}`))}
            {list('Dates', (preview.dates ?? []).map((d) => `${d.kind}: ${d.date}${d.time ? ` ${d.time}` : ''} · ${d.text}`))}
            {list('Offer wording', preview.promos ?? [])}
            {list('Product links', (preview.links ?? []).map((l) => `${l.label} → ${l.path}`))}
            {list('Text it starts with', preview.sampleLines ?? [])}
          </>
        )}
    </div>
  );
}

export default function MonitorForm({ initial, onSave, onCancel, saving }: {
  initial: MonitorInput; onSave: (input: MonitorInput) => Promise<void>; onCancel: () => void; saving: boolean;
}) {
  const [form, setForm] = useState<MonitorInput>(initial);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [testing, setTesting] = useState(false);
  const zones = useMemo(() => (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [], []);
  const set = <K extends keyof MonitorInput>(key: K, value: MonitorInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setOption = <K extends keyof MonitorInput['options']>(key: K, value: MonitorInput['options'][K]) => setForm((f) => ({ ...f, options: { ...f.options, [key]: value } }));
  const setRouting = <K extends keyof MonitorInput['routing']>(key: K, value: MonitorInput['routing'][K]) => setForm((f) => ({ ...f, routing: { ...f.routing, [key]: value } }));

  const validated = () => {
    const parsed = parseMonitorInput(form);
    if (!parsed.ok) {
      setError(parsed.error);
      return null;
    }
    setError('');
    return parsed.monitor;
  };

  const test = async () => {
    const monitor = validated();
    if (!monitor) return;
    setTesting(true);
    setPreview(null);
    try {
      setPreview((await monitorsRequest<{ preview: Preview }>('test', { monitor })).preview);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    const monitor = validated();
    if (!monitor) return;
    try {
      await onSave(monitor);
    } catch (err) {
      setError(errorText(err));
    }
  };

  const label = 'text-xs text-gray-400';
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>Name<input className={`${field} mt-1`} value={form.name} maxLength={80} required onChange={(e) => set('name', e.target.value)} /></label>
        <label className={label}>Page or feed address<input className={`${field} mt-1`} type="url" inputMode="url" placeholder="https://www.apple.com/at/…" value={form.url} required onChange={(e) => set('url', e.target.value)} /></label>
        <label className={label}>
          Manufacturer
          <select className={`${field} mt-1`} value={form.brand} onChange={(e) => set('brand', e.target.value as MonitorInput['brand'])}>
            <option value="apple">Apple</option><option value="samsung">Samsung</option><option value="other">Other</option>
          </select>
        </label>
        <label className={label}>
          Category of its alerts
          <select className={`${field} mt-1`} value={form.category} onChange={(e) => set('category', e.target.value as MonitorInput['category'])}>
            {MONITOR_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-200 sm:col-span-2">
          <input type="checkbox" checked={form.official} onChange={(e) => set('official', e.target.checked)} />
          Official manufacturer source (alerts from other sources are labelled unverified and never critical)
        </label>
        <label className={`${label} sm:col-span-2`}>Purpose (optional)<input className={`${field} mt-1`} value={form.purpose} maxLength={200} onChange={(e) => set('purpose', e.target.value)} /></label>
        <label className={label}>
          Region
          <select className={`${field} mt-1`} value={form.region ?? ''} onChange={(e) => set('region', e.target.value || null)}>
            <option value="">Global / none</option>
            {SHOPPING_REGIONS.map((r) => <option key={r} value={r}>{SHOPPING_REGION_LABELS[r]} ({r})</option>)}
          </select>
        </label>
        <label className={label}>Language<input className={`${field} mt-1`} placeholder="de-AT" value={form.language ?? ''} onChange={(e) => set('language', e.target.value || null)} /></label>
        <label className={label}>Currency<input className={`${field} mt-1`} placeholder="EUR" value={form.currency ?? ''} onChange={(e) => set('currency', e.target.value.toUpperCase() || null)} /></label>
        <label className={label}>
          Time zone for dates on the page
          <input className={`${field} mt-1`} list="monitor-zones" placeholder="Europe/Vienna" value={form.timeZone ?? ''} onChange={(e) => set('timeZone', e.target.value || null)} />
          <datalist id="monitor-zones">{zones.map((z) => <option key={z} value={z} />)}</datalist>
        </label>
        <label className={label}>
          Check every
          <select className={`${field} mt-1`} value={form.intervalMinutes} onChange={(e) => set('intervalMinutes', Number(e.target.value))}>
            {INTERVALS.map((m) => <option key={m} value={m}>{intervalLabel(m)}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-gray-200">
          <input type="checkbox" checked={form.adaptive} onChange={(e) => set('adaptive', e.target.checked)} />
          Check less often while nothing changes
        </label>
        <label className={label}>
          What to watch
          <select className={`${field} mt-1`} value={form.mode} onChange={(e) => set('mode', e.target.value as MonitorInput['mode'])}>
            <option value="auto">Main content (recommended)</option>
            <option value="full">The whole page</option>
            <option value="section">One section (CSS selector)</option>
          </select>
        </label>
        {form.mode === 'section' && (
          <label className={label}>CSS selector<input className={`${field} mt-1 font-mono`} placeholder="#content .offers" value={form.selector ?? ''} onChange={(e) => set('selector', e.target.value || null)} /></label>
        )}
      </div>

      <details className="rounded-2xl border border-white/10 bg-black/20 p-4">
        <summary className="cursor-pointer text-sm text-gray-200">What counts as a change</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className={label}>Only alert when it mentions (comma-separated)<input className={`${field} mt-1`} placeholder="iPhone, Galaxy S" value={form.options.includeKeywords.join(', ')} onChange={(e) => setOption('includeKeywords', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} /></label>
          <label className={label}>Never alert when it mentions<input className={`${field} mt-1`} placeholder="Zubehör" value={form.options.excludeKeywords.join(', ')} onChange={(e) => setOption('excludeKeywords', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} /></label>
          <label className={`${label} sm:col-span-2`}>
            Text to ignore (regular expressions, one per line)
            <textarea className={`${field} mt-1 font-mono`} rows={3} placeholder={'Noch \\d+ Stunden'} value={form.options.ignorePatterns.join('\n')} onChange={(e) => setOption('ignorePatterns', e.target.value.split('\n').map((s) => s.trim()).filter(Boolean))} />
          </label>
          <label className={label}>Minimum new text for a plain text change (characters)<input type="number" min={10} max={5000} className={`${field} mt-1`} value={form.options.minChangeChars} onChange={(e) => setOption('minChangeChars', Number(e.target.value))} /></label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-gray-200">
            <input type="checkbox" checked={form.options.trackLinks} onChange={(e) => setOption('trackLinks', e.target.checked)} />
            Report every new link on the site, not just product pages
          </label>
        </div>
      </details>

      <details className="rounded-2xl border border-white/10 bg-black/20 p-4">
        <summary className="cursor-pointer text-sm text-gray-200">How its alerts are delivered</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className={label}>
            Severity
            <select className={`${field} mt-1`} value={form.routing.severity ?? ''} onChange={(e) => setRouting('severity', (e.target.value || null) as MonitorInput['routing']['severity'])}>
              <option value="">Decided per finding (recommended)</option>
              {SEVERITIES.map((s) => <option key={s} value={s}>Always {SEVERITY_LABELS[s].toLowerCase()}</option>)}
            </select>
          </label>
          <label className={label}>
            Phone alerts
            <select className={`${field} mt-1`} value={form.routing.push} onChange={(e) => setRouting('push', e.target.value as MonitorInput['routing']['push'])}>
              <option value="default">Follow the alert settings</option>
              <option value="always">Always push</option>
              <option value="never">In the app only</option>
            </select>
          </label>
          <label className={label}>Alerts per hour at most (empty: default)<input type="number" min={1} max={60} className={`${field} mt-1`} value={form.routing.maxPerHour ?? ''} onChange={(e) => setRouting('maxPerHour', e.target.value ? Number(e.target.value) : null)} /></label>
          <label className={label}>Cooldown between updates, minutes (empty: default)<input type="number" min={0} max={1440} className={`${field} mt-1`} value={form.routing.cooldownMinutes ?? ''} onChange={(e) => setRouting('cooldownMinutes', e.target.value ? Number(e.target.value) : null)} /></label>
          <label className="flex items-center gap-2 text-sm text-gray-200 sm:col-span-2">
            <input type="checkbox" checked={form.routing.quietBypass} onChange={(e) => setRouting('quietBypass', e.target.checked)} />
            Alert during quiet hours too
          </label>
        </div>
      </details>

      {error && <p className="text-sm text-red-300" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} disabled={saving}>{saving ? 'Saving…' : 'Save monitor'}</button>
        <button type="button" className={secondaryButton} disabled={testing} onClick={() => void test()}>{testing ? 'Testing…' : 'Test'}</button>
        <button type="button" className={quietButton} onClick={onCancel}>Cancel</button>
      </div>
      {preview && (
        <div className="rounded-2xl border border-white/10 bg-black/30 p-4" aria-live="polite">
          <PreviewView preview={preview} />
        </div>
      )}
    </form>
  );
}
