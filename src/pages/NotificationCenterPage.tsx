import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AdminShell, card, CategoryChip, ConfirmButton, errorText, field, formatRelative, kicker, primaryButton, quietButton,
  secondaryButton, SeverityChip, useNotice, VerificationBadge,
} from '../components/admin/AdminUi';
import NotificationDetail, { deliveryLabel } from '../components/admin/NotificationDetail';
import SystemHealth from '../components/admin/SystemHealth';
import UpcomingCalls from '../components/admin/UpcomingCalls';
import {
  announceUnread, notificationsRequest, type FeedAction, type FeedFilter, type FeedPage, type FeedStatus,
  type NotificationDetail as Detail, type NotificationEvent, type NotificationHealth, type NotificationMetrics,
} from '../lib/notificationsApi';
import { CATEGORIES, CATEGORY_LABELS, isWebUrl, SEVERITIES, SEVERITY_LABELS, type Category, type Severity } from '../lib/notificationModel';

// /admin/notifications: every alert the engine has recorded, pushed or not,
// with filters, search and inbox actions, plus summary metrics, the upcoming
// calls and the health of the system behind the alerts.

const STATUS_TABS: { value: FeedStatus; label: string }[] = [
  { value: 'inbox', label: 'Inbox' },
  { value: 'unread', label: 'Unread' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'archived', label: 'Archived' },
  { value: 'all', label: 'All' },
];

function Metric({ label, value, note, tone = 'text-white' }: { label: string; value: string | number; note?: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
      <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-gray-500">{label}</p>
      <p className={`mt-1 font-heading text-3xl tracking-wide ${tone}`}>{value}</p>
      {note && <p className="text-[11px] text-gray-500">{note}</p>}
    </div>
  );
}

