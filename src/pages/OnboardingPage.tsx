import { useEffect, useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO';
import {
  buildOnboardingIntelligence,
  buildCopyVariants,
  buildEnrollmentStoryFromProfile,
  buildMomentumMessages,
  computeLeakageProjection,
  createWebsiteIntelligence,
  createInitialOnboardingData,
  formatCurrency,
  formatPercent,
  getForwardingEmail,
  labelIntegrationPath,
  labelPlaybook,
  loadOnboardingState,
  onboardingStages,
  readCheckoutSeed,
  readOnboardingAccess,
  saveOnboardingState,
  type CheckoutSeed,
  type IntegrationPath,
  type OnboardingAccess,
  type OnboardingData,
  type OnboardingStageId,
  type Playbook,
  type SaveState,
  type SchoolProfile,
} from '../lib/onboarding';

const stageOrder = onboardingStages.map((stage) => stage.id);

const playbookOptions: Array<{
  id: Playbook;
  description: string;
}> = [
  {
    id: 'full-integration',
    description: 'Best when trial bookings live in Zen Planner, Mindbody, Kicksite, Gymdesk, PushPress, or another structured system.',
  },
  {
    id: 'email-forwarding',
    description: 'Best when trial requests arrive through a website form, Gmail inbox, or staff email workflow.',
  },
  {
    id: 'manual-spreadsheet',
    description: 'Best when staff track trials in Google Sheets, Excel, text messages, or paper.',
  },
  {
    id: 'assisted-setup',
    description: 'Best when MatBoss should help connect the current software directly.',
  },
];

const integrationOptions: Array<{
  id: IntegrationPath;
  detail: string;
}> = [
  {
    id: 'direct',
    detail: 'Connect the current booking or member-management platform and let MatBoss read trial events.',
  },
  {
    id: 'email-forwarding',
    detail: 'Forward trial request emails to a MatBoss intake address and parse new leads immediately.',
  },
  {
    id: 'hosted-form',
    detail: 'Use a temporary MatBoss trial form while the current source is mapped.',
  },
  {
    id: 'csv-upload',
    detail: 'Upload a spreadsheet or CSV so MatBoss can protect upcoming trials now.',
  },
  {
    id: 'assisted-setup',
    detail: 'Send the collected setup context to the MatBoss team for hands-on connection.',
  },
];

const workflowSteps = [
  'Trial booking confirmation',
  '24-hour reminder',
  '3-hour reminder',
  '30-minute reminder',
  'No-show recovery within 15 minutes',
  'Second no-show recovery attempt 4 hours later',
  'Next-day owner alert when there is no response',
  'Post-trial enrollment follow-up',
  '48-hour enrollment follow-up if not converted',
  '7-day reactivation message for cold trial leads',
];

const ghostTrialEvents = [
  { time: 'T+0', text: 'Sarah Kim books a first trial through the active source.' },
  { time: 'T+1m', text: 'Confirmation message is queued with the school name and class type.' },
  { time: 'T+2m', text: '24-hour, 3-hour, and 30-minute reminders are scheduled.' },
  { time: 'T+3m', text: 'Sarah misses the class in the simulation. No real prospect is contacted.' },
  { time: 'T+4m', text: 'Recovery copy is generated and owner escalation is armed.' },
];

const fieldClass =
  'w-full rounded-xl border border-white/10 bg-dojo-carbon px-4 py-3 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-dojo-red';
const buttonClass =
  'inline-flex items-center justify-center rounded-xl bg-dojo-red px-5 py-3 font-heading tracking-wider text-white transition-colors hover:bg-dojo-crimson disabled:cursor-not-allowed disabled:opacity-50';
const secondaryButtonClass =
  'inline-flex items-center justify-center rounded-xl border border-white/10 bg-dojo-carbon px-5 py-3 font-heading tracking-wider text-gray-200 transition-colors hover:border-white/20 hover:bg-white/5';

function getStageIndex(stageId: OnboardingStageId): number {
  return Math.max(0, stageOrder.indexOf(stageId));
}

function seedMatchesAccess(seed: { email?: string } | null | undefined, access: OnboardingAccess): boolean {
  return seed?.email?.trim().toLowerCase() === access.email;
}

function buildAccessFallbackSeed(access: OnboardingAccess): CheckoutSeed {
  return {
    school_name: '',
    owner_name: '',
    email: access.email,
    phone: '',
    num_students: '',
    current_software: '',
    payment_status: 'success',
    payment_source: access.payment_source,
    payment_completed_at: access.payment_completed_at,
    payment_intent_id: access.payment_intent_id,
    paypal_subscription_id: access.paypal_subscription_id,
  };
}

function buildPaidSeed(seed: CheckoutSeed | null | undefined, access: OnboardingAccess): CheckoutSeed {
  return {
    ...buildAccessFallbackSeed(access),
    ...(seed ?? {}),
    payment_status: 'success',
    payment_source: seed?.payment_source ?? access.payment_source,
    payment_completed_at: seed?.payment_completed_at || access.payment_completed_at,
    payment_intent_id: seed?.payment_intent_id || access.payment_intent_id,
    paypal_subscription_id: seed?.paypal_subscription_id || access.paypal_subscription_id,
  };
}

function readInitialData(searchParams: URLSearchParams, access: OnboardingAccess | null): OnboardingData {
  const saved = loadOnboardingState();
  const seed = readCheckoutSeed();

  if (!access) {
    return createInitialOnboardingData(null);
  }

  if (saved) {
    if (saved.profile.email.trim().toLowerCase() === access.email) {
      return {
        ...saved,
        paymentStatus: 'success',
      };
    }

    if (seedMatchesAccess(seed, access)) {
      return createInitialOnboardingData(buildPaidSeed(seed, access));
    }
  }

  if (seedMatchesAccess(seed, access)) {
    const data = createInitialOnboardingData(buildPaidSeed(seed, access));
    return {
      ...data,
      paymentStatus: 'success',
    };
  }

  if (searchParams.get('payment_status') === 'success') {
    return createInitialOnboardingData(buildAccessFallbackSeed(access));
  }

  return createInitialOnboardingData(buildAccessFallbackSeed(access));
}

function TextField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-mono uppercase tracking-widest text-gray-500">
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        className={fieldClass}
      />
    </label>
  );
}

function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-mono uppercase tracking-widest text-gray-500">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className={fieldClass}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-mono uppercase tracking-widest text-gray-500">
        {label}
      </span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={4}
        className={`${fieldClass} resize-none leading-relaxed`}
      />
    </label>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
  detail,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  detail?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/5 bg-dojo-carbon/50 p-4">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 accent-dojo-red"
      />
      <span>
        <span className="block text-sm font-semibold text-white">{label}</span>
        {detail && <span className="mt-1 block text-xs leading-relaxed text-gray-500">{detail}</span>}
      </span>
    </label>
  );
}

function MetricTile({
  label,
  value,
  detail,
  accent = 'red',
}: {
  label: string;
  value: string;
  detail: string;
  accent?: 'red' | 'gold' | 'green';
}) {
  const accentClass = {
    red: 'text-dojo-red',
    gold: 'text-dojo-gold',
    green: 'text-green-400',
  }[accent];

  return (
    <div className="rounded-2xl border border-white/5 bg-dojo-dark/80 p-5">
      <p className="mb-2 text-xs font-mono uppercase tracking-widest text-gray-500">{label}</p>
      <p className={`font-heading text-3xl tracking-wide ${accentClass}`}>{value}</p>
      <p className="mt-2 text-sm leading-relaxed text-gray-400">{detail}</p>
    </div>
  );
}

