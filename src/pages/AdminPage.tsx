import { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import SEO from '../components/SEO';
import PhoneAlertsPanel from '../components/admin/PhoneAlertsPanel';
import { registerAdminApp } from '../lib/adminApp';

type Primitive = string | number | boolean | null;

interface AdminSubmission {
  email: string;
  active_stage: string;
  onboarding_data: Record<string, unknown> | null;
  intelligence: Record<string, unknown> | null;
  completed_at: string | null;
  first_report_sent_at: string | null;
  created_at: string;
  updated_at: string;
}

type RequestState = 'idle' | 'loading' | 'success' | 'error';

const inputClass =
  'w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-dojo-red';
const buttonClass =
  'inline-flex items-center justify-center rounded-2xl border border-dojo-red/30 bg-dojo-red px-5 py-3 font-heading text-lg tracking-wider text-white transition-all hover:border-dojo-red hover:bg-dojo-crimson disabled:cursor-not-allowed disabled:opacity-60';

function formatDate(value: string | null): string {
  if (!value) return 'Not available';

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;

  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function formatLabel(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatPrimitive(value: Primitive): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value === null) return 'None';
  return String(value);
}

function isPrimitive(value: unknown): value is Primitive {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

function DataNode({
  label,
  value,
  depth = 0,
}: {
  label: string;
  value: unknown;
  depth?: number;
}) {
  if (isPrimitive(value)) {
    return (
      <div className="rounded-2xl border border-white/5 bg-black/20 p-4">
        <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-gray-500">{formatLabel(label)}</p>
        <p className="mt-2 break-words text-sm leading-relaxed text-white">{formatPrimitive(value)}</p>
      </div>
    );
  }

  if (Array.isArray(value)) {
    return (
      <section className="rounded-3xl border border-white/5 bg-white/[0.03] p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h4 className="text-xs font-mono uppercase tracking-[0.25em] text-gray-400">{formatLabel(label)}</h4>
          <span className="rounded-full border border-white/10 px-2 py-1 text-[10px] font-mono uppercase tracking-[0.2em] text-gray-500">
            {value.length} items
          </span>
        </div>
        <div className="space-y-3">
          {value.map((item, index) => (
            <DataNode key={`${label}-${index}`} label={`${label} ${index + 1}`} value={item} depth={depth + 1} />
          ))}
        </div>
      </section>
    );
  }

  if (!value || typeof value !== 'object') {
    return null;
  }

  const entries = Object.entries(value);

  return (
    <section className={`rounded-3xl border border-white/5 bg-white/[0.03] p-4 ${depth === 0 ? 'backdrop-blur-sm' : ''}`}>
      <h4 className="mb-4 text-xs font-mono uppercase tracking-[0.25em] text-gray-400">{formatLabel(label)}</h4>
      <div className="grid gap-3 md:grid-cols-2">
        {entries.map(([key, entryValue]) => (
          <DataNode key={`${label}-${key}`} label={key} value={entryValue} depth={depth + 1} />
        ))}
      </div>
    </section>
  );
}

function SubmissionCard({ submission }: { submission: AdminSubmission }) {
  const onboardingData = submission.onboarding_data ?? {};
  const profile = typeof onboardingData.profile === 'object' && onboardingData.profile ? onboardingData.profile as Record<string, unknown> : {};
  const schoolName = typeof profile.schoolName === 'string' && profile.schoolName.trim() ? profile.schoolName : 'Unnamed school';
  const ownerName = typeof profile.ownerName === 'string' && profile.ownerName.trim() ? profile.ownerName : 'Unknown owner';
  const activeStage = submission.active_stage || 'success';

  return (
    <article className="overflow-hidden rounded-[2rem] border border-white/10 bg-black/40 shadow-[0_30px_120px_rgba(0,0,0,0.35)] backdrop-blur-xl">
      <div className="border-b border-white/5 bg-gradient-to-r from-white/[0.07] via-transparent to-dojo-red/10 px-6 py-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.35em] text-dojo-red">Completed Onboarding</p>
            <h2 className="mt-2 font-heading text-4xl tracking-wide text-white">{schoolName}</h2>
            <p className="mt-2 text-sm text-gray-300">{ownerName} · {submission.email}</p>
          </div>
          <div className="grid gap-2 text-sm text-gray-300 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-gray-500">Completed</p>
              <p className="mt-1 text-white">{formatDate(submission.completed_at)}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-gray-500">Stage</p>
              <p className="mt-1 text-white">{formatLabel(activeStage)}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-gray-500">First Report</p>
              <p className="mt-1 text-white">{formatDate(submission.first_report_sent_at)}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 px-6 py-6">
        <DataNode label="Profile" value={profile} />
        <DataNode label="Integration" value={onboardingData.integration} />
        <DataNode label="Automation" value={onboardingData.automation} />
        <DataNode label="Trial Config" value={onboardingData.trialConfig} />
        <DataNode label="Intelligence" value={submission.intelligence ?? {}} />
        <DataNode label="Full Submission Payload" value={onboardingData} />
      </div>
    </article>
  );
}

export default function AdminPage() {
  const [password, setPassword] = useState('');
  const [requestState, setRequestState] = useState<RequestState>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [submissions, setSubmissions] = useState<AdminSubmission[]>([]);
  const [unlockedPassword, setUnlockedPassword] = useState('');

  // Makes /admin installable as its own app and lets it receive phone alerts.
  useEffect(() => {
    void registerAdminApp();
  }, []);

  const stats = useMemo(() => {
    return {
      total: submissions.length,
      withReport: submissions.filter((item) => item.first_report_sent_at).length,
      latest: submissions[0]?.completed_at ? formatDate(submissions[0].completed_at) : 'No submissions',
    };
  }, [submissions]);

  const loadSubmissions = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setRequestState('loading');
    setErrorMessage('');

    try {
      const response = await fetch('/.netlify/functions/admin-onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(typeof payload.error === 'string' ? payload.error : 'Admin access failed');
      }

      setSubmissions(Array.isArray(payload.submissions) ? payload.submissions : []);
      setUnlockedPassword(password);
      setRequestState('success');
    } catch (error) {
      setSubmissions([]);
      setRequestState('error');
      setErrorMessage(error instanceof Error ? error.message : 'Admin access failed');
    }
  };

  return (
    <div className="min-h-screen overflow-hidden bg-dojo-black text-white">
      <SEO
        title="Admin - Onboarding Reports"
        description="Protected MatBoss admin view for completed onboarding submissions."
        canonical="/admin"
        noindex
      />
      <Helmet>
        <link rel="manifest" href="/admin.webmanifest" />
        <meta name="theme-color" content="#0a0a0a" />
      </Helmet>

      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(212,160,23,0.12),transparent_30%),radial-gradient(circle_at_top_right,rgba(220,38,38,0.18),transparent_28%),linear-gradient(180deg,rgba(255,255,255,0.03),transparent_40%)]" />
      <div className="absolute inset-0 dojo-mat-bg opacity-30" />

      <main className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <section className="overflow-hidden rounded-[2.25rem] border border-white/10 bg-white/[0.04] p-6 shadow-[0_30px_120px_rgba(0,0,0,0.45)] backdrop-blur-2xl sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="text-[11px] font-mono uppercase tracking-[0.4em] text-dojo-gold">MatBoss Admin</p>
              <h1 className="mt-3 font-heading text-5xl leading-none tracking-wide text-white sm:text-6xl">
                Completed onboarding reports.
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-gray-300 sm:text-base">
                Enter the Netlify `PASSWORD` to view every field captured after onboarding is completed, including the final profile, integration setup, automation state, timing rules, and intelligence snapshot.
              </p>
            </div>

            <form onSubmit={loadSubmissions} className="w-full max-w-xl rounded-[1.75rem] border border-white/10 bg-black/30 p-4 sm:p-5">
              <label className="block">
                <span className="mb-2 block text-[11px] font-mono uppercase tracking-[0.3em] text-gray-400">Admin password</span>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Netlify PASSWORD"
                    className={inputClass}
                    required
                  />
                  <button type="submit" className={buttonClass} disabled={requestState === 'loading'}>
                    {requestState === 'loading' ? 'Unlocking...' : 'Unlock'}
                  </button>
                </div>
              </label>
              <div className="mt-3 min-h-6 text-sm text-gray-400">
                {requestState === 'error' && <span className="text-red-300">{errorMessage}</span>}
                {requestState === 'success' && <span className="text-green-300">Access granted.</span>}
              </div>
            </form>
          </div>
        </section>

        {requestState === 'success' && unlockedPassword && <PhoneAlertsPanel password={unlockedPassword} />}

        <section className="mt-6 grid gap-4 md:grid-cols-3">
          <div className="rounded-[1.75rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl">
            <p className="text-[11px] font-mono uppercase tracking-[0.3em] text-gray-500">Completed submissions</p>
            <p className="mt-3 font-heading text-5xl tracking-wide text-white">{stats.total}</p>
          </div>
          <div className="rounded-[1.75rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl">
            <p className="text-[11px] font-mono uppercase tracking-[0.3em] text-gray-500">First reports sent</p>
            <p className="mt-3 font-heading text-5xl tracking-wide text-white">{stats.withReport}</p>
          </div>
          <div className="rounded-[1.75rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl">
            <p className="text-[11px] font-mono uppercase tracking-[0.3em] text-gray-500">Latest completion</p>
            <p className="mt-3 text-lg leading-snug text-white">{stats.latest}</p>
          </div>
        </section>

        <section className="mt-6 space-y-6">
          {requestState !== 'success' && (
            <div className="rounded-[1.75rem] border border-dashed border-white/10 bg-black/20 p-8 text-center text-sm text-gray-400">
              Unlock the admin view to load completed onboarding submissions.
            </div>
          )}

          {requestState === 'success' && submissions.length === 0 && (
            <div className="rounded-[1.75rem] border border-white/10 bg-black/20 p-8 text-center text-sm text-gray-400">
              No completed onboarding submissions were found in the database.
            </div>
          )}

          {submissions.map((submission) => (
            <SubmissionCard key={`${submission.email}-${submission.completed_at ?? submission.updated_at}`} submission={submission} />
          ))}
        </section>
      </main>
    </div>
  );
}
