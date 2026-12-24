import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import SEO from '../components/SEO';
import AdminNav from '../components/admin/AdminNav';
import { registerAdminApp } from '../lib/adminApp';
import { adminRequest } from '../lib/adminSession';
import { HOLIDAY_LOOKS, HOLIDAY_LOOK_IDS, type HolidayLookId } from '../lib/holidayLooks';

const smallButton =
  'rounded-xl border border-white/15 px-3 py-2 text-xs text-white transition-colors hover:border-white/40 disabled:cursor-not-allowed disabled:opacity-40';

/** Switches the homepage's Christmas looks. Every change saves at once. */
export default function ChristmasLooksPage() {
  const [looks, setLooks] = useState<HolidayLookId[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void registerAdminApp();
    let cancelled = false;
    adminRequest<{ looks: HolidayLookId[] }>('admin-holiday', { action: 'get' })
      .then((result) => { if (!cancelled) setLooks(result.looks); })
      .catch((error) => { if (!cancelled) setMessage({ ok: false, text: error instanceof Error ? error.message : 'Could not load the looks' }); });
    return () => { cancelled = true; };
  }, []);

  const save = async (next: HolidayLookId[]) => {
    setSaving(true);
    setMessage(null);
    try {
      const result = await adminRequest<{ looks: HolidayLookId[] }>('admin-holiday', { action: 'save', looks: next });
      setLooks(result.looks);
      setMessage({ ok: true, text: result.looks.length ? 'Saved. New visits see the change within about 5 seconds.' : 'Christmas is off. The normal homepage is back within about 5 seconds.' });
    } catch (error) {
      setMessage({ ok: false, text: `Not saved: ${error instanceof Error ? error.message : 'the request failed'}` });
    } finally {
      setSaving(false);
    }
  };

  const count = looks?.length ?? 0;
  const status = count === 0
    ? 'Christmas is off. Visitors see the normal homepage.'
    : count === 1
      ? `Every visitor sees ${HOLIDAY_LOOKS.find((look) => look.id === looks![0])!.name}.`
      : `${count} looks are on. Each visit gets one of them at random.`;

  return (
    <div className="min-h-screen overflow-x-hidden bg-dojo-black pb-24 text-white">
      <SEO title="Admin - Christmas looks" description="Protected MatBoss admin page for the homepage's Christmas looks." canonical="/admin/christmas" noindex />
      <Helmet>
        <link rel="manifest" href="/admin.webmanifest" />
        <meta name="theme-color" content="#0a0a0a" />
      </Helmet>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <AdminNav />
        <header className="mb-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-dojo-gold">Homepage</p>
          <h1 className="mt-2 font-heading text-4xl leading-none tracking-wide sm:text-5xl">Christmas looks.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-gray-400">
            Switch looks on or off for the homepage. Changes save straight away. They stay on until you switch them off.
          </p>
        </header>

        {!looks && !message && <p role="status" className="text-sm text-gray-400">Loading the looks…</p>}

        {looks && (
          <>
            <section className="mb-5 flex flex-col gap-4 rounded-[1.75rem] border border-white/10 bg-white/[0.04] p-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-white">{status}</p>
              <div className="flex shrink-0 flex-wrap gap-2">
                {count > 0 && (
                  <button type="button" disabled={saving} onClick={() => save([])} className="rounded-2xl bg-dojo-red px-5 py-3 font-heading text-lg tracking-wider text-white transition-colors hover:bg-dojo-crimson disabled:opacity-50">
                    Turn all Christmas looks off
                  </button>
                )}
                {count < HOLIDAY_LOOK_IDS.length && (
                  <button type="button" disabled={saving} onClick={() => save(HOLIDAY_LOOK_IDS)} className="rounded-2xl border border-white/15 px-5 py-3 text-sm text-white hover:border-white/40 disabled:opacity-50">
                    Turn all on
                  </button>
                )}
              </div>
            </section>

            <ul className="grid gap-4 sm:grid-cols-2">
              {HOLIDAY_LOOKS.map((look) => {
                const on = looks.includes(look.id);
                return (
                  <li key={look.id} className={`overflow-hidden rounded-[1.75rem] border bg-white/[0.04] ${on ? 'border-dojo-gold/50' : 'border-white/10'}`}>
                    <div aria-hidden="true" className={`flex h-10 ${on ? '' : 'opacity-40'}`}>
                      {look.swatches.map((color, i) => <span key={color} className={i === 0 ? 'flex-[3]' : 'flex-1'} style={{ backgroundColor: color }} />)}
                    </div>
                    <div className="p-5">
                      <div className="flex items-center justify-between gap-3">
                        <h2 className="text-base font-semibold">{look.name}</h2>
                        <button
                          type="button" role="switch" aria-checked={on} aria-label={look.name} disabled={saving}
                          onClick={() => save(on ? looks.filter((id) => id !== look.id) : [...looks, look.id])}
                          className="flex items-center gap-2 rounded-full p-1 text-xs text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-dojo-gold disabled:opacity-50"
                        >
                          {on ? 'On' : 'Off'}
                          <span className={`flex h-7 w-12 items-center rounded-full p-1 transition-colors ${on ? 'justify-end bg-green-600' : 'justify-start bg-white/15'}`}>
                            <span className="h-5 w-5 rounded-full bg-white" />
                          </span>
                        </button>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-gray-400">{look.blurb}</p>
                      <div className="mt-4 flex gap-2">
                        <a href={`/homepage?look=${look.id}`} target="_blank" rel="noreferrer" aria-label={`Preview ${look.name}`} className={smallButton}>Preview</a>
                        <button type="button" disabled={saving || (on && count === 1)} onClick={() => save([look.id])} aria-label={`Only ${look.name}`} className={smallButton}>Only this one</button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {message && (
          <p role={message.ok ? 'status' : 'alert'} className={`fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-2xl border bg-dojo-carbon p-4 text-center text-sm ${message.ok ? 'border-green-500/40 text-green-200' : 'border-red-500/50 text-red-200'}`}>
            {message.text}
          </p>
        )}
      </main>
    </div>
  );
}
