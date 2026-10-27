import { useCallback, useEffect, useState } from 'react';
import { ConfirmButton, errorText, field, formatWhen, kicker, quietButton, secondaryButton, useNotice } from './AdminUi';
import { notificationsRequest, type CallRecord } from '../../lib/notificationsApi';
import { describeOffset } from '../../lib/notificationModel';
import { getZonedParts, zonedTimeToDate } from '../../lib/zonedTime';

// Booked calls for the next 60 days with their reminders, and cancelling or
// moving one. Changes here update MatBoss (reminders and the public calendar);
// the attendee is not emailed, so tell them yourself.

interface CallsPayload {
  calls: CallRecord[];
  scheduleZone: string | null;
  timeZone: string;
}

function zoned(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
    .format(new Date(value));
}

export default function UpcomingCalls({ open }: { open: boolean }) {
  const [data, setData] = useState<CallsPayload | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [moving, setMoving] = useState<{ id: string; value: string } | null>(null);
  const { setNotice, view } = useNotice();

  const load = useCallback(async () => {
    try {
      setData(await notificationsRequest<CallsPayload>('calls'));
      setError('');
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const act = async (id: string, action: () => Promise<unknown>, done: string) => {
    setBusy(id);
    setNotice(null);
    try {
      await action();
      setMoving(null);
      setNotice({ tone: 'ok', text: done });
      await load();
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  const startMove = (call: CallRecord, timeZone: string) => {
    const parts = getZonedParts(new Date(call.startsAt), timeZone);
    setMoving({ id: call.requestId, value: `${parts.dateStr}T${parts.time24}` });
  };

  const upcoming = data?.calls.filter((call) => !call.cancelledAt && Date.parse(call.endsAt) > Date.now()) ?? [];
  return (
    <details open={open} className="rounded-[1.75rem] border border-white/10 bg-white/[0.04] backdrop-blur-xl">
      <summary className="cursor-pointer list-none px-5 py-4 sm:px-6">
        <span className={`${kicker} text-dojo-gold`}>Upcoming calls</span>
        <span className="ml-3 text-sm text-gray-400">{data ? `${upcoming.length} in the next 60 days` : 'Loading…'}</span>
      </summary>
      <div className="px-5 pb-5 sm:px-6">
        {error && <p className="text-sm text-red-300">{error}</p>}
        {data && (
          <p className="text-xs leading-relaxed text-gray-500">
            Times in {data.timeZone.replace(/_/g, ' ')}{data.scheduleZone && data.scheduleZone !== data.timeZone ? ` (booking schedule: ${data.scheduleZone.replace(/_/g, ' ')})` : ''}.
            Cancelling or moving a call here updates its reminders and the public calendar. The attendee isn't emailed, so let them know yourself.
          </p>
        )}
        {view}
        {data && data.calls.length === 0 && <p className="mt-3 text-sm text-gray-500">No calls booked in the next 60 days.</p>}
        <ul className="mt-3 space-y-2">
          {data?.calls.map((call) => {
            const past = Date.parse(call.endsAt) <= Date.now();
            return (
              <li key={call.requestId} className={`rounded-2xl border border-white/10 bg-black/25 p-4 ${call.cancelledAt || past ? 'opacity-60' : ''}`}>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                  <p className="text-sm text-white">{zoned(call.startsAt, data.timeZone)}</p>
                  <p className="font-mono text-[11px] text-gray-500">{call.bookingId}</p>
                </div>
                <p className="mt-1 text-sm text-gray-300">{call.ownerName} · {call.schoolName}</p>
                {data.scheduleZone && data.scheduleZone !== data.timeZone && (
                  <p className="text-xs text-gray-500">{zoned(call.startsAt, data.scheduleZone)}</p>
                )}
                {call.cancelledAt && <p className="mt-1 text-xs text-red-300">Cancelled {formatWhen(call.cancelledAt)}</p>}
                {call.rescheduledFrom && !call.cancelledAt && (
                  <p className="mt-1 text-xs text-amber-200">Moved from {zoned(call.rescheduledFrom, data.timeZone)}</p>
                )}
                {!call.cancelledAt && !past && call.reminders.length > 0 && (
                  <p className="mt-1 text-xs text-gray-500">
                    Reminders: {call.reminders.map((r) => `${describeOffset(r.minutes)} before${r.skipped ? ' (skipped: booked later)' : Date.parse(r.at) < Date.now() ? ' (sent)' : ''}`).join(' · ')}
                  </p>
                )}
                {!call.cancelledAt && !past && (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    {moving?.id === call.requestId ? (
                      <form
                        className="flex flex-wrap items-end gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const [date, time] = moving.value.split('T');
                          const start = zonedTimeToDate(date, time, data.timeZone);
                          void act(call.requestId, () => notificationsRequest('reschedule-call', { requestId: call.requestId, start: start.toISOString() }),
                            'Call moved. Its reminders follow the new time.');
                        }}
                      >
                        <label className="text-xs text-gray-400">
                          New time ({data.timeZone.replace(/_/g, ' ')})
                          <input type="datetime-local" required className={`${field} mt-1`} value={moving.value}
                            onChange={(e) => setMoving({ id: call.requestId, value: e.target.value })} />
                        </label>
                        <button type="submit" className={secondaryButton} disabled={busy !== null}>Move call</button>
                        <button type="button" className={quietButton} onClick={() => setMoving(null)}>Back</button>
                      </form>
                    ) : (
                      <>
                        <button type="button" className={quietButton} disabled={busy !== null} onClick={() => startMove(call, data.timeZone)}>Move…</button>
                        <ConfirmButton
                          label="Cancel call"
                          title="Cancel this call?"
                          message={`${call.ownerName} · ${zoned(call.startsAt, data.timeZone)}. Its reminders stop and the time opens on the public calendar. The attendee isn't emailed.`}
                          confirmLabel="Cancel call"
                          disabled={busy !== null}
                          onConfirm={() => void act(call.requestId, () => notificationsRequest('cancel-call', { requestId: call.requestId }), 'Call cancelled.')}
                        />
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}
