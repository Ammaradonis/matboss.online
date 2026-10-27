import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  adminAlertsRequest,
  currentSubscription,
  disableAlerts,
  enableAlerts,
  isInstalledApp,
  pushSupported,
  syncAlerts,
  useInstallPrompt,
  type AdminAlertRecord,
  type AdminAlertsState,
} from '../../lib/adminApp';
import HolidayReminders from './HolidayReminders';

// 'install' | 'enable' | 'test' | 'disable', or the endpoint of a device being removed.
type Busy = string | null;

const primaryButton =
  'inline-flex items-center justify-center rounded-2xl border border-dojo-red/30 bg-dojo-red px-5 py-3 font-heading text-lg tracking-wider text-white transition-all hover:border-dojo-red hover:bg-dojo-crimson disabled:cursor-not-allowed disabled:opacity-60';
const secondaryButton =
  'inline-flex items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] px-5 py-3 font-heading text-lg tracking-wider text-white transition-all hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-60';

const KIND_STYLE: Record<AdminAlertRecord['kind'], string> = {
  booking: 'border-dojo-gold/30 bg-dojo-gold/10 text-dojo-gold',
  meeting: 'border-dojo-gold/30 bg-dojo-gold/10 text-dojo-gold',
  payment: 'border-green-500/30 bg-green-500/10 text-green-300',
  renewal: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  holiday: 'border-violet-400/30 bg-violet-400/10 text-violet-300',
  monitor: 'border-fuchsia-400/30 bg-fuchsia-400/10 text-fuchsia-300',
  system: 'border-white/15 bg-white/[0.04] text-gray-300',
  digest: 'border-white/15 bg-white/[0.04] text-gray-300',
  test: 'border-white/15 bg-white/[0.04] text-gray-300',
};

function formatWhen(value: string | null): string {
  if (!value) return 'never';
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function StatusChip({ label, value, good }: { label: string; value: string; good: boolean }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
      <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-gray-500">{label}</p>
      <p className={`mt-1 font-medium ${good ? 'text-green-300' : 'text-gray-200'}`}>{value}</p>
    </div>
  );
}