function EventRow({ event, open, detail, busy, onToggle, onAction }: {
  event: NotificationEvent; open: boolean; detail: Detail | null; busy: boolean;
  onToggle: () => void; onAction: (action: FeedAction) => void;
}) {
  const unread = !event.read_at;
  const archived = Boolean(event.archived_at || event.dismissed_at);
  return (
    <li className={`rounded-2xl border bg-black/25 px-4 py-3 ${event.severity === 'critical' && !event.acknowledged_at ? 'border-red-500/40' : 'border-white/10'}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-dojo-gold">
        <div className="flex flex-wrap items-center gap-2">
          {unread && <span className="h-2 w-2 rounded-full bg-dojo-red" aria-label="Unread" />}
          <SeverityChip severity={event.severity} />
          <CategoryChip category={event.category} />
          {event.acknowledged_at && <span className="text-[11px] text-green-300">Acknowledged</span>}
          {event.version > 1 && <span className="text-[11px] text-gray-500">Updated</span>}
          <span className="ml-auto text-[11px] text-gray-500">{formatRelative(event.updated_at)}</span>
        </div>
        <p className={`mt-2 text-sm ${unread ? 'font-semibold text-white' : 'text-gray-200'}`}>{event.title}</p>
        <p className={`mt-1 whitespace-pre-line text-sm text-gray-400 ${open ? '' : 'line-clamp-2'}`}>{event.body}</p>
        <p className="mt-1 flex flex-wrap gap-x-2 text-[11px] text-gray-500">
          {event.source_name && <span>{event.source_name}</span>}
          <VerificationBadge verification={event.verification} />
          <span>{deliveryLabel(event)}</span>
        </p>
      </button>
      {open && (
        <div>
          <div className="mt-3 flex flex-wrap gap-2">
            {isWebUrl(event.source_url) && (
              <a className={quietButton} href={event.source_url} target="_blank" rel="noopener noreferrer">Open source ↗</a>
            )}
            {!event.acknowledged_at && <button type="button" className={quietButton} disabled={busy} onClick={() => onAction('acknowledge')}>Acknowledge</button>}
            <button type="button" className={quietButton} disabled={busy} onClick={() => onAction(unread ? 'read' : 'unread')}>
              Mark {unread ? 'read' : 'unread'}
            </button>
            {archived ? (
              <button type="button" className={quietButton} disabled={busy} onClick={() => onAction('restore')}>Restore</button>
            ) : (
              <>
                <button type="button" className={quietButton} disabled={busy} onClick={() => onAction('archive')}>Archive</button>
                <ConfirmButton label="Dismiss" title="Dismiss this alert?" confirmLabel="Dismiss" disabled={busy}
                  message="Dismissed alerts leave the inbox and the digest. You can find them under Archived and restore them."
                  onConfirm={() => onAction('dismiss')} />
              </>
            )}
          </div>
          {detail ? <NotificationDetail event={detail} /> : <p className="mt-3 text-xs text-gray-500">Loading details…</p>}
        </div>
      )}
    </li>
  );
}

function NotificationCenter() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<FeedFilter>(() => ({
    status: (STATUS_TABS.some((t) => t.value === params.get('status')) ? params.get('status') : 'inbox') as FeedStatus,
    categories: CATEGORIES.includes(params.get('category') as Category) ? [params.get('category') as Category] : [],
    severities: [], search: '', sort: 'newest', offset: 0,
  }));
  const [search, setSearch] = useState('');
  const [page, setPage] = useState<FeedPage | null>(null);
  const [events, setEvents] = useState<NotificationEvent[]>([]);
  const [metrics, setMetrics] = useState<NotificationMetrics | null>(null);
  const [health, setHealth] = useState<NotificationHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [openId, setOpenId] = useState<string | null>(params.get('event'));
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const [pinned, setPinned] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(false);
  const { setNotice, view } = useNotice();

  const loadFeed = useCallback(async (next: FeedFilter) => {
    setLoading(true);
    try {
      const result = await notificationsRequest<FeedPage>('list', { filter: next });
      setPage(result);
      setEvents((current) => (next.offset === 0 ? result.events : [...current, ...result.events]));
      if (result.metrics) {
        setMetrics(result.metrics);
        announceUnread(result.metrics.unread);
      }
      setLoadError('');
    } catch (err) {
      setLoadError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHealth = useCallback(async () => {
    try {
      const result = await notificationsRequest<{ metrics: NotificationMetrics; health: NotificationHealth }>('health');
      setHealth(result.health);
      setMetrics(result.metrics);
    } catch {
      // the feed shows the error
    }
  }, []);

  useEffect(() => { void loadFeed(filter); }, [filter, loadFeed]);
  useEffect(() => { void loadHealth(); }, [loadHealth]);

  // Search as you type, after a pause.
  useEffect(() => {
    const timer = window.setTimeout(() => setFilter((f) => (f.search === search.trim() ? f : { ...f, search: search.trim(), offset: 0 })), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  // A new alert while the page is open refreshes the list.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'admin-alert') void loadFeed({ ...filter, offset: 0 });
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [filter, loadFeed]);

  const openDetail = useCallback(async (id: string, markRead: boolean) => {
    try {
      const { event } = await notificationsRequest<{ event: Detail }>('get', { id });
      setDetails((d) => ({ ...d, [id]: event }));
      if (markRead && !event.read_at) {
        const { unread } = await notificationsRequest<{ unread: number }>('mark', { ids: [id], mark: 'read' });
        announceUnread(unread);
        setEvents((list) => list.map((e) => (e.id === id ? { ...e, read_at: new Date().toISOString() } : e)));
        setDetails((d) => ({ ...d, [id]: { ...event, read_at: new Date().toISOString() } }));
      }
      return event;
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err) });
      return null;
    }
  }, [setNotice]);

  // Opened from a notification: show that alert first, whatever the filters.
  useEffect(() => {
    const id = params.get('event');
    if (!id) return;
    setOpenId(id);
    void openDetail(id, true).then((event) => setPinned(event));
  }, [params, openDetail]);

  const toggle = (id: string) => {
    if (openId === id) {
      setOpenId(null);
      return;
    }
    setOpenId(id);
    void openDetail(id, true);
  };

  const act = async (event: NotificationEvent, action: FeedAction) => {
    setBusy(true);
    setNotice(null);
    try {
      const { unread } = await notificationsRequest<{ unread: number }>('mark', { ids: [event.id], mark: action });
      announceUnread(unread);
      const fresh = await openDetail(event.id, false);
      if (fresh) {
        setEvents((list) => list.map((e) => (e.id === event.id ? fresh : e)));
        if (pinned?.id === event.id) setPinned(fresh);
      }
      setNotice({ tone: 'ok', text: { read: 'Marked read.', unread: 'Marked unread.', acknowledge: 'Acknowledged. It will not repeat.',
        archive: 'Archived.', dismiss: 'Dismissed.', restore: 'Restored to the inbox.' }[action] });
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const markAllRead = async () => {
    setBusy(true);
    try {
      await notificationsRequest('mark-all-read');
      announceUnread(0);
      await loadFeed({ ...filter, offset: 0 });
      setNotice({ tone: 'ok', text: 'Everything is marked read.' });
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const runNow = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await notificationsRequest<{ error?: string; summary?: { monitors?: { checked: number; findings: number; remaining: number } } }>('run-engine');
      if (result.error) throw new Error(result.error);
      const m = result.summary?.monitors;
      setNotice({ tone: 'ok', text: `Checks ran${m ? `: ${m.checked} monitor${m.checked === 1 ? '' : 's'} checked, ${m.findings} finding${m.findings === 1 ? '' : 's'}${m.remaining ? `, ${m.remaining} left for the next run` : ''}` : ''}.` });
      await Promise.all([loadFeed({ ...filter, offset: 0 }), loadHealth()]);
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const setStatus = (status: FeedStatus) => {
    setFilter((f) => ({ ...f, status, offset: 0 }));
    const next = new URLSearchParams(params);
    next.delete('event');
    if (status === 'inbox') next.delete('status'); else next.set('status', status);
    setParams(next, { replace: true });
    setPinned(null);
  };

  const listed = useMemo(() => (pinned ? events.filter((e) => e.id !== pinned.id) : events), [events, pinned]);
  const more = page ? page.offset + page.limit < page.total : false;

  return (
    <div className="space-y-6">
      <section className={card}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className={`${kicker} text-dojo-gold`}>Notification center</p>
            <h1 className="mt-2 font-heading text-4xl tracking-wide sm:text-5xl">Every alert, in one place.</h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-400">
              Product launches, preorders and offers from the monitored Apple and Samsung sources, payments, booked calls,
              holidays and system health. Website checks run every few minutes, so an alert can trail the site by up to the
              monitor's check interval; nothing here predicts dates that haven't been announced.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryButton} disabled={busy} onClick={() => void markAllRead()}>Mark all read</button>
            <button type="button" className={primaryButton} disabled={busy} onClick={() => void runNow()}>{busy ? 'Working…' : 'Run checks now'}</button>
          </div>
        </div>
        {view}
        {metrics && (
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Metric label="New today" value={metrics.newLast24h} note="last 24 hours" />
            <Metric label="Unread" value={metrics.unread} tone={metrics.unread ? 'text-dojo-gold' : 'text-white'} />
            <Metric label="Preorder alerts" value={metrics.preorderOpportunities} note="open, last 30 days" tone={metrics.preorderOpportunities ? 'text-red-300' : 'text-white'} />
            <Metric label="Monitors" value={`${metrics.activeMonitors}/${metrics.totalMonitors}`} note={metrics.failingMonitors ? `${metrics.failingMonitors} failing` : 'all healthy'} tone={metrics.failingMonitors ? 'text-amber-200' : 'text-white'} />
            <Metric label="Payments" value={metrics.paymentsLast7d} note={`last 7 days${metrics.paymentIssuesLast7d ? ` · ${metrics.paymentIssuesLast7d} issue${metrics.paymentIssuesLast7d === 1 ? '' : 's'}` : ''}`} />
            <Metric label="Upcoming calls" value={metrics.upcomingCalls} note={metrics.nextCallAt ? `next ${formatRelative(metrics.nextCallAt)}` : 'next 7 days'} />
            <Metric label="Delivery failures" value={metrics.deliveryFailuresLast7d} note="last 7 days" tone={metrics.deliveryFailuresLast7d ? 'text-red-300' : 'text-white'} />
            <Metric label="Next website check" value={health?.nextMonitorCheckAt ? formatRelative(health.nextMonitorCheckAt) : '—'} />
          </div>
        )}
        {health && health.warnings.length > 0 && (
          <ul className="mt-4 space-y-1 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-100">
            {health.warnings.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        )}
      </section>

      {pinned && (
        <section aria-label="Opened alert">
          <p className={`${kicker} mb-2 text-gray-400`}>Opened from a notification</p>
          <ul>
            <EventRow event={pinned} open detail={details[pinned.id] ?? pinned} busy={busy}
              onToggle={() => setPinned(null)} onAction={(action) => void act(pinned, action)} />
          </ul>
        </section>
      )}

      <section className={card}>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Show">
          {STATUS_TABS.map((tab) => (
            <button key={tab.value} type="button" aria-pressed={filter.status === tab.value}
              className={`rounded-xl px-3 py-1.5 text-sm ${filter.status === tab.value ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white'}`}
              onClick={() => setStatus(tab.value)}>
              {tab.label}
            </button>
          ))}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs text-gray-400">
            Search
            <input type="search" className={`${field} mt-1`} placeholder="iPhone, refund, Galaxy…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">
            Category
            <select className={`${field} mt-1`} value={filter.categories[0] ?? ''}
              onChange={(e) => setFilter((f) => ({ ...f, categories: e.target.value ? [e.target.value as Category] : [], offset: 0 }))}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">
            Severity
            <select className={`${field} mt-1`} value={filter.severities[0] ?? ''}
              onChange={(e) => setFilter((f) => ({ ...f, severities: e.target.value ? [e.target.value as Severity] : [], offset: 0 }))}>
              <option value="">Any severity</option>
              {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABELS[s]}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">
            Sort
            <select className={`${field} mt-1`} value={filter.sort} onChange={(e) => setFilter((f) => ({ ...f, sort: e.target.value as FeedFilter['sort'], offset: 0 }))}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="severity">Most severe first</option>
            </select>
          </label>
        </div>

        {loadError && <p className="mt-4 text-sm text-red-300">{loadError}</p>}
        {!loadError && !loading && listed.length === 0 && (
          <p className="mt-6 rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-gray-500">
            {filter.search || filter.categories.length || filter.severities.length ? 'Nothing matches these filters.' : 'Nothing here yet. Alerts appear as they come in.'}
          </p>
        )}
        <ul className="mt-4 space-y-2" aria-busy={loading}>
          {listed.map((event) => (
            <EventRow key={event.id} event={event} open={openId === event.id} detail={details[event.id] ?? null} busy={busy}
              onToggle={() => toggle(event.id)} onAction={(action) => void act(event, action)} />
          ))}
        </ul>
        {loading && <p className="mt-3 text-sm text-gray-500" role="status">Loading…</p>}
        {more && !loading && (
          <button type="button" className={`${secondaryButton} mt-4 w-full`} onClick={() => setFilter((f) => ({ ...f, offset: (page?.offset ?? 0) + (page?.limit ?? 30) }))}>
            Show more ({(page?.total ?? 0) - events.length} left)
          </button>
        )}
      </section>

      <UpcomingCalls open={params.get('view') === 'calls'} />
      {health && <SystemHealth health={health} open={params.get('view') === 'health'} />}
    </div>
  );
}

export default function NotificationCenterPage() {
  return (
    <AdminShell title="Admin - Notifications" description="MatBoss admin notification center." canonical="/admin/notifications">
      {() => <NotificationCenter />}
    </AdminShell>
  );
}
