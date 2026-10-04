import { useState } from 'react';
import { unlockAdmin } from '../../lib/adminSession';
import { isInstalledAdmin } from '../../lib/installedAdmin';

const inputClass =
  'w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-dojo-red';
const buttonClass =
  'inline-flex items-center justify-center rounded-2xl border border-dojo-red/30 bg-dojo-red px-5 py-3 font-heading text-lg tracking-wider text-white transition-all hover:border-dojo-red hover:bg-dojo-crimson disabled:cursor-not-allowed disabled:opacity-60';

/** The installed phone app remembers this device; browser sessions end with the tab. */
export default function AdminUnlockForm() {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await unlockAdmin(password);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin access failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="w-full max-w-xl rounded-[1.75rem] border border-white/10 bg-black/30 p-4 sm:p-5">
      <label className="block">
        <span className="mb-2 block text-[11px] font-mono uppercase tracking-[0.3em] text-gray-400">Admin password</span>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Netlify PASSWORD"
            className={inputClass}
            autoComplete="current-password"
            required
          />
          <button type="submit" className={buttonClass} disabled={busy}>
            {busy ? 'Unlocking...' : 'Unlock'}
          </button>
        </div>
      </label>
      <p className="mt-3 text-xs text-gray-400">
        {isInstalledAdmin()
          ? 'This installed app stays signed in on this device. Use Lock to sign out. After 90 days without use, unlock again.'
          : 'This browser tab requires your password. Install the Admin app to stay signed in on your phone.'}
      </p>
      <div className="mt-3 min-h-6 text-sm text-red-300">{error}</div>
    </form>
  );
}