export default function PhoneAlertsPanel() {
  const [state, setState] = useState<AdminAlertsState | null>(null);
  const [localEndpoint, setLocalEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const { canInstall, install } = useInstallPrompt();
  const supported = pushSupported();
  const installed = isInstalledApp();

  const apply = useCallback(async (next: AdminAlertsState) => {
    // A server from before a field existed (mid-deploy, or an older test fixture) leaves it out.
    setState({ ...next, devices: next.devices ?? [], alerts: next.alerts ?? [], holidays: next.holidays ?? [] });
    setLocalEndpoint((await currentSubscription())?.endpoint ?? null);
  }, []);

  const refresh = useCallback(async () => {
    const next = await adminAlertsRequest('status');
    await apply((await syncAlerts(next)) ?? next);
  }, [apply]);

  useEffect(() => {
    refresh().catch((error) => setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) }));
  }, [refresh]);

  // Refresh the log when an alert lands while the dashboard is open.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'admin-alert') refresh().catch(() => {});
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [refresh]);

  const run = async (kind: Busy, action: () => Promise<AdminAlertsState>, success: (next: AdminAlertsState) => string) => {
    setBusy(kind);
    setMessage(null);
    try {
      const next = await action();
      await apply(next);
      setMessage({ tone: 'ok', text: success(next) });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Something went wrong' });
    } finally {
      setBusy(null);
    }
  };

  const thisDeviceOn = Boolean(localEndpoint && state?.devices.some((device) => device.endpoint === localEndpoint));
  const blocked = supported && Notification.permission === 'denied';
  const deviceStatus = !supported ? 'Not supported' : blocked ? 'Blocked' : thisDeviceOn ? 'On' : 'Off';

  const turnOn = () => run('enable', () => enableAlerts(state!.publicKey),
    () => 'Alerts are on for this app. Send a test to confirm.');
  const turnOff = () => run('disable', () => disableAlerts(), () => 'Alerts are off for this device.');
  const sendTest = () => run('test', () => adminAlertsRequest('test'), (next) => {
    const result = next.result;
    if (!result?.devices) return 'No device has alerts on yet. Turn them on in the installed app first.';
    const plural = result.devices === 1 ? '' : 's';
    return `Test alert sent to ${result.delivered} of ${result.devices} device${plural}.`
      + (result.failed ? ` ${result.failed} failed.` : ' Check your phone.');
  });
  const remove = (endpoint: string) => run(endpoint,
    () => (endpoint === localEndpoint ? disableAlerts() : adminAlertsRequest('unsubscribe', { endpoint })),
    () => 'Device removed.');

  return (
    <section className="mt-6 rounded-[1.75rem] border border-dojo-gold/20 bg-white/[0.04] p-5 backdrop-blur-xl sm:p-6">
      <p className="text-[11px] font-mono uppercase tracking-[0.3em] text-dojo-gold">Phone alerts</p>
      <h2 className="mt-2 font-heading text-3xl tracking-wide text-white sm:text-4xl">
        A ping for what matters, on this phone.
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-400">
        Booked calls and their reminders, payments, refunds and disputes, holiday reminders, and preorders, launches and
        offers from the monitored Apple and Samsung sources. Choose what pings you in <Link to="/admin/notification-settings"
        className="text-dojo-gold underline underline-offset-2">Alert settings</Link>. Alerts come only from the installed
        MatBoss Admin app, so Chrome's own notifications can stay blocked.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <StatusChip label="This screen" value={installed ? 'Installed app' : 'Browser tab'} good={installed} />
        <StatusChip label="Alerts on this device" value={deviceStatus} good={thisDeviceOn} />
        <StatusChip label="Devices with alerts" value={state ? String(state.devices.length) : '…'} good={Boolean(state?.devices.length)} />
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {canInstall && !installed && (
          <button type="button" className={primaryButton} disabled={busy !== null}
            onClick={() => { setBusy('install'); install().finally(() => setBusy(null)); }}>
            Install MatBoss Admin
          </button>
        )}
        {installed && supported && !thisDeviceOn && (
          <button type="button" className={primaryButton} disabled={!state || busy !== null || blocked} onClick={turnOn}>
            {busy === 'enable' ? 'Turning on…' : 'Turn on alerts'}
          </button>
        )}
        <button type="button" className={thisDeviceOn ? primaryButton : secondaryButton} disabled={!state || busy !== null} onClick={sendTest}>
          {busy === 'test' ? 'Sending…' : 'Send test alert'}
        </button>
        {thisDeviceOn && (
          <button type="button" className={secondaryButton} disabled={busy !== null} onClick={turnOff}>
            {busy === 'disable' ? 'Turning off…' : 'Turn off here'}
          </button>
        )}
      </div>

      <div className="mt-3 min-h-6 text-sm" role="status">
        {message && <span className={message.tone === 'ok' ? 'text-green-300' : 'text-red-300'}>{message.text}</span>}
      </div>

      {!installed && (
        <div className="mt-1 rounded-2xl border border-white/10 bg-black/25 p-4 text-xs leading-relaxed text-gray-400">
          <p className="font-medium text-gray-200">Alerts turn on inside the installed app only.</p>
          <ol className="mt-2 list-decimal space-y-1 pl-4">
            <li>Open <span className="font-mono text-gray-300">matboss.online/admin</span> in Chrome on your phone.</li>
            <li>
              Tap ⋮ → <span className="text-gray-300">Add to home screen</span> → <span className="text-gray-300">Install</span>.
              Don't pick <span className="text-gray-300">Create shortcut</span>: a shortcut can't have its own notification permission.
            </li>
            <li>Open <span className="text-gray-300">MatBoss Admin</span> from the home screen, unlock, tap <span className="text-gray-300">Turn on alerts</span> and allow.</li>
          </ol>
          <p className="mt-2">
            On an iPhone (iOS 16.4 or later): open the page in Safari, tap Share → <span className="text-gray-300">Add to Home Screen</span>,
            then open MatBoss Admin from the Home Screen and turn alerts on there. Web alerts on iPhone work only from the Home
            Screen app.
          </p>
        </div>
      )}
      {blocked && (
        <p className="mt-2 text-xs leading-relaxed text-red-300">
          Notifications are blocked for this app. Allow them in Android Settings → Apps → MatBoss Admin → Notifications.
        </p>
      )}

      {state && state.devices.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[11px] font-mono uppercase tracking-[0.3em] text-gray-400">Devices</h3>
          <ul className="mt-3 space-y-2">
            {state.devices.map((device) => (
              <li key={device.endpoint} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm text-white">
                    {device.label || 'Unnamed device'}
                    {device.endpoint === localEndpoint && <span className="ml-2 text-xs text-dojo-gold">this device</span>}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    Added {formatWhen(device.created_at)} · last delivered {formatWhen(device.last_success_at)}
                    {device.last_status && (device.last_status < 200 || device.last_status >= 300)
                      ? ` · last attempt failed (${device.last_status})` : ''}
                  </p>
                </div>
                <button type="button" className="text-xs font-mono uppercase tracking-[0.2em] text-gray-400 hover:text-red-300 disabled:opacity-50"
                  disabled={busy !== null} onClick={() => remove(device.endpoint)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {state && <HolidayReminders holidays={state.holidays} />}

      <div className="mt-6">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-[11px] font-mono uppercase tracking-[0.3em] text-gray-400">Recent alerts</h3>
          <Link to="/admin/notifications" className="text-xs text-dojo-gold underline underline-offset-2">Open the notification center</Link>
        </div>
        {state && state.alerts.length === 0 && (
          <p className="mt-3 text-sm text-gray-500">No alerts yet. They appear here as bookings and payments come in.</p>
        )}
        <ul className="mt-3 space-y-2">
          {state?.alerts.map((alert) => (
            <li key={alert.alert_key} className="rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.2em] ${KIND_STYLE[alert.kind] ?? KIND_STYLE.test}`}>
                  {alert.kind}
                </span>
                <span className="text-sm font-medium text-white">{alert.title}</span>
              </div>
              <p className="mt-1 whitespace-pre-line text-sm text-gray-300">{alert.body}</p>
              <p className="mt-1 text-xs text-gray-500">
                {formatWhen(alert.created_at)} · delivered to {alert.delivered}
                {alert.failed ? `, failed on ${alert.failed}` : ''}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
