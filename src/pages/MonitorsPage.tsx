import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AdminShell, card, ConfirmButton, errorText, field, formatRelative, formatWhen, kicker, primaryButton, quietButton,
  secondaryButton, useNotice,
} from '../components/admin/AdminUi';
import MonitorForm, { BLANK_MONITOR } from '../components/admin/MonitorForm';
import { monitorInput, monitorsRequest, type MonitorRecord, type MonitorsPayload, type WindowRecord } from '../lib/notificationsApi';
import { BOOST_INTERVAL_MINUTES, type MonitorInput } from '../lib/monitorModel';
import { CATEGORY_LABELS, isWebUrl, SHOPPING_REGION_LABELS, type Category, type ShoppingRegion } from '../lib/notificationModel';
import { zonedTimeToDate } from '../lib/zonedTime';

// /admin/monitors: the official Apple and Samsung sources (and any other page
// or feed) MatBoss watches, their health, and watch windows for announced
// preorder or launch times.

interface CheckRecord {
  checked_at: string;
  outcome: string;
  http_status: number | null;
  duration_ms: number | null;
  findings: { type: string; severity: string; title: string }[];
  error: string | null;
}

const OUTCOMES: Record<string, string> = {
  baseline: 'Baseline recorded', changed: 'Changed', unchanged: 'No change', minor_change: 'Minor change (ignored)',
  not_modified: 'Not modified', blocked: 'Blocked', http_error: 'Site error', network_error: 'Unreachable', error: 'Failed',
};

function health(monitor: MonitorRecord): { text: string; tone: string } {
  if (!monitor.enabled) return { text: 'Paused', tone: 'text-gray-400' };
  if (monitor.last_outcome === 'blocked') return { text: 'Blocked', tone: 'text-red-300' };
  if (monitor.consecutive_failures >= 3) return { text: `Failing (${monitor.consecutive_failures})`, tone: 'text-red-300' };
  if (monitor.consecutive_failures > 0) return { text: 'Retrying', tone: 'text-amber-200' };
  if (!monitor.baseline_at) return { text: 'Waiting for its first check', tone: 'text-gray-400' };
  return { text: 'Healthy', tone: 'text-green-300' };
}

function summaryLine(monitor: MonitorRecord): string | null {
  const s = monitor.summary;
  if (!s) return null;
  if (s.kind === 'feed') return `${s.items} posts${s.latest ? ` · latest: ${s.latest}` : ''}`;
  return [`${s.products} products`, `${s.prices} prices`, s.preorderButtons ? `${s.preorderButtons} preorder button${s.preorderButtons === 1 ? '' : 's'}` : null,
    `${s.offers} offer lines`, `availability: ${s.availability?.replace('_', ' ')}`].filter(Boolean).join(' · ');
}

