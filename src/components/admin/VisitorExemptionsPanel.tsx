import { useCallback, useEffect, useState } from 'react';
import { AdminLockedError, adminRequest } from '../../lib/adminSession';

// The visitor-exemption table on /admin.
//
// An address listed here never sees fabricated activity: no rotating grid, no
// invented names or numbers, no stored visitor profile. 46.125.137.115 is built in
// and cannot be removed. "Forget" also deletes any stored profile, so the address
// is treated as brand new next time.

interface ExemptionRow {
  ip: string;
  note: string | null;
  created_at: string;
  built_in: boolean;
}

interface VisitorsPayload {
  exemptions: ExemptionRow[];
  summary: { tracked: number; last_seen: string | null };
  canSave: boolean;
}

const field =
  'w-full rounded-xl border border-white/10 bg-dojo-carbon px-3 py-2 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-dojo-red/60';
const button =
  'inline-flex items-center justify-center rounded-xl border border-dojo-red/30 bg-dojo-red px-4 py-2 text-sm font-semibold text-white transition-all hover:border-dojo-red hover:bg-dojo-crimson disabled:cursor-not-allowed disabled:opacity-50';
const quietButton =
  'inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-xs text-gray-200 transition-all hover:border-white/30 disabled:opacity-40';

function when(value: string): string {
  const time = Date.parse(value);
  if (!Number.isFinite(time) || time <= 0) return '—';
  return new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function VisitorExemptionsPanel() {
  const [data, setData] = useState<VisitorsPayload | null>(null);
  const [ip, setIp] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await adminRequest<VisitorsPayload>('admin-visitors', { action: 'list' }));
      setError('');
    } catch (err) {
      if (err instanceof AdminLockedError) return;
      setError(err instanceof Error ? err.message : 'Could not load the list');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const run = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError('');
    try {
      setData(await adminRequest<VisitorsPayload>('admin-visitors', body));
      return true;
    } catch (err) {
      if (err instanceof AdminLockedError) return false;
      setError(err instanceof Error ? err.message : 'That did not work');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-6 rounded-[1.75rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.3em] text-dojo-gold">Visitor exemptions</p>
          <h2 className="mt-2 font-heading text-2xl tracking-wide text-white sm:text-3xl">Addresses that see the honest calendar.</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-400">
            Anyone listed here is never shown invented activity: no rotating grid, no made-up names or numbers, and no
            visitor profile is stored for them. <span className="font-mono text-gray-300">46.125.137.115</span> is built
            in. Add your own connection, your staff, or anyone who should not be part of the test.
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-right">
          <p className="text-[10px] font-mono uppercase tracking-widest text-gray-500">Tracked visitors</p>
          <p className="font-heading text-3xl tracking-wide text-white">{data?.summary.tracked ?? '—'}</p>
          <p className="text-[10px] text-gray-500">last seen {data?.summary.last_seen ? when(data.summary.last_seen) : '—'}</p>
        </div>
      </div>

      <form
        className="mt-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!ip.trim()) return;
          if (await run({ action: 'add', ip: ip.trim(), note: note.trim() || null })) { setIp(''); setNote(''); }
        }}
      >
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-mono uppercase tracking-widest text-gray-400">IP address</span>
          <input className={field} value={ip} onChange={(e) => setIp(e.target.value)} placeholder="203.0.113.10" inputMode="decimal" required />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-mono uppercase tracking-widest text-gray-400">Note (optional)</span>
          <input className={field} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Office, my phone" />
        </label>
        <button type="submit" className={`${button} self-end`} disabled={busy || !data?.canSave}>
          {busy ? 'Saving…' : 'Exempt'}
        </button>
      </form>

      {!data?.canSave && (
        <p className="mt-3 text-xs text-amber-200">
          No database is configured, so only the built-in address applies and changes cannot be saved.
        </p>
      )}
      <div className="mt-2 min-h-5 text-sm text-red-300">{error}</div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-[11px] font-mono uppercase tracking-widest text-gray-500">
              <th className="py-2 pr-4">IP address</th>
              <th className="py-2 pr-4">Note</th>
              <th className="py-2 pr-4">Added</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {(data?.exemptions ?? []).map((row) => (
              <tr key={row.ip} className="border-b border-white/5">
                <td className="py-2.5 pr-4 font-mono text-gray-100">{row.ip}</td>
                <td className="py-2.5 pr-4 text-gray-400">{row.note ?? '—'}</td>
                <td className="py-2.5 pr-4 text-gray-500">{row.built_in ? 'Built in' : when(row.created_at)}</td>
                <td className="py-2.5 text-right">
                  <div className="inline-flex gap-2">
                    <button
                      type="button"
                      className={quietButton}
                      disabled={busy}
                      onClick={() => void run({ action: 'forget', ip: row.ip })}
                      title="Delete any stored profile for this address"
                    >
                      Forget
                    </button>
                    <button
                      type="button"
                      className={quietButton}
                      disabled={busy || row.built_in}
                      onClick={() => void run({ action: 'remove', ip: row.ip })}
                    >
                      {row.built_in ? 'Permanent' : 'Remove'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {data && data.exemptions.length === 0 && (
              <tr><td colSpan={4} className="py-3 text-gray-500">No exemptions.</td></tr>
            )}
            {!data && <tr><td colSpan={4} className="py-3 text-gray-500">Loading…</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
