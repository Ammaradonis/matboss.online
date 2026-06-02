import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SEO from '../components/SEO';
import { getSession, login } from '../lib/account';

const inputClass =
  'w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-dojo-red';
const buttonClass =
  'inline-flex w-full items-center justify-center rounded-2xl border border-dojo-red/30 bg-dojo-red px-5 py-3 font-heading text-lg tracking-wider text-white transition-all hover:border-dojo-red hover:bg-dojo-crimson disabled:cursor-not-allowed disabled:opacity-60';

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Already signed in → go straight to the dashboard.
  useEffect(() => {
    window.scrollTo(0, 0);
    if (getSession()) navigate('/dashboard', { replace: true });
  }, [navigate]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(email, password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-dojo-black text-white dojo-mat-bg">
      <SEO
        title="Account Login - MatBoss"
        description="Log in to your MatBoss account dashboard."
        canonical="/login"
        noindex
      />

      <main className="relative mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
        <div className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-7 shadow-[0_30px_120px_rgba(0,0,0,0.45)] backdrop-blur-2xl sm:p-9">
          <Link to="/" className="mb-6 inline-flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-dojo-red font-heading text-sm text-white">M</span>
            <span className="font-heading text-lg tracking-wider text-white">MatBoss</span>
          </Link>

          <h1 className="font-heading text-4xl leading-none tracking-wide text-white sm:text-5xl">
            Member Login
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-gray-400">
            Access your account dashboard. Sign in with the email and password from your MatBoss signup.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <label className="block">
              <span className="mb-2 block text-[11px] font-mono uppercase tracking-[0.3em] text-gray-400">Email</span>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@yourdojo.com"
                className={inputClass}
                required
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-[11px] font-mono uppercase tracking-[0.3em] text-gray-400">Password</span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                className={inputClass}
                required
              />
            </label>

            {error && (
              <p className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {error}
              </p>
            )}

            <button type="submit" className={buttonClass} disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-gray-500">
            Not a member yet?{' '}
            <Link to="/pricing" className="text-dojo-red hover:text-white transition-colors">
              See pricing
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
