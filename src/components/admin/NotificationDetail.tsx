import type { ReactNode } from 'react';
import { formatWhen } from './AdminUi';
import type { NotificationDetail as Detail, NotificationEvent } from '../../lib/notificationsApi';

// One notification opened in the notification center: where it came from, the
// evidence behind it (previous and current values, the matching text), its
// earlier versions, and every delivery attempt.

export function deliveryLabel(event: NotificationEvent): string {
  switch (event.delivery) {
    case 'sent': return `Pushed to ${event.delivered} device${event.delivered === 1 ? '' : 's'}${event.push_count > 1 ? ` · ${event.push_count} pushes` : ''}`;
    case 'no_devices': return 'No device had alerts on';
    case 'retry': return `Push failed; retrying ${event.deliver_after ? formatWhen(event.deliver_after) : 'soon'}`;
    case 'failed': return 'Push failed on every device';
    case 'held': return `Held for quiet hours until ${formatWhen(event.deliver_after)}`;
    case 'digest': return 'Waiting for the daily digest';
    case 'digested': return 'Sent in the daily digest';
    case 'feed': return 'In the app only';
    case 'expired': return 'Too late to send';
    case 'pending': return 'Sending…';
    default: return event.delivery;
  }
}

const LABELS: Record<string, string> = {
  cta: 'Button', label: 'Label', href: 'Link', kind: 'Kind', product: 'Product', products: 'Products', previous: 'Before',
  name: 'Name', price: 'Price', currency: 'Currency', availability: 'Availability', availabilityRaw: 'Stated availability',
  availableFrom: 'Available from', url: 'Address', sku: 'Model number', offers: 'New offer wording', links: 'New links',
  added: 'New text', removed: 'Removed text', newChars: 'New characters', mention: 'Announced date', date: 'Date', time: 'Time',
  zone: 'Time zone', at: 'Instant', text: 'Wording', appeared: 'New prices', gone: 'Prices no longer shown', page: 'Page',
  item: 'Post', title: 'Title', link: 'Link', publishedAt: 'Published', summary: 'Summary', categories: 'Categories',
  previousTitle: 'Previous title', source: 'Read from', key: 'Key',
};

const HIDDEN = new Set(['key', 'source', 'availabilityRaw']);

function Value({ value, depth = 0 }: { value: unknown; depth?: number }): ReactNode {
  if (value === null || value === undefined || value === '') return <span className="text-gray-500">—</span>;
  if (typeof value === 'string') {
    return /^https?:\/\//.test(value)
      ? <a className="break-all text-dojo-gold underline underline-offset-2" href={value} target="_blank" rel="noopener noreferrer">{value}</a>
      : <span className="break-words">{value}</span>;
  }
  if (typeof value !== 'object') return <span>{String(value)}</span>;
  if (depth > 3) return <span className="text-gray-500">…</span>;
  if (Array.isArray(value)) {
    return (
      <ul className="mt-1 space-y-1 border-l border-white/10 pl-3">
        {value.slice(0, 15).map((item, i) => <li key={i}><Value value={item} depth={depth + 1} /></li>)}
      </ul>
    );
  }
  const entries = Object.entries(value as Record<string, unknown>).filter(([key, v]) => !HIDDEN.has(key) && v !== null && v !== '');
  return (
    <dl className="mt-1 grid gap-1 border-l border-white/10 pl-3">
      {entries.map(([key, v]) => (
        <div key={key} className="grid gap-x-3 sm:grid-cols-[9rem_1fr]">
          <dt className="text-gray-500">{LABELS[key] ?? key}</dt>
          <dd className="min-w-0 text-gray-200"><Value value={v} depth={depth + 1} /></dd>
        </div>
      ))}
    </dl>
  );
}

const OUTCOME_STYLE: Record<string, string> = { accepted: 'text-green-300', expired: 'text-gray-400', rate_limited: 'text-amber-300' };

export default function NotificationDetail({ event }: { event: Detail }) {
  const evidence = event.details?.evidence ?? Object.fromEntries(Object.entries(event.details ?? {}).filter(([key]) => !['monitor', 'type'].includes(key)));
  return (
    <div className="mt-3 space-y-4 text-xs text-gray-300">
      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        <div><dt className="inline text-gray-500">Recorded </dt><dd className="inline">{formatWhen(event.created_at)}</dd></div>
        {event.version > 1 && <div><dt className="inline text-gray-500">Updated </dt><dd className="inline">{formatWhen(event.updated_at)} (version {event.version})</dd></div>}
        {event.effective_at && <div><dt className="inline text-gray-500">Takes effect </dt><dd className="inline">{formatWhen(event.effective_at)}</dd></div>}
        {event.confidence && <div><dt className="inline text-gray-500">Confidence </dt><dd className="inline capitalize">{event.confidence}</dd></div>}
        <div><dt className="inline text-gray-500">Delivery </dt><dd className="inline">{deliveryLabel(event)}</dd></div>
        {event.delivery_reason && <div className="sm:col-span-2"><dt className="inline text-gray-500">Why </dt><dd className="inline">{event.delivery_reason}</dd></div>}
        {event.escalations > 0 && <div><dt className="inline text-gray-500">Repeated </dt><dd className="inline">{event.escalations}×</dd></div>}
        {event.emailed_at && <div><dt className="inline text-gray-500">Emailed </dt><dd className="inline">{formatWhen(event.emailed_at)}</dd></div>}
        {event.acknowledged_at && <div><dt className="inline text-gray-500">Acknowledged </dt><dd className="inline">{formatWhen(event.acknowledged_at)}</dd></div>}
      </dl>

      {evidence && Object.keys(evidence).length > 0 && (
        <section>
          <h4 className="font-mono uppercase tracking-[0.2em] text-gray-500">Evidence</h4>
          <Value value={evidence} />
        </section>
      )}

      {event.history.length > 0 && (
        <section>
          <h4 className="font-mono uppercase tracking-[0.2em] text-gray-500">Earlier versions</h4>
          <ol className="mt-1 space-y-2">
            {event.history.map((entry) => (
              <li key={`${entry.version}-${entry.at}`} className="rounded-xl border border-white/5 bg-black/20 p-2">
                <p className="text-gray-500">Version {entry.version} · {formatWhen(entry.at)}</p>
                <p className="text-gray-200">{entry.title}</p>
                <p className="whitespace-pre-line text-gray-400">{entry.body}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section>
        <h4 className="font-mono uppercase tracking-[0.2em] text-gray-500">Delivery attempts</h4>
        {event.deliveries.length === 0 ? (
          <p className="mt-1 text-gray-500">None: {deliveryLabel(event).toLowerCase()}.</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {event.deliveries.map((attempt, i) => (
              <li key={i} className="flex flex-wrap gap-x-2">
                <span className="text-gray-500">{formatWhen(attempt.created_at)}</span>
                <span>{attempt.channel === 'email' ? 'Email' : attempt.target}</span>
                <span className={OUTCOME_STYLE[attempt.outcome] ?? 'text-red-300'}>
                  {attempt.outcome.replace('_', ' ')}{attempt.status ? ` (${attempt.status})` : ''}
                </span>
                {attempt.detail && <span className="text-gray-500">{attempt.detail}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