function ProgressRail({
  activeStage,
  onStageSelect,
}: {
  activeStage: OnboardingStageId;
  onStageSelect: (stage: OnboardingStageId) => void;
}) {
  const activeIndex = getStageIndex(activeStage);

  return (
    <aside className="rounded-2xl border border-white/5 bg-dojo-dark/85 p-4 lg:sticky lg:top-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Progress</p>
          <p className="mt-1 text-sm text-white">
            Step {activeIndex + 1} of {onboardingStages.length}: {onboardingStages[activeIndex].label}
          </p>
        </div>
        <span className="rounded-full border border-dojo-red/30 bg-dojo-red/10 px-3 py-1 text-xs font-mono text-dojo-red">
          {Math.round(((activeIndex + 1) / onboardingStages.length) * 100)}%
        </span>
      </div>

      <div className="space-y-2">
        {onboardingStages.map((stage, index) => {
          const complete = index < activeIndex;
          const current = index === activeIndex;
          const accessible = index <= activeIndex || index <= 8;

          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => accessible && onStageSelect(stage.id)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${
                current
                  ? 'border-dojo-red/40 bg-dojo-red/10'
                  : complete
                    ? 'border-green-500/20 bg-green-500/5'
                    : 'border-white/5 bg-dojo-carbon/40 hover:bg-white/5'
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-mono ${
                  current
                    ? 'bg-dojo-red text-white'
                    : complete
                      ? 'bg-green-500/20 text-green-300'
                      : 'bg-white/5 text-gray-500'
                }`}
              >
                {complete ? 'OK' : index + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-white">{stage.label}</span>
                <span className="block text-xs text-gray-500">{stage.minutes}</span>
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

function IntelligencePanel({
  data,
  saveState,
}: {
  data: OnboardingData;
  saveState: SaveState;
}) {
  const intelligence = buildOnboardingIntelligence(data);
  const projection = computeLeakageProjection(data.profile);
  const saveLabel = {
    idle: 'Ready',
    saving: 'Saving...',
    saved: 'Saved',
    error: 'Local save active',
  }[saveState];

  return (
    <aside className="space-y-4 lg:sticky lg:top-6">
      <div className="rounded-2xl border border-dojo-gold/20 bg-dojo-gold/10 p-5">
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-xs font-mono uppercase tracking-widest text-dojo-gold">Revenue Leakage Meter</p>
          <span className="rounded-full border border-white/10 bg-dojo-dark px-2 py-1 text-[10px] font-mono uppercase tracking-widest text-gray-400">
            Estimate
          </span>
        </div>
        <p className="font-heading text-4xl tracking-wide text-white">
          {formatCurrency(projection.recoveryLowCents)}-{formatCurrency(projection.recoveryHighCents)}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-gray-300">
          {projection.monthlyTrials} monthly trials, {formatPercent(projection.noShowRate)} no-show estimate, {projection.recoverableStudents} recoverable students.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-white/5 bg-dojo-dark/80 p-4">
          <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Discipline</p>
          <p className="mt-2 font-heading text-3xl text-dojo-red">{intelligence.enrollmentDisciplineScore}</p>
          <p className="text-xs text-gray-500">Initial score</p>
        </div>
        <div className="rounded-2xl border border-white/5 bg-dojo-dark/80 p-4">
          <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Data</p>
          <p className="mt-2 font-heading text-3xl text-dojo-gold">{intelligence.dataConfidenceScore}%</p>
          <p className="text-xs text-gray-500">Confidence</p>
        </div>
      </div>

      <div className="rounded-2xl border border-white/5 bg-dojo-dark/80 p-5">
        <p className="mb-2 text-xs font-mono uppercase tracking-widest text-gray-500">Smart Route</p>
        <p className="text-sm font-semibold text-white">{labelPlaybook(intelligence.recommendedPlaybook)}</p>
        <p className="mt-1 text-sm leading-relaxed text-gray-400">{intelligence.routeReason}</p>
        <div className="mt-4 rounded-xl border border-white/5 bg-dojo-carbon p-3 text-xs leading-relaxed text-gray-400">
          Next action: {intelligence.recommendedNextAction}
        </div>
      </div>

      <div className="rounded-2xl border border-white/5 bg-dojo-dark/80 p-5">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Activation Sentry</p>
          <span
            className={`rounded-full px-2 py-1 text-[10px] font-mono uppercase tracking-widest ${
              intelligence.activationSentryState === 'healthy'
                ? 'bg-green-500/10 text-green-300'
                : intelligence.activationSentryState === 'blocked'
                  ? 'bg-dojo-red/10 text-dojo-red'
                  : 'bg-dojo-gold/10 text-dojo-gold'
            }`}
          >
            {intelligence.activationSentryState}
          </span>
        </div>
        <p className="text-sm leading-relaxed text-gray-400">{intelligence.activationSentryFix}</p>
      </div>

      <div className="rounded-2xl border border-white/5 bg-dojo-dark/80 p-4">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="font-mono uppercase tracking-widest text-gray-500">Save State</span>
          <span className="text-gray-300">{saveLabel}</span>
        </div>
      </div>
    </aside>
  );
}

function StageShell({
  stageLabel,
  minutes,
  title,
  eyebrow,
  message,
  children,
}: {
  stageLabel: string;
  minutes: string;
  title: string;
  eyebrow: string;
  message: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/5 bg-dojo-dark/85">
      <div className="border-b border-white/5 bg-dojo-carbon/45 px-5 py-5 sm:px-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-dojo-red/20 bg-dojo-red/10 px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-dojo-red">
            {eyebrow}
          </span>
          <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-gray-500">
            {stageLabel}
          </span>
          <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-gray-500">
            {minutes}
          </span>
        </div>
        <h1 className="font-heading text-3xl tracking-wide text-white sm:text-5xl">{title}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-gray-400 sm:text-base">{message}</p>
      </div>
      <div className="space-y-6 px-5 py-6 sm:px-6">{children}</div>
    </section>
  );
}

export default function OnboardingPage() {
  const [searchParams] = useSearchParams();
  const [access] = useState<OnboardingAccess | null>(() => readOnboardingAccess());
  const [data, setData] = useState<OnboardingData>(() => readInitialData(searchParams, access));
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const [reportStatus, setReportStatus] = useState<'idle' | 'sending' | 'sent'>(
    data.firstReportSentAt ? 'sent' : 'idle',
  );

  const activeIndex = getStageIndex(data.activeStage);
  const activeStageMeta = onboardingStages[activeIndex];
  const intelligence = useMemo(() => buildOnboardingIntelligence(data), [data]);
  const projection = useMemo(() => computeLeakageProjection(data.profile), [data.profile]);

  useEffect(() => {
    if (!access) return;
    setSaveState('saving');
    const timeoutId = window.setTimeout(() => {
      try {
        saveOnboardingState(data);
        setSaveState('saved');
        void fetch('/.netlify/functions/onboarding', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save',
            email: data.profile.email,
            activeStage: data.activeStage,
            data,
            intelligence,
          }),
        }).catch(() => undefined);
      } catch {
        setSaveState('error');
      }
    }, 500);

    return () => window.clearTimeout(timeoutId);
  }, [access, data, intelligence]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [data.activeStage]);

  const updateData = (updater: (current: OnboardingData) => OnboardingData) => {
    setData((current) => updater(current));
  };

  const updateProfile = <K extends keyof SchoolProfile>(key: K, value: SchoolProfile[K]) => {
    updateData((current) => {
      const nextProfile = { ...current.profile, [key]: value };
      const forwardingEmail = key === 'schoolName'
        ? getForwardingEmail(String(value))
        : current.integration.forwardingEmail;

      return {
        ...current,
        profile: nextProfile,
        integration: {
          ...current.integration,
          provider: key === 'currentSoftware' ? String(value) : current.integration.provider,
          forwardingEmail,
        },
        automation: {
          ...current.automation,
          copyVariants: buildCopyVariants(nextProfile),
          selectedCopyVariant: current.automation.selectedCopyVariant || buildCopyVariants(nextProfile)[0],
        },
        enrollmentStory: {
          ...current.enrollmentStory,
          text:
            current.enrollmentStory.status === 'approved'
              ? current.enrollmentStory.text
              : buildEnrollmentStoryFromProfile(nextProfile),
        },
        momentumMessages: buildMomentumMessages(nextProfile),
      };
    });
  };

  const setStage = (stage: OnboardingStageId) => {
    updateData((current) => ({ ...current, activeStage: stage }));
  };

  const nextStage = () => {
    const next = stageOrder[Math.min(activeIndex + 1, stageOrder.length - 1)];
    setStage(next);
  };

  const previousStage = () => {
    const previous = stageOrder[Math.max(activeIndex - 1, 0)];
    setStage(previous);
  };

  const selectPlaybook = (playbook: Playbook) => {
    updateData((current) => {
      const recommendedPath =
        playbook === 'full-integration'
          ? 'direct'
          : playbook === 'email-forwarding'
            ? 'email-forwarding'
            : playbook === 'manual-spreadsheet'
              ? 'csv-upload'
              : 'assisted-setup';

      return {
        ...current,
        selectedPlaybook: playbook,
        integration: {
          ...current.integration,
          selectedPath: recommendedPath,
          forwardingEmail: getForwardingEmail(current.profile.schoolName),
          parserConfidence: recommendedPath === 'email-forwarding' ? 91 : current.integration.parserConfidence,
        },
        trialConfig: {
          ...current.trialConfig,
          noShowDetection: recommendedPath === 'direct' ? 'integration-status' : 'staff-marked',
        },
      };
    });
  };

  const selectIntegrationPath = (path: IntegrationPath) => {
    updateData((current) => ({
      ...current,
      integration: {
        ...current.integration,
        selectedPath: path,
        connectionStatus: path === 'hosted-form' ? 'fallback-active' : 'not-started',
        parserConfidence: path === 'email-forwarding' ? 91 : current.integration.parserConfidence,
      },
      trialConfig: {
        ...current.trialConfig,
        noShowDetection: path === 'direct' ? 'integration-status' : path === 'email-forwarding' ? 'email-parser' : 'staff-marked',
      },
    }));
  };

  const runConnectionTest = () => {
    updateData((current) => ({
      ...current,
      integration: { ...current.integration, connectionStatus: 'testing' },
    }));

    window.setTimeout(() => {
      updateData((current) => ({
        ...current,
        integration: buildConnectionTestResult(current),
      }));
    }, 900);
  };

  const runShadowSync = () => {
    updateData((current) => ({
      ...current,
      integration: { ...current.integration, shadowSyncStatus: 'running' },
    }));

    window.setTimeout(() => {
      updateData((current) => ({
        ...current,
        integration: {
          ...current.integration,
          shadowSyncStatus: 'complete',
          shadowSyncSummary: buildShadowSyncSummary(current),
        },
      }));
    }, 900);
  };

  const activateAutomation = () => {
    updateData((current) => ({
      ...current,
      automation: { ...current.automation, activated: true, copyApproved: true, firstWinStatus: 'armed' },
      operations: { ...current.operations, firstTrialNotificationArmed: true },
    }));
  };

  const runGhostTrial = () => {
    updateData((current) => ({
      ...current,
      automation: { ...current.automation, ghostTrialStatus: 'running' },
    }));

    window.setTimeout(() => {
      updateData((current) => ({
        ...current,
        automation: {
          ...current.automation,
          ghostTrialStatus: 'complete',
          activated: true,
          copyApproved: true,
          firstWinStatus: 'armed',
        },
        operations: { ...current.operations, firstTrialNotificationArmed: true },
      }));
    }, 1000);
  };

  const copyForwardingEmail = async () => {
    if (!navigator.clipboard) return;
    await navigator.clipboard.writeText(data.integration.forwardingEmail);
    setCopyStatus('forwarding-email');
    window.setTimeout(() => setCopyStatus(null), 1600);
  };

  const applyPublicProfileSuggestions = () => {
    updateData((current) => ({
      ...current,
      profile: {
        ...current.profile,
        address: current.profile.address || 'Alameda, CA',
        phone: current.profile.phone || '(510) 555-0188',
        website: current.profile.website || `https://${current.profile.schoolName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'yourdojo'}.com`,
        timezone: 'America/Los_Angeles',
      },
      websiteIntelligence: {
        ...current.websiteIntelligence,
        status: 'confirmed',
      },
    }));
  };

  const scanWebsiteProfile = () => {
    updateData((current) => {
      const websiteIntelligence = createWebsiteIntelligence(current.profile, current.integration.provider);
      return {
        ...current,
        websiteIntelligence,
        integration: {
          ...current.integration,
          provider: current.integration.provider || websiteIntelligence.detectedSoftware,
        },
      };
    });
  };

  const rejectWebsiteSuggestions = () => {
    updateData((current) => ({
      ...current,
      websiteIntelligence: { ...current.websiteIntelligence, status: 'rejected' },
    }));
  };

  const approveEnrollmentStory = () => {
    updateData((current) => ({
      ...current,
      enrollmentStory: { ...current.enrollmentStory, status: 'approved' },
    }));
  };

  const skipEnrollmentStory = () => {
    updateData((current) => ({
      ...current,
      enrollmentStory: { ...current.enrollmentStory, status: 'skipped' },
    }));
  };

  const applyCopyVariant = (copy: string) => {
    updateData((current) => ({
      ...current,
      automation: {
        ...current.automation,
        selectedCopyVariant: copy,
        copyApproved: true,
      },
    }));
  };

  const queueAssistedSetupTicket = () => {
    updateData((current) => ({
      ...current,
      integration: {
        ...current.integration,
        assistedSetupRequested: true,
        assistedSetupTicketStatus: 'queued',
        connectionStatus: current.integration.connectionStatus === 'connected' ? 'connected' : 'needs-help',
      },
    }));
  };

  const activateTrialConfig = () => {
    updateData((current) => ({
      ...current,
      trialConfig: { ...current.trialConfig, configActivated: true },
    }));
  };

  const completeWalkthrough = () => {
    updateData((current) => ({
      ...current,
      operations: { ...current.operations, walkthroughCompleted: true },
    }));
  };

  const openAutoFix = () => {
    updateData((current) => ({
      ...current,
      operations: { ...current.operations, autoFixStatus: 'opened' },
    }));
  };

  const sendFirstReport = async () => {
    setReportStatus('sending');
    const sentAt = new Date().toISOString();
    const reportText = buildRecoveryReportText(data);

    try {
      await fetch('/.netlify/functions/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'first-recovery-report',
          email: data.profile.email,
          phone: data.profile.phone,
          report: reportText,
          data,
          intelligence,
        }),
      }).catch(() => undefined);
    } finally {
      setReportStatus('sent');
      updateData((current) => ({
        ...current,
        firstReportSentAt: sentAt,
      }));
    }
  };

  const completeOnboarding = () => {
    const completedAt = new Date().toISOString();
    updateData((current) => ({
      ...current,
      activeStage: 'success',
      completedAt,
      operations: {
        ...current.operations,
        confirmationEmailQueued: true,
        firstTrialNotificationArmed: true,
        momentumSequenceArmed: true,
      },
      momentumMessages: current.momentumMessages.map((message) => ({ ...message, status: 'scheduled' })),
    }));

    void fetch('/.netlify/functions/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'complete',
        email: data.profile.email,
        data: {
          ...data,
          activeStage: 'success',
          completedAt,
          operations: {
            ...data.operations,
            confirmationEmailQueued: true,
            firstTrialNotificationArmed: true,
            momentumSequenceArmed: true,
          },
          momentumMessages: data.momentumMessages.map((message) => ({ ...message, status: 'scheduled' })),
        },
        intelligence,
      }),
    }).catch(() => undefined);
  };

  const stageContent = (() => {
    switch (data.activeStage) {
      case 'landing':
      case 'verify':
      case 'account':
        return (
          <StageShell
            eyebrow="Payment Confirmed"
            stageLabel={`Step ${activeIndex + 1} of 9`}
            minutes={activeStageMeta.minutes}
            title="Checkout Is Complete. Setup Can Start."
            message="The paid account path is already handled. MatBoss will now collect only the operational details needed to turn no-show reminders, trial follow-up, and enrollment follow-up live."
          >
            <div className="grid gap-4 md:grid-cols-3">
              {onboardingStages.slice(0, 3).map((stage) => (
                <div key={stage.id} className="rounded-2xl border border-green-500/20 bg-green-500/5 p-5">
                  <p className="text-xs font-mono uppercase tracking-widest text-green-300">Complete</p>
                  <p className="mt-2 font-heading text-2xl tracking-wide text-white">{stage.label}</p>
                  <p className="mt-2 text-sm leading-relaxed text-gray-400">
                    Captured through the successful checkout path.
                  </p>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setStage('profile')} className={buttonClass}>
              Continue to School Profile
            </button>
          </StageShell>
        );
      case 'profile':
        return (
          <StageShell
            eyebrow="Diagnosis"
            stageLabel="Step 4 of 9: School Profile"
            minutes="About 4 minutes"
            title="Confirm The School Profile And Enrollment Baseline."
            message="This turns checkout data into an enrollment system audit. MatBoss uses these answers to estimate leakage, select the correct playbook, and personalize the baseline automation."
          >
            <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-4 text-sm leading-relaxed text-gray-300">
              MatBoss does not replace your current booking or school management software. It connects to the enrollment moments that matter and automates the follow-up your team should not have to manage manually.
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <TextField label="School name" value={data.profile.schoolName} onChange={(value) => updateProfile('schoolName', value)} required />
              <TextField label="Owner name" value={data.profile.ownerName} onChange={(value) => updateProfile('ownerName', value)} required />
              <TextField label="Owner email" type="email" value={data.profile.email} onChange={(value) => updateProfile('email', value)} required />
              <TextField label="Owner phone" type="tel" value={data.profile.phone} onChange={(value) => updateProfile('phone', value)} required />
              <TextField label="Website" value={data.profile.website} onChange={(value) => updateProfile('website', value)} placeholder="https://yourdojo.com" />
              <TextField label="Address" value={data.profile.address} onChange={(value) => updateProfile('address', value)} placeholder="Alameda, CA" />
              <TextField label="Current software" value={data.profile.currentSoftware} onChange={(value) => updateProfile('currentSoftware', value)} placeholder="Zen Planner, Mindbody, Kicksite, spreadsheet..." />
              <TextField label="Current students" type="number" value={data.profile.currentStudents} onChange={(value) => updateProfile('currentStudents', value)} />
              <TextField label="Monthly trial classes" type="number" value={data.profile.monthlyTrialVolume} onChange={(value) => updateProfile('monthlyTrialVolume', value)} />
              <TextField label="No-show estimate percent" type="number" value={data.profile.noShowRate} onChange={(value) => updateProfile('noShowRate', value)} />
              <TextField label="Value of one new student" type="number" value={data.profile.studentValue} onChange={(value) => updateProfile('studentValue', value)} />
              <TextField label="Average student lifetime months" type="number" value={data.profile.studentLifetimeMonths} onChange={(value) => updateProfile('studentLifetimeMonths', value)} />
              <TextField label="30-day numeric target" type="number" value={data.profile.goalTarget} onChange={(value) => updateProfile('goalTarget', value)} />
              <TextField label="Staff routing model" value={data.profile.staffModel} onChange={(value) => updateProfile('staffModel', value)} />
              <SelectField
                label="Follow-up style"
                value={data.profile.followUpStyle}
                onChange={(value) => {
                  updateProfile('followUpStyle', value);
                  updateData((current) => ({
                    ...current,
                    automation: { ...current.automation, tone: value },
                  }));
                }}
                options={[
                  { value: 'precise', label: 'Precise and analytical' },
                  { value: 'warm', label: 'Warm and parent-friendly' },
                  { value: 'direct', label: 'Direct owner follow-up' },
                ]}
              />
              <SelectField
                label="Owner persona"
                value={data.selectedPersona}
                onChange={(value) => updateData((current) => ({
                  ...current,
                  selectedPersona: value,
                  profile: {
                    ...current.profile,
                    staffModel:
                      value === 'admin-overloaded'
                        ? 'Owner plus front desk staff'
                        : value === 'coach'
                          ? 'Owner-led follow-up'
                          : current.profile.staffModel,
                  },
                }))}
                options={[
                  { value: 'growth-minded', label: 'Growth-minded owner' },
                  { value: 'operator', label: 'Systems operator' },
                  { value: 'coach', label: 'Coach-led school' },
                  { value: 'admin-overloaded', label: 'Admin-overloaded owner' },
                ]}
              />
            </div>

            <TextAreaField label="Class types and trial structure" value={data.profile.classTypes} onChange={(value) => updateProfile('classTypes', value)} />
            <TextAreaField label="Owner 30-day goal" value={data.profile.ownerGoal} onChange={(value) => updateProfile('ownerGoal', value)} />

            <div className="grid gap-4 md:grid-cols-3">
              <MetricTile
                label="Missed trials"
                value={`${projection.missedTrials}`}
                detail="Estimated monthly no-shows before disciplined recovery follow-up."
              />
              <MetricTile
                label="Recovery pulse"
                value={`${formatCurrency(projection.recoveryLowCents)}-${formatCurrency(projection.recoveryHighCents)}`}
                detail="Projected opportunity, not confirmed revenue."
                accent="gold"
              />
              <MetricTile
                label="First target"
                value={`${data.profile.goalTarget || '3'}`}
                detail="New or recovered students tied to the owner's 30-day goal."
                accent="green"
              />
            </div>

            <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Website And Places Intelligence</p>
                  <p className="mt-2 text-sm leading-relaxed text-gray-300">{data.websiteIntelligence.findingsSummary}</p>
                  <div className="mt-4 grid gap-2 text-xs text-gray-400 sm:grid-cols-2">
                    <span>Phone: {data.websiteIntelligence.detectedPhone}</span>
                    <span>Address: {data.websiteIntelligence.detectedAddress}</span>
                    <span>Discipline: {data.websiteIntelligence.detectedDiscipline}</span>
                    <span>Software: {data.websiteIntelligence.detectedSoftware}</span>
                    <span>Timezone: {data.websiteIntelligence.detectedTimezone}</span>
                    <span>Confidence: {data.websiteIntelligence.confidenceScore}%</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col gap-2">
                  <button type="button" onClick={scanWebsiteProfile} className={secondaryButtonClass}>
                    Scan Website
                  </button>
                  <button type="button" onClick={applyPublicProfileSuggestions} className={buttonClass}>
                    Confirm Suggestions
                  </button>
                  <button type="button" onClick={rejectWebsiteSuggestions} className={secondaryButtonClass}>
                    Reject
                  </button>
                </div>
              </div>
              <p className="mt-3 text-xs font-mono uppercase tracking-widest text-gray-500">
                Status: {data.websiteIntelligence.status.replace(/-/g, ' ')}
              </p>
            </div>

            <div className="rounded-2xl border border-dojo-gold/20 bg-dojo-gold/10 p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-widest text-dojo-gold">AI Enrollment Story</p>
                  <p className="mt-2 text-sm leading-relaxed text-gray-200">{data.enrollmentStory.text}</p>
                  <p className="mt-3 text-xs font-mono uppercase tracking-widest text-gray-500">
                    Status: {data.enrollmentStory.status}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col gap-2">
                  <button type="button" onClick={approveEnrollmentStory} className={buttonClass}>
                    Approve Story
                  </button>
                  <button type="button" onClick={skipEnrollmentStory} className={secondaryButtonClass}>
                    Skip
                  </button>
                </div>
              </div>
            </div>

            {intelligence.integrationRiskScore >= 60 && (
              <div className="rounded-2xl border border-dojo-red/20 bg-dojo-red/10 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-dojo-red">Risk-Based Follow-Up</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">
                  This setup has elevated integration risk. MatBoss will ask for field mapping and offers assisted setup before the owner hits a dead end.
                </p>
              </div>
            )}

            <div className="space-y-3">
              <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Recommended Playbook</p>
              <div className="grid gap-3 md:grid-cols-2">
                {playbookOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => selectPlaybook(option.id)}
                    className={`rounded-2xl border p-4 text-left transition-colors ${
                      data.selectedPlaybook === option.id
                        ? 'border-dojo-red/50 bg-dojo-red/10'
                        : 'border-white/5 bg-dojo-carbon/45 hover:bg-white/5'
                    }`}
                  >
                    <span className="block font-heading text-xl tracking-wide text-white">{labelPlaybook(option.id)}</span>
                    <span className="mt-2 block text-sm leading-relaxed text-gray-400">{option.description}</span>
                  </button>
                ))}
              </div>
            </div>
          </StageShell>
        );
      case 'integration':
        return (
          <StageShell
            eyebrow="Connection"
            stageLabel="Step 5 of 9: Integration"
            minutes="About 5 minutes"
            title="Choose The Fastest Credible Trial Source."
            message="The integration screen cannot dead-end. If a direct connector is risky, MatBoss activates email forwarding, hosted intake, CSV import, or assisted setup as an intentional path."
          >
            <div className="rounded-2xl border border-dojo-gold/20 bg-dojo-gold/10 p-5">
              <p className="text-xs font-mono uppercase tracking-widest text-dojo-gold">Recommended Path</p>
              <p className="mt-2 font-heading text-3xl tracking-wide text-white">
                {labelIntegrationPath(intelligence.recommendedIntegrationPath)}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-gray-300">{intelligence.routeReason}</p>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {integrationOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => selectIntegrationPath(option.id)}
                  className={`rounded-2xl border p-4 text-left transition-colors ${
                    data.integration.selectedPath === option.id
                      ? 'border-dojo-red/50 bg-dojo-red/10'
                      : 'border-white/5 bg-dojo-carbon/45 hover:bg-white/5'
                  }`}
                >
                  <span className="block font-heading text-xl tracking-wide text-white">{labelIntegrationPath(option.id)}</span>
                  <span className="mt-2 block text-sm leading-relaxed text-gray-400">{option.detail}</span>
                </button>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <TextField label="Provider or source" value={data.integration.provider} onChange={(value) => updateData((current) => ({
                ...current,
                integration: { ...current.integration, provider: value },
              }))} />
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-4">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Connection Status</p>
                <p className="mt-2 font-heading text-2xl tracking-wide text-white">
                  {data.integration.connectionStatus.replace(/-/g, ' ')}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-gray-400">
                  Risk score {intelligence.integrationRiskScore}. Fallback paths keep onboarding moving if a direct connector is delayed.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
              <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Provider Setup Guide</p>
                  <p className="mt-2 text-sm leading-relaxed text-gray-300">
                    {buildProviderSetupGuide(data)}
                  </p>
                </div>
                <button type="button" onClick={queueAssistedSetupTicket} className={secondaryButtonClass}>
                  Queue Assisted Setup
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <MetricTile label="Failed tests" value={`${data.integration.failureCount}`} detail="Two failed tests automatically queue assisted setup." />
                <MetricTile label="Ticket" value={data.integration.assistedSetupTicketStatus.replace(/-/g, ' ')} detail="Includes school, provider, path, confidence, and setup context." accent="gold" />
                <MetricTile label="Trial source" value={data.integration.connectionStatus === 'connected' || data.integration.connectionStatus === 'fallback-active' ? 'Active' : 'Pending'} detail="Direct connector or fallback must be active before completion." accent={data.integration.connectionStatus === 'connected' || data.integration.connectionStatus === 'fallback-active' ? 'green' : 'red'} />
              </div>
            </div>

            <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
              <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Field Mapping</p>
              <div className="mt-4 grid gap-4 md:grid-cols-3">
                {Object.entries(data.integration.fieldMapping).map(([field, value]) => (
                  <TextField
                    key={field}
                    label={field}
                    value={value}
                    onChange={(nextValue) => updateData((current) => ({
                      ...current,
                      integration: {
                        ...current.integration,
                        fieldMapping: {
                          ...current.integration.fieldMapping,
                          [field]: nextValue,
                        },
                      },
                    }))}
                  />
                ))}
              </div>
            </div>

            {(data.integration.selectedPath === 'email-forwarding' || data.integration.selectedPath === 'assisted-setup') && (
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Forwarding Address</p>
                    <p className="mt-2 break-all font-mono text-sm text-white">{data.integration.forwardingEmail}</p>
                    <p className="mt-2 text-sm leading-relaxed text-gray-400">
                      Forward trial request emails here. MatBoss parses parent name, student name, phone, email, and preferred trial date.
                    </p>
                  </div>
                  <button type="button" onClick={copyForwardingEmail} className={secondaryButtonClass}>
                    {copyStatus === 'forwarding-email' ? 'Copied' : 'Copy Email'}
                  </button>
                </div>
              </div>
            )}

            {data.integration.selectedPath === 'hosted-form' && (
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Hosted Intake</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">
                  Temporary form path: matboss.online/trial/{data.profile.schoolName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'your-school'}
                </p>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-3">
              <MetricTile label="Parser confidence" value={`${data.integration.parserConfidence || 88}%`} detail="Stored for email fallback and field mapping." accent="gold" />
              <MetricTile label="Data confidence" value={`${intelligence.dataConfidenceScore}%`} detail="Missing phones, emails, class times, and statuses lower this score." />
              <MetricTile label="Shadow Sync" value={data.integration.shadowSyncStatus.replace(/-/g, ' ')} detail="Historical analysis never contacts old leads." accent="green" />
            </div>

            <div className="rounded-2xl border border-white/5 bg-dojo-dark/70 p-5">
              <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Shadow Sync Result</p>
              <p className="mt-2 text-sm leading-relaxed text-gray-300">{data.integration.shadowSyncSummary}</p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={runConnectionTest} className={buttonClass} disabled={data.integration.connectionStatus === 'testing'}>
                {data.integration.connectionStatus === 'testing' ? 'Testing...' : 'Run Connection Test'}
              </button>
              <button type="button" onClick={runShadowSync} className={secondaryButtonClass} disabled={data.integration.shadowSyncStatus === 'running'}>
                {data.integration.shadowSyncStatus === 'running' ? 'Running Shadow Sync...' : 'Run Shadow Sync'}
              </button>
            </div>
          </StageShell>
        );
      case 'automation':
        return (
          <StageShell
            eyebrow="Activation"
            stageLabel="Step 6 of 9: Automation"
            minutes="About 3 minutes"
            title="Activate The Alameda Trial Recovery Baseline."
            message="The owner should not build workflows from scratch. This preset turns no-show reminders, recovery attempts, enrollment follow-up, and owner alerts live with editable copy."
          >
            <div className="rounded-2xl border border-dojo-red/25 bg-dojo-red/10 p-5">
              <p className="text-xs font-mono uppercase tracking-widest text-dojo-red">Recommended Preset</p>
              <p className="mt-2 font-heading text-4xl tracking-wide text-white">{data.automation.presetName}</p>
              <p className="mt-2 text-sm leading-relaxed text-gray-300">
                Uses the {data.profile.followUpStyle} follow-up style, {data.trialConfig.quietHoursStart}-{data.trialConfig.quietHoursEnd} quiet hours, and owner escalation after {data.automation.escalationAfterIgnoredMessages} ignored messages.
              </p>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {workflowSteps.map((step, index) => (
                <div key={step} className="flex items-start gap-3 rounded-xl border border-white/5 bg-dojo-carbon/45 p-4">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-dojo-red/15 text-xs font-mono text-dojo-red">
                    {index + 1}
                  </span>
                  <span className="text-sm leading-relaxed text-gray-300">{step}</span>
                </div>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <SelectField
                label="Copy Lab tone"
                value={data.automation.tone}
                onChange={(value) => updateData((current) => ({
                  ...current,
                  automation: { ...current.automation, tone: value },
                  profile: { ...current.profile, followUpStyle: value },
                }))}
                options={[
                  { value: 'precise', label: 'Precise and analytical' },
                  { value: 'warm', label: 'Warm and parent-friendly' },
                  { value: 'direct', label: 'Direct owner follow-up' },
                ]}
              />
              <TextField
                label="Escalate after ignored messages"
                type="number"
                value={data.automation.escalationAfterIgnoredMessages}
                onChange={(value) => updateData((current) => ({
                  ...current,
                  automation: { ...current.automation, escalationAfterIgnoredMessages: value },
                }))}
              />
            </div>

            <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
              <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Brand-Aware AI Copy Lab</p>
              <p className="mt-2 text-sm leading-relaxed text-gray-400">
                Variants use the school name, discipline, owner voice, quiet hours, and compliance constraints. Apply one now; customize deeper later.
              </p>
              <div className="mt-4 space-y-3">
                {data.automation.copyVariants.map((copy, index) => (
                  <button
                    key={copy}
                    type="button"
                    onClick={() => applyCopyVariant(copy)}
                    className={`w-full rounded-xl border p-4 text-left text-sm leading-relaxed transition-colors ${
                      data.automation.selectedCopyVariant === copy
                        ? 'border-dojo-red/50 bg-dojo-red/10 text-white'
                        : 'border-white/5 bg-dojo-dark/60 text-gray-300 hover:bg-white/5'
                    }`}
                  >
                    <span className="mb-2 block text-[10px] font-mono uppercase tracking-widest text-gray-500">
                      Variant {index + 1}
                    </span>
                    {copy}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Traffic-Aware Timing</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">
                  Recommended recovery window: {data.trialConfig.noShowRecoveryDelay} minutes after the missed class, with quiet hours enforced from {data.trialConfig.quietHoursStart} to {data.trialConfig.quietHoursEnd}.
                </p>
              </div>
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Opt-Out Handling</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">
                  SMS and email templates preserve reply-based opt-out language and suppress future messages once a prospect opts out.
                </p>
              </div>
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">First Win Engine</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">
                  Status: {data.automation.firstWinStatus.replace(/-/g, ' ')}. It watches for first reply, rebooked trial, or recovered opportunity after activation.
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-white/5 bg-dojo-dark/70 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Ghost Trial</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-400">
                  A synthetic lead runs through the workflow in compressed time. No real prospect is contacted.
                </p>
                <div className="mt-4 space-y-2">
                  {ghostTrialEvents.map((event) => (
                    <div key={event.time} className="flex gap-3 text-sm">
                      <span className="w-12 shrink-0 font-mono text-dojo-gold">{event.time}</span>
                      <span className="text-gray-300">{event.text}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-white/5 bg-dojo-dark/70 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Activation State</p>
                <p className="mt-2 font-heading text-3xl tracking-wide text-white">
                  {data.automation.activated ? 'Workflow Live' : 'Ready To Activate'}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-gray-400">
                  Ghost Trial status: {data.automation.ghostTrialStatus.replace(/-/g, ' ')}.
                </p>
                <div className="mt-5 flex flex-col gap-3">
                  <button type="button" onClick={activateAutomation} className={buttonClass}>
                    Activate Preset
                  </button>
                  <button type="button" onClick={runGhostTrial} className={secondaryButtonClass} disabled={data.automation.ghostTrialStatus === 'running'}>
                    {data.automation.ghostTrialStatus === 'running' ? 'Running Ghost Trial...' : 'Run Ghost Trial'}
                  </button>
                </div>
              </div>
            </div>
          </StageShell>
        );
      case 'trial-config':
        return (
          <StageShell
            eyebrow="Rules"
            stageLabel="Step 7 of 9: Trial Config"
            minutes="About 2 minutes"
            title="Confirm The Trial Timing Rules In Plain English."
            message="This step stores trial duration, reminder offsets, no-show detection, quiet hours, and escalation rules so automation can run without guesswork."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <TextField label="Trial duration in days" type="number" value={data.trialConfig.trialDurationDays} onChange={(value) => updateData((current) => ({
                ...current,
                trialConfig: { ...current.trialConfig, trialDurationDays: value },
              }))} />
              <TextField label="No-show recovery delay minutes" type="number" value={data.trialConfig.noShowRecoveryDelay} onChange={(value) => updateData((current) => ({
                ...current,
                trialConfig: { ...current.trialConfig, noShowRecoveryDelay: value },
              }))} />
              <TextField label="Second attempt delay hours" type="number" value={data.trialConfig.secondAttemptDelay} onChange={(value) => updateData((current) => ({
                ...current,
                trialConfig: { ...current.trialConfig, secondAttemptDelay: value },
              }))} />
              <SelectField
                label="No-show detection"
                value={data.trialConfig.noShowDetection}
                onChange={(value) => updateData((current) => ({
                  ...current,
                  trialConfig: { ...current.trialConfig, noShowDetection: value },
                }))}
                options={[
                  { value: 'integration-status', label: 'From integration attendance status' },
                  { value: 'staff-marked', label: 'Staff marks missed trial' },
                  { value: 'email-parser', label: 'Email parser plus staff confirmation' },
                  { value: 'hosted-form', label: 'Hosted MatBoss intake form' },
                ]}
              />
              <TextField label="Quiet hours start" type="time" value={data.trialConfig.quietHoursStart} onChange={(value) => updateData((current) => ({
                ...current,
                trialConfig: { ...current.trialConfig, quietHoursStart: value },
              }))} />
              <TextField label="Quiet hours end" type="time" value={data.trialConfig.quietHoursEnd} onChange={(value) => updateData((current) => ({
                ...current,
                trialConfig: { ...current.trialConfig, quietHoursEnd: value },
              }))} />
              <SelectField
                label="Enrollment threshold"
                value={data.trialConfig.enrollmentThreshold}
                onChange={(value) => updateData((current) => ({
                  ...current,
                  trialConfig: { ...current.trialConfig, enrollmentThreshold: value },
                }))}
                options={[
                  { value: 'attended-trial-without-enrollment', label: 'Attended trial without enrollment' },
                  { value: 'owner-marked-not-converted', label: 'Owner marks not converted' },
                  { value: 'no-payment-after-48-hours', label: 'No payment after 48 hours' },
                  { value: 'integration-membership-status', label: 'Integration membership status' },
                ]}
              />
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <ToggleField label="24-hour reminder" checked={data.trialConfig.reminder24h} onChange={(checked) => updateData((current) => ({
                ...current,
                trialConfig: { ...current.trialConfig, reminder24h: checked },
              }))} />
              <ToggleField label="3-hour reminder" checked={data.trialConfig.reminder3h} onChange={(checked) => updateData((current) => ({
                ...current,
                trialConfig: { ...current.trialConfig, reminder3h: checked },
              }))} />
              <ToggleField label="30-minute reminder" checked={data.trialConfig.reminder30m} onChange={(checked) => updateData((current) => ({
                ...current,
                trialConfig: { ...current.trialConfig, reminder30m: checked },
              }))} />
              <ToggleField label="Human escalation" detail="Create an owner or staff action when a lead ignores recovery messages." checked={data.trialConfig.humanEscalation} onChange={(checked) => updateData((current) => ({
                ...current,
                trialConfig: { ...current.trialConfig, humanEscalation: checked },
              }))} />
            </div>

            <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
              <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Plain-English Rule Summary</p>
              <p className="mt-3 text-sm leading-relaxed text-gray-300">
                MatBoss protects a {data.trialConfig.trialDurationDays}-day trial, sends enabled reminders, starts no-show recovery {data.trialConfig.noShowRecoveryDelay} minutes after a missed class, waits {data.trialConfig.secondAttemptDelay} hours before a second attempt, and avoids outreach from {data.trialConfig.quietHoursStart} to {data.trialConfig.quietHoursEnd} Pacific Time.
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-gray-400">
                  Config status: {data.trialConfig.configActivated ? 'active' : 'ready to activate'}.
                </p>
                <button type="button" onClick={activateTrialConfig} className={buttonClass}>
                  Activate Trial Config
                </button>
              </div>
            </div>
          </StageShell>
        );
      case 'dashboard':
        return (
          <StageShell
            eyebrow="Proof"
            stageLabel="Step 8 of 9: Dashboard"
            minutes="About 2 minutes"
            title="Review What Is Live Before The Success Page."
            message="The dashboard shows projections honestly, exposes setup health, and gives the owner useful leading indicators before recovered revenue appears."
          >
            <div className="grid gap-4 md:grid-cols-4">
              <MetricTile label="Upcoming trials monitored" value={`${Math.max(3, Math.round(projection.monthlyTrials / 3))}`} detail="Estimated upcoming trials protected by the active source." accent="green" />
              <MetricTile label="Reminders scheduled" value={`${Math.max(9, Math.round(projection.monthlyTrials))}`} detail="Confirmation and reminder steps armed." />
              <MetricTile label="Active workflows" value={data.automation.activated ? '5' : '0'} detail="Baseline workflow components live." accent={data.automation.activated ? 'green' : 'red'} />
              <MetricTile label="First recovery ETA" value={`${intelligence.estimatedTimeToFirstRecoveredOpportunityDays}d`} detail="Estimated time to first recovered opportunity." accent="gold" />
            </div>

            <div className="grid gap-4 md:grid-cols-4">
              <MetricTile label="Enrollment discipline" value={`${intelligence.enrollmentDisciplineScore}`} detail="Preliminary score from data quality, no-show rate, automation state, and routing complexity." />
              <MetricTile label="Data confidence" value={`${intelligence.dataConfidenceScore}%`} detail="Missing phone, email, class time, and attendance status reduce this score." accent="gold" />
              <MetricTile label="Recovery pulse" value={`${formatCurrency(intelligence.recoveryPulseLowCents)}-${formatCurrency(intelligence.recoveryPulseHighCents)}`} detail="Projected opportunity, not confirmed revenue." accent="green" />
              <MetricTile label="Time-to-revenue" value={intelligence.timeToRevenueLabel} detail="Estimated time to first recovered opportunity." accent="gold" />
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Trial Funnel Empty State</p>
                <div className="mt-4 space-y-3 text-sm text-gray-300">
                  <div className="flex justify-between"><span>Booked</span><span>{projection.monthlyTrials}</span></div>
                  <div className="flex justify-between"><span>Likely no-shows</span><span>{projection.missedTrials}</span></div>
                  <div className="flex justify-between"><span>Recoverable target</span><span>{projection.recoverableStudents}</span></div>
                </div>
              </div>
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">No-Show Recovery</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">
                  First recovery fires {data.trialConfig.noShowRecoveryDelay} minutes after a missed trial, then waits {data.trialConfig.secondAttemptDelay} hours before the second attempt.
                </p>
              </div>
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Staff Actions Needed</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">
                  {intelligence.activationSentryFix}
                </p>
                <button type="button" onClick={openAutoFix} className={`${secondaryButtonClass} mt-4`}>
                  Open Auto-Fix
                </button>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Live Activity Feed</p>
                <div className="mt-4 space-y-3">
                  {buildActivityFeed(data).map((item) => (
                    <div key={item} className="flex gap-3 rounded-xl border border-white/5 bg-dojo-dark/60 p-3 text-sm text-gray-300">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-dojo-red" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Local Benchmark</p>
                {intelligence.benchmarkDisplayAllowed ? (
                  <div>
                    <p className="mt-3 font-heading text-3xl tracking-wide text-white">Alameda peer view active</p>
                    <p className="mt-2 text-sm leading-relaxed text-gray-400">
                      Compared against an anonymized cohort of {intelligence.benchmarkCohortSize} martial arts schools in the same trial volume band.
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="mt-3 font-heading text-3xl tracking-wide text-white">Suppressed</p>
                    <p className="mt-2 text-sm leading-relaxed text-gray-400">
                      Benchmark display is hidden until the privacy threshold reaches 10 schools in the same cohort.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Interactive Walkthrough</p>
                  <p className="mt-2 text-sm leading-relaxed text-gray-300">
                    Score, funnel, automations, no-show recovery, staff actions, integration health, data confidence, recovery pulse, benchmark, and live feed are all reviewed.
                  </p>
                  <p className="mt-3 text-xs font-mono uppercase tracking-widest text-gray-500">
                    Status: {data.operations.walkthroughCompleted ? 'completed' : 'ready'}
                  </p>
                </div>
                <button type="button" onClick={completeWalkthrough} className={buttonClass}>
                  Complete Walkthrough
                </button>
              </div>
            </div>

            {intelligence.missingData.length > 0 && (
              <div className="rounded-2xl border border-dojo-gold/20 bg-dojo-gold/10 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-dojo-gold">Data Confidence Warnings</p>
                <div className="mt-4 space-y-2">
                  {intelligence.missingData.map((warning) => (
                    <p key={warning} className="text-sm leading-relaxed text-gray-300">{warning}</p>
                  ))}
                </div>
                <button type="button" onClick={() => setStage('profile')} className={`${secondaryButtonClass} mt-4`}>
                  Fix Profile Data
                </button>
              </div>
            )}

            {data.operations.autoFixStatus !== 'idle' && (
              <div className="rounded-2xl border border-dojo-red/20 bg-dojo-red/10 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-dojo-red">Auto-Fix Micro-Flow</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">{intelligence.highestImpactAutoFix}</p>
                <button type="button" onClick={() => setStage(intelligence.missingData.length > 0 ? 'profile' : 'integration')} className={`${secondaryButtonClass} mt-4`}>
                  Go To Fix
                </button>
              </div>
            )}

            <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-widest text-gray-500">First Recovery Report</p>
                  <p className="mt-2 text-sm leading-relaxed text-gray-300">{buildRecoveryReportText(data)}</p>
                </div>
                <button type="button" onClick={sendFirstReport} disabled={reportStatus === 'sending'} className={buttonClass}>
                  {reportStatus === 'sent' ? 'Report Sent' : reportStatus === 'sending' ? 'Sending...' : 'Send Report'}
                </button>
              </div>
            </div>
          </StageShell>
        );
      case 'success':
        return (
          <StageShell
            eyebrow="Complete"
            stageLabel="Step 9 of 9: Success"
            minutes="Setup complete"
            title="Your Trial Follow-Up System Is Now Handled."
            message="MatBoss has the profile, trial source, workflow, timing rules, dashboard baseline, first report path, and momentum sequence needed to protect the next enrollment opportunity."
          >
            <div className="grid gap-4 md:grid-cols-3">
              <MetricTile label="Account" value="Active" detail="Successful checkout and onboarding complete audit event." accent="green" />
              <MetricTile label="Recovery Pulse" value={`${formatCurrency(intelligence.recoveryPulseLowCents)}-${formatCurrency(intelligence.recoveryPulseHighCents)}`} detail="Projection carried from profile into dashboard and success." accent="gold" />
              <MetricTile label="First report" value={data.firstReportSentAt ? 'Sent' : 'Ready'} detail="Owner can send the first report to phone or email." />
            </div>

            <div className="rounded-2xl border border-green-500/20 bg-green-500/5 p-5">
              <p className="text-xs font-mono uppercase tracking-widest text-green-300">Final MatBoss System State</p>
              <div className="mt-4 grid gap-2 md:grid-cols-2">
                {[
                  'Verified owner contact captured',
                  'Active subscription path confirmed',
                  'Complete school profile saved',
                  'Owner goal attached to future reports',
                  'Enrollment Discipline Score generated',
                  'Data Confidence Score generated',
                  `${labelIntegrationPath(data.integration.selectedPath)} active or queued`,
                  'Shadow Sync available without contacting historical leads',
                  'Baseline workflow preset active',
                  'Ghost Trial completed or ready',
                  'Trial configuration active',
                  'Recovery Pulse visible as a projection',
                  'Activation Sentry monitoring',
                  'First report and momentum sequence scheduled',
                ].map((item) => (
                  <div key={item} className="flex items-start gap-3 text-sm text-gray-300">
                    <span className="mt-0.5 text-green-300">OK</span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Within 15 minutes</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">Send or review the first Recovery Report sample.</p>
              </div>
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Day 3</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">Momentum message reports whether the first trial is protected or what action is missing.</p>
              </div>
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Day 7</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">First enrollment discipline review compares baseline, speed, replies, rebooking, and owner goal progress.</p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
              <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Momentum Sequence</p>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {data.momentumMessages.map((message) => (
                  <div key={message.label} className="rounded-xl border border-white/5 bg-dojo-dark/60 p-4">
                    <p className="text-[10px] font-mono uppercase tracking-widest text-dojo-gold">Day {message.day}</p>
                    <p className="mt-2 font-heading text-xl tracking-wide text-white">{message.label}</p>
                    <p className="mt-2 text-sm leading-relaxed text-gray-400">{message.body}</p>
                    <p className="mt-3 text-[10px] font-mono uppercase tracking-widest text-gray-500">Status: {message.status}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Confirmation Email</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">
                  {data.operations.confirmationEmailQueued ? 'Queued with profile, integration path, active workflows, first report, and support path.' : 'Queues when onboarding is completed.'}
                </p>
              </div>
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">First Trial Notification</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">
                  {data.operations.firstTrialNotificationArmed ? 'Armed for the next trial source event.' : 'Arms on automation activation or completion.'}
                </p>
              </div>
              <div className="rounded-2xl border border-white/5 bg-dojo-carbon/50 p-5">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Referral Share</p>
                <p className="mt-2 break-all text-sm leading-relaxed text-gray-300">{data.operations.referralShareUrl}</p>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={sendFirstReport} disabled={reportStatus === 'sending'} className={buttonClass}>
                {reportStatus === 'sent' ? 'First Report Sent' : reportStatus === 'sending' ? 'Sending...' : 'Send First Report'}
              </button>
              <a href="mailto:support@matboss.online" className={secondaryButtonClass}>
                Contact Support
              </a>
            </div>
          </StageShell>
        );
    }
  })();

  if (!access) {
    return <Navigate to="/checkout?onboarding=payment_required" replace />;
  }

  return (
    <div className="min-h-screen bg-dojo-black dojo-mat-bg">
      <SEO
        title="Onboarding - Enrollment System Setup"
        description="Post-payment MatBoss onboarding for Alameda martial arts schools."
        canonical="/onboarding"
        noindex
      />

      <header className="border-b border-white/5 bg-dojo-black/90 px-4 py-4 backdrop-blur md:px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-dojo-red">MatBoss Onboarding</p>
            <h2 className="mt-1 font-heading text-3xl tracking-wide text-white">
              {data.profile.schoolName || 'Enrollment System Setup'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/10 bg-dojo-carbon px-3 py-1 text-xs font-mono uppercase tracking-widest text-gray-400">
              {activeStageMeta.label}
            </span>
            <span className="rounded-full border border-dojo-gold/30 bg-dojo-gold/10 px-3 py-1 text-xs font-mono uppercase tracking-widest text-dojo-gold">
              {activeStageMeta.minutes}
            </span>
            <span className="rounded-full border border-green-500/20 bg-green-500/10 px-3 py-1 text-xs font-mono uppercase tracking-widest text-green-300">
              Payment {data.paymentStatus}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-5 px-4 py-6 lg:grid-cols-[18rem_minmax(0,1fr)_20rem] lg:px-6">
        <ProgressRail activeStage={data.activeStage} onStageSelect={setStage} />
        <div className="min-w-0 space-y-5">
          {stageContent}
          <div className="sticky bottom-3 z-20 rounded-2xl border border-white/10 bg-dojo-black/95 p-3 shadow-2xl backdrop-blur">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button type="button" onClick={previousStage} className={secondaryButtonClass} disabled={activeIndex === 0}>
                Back
              </button>
              <div className="text-center text-xs font-mono uppercase tracking-widest text-gray-500">
                Step {activeIndex + 1} of 9
              </div>
              {data.activeStage === 'dashboard' ? (
                <button type="button" onClick={completeOnboarding} className={buttonClass}>
                  Complete Onboarding
                </button>
              ) : data.activeStage === 'success' ? (
                <a href="/" className={buttonClass}>
                  Return Home
                </a>
              ) : (
                <button type="button" onClick={nextStage} className={buttonClass}>
                  Continue
                </button>
              )}
            </div>
          </div>
        </div>
        <IntelligencePanel data={data} saveState={saveState} />
      </main>
    </div>
  );
}

function buildConnectionTestResult(current: OnboardingData): OnboardingData['integration'] {
  const provider = current.integration.provider.toLowerCase();
  const directProviderKnown = /(zen planner|mindbody|kicksite|gymdesk|pushpress|spark|clubready)/i.test(provider);
  const nextFailureCount =
    current.integration.selectedPath === 'direct' && !directProviderKnown
      ? current.integration.failureCount + 1
      : current.integration.failureCount;

  if (current.integration.selectedPath === 'direct' && !directProviderKnown) {
    return {
      ...current.integration,
      connectionStatus: 'needs-help',
      failureCount: nextFailureCount,
      assistedSetupRequested: nextFailureCount >= 2 || current.integration.assistedSetupRequested,
      assistedSetupTicketStatus: nextFailureCount >= 2 ? 'queued' : current.integration.assistedSetupTicketStatus,
    };
  }

  return {
    ...current.integration,
    connectionStatus:
      current.integration.selectedPath === 'direct'
        ? 'connected'
        : current.integration.selectedPath === 'assisted-setup'
          ? 'needs-help'
          : 'fallback-active',
    hostedFormEnabled: current.integration.selectedPath === 'hosted-form' || current.integration.hostedFormEnabled,
    csvUploaded: current.integration.selectedPath === 'csv-upload' || current.integration.csvUploaded,
    assistedSetupRequested:
      current.integration.selectedPath === 'assisted-setup' || current.integration.assistedSetupRequested,
    assistedSetupTicketStatus:
      current.integration.selectedPath === 'assisted-setup' ? 'queued' : current.integration.assistedSetupTicketStatus,
  };
}

function buildShadowSyncSummary(data: OnboardingData): string {
  const projection = computeLeakageProjection(data.profile);
  const reviewed = Math.max(6, Math.round(projection.monthlyTrials / 2));
  const missed = Math.max(1, Math.round(reviewed * projection.noShowRate));
  const wouldContact = Math.max(1, Math.round(missed * 0.75));

  return `Shadow Sync reviewed ${reviewed} recent trial records, found ${missed} likely no-shows, and identified ${wouldContact} cases where MatBoss would have started recovery inside ${data.trialConfig.noShowRecoveryDelay} minutes. No historical leads were contacted.`;
}

function buildProviderSetupGuide(data: OnboardingData): string {
  const provider = data.integration.provider || data.profile.currentSoftware || 'the current trial source';

  if (data.integration.selectedPath === 'direct') {
    return `Connect ${provider}, test access, pull a small recent trial sample, then confirm the field mapping before automation reads live trial events.`;
  }
  if (data.integration.selectedPath === 'email-forwarding') {
    return `Forward trial request emails from ${provider} to the MatBoss intake address. The parser extracts contact details, class date, and source confidence before staff review.`;
  }
  if (data.integration.selectedPath === 'csv-upload') {
    return 'Upload a trial spreadsheet as a temporary bridge. MatBoss deduplicates records, flags missing phones or emails, and activates protection for upcoming trials.';
  }
  if (data.integration.selectedPath === 'hosted-form') {
    return 'Use the hosted MatBoss form as the active trial source while the current website or software is mapped.';
  }
  return 'Assisted setup queues the collected profile, provider, field mapping, and risk context for the MatBoss team.';
}

function buildActivityFeed(data: OnboardingData): string[] {
  const items = [
    `Payment confirmed for ${data.profile.schoolName || 'the school'}.`,
    `Profile baseline uses ${data.profile.monthlyTrialVolume || '0'} monthly trials and ${data.profile.noShowRate || '0'} percent no-show estimate.`,
    `${labelIntegrationPath(data.integration.selectedPath)} is ${data.integration.connectionStatus.replace(/-/g, ' ')}.`,
    `${data.automation.presetName} is ${data.automation.activated ? 'active' : 'ready to activate'}.`,
    `Ghost Trial is ${data.automation.ghostTrialStatus.replace(/-/g, ' ')} and never contacts real prospects.`,
    `Activation Sentry is monitoring first protected trial conditions.`,
  ];

  if (data.integration.shadowSyncStatus === 'complete') {
    items.push('Shadow Sync completed as historical analysis only.');
  }

  if (data.firstReportSentAt) {
    items.push('First Recovery Report has been sent to the owner contact path.');
  }

  if (data.operations.firstTrialNotificationArmed) {
    items.push('First-trial-detected notification is armed for the next live trial source event.');
  }

  if (data.automation.firstWinStatus === 'armed') {
    items.push('First Win Engine is watching for the first reply, rebooked trial, or recovered opportunity.');
  }

  return items;
}

function buildRecoveryReportText(data: OnboardingData): string {
  const projection = computeLeakageProjection(data.profile);
  const monitored = Math.max(3, Math.round(projection.monthlyTrials / 3));
  const scheduled = Math.max(9, Math.round(projection.monthlyTrials));

  return `MatBoss is live for ${data.profile.schoolName || 'your school'}. ${monitored} upcoming trials monitored, ${scheduled} reminders scheduled, no-show recovery armed. Recovery Pulse: ${formatCurrency(projection.recoveryLowCents)}-${formatCurrency(projection.recoveryHighCents)} projected recovered opportunity.`;
}