function MonitorCard({ monitor, busy, onAction, onEdit }: {
  monitor: MonitorRecord; busy: boolean; onAction: (action: string, id: string, done: string) => void; onEdit: () => void;
}) {
  const [checks, setChecks] = useState<CheckRecord[] | null>(null);
  const status = health(monitor);
  const loadChecks = async () => {
    if (checks) {
      setChecks(null);
      return;
    }
    try {
      setChecks((await monitorsRequest<{ checks: CheckRecord[] }>('get', { id: monitor.id })).checks);
    } catch {
      setChecks([]);
    }
  };
  return (
    <li className="rounded-2xl border border-white/10 bg-black/25 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.15em] text-gray-300">
          {monitor.brand === 'other' ? 'Other' : monitor.brand === 'apple' ? 'Apple' : 'Samsung'}
        </span>
        {monitor.region && <span className="text-[11px] text-gray-500">{monitor.region}</span>}
        <span className="text-[11px] text-gray-500">{monitor.kind === 'feed' ? 'Feed' : monitor.kind === 'page' ? 'Page' : 'Auto'}</span>
        {!monitor.official && <span className="text-[11px] text-red-300">Not official</span>}
        <span className={`ml-auto text-xs ${status.tone}`}>{status.text}</span>
      </div>
      <p className="mt-2 text-sm font-semibold text-white">{monitor.name}</p>
      <a href={monitor.url} target="_blank" rel="noopener noreferrer" className="block break-all text-xs text-gray-400 underline-offset-2 hover:underline">{monitor.url}</a>
      {monitor.purpose && <p className="mt-1 text-xs text-gray-500">{monitor.purpose}</p>}
      <p className="mt-2 text-xs text-gray-400">
        {CATEGORY_LABELS[monitor.category as Category] ?? monitor.category} · every {monitor.interval_minutes < 60 ? `${monitor.interval_minutes} min` : `${monitor.interval_minutes / 60} h`}
        {monitor.adaptive ? ' (adaptive)' : ''} · checked {formatRelative(monitor.last_checked_at)} · next {monitor.enabled ? formatRelative(monitor.next_check_at) : '—'}
        {monitor.last_changed_at ? ` · last change ${formatRelative(monitor.last_changed_at)}` : ''}
      </p>
      {summaryLine(monitor) && <p className="mt-1 text-xs text-gray-500">{summaryLine(monitor)}</p>}
      {monitor.last_error && monitor.consecutive_failures > 0 && <p className="mt-1 text-xs text-red-300">{monitor.last_error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={quietButton} disabled={busy || !monitor.enabled} onClick={() => onAction('check', monitor.id, 'Checked.')}>Check now</button>
        <button type="button" className={quietButton} disabled={busy} onClick={() => onAction(monitor.enabled ? 'pause' : 'resume', monitor.id, monitor.enabled ? 'Paused.' : 'Resumed; it checks on the next run.')}>
          {monitor.enabled ? 'Pause' : 'Resume'}
        </button>
        <button type="button" className={quietButton} disabled={busy} onClick={onEdit}>Edit</button>
        <button type="button" className={quietButton} onClick={() => void loadChecks()} aria-expanded={Boolean(checks)}>History</button>
        <ConfirmButton label="Reset baseline" title="Reset the baseline?" confirmLabel="Reset" disabled={busy}
          message="MatBoss forgets what it has seen on this page. The next check records the page as it is then, without alerts."
          onConfirm={() => onAction('reset-baseline', monitor.id, 'Baseline cleared; the next check records a new one.')} />
        <ConfirmButton label="Delete" title={`Delete ${monitor.name}?`} confirmLabel="Delete" disabled={busy}
          message="The monitor, its history and what it has seen are deleted. Alerts it already raised stay in the notification center."
          onConfirm={() => onAction('delete', monitor.id, 'Monitor deleted.')} />
      </div>
      {checks && (
        <ul className="mt-3 space-y-1 border-t border-white/5 pt-3 text-xs">
          {checks.length === 0 && <li className="text-gray-500">No checks yet.</li>}
          {checks.map((c) => (
            <li key={c.checked_at} className="flex flex-wrap gap-x-2">
              <span className="text-gray-500">{formatWhen(c.checked_at)}</span>
              <span className={c.outcome === 'changed' ? 'text-dojo-gold' : c.error && c.outcome !== 'baseline' ? 'text-red-300' : 'text-gray-300'}>
                {OUTCOMES[c.outcome] ?? c.outcome}{c.http_status ? ` (${c.http_status})` : ''}
              </span>
              {c.duration_ms !== null && <span className="text-gray-600">{c.duration_ms} ms</span>}
              {c.findings.map((f) => <span key={f.title} className="text-gray-300">· {f.title}</span>)}
              {c.error && <span className="text-gray-500">{c.error}</span>}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function WatchWindows({ windows, busy, onAction, onAdd }: {
  windows: WindowRecord[]; busy: boolean; onAction: (action: string, id: string, done: string) => void;
  onAdd: (window: Record<string, unknown>) => void;
}) {
  const [form, setForm] = useState({ brand: 'apple', region: 'AT', title: '', date: '', time: '14:00', hours: 3 });
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Vienna';
  const suggested = windows.filter((w) => w.status === 'suggested');
  const confirmed = windows.filter((w) => w.status === 'confirmed');
  const when = (w: WindowRecord) => w.time_known ? formatWhen(w.starts_at) : new Date(w.starts_at).toLocaleDateString('en-US', { dateStyle: 'medium' });
  return (
    <section className={card} id="windows">
      <p className={`${kicker} text-dojo-gold`}>Watch windows</p>
      <h2 className="mt-2 font-heading text-3xl tracking-wide">Announced preorder and launch times.</h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-400">
        When an official source announces a date, it shows up here as a suggestion. Confirm it to get reminders before it
        starts and to have that brand's monitors checked every {BOOST_INTERVAL_MINUTES} minutes from 30 minutes before. Nothing
        is guessed: a window is either from an official announcement or one you add yourself.
      </p>
      {suggested.length > 0 && (
        <ul className="mt-4 space-y-2">
          {suggested.map((w) => (
            <li key={w.id} className="rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4">
              <p className="text-sm text-white">{w.title}</p>
              <p className="text-xs text-gray-400">Suggested from an official source · starts {when(w)}{w.time_known ? '' : ' (no time given: the whole day)'}</p>
              {w.evidence && <p className="mt-1 text-xs italic text-gray-400">“{w.evidence}”</p>}
              {isWebUrl(w.source_url) && <a href={w.source_url} target="_blank" rel="noopener noreferrer" className="text-xs text-dojo-gold underline underline-offset-2">Check the source ↗</a>}
              <div className="mt-2 flex gap-2">
                <button type="button" className={quietButton} disabled={busy} onClick={() => onAction('confirm-window', w.id, 'Window confirmed.')}>Confirm</button>
                <button type="button" className={quietButton} disabled={busy} onClick={() => onAction('dismiss-window', w.id, 'Suggestion dismissed.')}>Dismiss</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ul className="mt-4 space-y-2">
        {confirmed.length === 0 && <li className="text-sm text-gray-500">No confirmed windows.</li>}
        {confirmed.map((w) => (
          <li key={w.id} className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-black/25 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-white">{w.title}</p>
              <p className="text-xs text-gray-400">
                {when(w)} to {formatWhen(w.ends_at)} · {w.verification === 'manual' ? 'your own window, not an official date' : 'from an official announcement'}
              </p>
            </div>
            <div className="self-start sm:self-auto">
              <ConfirmButton label="Remove" title="Remove this window?" confirmLabel="Remove" disabled={busy}
                message="Its reminders stop and the monitors go back to their normal pace." onConfirm={() => onAction('dismiss-window', w.id, 'Window removed.')} />
            </div>
          </li>
        ))}
      </ul>
      <details className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
        <summary className="cursor-pointer text-sm text-gray-200">Add a window yourself</summary>
        <form className="mt-3 grid gap-3 sm:grid-cols-3" onSubmit={(e) => {
          e.preventDefault();
          const start = zonedTimeToDate(form.date, form.time, zone);
          onAdd({ brand: form.brand, region: form.region || null, title: form.title, start: start.toISOString(),
            end: new Date(start.getTime() + form.hours * 3_600_000).toISOString() });
        }}>
          <label className="text-xs text-gray-400 sm:col-span-3">What happens<input className={`${field} mt-1`} required placeholder="iPhone preorders" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label className="text-xs text-gray-400">
            Brand
            <select className={`${field} mt-1`} value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })}>
              <option value="apple">Apple</option><option value="samsung">Samsung</option><option value="other">Other</option>
            </select>
          </label>
          <label className="text-xs text-gray-400">
            Region
            <select className={`${field} mt-1`} value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>
              <option value="">All regions</option>
              {Object.entries(SHOPPING_REGION_LABELS).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">Hours to watch<input type="number" min={1} max={72} className={`${field} mt-1`} value={form.hours} onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })} /></label>
          <label className="text-xs text-gray-400">Date<input type="date" required className={`${field} mt-1`} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
          <label className="text-xs text-gray-400">Start ({zone.replace(/_/g, ' ')} time)<input type="time" required className={`${field} mt-1`} value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></label>
          <div className="flex items-end"><button type="submit" className={secondaryButton} disabled={busy}>Add window</button></div>
        </form>
      </details>
    </section>
  );
}

function Monitors() {
  const [params] = useSearchParams();
  const [data, setData] = useState<MonitorsPayload | null>(null);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState<{ id: string | null; input: MonitorInput } | null>(null);
  const [busy, setBusy] = useState(false);
  const [region, setRegion] = useState<ShoppingRegion>('AT');
  const { setNotice, view } = useNotice();

  const load = useCallback(async () => {
    try {
      setData(await monitorsRequest('list'));
      setLoadError('');
    } catch (err) {
      setLoadError(errorText(err));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (params.get('view') === 'windows' && data) document.getElementById('windows')?.scrollIntoView();
  }, [params, data]);

  const run = async (request: () => Promise<MonitorsPayload & { result?: { outcome: string; findings: number; error: string | null }; added?: number }>, done: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const next = await request();
      setData(next);
      const result = next.result;
      setNotice({ tone: result?.error ? 'error' : 'ok', text: result
        ? `${OUTCOMES[result.outcome] ?? result.outcome}${result.findings ? `: ${result.findings} finding${result.findings === 1 ? '' : 's'} sent to the notification center` : ''}${result.error ? `. ${result.error}` : '.'}`
        : typeof next.added === 'number' ? `${next.added} source${next.added === 1 ? '' : 's'} added.` : done });
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const onAction = (action: string, id: string, done: string) => void run(() => monitorsRequest(action, { id }), done);

  const save = async (input: MonitorInput) => {
    setBusy(true);
    try {
      const next = await monitorsRequest(editing?.id ? 'update' : 'create', { id: editing?.id, monitor: input });
      setData(next);
      setEditing(null);
      setNotice({ tone: 'ok', text: 'Saved. The first check records a baseline without alerts.' });
    } finally {
      setBusy(false);
    }
  };

  const brands = ['apple', 'samsung', 'other'] as const;
  return (
    <div className="space-y-6">
      <section className={card}>
        <p className={`${kicker} text-dojo-gold`}>Website monitors</p>
        <h1 className="mt-2 font-heading text-4xl tracking-wide sm:text-5xl">Official sources, checked politely.</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-400">
          Each monitor reads a page or feed the way a visitor without JavaScript would, at its own pace, as MatBossMonitor.
          It follows robots.txt, asks only for what changed, and backs off when a site is busy or refuses. It never gets
          around a block or a login. The first check only records what is there. After that, a new preorder or buy button, a
          new product, a price change, new offer wording or an announced date becomes an alert. Detection trails the site by
          up to the check interval.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <button type="button" className={primaryButton} onClick={() => setEditing({ id: null, input: BLANK_MONITOR })} disabled={busy}>Add a monitor</button>
          <label className="text-xs text-gray-400">
            Starter sources for
            <select className={`${field} mt-1`} value={region} onChange={(e) => setRegion(e.target.value as ShoppingRegion)}>
              {Object.entries(SHOPPING_REGION_LABELS).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => void run(() => monitorsRequest('add-presets', { region }), 'Added.')}>
            Add Apple & Samsung sources
          </button>
        </div>
        {view}
        {editing && (
          <div className="mt-4 rounded-2xl border border-dojo-gold/30 bg-black/30 p-4">
            <h2 className="mb-3 font-heading text-2xl tracking-wide">{editing.id ? 'Edit monitor' : 'New monitor'}</h2>
            <MonitorForm initial={editing.input} saving={busy} onSave={save} onCancel={() => setEditing(null)} />
          </div>
        )}
      </section>

      {loadError && <p className="text-sm text-red-300">{loadError}</p>}
      {!data && !loadError && <p className="text-sm text-gray-500" role="status">Loading monitors…</p>}
      {data && data.monitors.length === 0 && (
        <p className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-gray-500">
          No monitors yet. Add the Apple & Samsung sources for your region, or a page of your own.
        </p>
      )}
      {data && brands.map((brand) => {
        const list = data.monitors.filter((m) => m.brand === brand);
        if (!list.length) return null;
        return (
          <section key={brand} className={card}>
            <h2 className={`${kicker} text-gray-400`}>{brand === 'other' ? 'Other sources' : brand === 'apple' ? 'Apple' : 'Samsung'} · {list.length}</h2>
            <ul className="mt-3 grid gap-3 lg:grid-cols-2">
              {list.map((monitor) => (
                <MonitorCard key={monitor.id} monitor={monitor} busy={busy} onAction={onAction}
                  onEdit={() => { setEditing({ id: monitor.id, input: monitorInput(monitor) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
              ))}
            </ul>
          </section>
        );
      })}

      {data && <WatchWindows windows={data.windows} busy={busy} onAction={onAction}
        onAdd={(window) => void run(() => monitorsRequest('add-window', { window }), 'Window added.')} />}
    </div>
  );
}

export default function MonitorsPage() {
  return (
    <AdminShell title="Admin - Website monitors" description="MatBoss admin website monitors." canonical="/admin/monitors">
      {() => <Monitors />}
    </AdminShell>
  );
}
