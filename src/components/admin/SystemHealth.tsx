import { Link } from 'react-router-dom';
import { formatRelative, formatWhen, kicker } from './AdminUi';
import type { NotificationHealth } from '../../lib/notificationsApi';

// The moving parts behind the alerts: the scheduled engine, the website
// monitors, the push devices, alerts waiting to go out, and email fallback.

const JOB_LABELS: Record<string, string> = {
  'notification-engine': 'Notification engine (every 5 minutes)',
  prune: 'Daily clean-up',
  'monitor-presets': 'Apple & Samsung starter sources',
};

function summarize(summary: Record<string, unknown> | null): string {
  if (!summary) return '';
  const monitors = summary.monitors as { checked?: number; findings?: number } | undefined;
  const parts = [
    monitors ? `${monitors.checked ?? 0} monitor check${monitors.checked === 1 ? '' : 's'}, ${monitors.findings ?? 0} finding${monitors.findings === 1 ? '' : 's'}` : null,
    typeof summary.added === 'number' ? `${summary.added} added (${summary.region})` : null,
  ].filter(Boolean);
  return parts.join(' · ');
}

export default function SystemHealth({ health, open }: { health: NotificationHealth; open?: boolean }) {
  const failing = health.monitors.filter((m) => m.enabled && m.consecutive_failures > 0);
  return (
    <details open={open} className="rounded-[1.75rem] border border-white/10 bg-white/[0.04] backdrop-blur-xl">
      <summary className="cursor-pointer list-none px-5 py-4 sm:px-6">
        <span className={`${kicker} text-dojo-gold`}>System health</span>
        <span className={`ml-3 text-sm ${health.warnings.length ? 'text-amber-200' : 'text-green-300'}`}>
          {health.warnings.length ? `${health.warnings.length} to look at` : 'All running'}
        </span>
      </summary>
      <div className="grid gap-5 px-5 pb-5 text-sm sm:px-6 lg:grid-cols-2">
        <section>
          <h3 className="text-xs font-mono uppercase tracking-[0.2em] text-gray-500">Scheduled jobs</h3>
          <ul className="mt-2 space-y-2">
            {health.jobs.length === 0 && <li className="text-gray-500">Not run yet. Jobs run on the live site after deploying.</li>}
            {health.jobs.map((job) => (
              <li key={job.name} className="rounded-xl border border-white/5 bg-black/20 p-3">
                <p className="text-white">{JOB_LABELS[job.name] ?? job.name}</p>
                <p className="text-xs text-gray-400">
                  Last run {formatRelative(job.last_finished_at ?? job.last_started_at)} · last success {formatRelative(job.last_success_at)} · {job.runs} run{job.runs === 1 ? '' : 's'}
                </p>
                {summarize(job.last_summary) && <p className="text-xs text-gray-500">{summarize(job.last_summary)}</p>}
                {job.last_error && job.last_error_at && (!job.last_success_at || job.last_error_at > job.last_success_at) && (
                  <p className="text-xs text-red-300">Failed {formatWhen(job.last_error_at)}: {job.last_error}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
        <section className="space-y-4">
          <div>
            <h3 className="text-xs font-mono uppercase tracking-[0.2em] text-gray-500">Website monitors</h3>
            <p className="mt-2 text-gray-300">
              {health.monitors.filter((m) => m.enabled).length} active · next check {formatRelative(health.nextMonitorCheckAt)}
            </p>
            {failing.map((m) => (
              <p key={m.id} className="text-xs text-red-300">{m.name}: {m.consecutive_failures} failed check{m.consecutive_failures === 1 ? '' : 's'} · {m.last_error}</p>
            ))}
            <Link to="/admin/monitors" className="text-xs text-dojo-gold underline underline-offset-2">Open monitors</Link>
          </div>
          <div>
            <h3 className="text-xs font-mono uppercase tracking-[0.2em] text-gray-500">Phone alerts</h3>
            {health.devices.length === 0 ? (
              <p className="mt-2 text-red-300">No device has alerts on.</p>
            ) : health.devices.map((device) => (
              <p key={device.created_at} className="mt-2 text-xs text-gray-300">
                {device.label || 'Device'} · last delivered {formatRelative(device.last_success_at)}
                {device.last_status && (device.last_status < 200 || device.last_status >= 300) ? <span className="text-red-300"> · last attempt failed ({device.last_status})</span> : null}
              </p>
            ))}
            <Link to="/admin" className="text-xs text-dojo-gold underline underline-offset-2">Manage devices</Link>
          </div>
          <div>
            <h3 className="text-xs font-mono uppercase tracking-[0.2em] text-gray-500">Waiting to go out</h3>
            <p className="mt-2 text-xs text-gray-300">
              {health.deliveries.held} held for quiet hours · {health.deliveries.digest} for the digest · {health.deliveries.retrying} retrying ·
              {' '}{health.deliveries.failed} failed this week
            </p>
            <p className="text-xs text-gray-400">
              Email fallback: {health.email.enabled ? (health.email.configured ? 'on' : 'on, but not configured') : 'off'}
            </p>
          </div>
        </section>
      </div>
    </details>
  );
}
