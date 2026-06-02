import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SEO from '../components/SEO';
import {
  changePassword,
  clearSession,
  fetchAccount,
  getSession,
  type AccountProfile,
  type MembershipInfo,
} from '../lib/account';

const inputClass =
  'w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-dojo-red';
const buttonClass =
  'inline-flex items-center justify-center rounded-2xl border border-dojo-red/30 bg-dojo-red px-5 py-3 font-heading text-lg tracking-wider text-white transition-all hover:border-dojo-red hover:bg-dojo-crimson disabled:cursor-not-allowed disabled:opacity-60';

function formatDate(value: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(parsed);
}

function MembershipBadge({ membership }: { membership: MembershipInfo | null }) {
  if (!membership) {
    return (
      <span className="rounded-full border border-white/15 px-3 py-1 text-[10px] font-mono uppercase tracking-[0.2em] text-gray-400">
        Status unavailable
      </span>
    );
  }
  const tone = membership.active
    ? 'border-green-400/30 bg-green-400/10 text-green-300'
    : 'border-amber-400/30 bg-amber-400/10 text-amber-300';
  return (
    <span className={`rounded-full border px-3 py-1 text-[10px] font-mono uppercase tracking-[0.2em] ${tone}`}>
      {membership.active ? 'Active membership' : membership.status ? `Subscription ${membership.status}` : 'No active subscription'}
    </span>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/5 bg-black/20 p-4">
      <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-gray-500">{label}</p>
      <p className="mt-2 break-words text-sm text-white">{value}</p>
    </div>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [membership, setMembership] = useState<MembershipInfo | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');

  // Reset password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwState, setPwState] = useState<'idle' | 'saving' | 'success' | 'error'>('idle');
  const [pwMessage, setPwMessage] = useState('');

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!getSession()) {
      navigate('/login', { replace: true });
      return;
    }

    let active = true;
    fetchAccount()
      .then(({ account: acct, membership: member }) => {
        if (!active) return;
        setAccount(acct);
        setMembership(member);
        setLoadState('ready');
      })
      .catch((err) => {
        if (!active) return;
        // Session lib already clears the session on 401.
        if (!getSession()) {
          navigate('/login', { replace: true });
          return;
        }
        setLoadError(err instanceof Error ? err.message : 'Could not load your account');
        setLoadState('error');
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  const handleLogout = () => {
    clearSession();
    navigate('/login', { replace: true });
  };

  const handleResetPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPwMessage('');

    if (newPassword.length < 8) {
      setPwState('error');
      setPwMessage('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwState('error');
      setPwMessage('New password and confirmation do not match.');
      return;
    }

    setPwState('saving');
    try {
      await changePassword(currentPassword, newPassword);
      setPwState('success');
      setPwMessage('Password updated. Use it next time you sign in.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      // If the session expired mid-flow, the lib cleared it — bounce to login.
      if (!getSession()) {
        navigate('/login', { replace: true });
        return;
      }
      setPwState('error');
      setPwMessage(err instanceof Error ? err.message : 'Could not update password.');
    }
  };

  return (
    <div className="min-h-screen bg-dojo-black text-white dojo-mat-bg">
      <SEO
        title="Account Dashboard - MatBoss"
        description="Your MatBoss account dashboard."
        canonical="/dashboard"
        noindex
      />

      <main className="relative mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.4em] text-dojo-gold">MatBoss Account</p>
            <h1 className="mt-2 font-heading text-4xl leading-none tracking-wide text-white sm:text-5xl">
              Dashboard
            </h1>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center justify-center self-start rounded-2xl border border-white/15 px-4 py-2 text-sm text-gray-300 transition-colors hover:border-white hover:text-white"
          >
            Log out
          </button>
        </header>

        {loadState === 'loading' && (
          <div className="mt-8 rounded-[1.75rem] border border-white/10 bg-black/20 p-8 text-center text-sm text-gray-400">
            Loading your account…
          </div>
        )}

        {loadState === 'error' && (
          <div className="mt-8 rounded-[1.75rem] border border-red-500/30 bg-red-500/10 p-8 text-center text-sm text-red-300">
            {loadError}
          </div>
        )}

        {loadState === 'ready' && account && (
          <>
            <section className="mt-8 overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-heading text-2xl tracking-wide text-white">Account</h2>
                <MembershipBadge membership={membership} />
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <InfoRow label="Owner" value={account.owner_name || '—'} />
                <InfoRow label="Email" value={account.email} />
                <InfoRow label="Phone" value={account.phone || '—'} />
                <InfoRow label="Email verified" value={account.email_verified ? 'Yes' : 'No'} />
                <InfoRow label="Member since" value={formatDate(account.created_at)} />
                <InfoRow
                  label="Renews / ends"
                  value={membership?.current_period_end ? formatDate(membership.current_period_end) : '—'}
                />
              </div>
            </section>

            <section className="mt-6 overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl sm:p-8">
              <h2 className="font-heading text-2xl tracking-wide text-white">Reset password</h2>
              <p className="mt-2 text-sm text-gray-400">
                Confirm your current password to set a new one. The change applies immediately.
              </p>

              <form onSubmit={handleResetPassword} className="mt-5 space-y-4">
                <label className="block">
                  <span className="mb-2 block text-[11px] font-mono uppercase tracking-[0.3em] text-gray-400">Current password</span>
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    className={inputClass}
                    required
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-[11px] font-mono uppercase tracking-[0.3em] text-gray-400">New password</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="At least 8 characters"
                    className={inputClass}
                    required
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-[11px] font-mono uppercase tracking-[0.3em] text-gray-400">Confirm new password</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className={inputClass}
                    required
                  />
                </label>

                {pwMessage && (
                  <p
                    className={`rounded-2xl border px-4 py-3 text-sm ${
                      pwState === 'success'
                        ? 'border-green-400/30 bg-green-400/10 text-green-300'
                        : 'border-red-500/30 bg-red-500/10 text-red-300'
                    }`}
                  >
                    {pwMessage}
                  </p>
                )}

                <button type="submit" className={buttonClass} disabled={pwState === 'saving'}>
                  {pwState === 'saving' ? 'Updating...' : 'Reset Password'}
                </button>
              </form>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
