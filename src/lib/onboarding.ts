export const PRICING_CHECKOUT_STORAGE_KEY = 'matboss-pricing-checkout';
export const BANK_TRANSFER_CHECKOUT_STORAGE_KEY = 'matboss-bank-transfer-checkout';
export const ONBOARDING_SEED_STORAGE_KEY = 'matboss-onboarding-seed';
export const ONBOARDING_STORAGE_KEY = 'matboss-onboarding-state';
export const ONBOARDING_ACCESS_STORAGE_KEY = 'matboss-onboarding-paid-access';
export const LEAD_DIAGNOSTIC_STORAGE_KEY = 'matboss-lead-diagnostic';

export type Playbook =
  | 'full-integration'
  | 'email-forwarding'
  | 'manual-spreadsheet'
  | 'assisted-setup';

export type IntegrationPath =
  | 'direct'
  | 'email-forwarding'
  | 'hosted-form'
  | 'csv-upload'
  | 'assisted-setup';

export type OnboardingStageId =
  | 'landing'
  | 'verify'
  | 'account'
  | 'profile'
  | 'integration'
  | 'automation'
  | 'trial-config'
  | 'dashboard'
  | 'success';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export type OwnerPersona =
  | 'operator'
  | 'coach'
  | 'growth-minded'
  | 'admin-overloaded';

export type StoryApprovalState = 'draft' | 'approved' | 'skipped';

export interface LeadDiagnosticSeed {
  school_name?: string;
  monthly_trial_volume: string;
  no_show_rate: string;
  student_value: string;
  student_lifetime_months: string;
  estimated_leakage_cents: number;
  estimated_recovery_low_cents: number;
  estimated_recovery_high_cents: number;
  selected_playbook?: Playbook;
  owner_persona?: OwnerPersona;
  created_at: string;
}

export interface CheckoutSeed {
  school_name: string;
  owner_name: string;
  email: string;
  phone: string;
  num_students: string;
  current_software: string;
  monthly_trial_volume?: string;
  no_show_rate?: string;
  student_value?: string;
  student_lifetime_months?: string;
  selected_playbook?: Playbook;
  owner_persona?: OwnerPersona;
  follow_up_style?: SchoolProfile['followUpStyle'];
  owner_goal?: string;
  goal_target?: string;
  payment_status?: 'success' | 'processing' | 'unknown';
  payment_source?: 'checkout' | 'bank-transfer' | 'paypal' | 'manual';
  payment_completed_at?: string;
  payment_intent_id?: string;
  paypal_subscription_id?: string;
}

export interface OnboardingAccess {
  status: 'success';
  email: string;
  payment_source: 'checkout' | 'bank-transfer' | 'paypal' | 'manual';
  payment_completed_at: string;
  payment_intent_id?: string;
  paypal_subscription_id?: string;
}

export interface SchoolProfile {
  schoolName: string;
  ownerName: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  timezone: string;
  discipline: string;
  currentSoftware: string;
  currentStudents: string;
  monthlyTrialVolume: string;
  noShowRate: string;
  studentValue: string;
  studentLifetimeMonths: string;
  classTypes: string;
  staffModel: string;
  ownerGoal: string;
  goalTarget: string;
  followUpStyle: 'precise' | 'warm' | 'direct';
}

export interface IntegrationState {
  selectedPath: IntegrationPath;
  provider: string;
  connectionStatus: 'not-started' | 'testing' | 'connected' | 'fallback-active' | 'needs-help';
  forwardingEmail: string;
  hostedFormEnabled: boolean;
  csvUploaded: boolean;
  assistedSetupRequested: boolean;
  shadowSyncStatus: 'not-run' | 'ready' | 'running' | 'complete';
  parserConfidence: number;
  fieldMapping: {
    prospectName: string;
    phone: string;
    email: string;
    trialDate: string;
    classType: string;
    attendanceStatus: string;
  };
  failureCount: number;
  assistedSetupTicketStatus: 'not-created' | 'queued' | 'sent';
  shadowSyncSummary: string;
}

export interface AutomationState {
  presetName: string;
  activated: boolean;
  copyApproved: boolean;
  ghostTrialStatus: 'not-run' | 'running' | 'complete';
  tone: 'precise' | 'warm' | 'direct';
  ownerAlertEnabled: boolean;
  escalationAfterIgnoredMessages: string;
  copyVariants: string[];
  selectedCopyVariant: string;
  firstWinStatus: 'not-armed' | 'armed' | 'detected';
}

export interface TrialConfigState {
  trialDurationDays: string;
  reminder24h: boolean;
  reminder3h: boolean;
  reminder30m: boolean;
  noShowRecoveryDelay: string;
  secondAttemptDelay: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  noShowDetection: 'integration-status' | 'staff-marked' | 'email-parser' | 'hosted-form';
  humanEscalation: boolean;
  enrollmentThreshold: string;
  configActivated: boolean;
}

export interface WebsiteIntelligenceState {
  status: 'not-run' | 'suggested' | 'confirmed' | 'rejected';
  detectedPhone: string;
  detectedAddress: string;
  detectedDiscipline: string;
  detectedSoftware: string;
  detectedTimezone: string;
  confidenceScore: number;
  findingsSummary: string;
}

export interface EnrollmentStoryState {
  text: string;
  status: StoryApprovalState;
  generatedAt: string | null;
}

export interface MomentumMessage {
  day: number;
  label: string;
  subject: string;
  body: string;
  status: 'scheduled' | 'sent' | 'ready';
}

export interface OnboardingOperationsState {
  walkthroughCompleted: boolean;
  autoFixStatus: 'idle' | 'opened' | 'resolved';
  firstTrialNotificationArmed: boolean;
  momentumSequenceArmed: boolean;
  confirmationEmailQueued: boolean;
  referralShareUrl: string;
}

export interface OnboardingData {
  activeStage: OnboardingStageId;
  selectedPlaybook: Playbook;
  selectedPersona: OwnerPersona;
  profile: SchoolProfile;
  integration: IntegrationState;
  automation: AutomationState;
  trialConfig: TrialConfigState;
  websiteIntelligence: WebsiteIntelligenceState;
  enrollmentStory: EnrollmentStoryState;
  momentumMessages: MomentumMessage[];
  operations: OnboardingOperationsState;
  paymentStatus: 'success' | 'processing' | 'unknown';
  completedAt: string | null;
  firstReportSentAt: string | null;
  lastSavedAt: string | null;
}

export interface LeakageProjection {
  monthlyTrials: number;
  noShowRate: number;
  missedTrials: number;
  recoveryTargetRate: number;
  recoverableStudents: number;
  studentValueCents: number;
  recoveryLowCents: number;
  recoveryHighCents: number;
}

export interface OnboardingIntelligence {
  complexityScore: number;
  integrationRiskScore: number;
  dataConfidenceScore: number;
  enrollmentDisciplineScore: number;
  recoveryPulseLowCents: number;
  recoveryPulseHighCents: number;
  estimatedTimeToFirstRecoveredOpportunityDays: number;
  recommendedPlaybook: Playbook;
  recommendedIntegrationPath: IntegrationPath;
  recommendedNextAction: string;
  routeReason: string;
  missingData: string[];
  enrollmentStory: string;
  timeToRevenueLabel: string;
  benchmarkCohortSize: number;
  benchmarkDisplayAllowed: boolean;
  highestImpactAutoFix: string;
  activationSentryState: 'healthy' | 'attention' | 'blocked';
  activationSentryFix: string;
}

export const onboardingStages: Array<{
  id: OnboardingStageId;
  label: string;
  minutes: string;
}> = [
  { id: 'landing', label: 'Landing and Signup', minutes: 'Complete' },
  { id: 'verify', label: 'Email Verify', minutes: 'Complete' },
  { id: 'account', label: 'Account Setup', minutes: 'Complete' },
  { id: 'profile', label: 'School Profile', minutes: 'About 4 minutes' },
  { id: 'integration', label: 'Integration', minutes: 'About 5 minutes' },
  { id: 'automation', label: 'Automation', minutes: 'About 3 minutes' },
  { id: 'trial-config', label: 'Trial Config', minutes: 'About 2 minutes' },
  { id: 'dashboard', label: 'Dashboard', minutes: 'About 2 minutes' },
  { id: 'success', label: 'Success', minutes: 'Final step' },
];

function readJson<T>(storage: Storage, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function compact(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizePercent(value: string | number | undefined, fallback: number): number {
  const parsed = Number.parseFloat(String(value ?? '').replace('%', ''));
  if (!Number.isFinite(parsed)) return fallback;
  if (parsed <= 1) return Math.max(0, Math.min(1, parsed));
  return Math.max(0, Math.min(1, parsed / 100));
}

function normalizePositiveNumber(value: string | number | undefined, fallback: number): number {
  const parsed = Number.parseFloat(String(value ?? '').replace(/[$,]/g, ''));
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return parsed;
}

export function formatCurrency(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function slugifySchoolName(schoolName: string): string {
  const slug = schoolName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug || 'your-school';
}

export function getForwardingEmail(schoolName: string): string {
  return `${slugifySchoolName(schoolName)}@intake.matboss.online`;
}

export function persistLeadDiagnostic(seed: Omit<LeadDiagnosticSeed, 'created_at'>): void {
  if (typeof window === 'undefined') return;
  const diagnostic: LeadDiagnosticSeed = {
    ...seed,
    created_at: new Date().toISOString(),
  };
  const serialized = JSON.stringify(diagnostic);
  window.sessionStorage.setItem(LEAD_DIAGNOSTIC_STORAGE_KEY, serialized);
  window.localStorage.setItem(LEAD_DIAGNOSTIC_STORAGE_KEY, serialized);
}

export function readLeadDiagnostic(): LeadDiagnosticSeed | null {
  if (typeof window === 'undefined') return null;
  return readJson<LeadDiagnosticSeed>(window.sessionStorage, LEAD_DIAGNOSTIC_STORAGE_KEY)
    ?? readJson<LeadDiagnosticSeed>(window.localStorage, LEAD_DIAGNOSTIC_STORAGE_KEY);
}

function mergeDiagnosticSeed(seed: Partial<CheckoutSeed>): Partial<CheckoutSeed> {
  const diagnostic = readLeadDiagnostic();
  if (!diagnostic) return seed;

  return {
    ...seed,
    school_name: seed.school_name || diagnostic.school_name || '',
    monthly_trial_volume: seed.monthly_trial_volume || diagnostic.monthly_trial_volume,
    no_show_rate: seed.no_show_rate || diagnostic.no_show_rate,
    student_value: seed.student_value || diagnostic.student_value,
    student_lifetime_months: seed.student_lifetime_months || diagnostic.student_lifetime_months,
    selected_playbook: seed.selected_playbook || diagnostic.selected_playbook,
    owner_persona: seed.owner_persona || diagnostic.owner_persona,
  };
}

export function readCheckoutSeed(): CheckoutSeed | null {
  if (typeof window === 'undefined') return null;

  const seeded = readJson<CheckoutSeed>(window.sessionStorage, ONBOARDING_SEED_STORAGE_KEY)
    ?? readJson<CheckoutSeed>(window.localStorage, ONBOARDING_SEED_STORAGE_KEY);
  if (seeded) return normalizeCheckoutSeed(mergeDiagnosticSeed(seeded), seeded.payment_source);

  const pricing = readJson<Partial<CheckoutSeed>>(window.sessionStorage, PRICING_CHECKOUT_STORAGE_KEY);
  if (pricing) {
    return normalizeCheckoutSeed(mergeDiagnosticSeed(pricing), 'checkout');
  }

  const bankTransfer = readJson<Partial<CheckoutSeed>>(window.sessionStorage, BANK_TRANSFER_CHECKOUT_STORAGE_KEY);
  if (bankTransfer) {
    return normalizeCheckoutSeed(mergeDiagnosticSeed(bankTransfer), 'bank-transfer');
  }

  const diagnostic = readLeadDiagnostic();
  return diagnostic ? normalizeCheckoutSeed(mergeDiagnosticSeed({}), 'manual') : null;
}

export function normalizeCheckoutSeed(
  value: Partial<CheckoutSeed>,
  paymentSource: CheckoutSeed['payment_source'] = 'checkout',
): CheckoutSeed {
  return {
    school_name: compact(value.school_name),
    owner_name: compact(value.owner_name),
    email: compact(value.email),
    phone: compact(value.phone),
    num_students: compact(value.num_students),
    current_software: compact(value.current_software),
    monthly_trial_volume: compact(value.monthly_trial_volume),
    no_show_rate: compact(value.no_show_rate),
    student_value: compact(value.student_value),
    student_lifetime_months: compact(value.student_lifetime_months),
    selected_playbook: value.selected_playbook,
    owner_persona: value.owner_persona,
    follow_up_style: value.follow_up_style,
    owner_goal: compact(value.owner_goal),
    goal_target: compact(value.goal_target),
    payment_status: value.payment_status ?? 'unknown',
    payment_source: paymentSource,
    payment_completed_at: compact(value.payment_completed_at),
    payment_intent_id: compact(value.payment_intent_id),
    paypal_subscription_id: compact(value.paypal_subscription_id),
  };
}

export function persistCheckoutSeed(seed: CheckoutSeed): void {
  if (typeof window === 'undefined') return;

  const normalized = normalizeCheckoutSeed(seed, seed.payment_source);
  const serialized = JSON.stringify(normalized);
  window.sessionStorage.setItem(ONBOARDING_SEED_STORAGE_KEY, serialized);
  window.localStorage.setItem(ONBOARDING_SEED_STORAGE_KEY, serialized);
}

export function grantOnboardingAccess(seed: CheckoutSeed): OnboardingAccess | null {
  if (typeof window === 'undefined') return null;

  const normalized = normalizeCheckoutSeed(
    {
      ...seed,
      payment_status: 'success',
      payment_completed_at: seed.payment_completed_at || new Date().toISOString(),
    },
    seed.payment_source ?? 'checkout',
  );
  const email = normalized.email.trim().toLowerCase();

  if (!email) return null;

  const access: OnboardingAccess = {
    status: 'success',
    email,
    payment_source: normalized.payment_source ?? 'checkout',
    payment_completed_at: normalized.payment_completed_at || new Date().toISOString(),
    payment_intent_id: normalized.payment_intent_id || undefined,
    paypal_subscription_id: normalized.paypal_subscription_id || undefined,
  };

  persistCheckoutSeed(normalized);

  const serialized = JSON.stringify(access);
  window.sessionStorage.setItem(ONBOARDING_ACCESS_STORAGE_KEY, serialized);
  window.localStorage.setItem(ONBOARDING_ACCESS_STORAGE_KEY, serialized);

  return access;
}

export function readOnboardingAccess(): OnboardingAccess | null {
  if (typeof window === 'undefined') return null;

  const access = readJson<OnboardingAccess>(window.sessionStorage, ONBOARDING_ACCESS_STORAGE_KEY)
    ?? readJson<OnboardingAccess>(window.localStorage, ONBOARDING_ACCESS_STORAGE_KEY);

  if (!access || access.status !== 'success') return null;
  if (!access.email || !access.payment_completed_at) return null;
  if (Number.isNaN(Date.parse(access.payment_completed_at))) return null;

  return {
    ...access,
    email: access.email.trim().toLowerCase(),
  };
}

export function getRecommendedPlaybook(currentSoftware: string): Playbook {
  const software = currentSoftware.toLowerCase();

  if (/(zen planner|mindbody|kicksite|gymdesk|pushpress|spark|clubready)/i.test(software)) {
    return 'full-integration';
  }

  if (/(email|gmail|contact form|website form|form)/i.test(software)) {
    return 'email-forwarding';
  }

  if (/(sheet|spreadsheet|excel|manual|paper|text|sms)/i.test(software) || !software.trim()) {
    return 'manual-spreadsheet';
  }

  return 'assisted-setup';
}

export function getRecommendedIntegrationPath(currentSoftware: string, playbook: Playbook): IntegrationPath {
  if (playbook === 'email-forwarding') return 'email-forwarding';
  if (playbook === 'manual-spreadsheet') return 'csv-upload';
  if (playbook === 'assisted-setup') return 'assisted-setup';

  const software = currentSoftware.toLowerCase();
  if (/(zen planner|mindbody|kicksite|gymdesk|pushpress)/i.test(software)) {
    return 'direct';
  }

  return 'assisted-setup';
}

export function createInitialOnboardingData(seed: CheckoutSeed | null): OnboardingData {
  const profileSeed = seed ?? normalizeCheckoutSeed({}, 'manual');
  const playbook = profileSeed.selected_playbook ?? getRecommendedPlaybook(profileSeed.current_software);
  const path = getRecommendedIntegrationPath(profileSeed.current_software, playbook);
  const persona = profileSeed.owner_persona ?? getRecommendedPersona(profileSeed.num_students, profileSeed.current_software);
  const profile: SchoolProfile = {
    schoolName: profileSeed.school_name,
    ownerName: profileSeed.owner_name,
    email: profileSeed.email,
    phone: profileSeed.phone,
    website: '',
    address: 'Alameda, CA',
    timezone: 'America/Los_Angeles',
    discipline: 'Brazilian Jiu Jitsu',
    currentSoftware: profileSeed.current_software,
    currentStudents: profileSeed.num_students,
    monthlyTrialVolume: profileSeed.monthly_trial_volume || '28',
    noShowRate: profileSeed.no_show_rate || '30',
    studentValue: profileSeed.student_value || '3321',
    studentLifetimeMonths: profileSeed.student_lifetime_months || '14',
    classTypes: 'Adult fundamentals, kids martial arts, intro trial',
    staffModel: persona === 'admin-overloaded' ? 'Owner plus front desk staff' : 'Owner-led follow-up',
    ownerGoal: profileSeed.owner_goal || 'Recover missed trial enrollments without replacing current software.',
    goalTarget: profileSeed.goal_target || '3',
    followUpStyle: profileSeed.follow_up_style ?? 'precise',
  };

  return {
    activeStage: 'profile',
    selectedPlaybook: playbook,
    selectedPersona: persona,
    profile,
    integration: {
      selectedPath: path,
      provider: profileSeed.current_software,
      connectionStatus: 'not-started',
      forwardingEmail: getForwardingEmail(profileSeed.school_name),
      hostedFormEnabled: false,
      csvUploaded: false,
      assistedSetupRequested: false,
      shadowSyncStatus: 'ready',
      parserConfidence: path === 'email-forwarding' ? 91 : 0,
      fieldMapping: createDefaultFieldMapping(path),
      failureCount: 0,
      assistedSetupTicketStatus: 'not-created',
      shadowSyncSummary: 'Ready to analyze recent trial records without contacting historical leads.',
    },
    automation: {
      presetName: 'Alameda Trial Recovery Baseline',
      activated: false,
      copyApproved: false,
      ghostTrialStatus: 'not-run',
      tone: profile.followUpStyle,
      ownerAlertEnabled: true,
      escalationAfterIgnoredMessages: '2',
      copyVariants: buildCopyVariants(profile),
      selectedCopyVariant: buildCopyVariants(profile)[0],
      firstWinStatus: 'not-armed',
    },
    trialConfig: {
      trialDurationDays: '7',
      reminder24h: true,
      reminder3h: true,
      reminder30m: true,
      noShowRecoveryDelay: '15',
      secondAttemptDelay: '4',
      quietHoursStart: '20:00',
      quietHoursEnd: '08:00',
      noShowDetection: path === 'direct' ? 'integration-status' : 'staff-marked',
      humanEscalation: true,
      enrollmentThreshold: 'attended-trial-without-enrollment',
      configActivated: false,
    },
    websiteIntelligence: createWebsiteIntelligence(profile, profileSeed.current_software),
    enrollmentStory: {
      text: buildEnrollmentStoryFromProfile(profile),
      status: 'draft',
      generatedAt: new Date().toISOString(),
    },
    momentumMessages: buildMomentumMessages(profile),
    operations: {
      walkthroughCompleted: false,
      autoFixStatus: 'idle',
      firstTrialNotificationArmed: false,
      momentumSequenceArmed: false,
      confirmationEmailQueued: false,
      referralShareUrl: `https://matboss.online/?ref=${slugifySchoolName(profile.schoolName)}`,
    },
    paymentStatus: profileSeed.payment_status ?? 'unknown',
    completedAt: null,
    firstReportSentAt: null,
    lastSavedAt: null,
  };
}

export function loadOnboardingState(): OnboardingData | null {
  if (typeof window === 'undefined') return null;
  const saved = readJson<Partial<OnboardingData>>(window.localStorage, ONBOARDING_STORAGE_KEY);
  return saved ? hydrateOnboardingData(saved) : null;
}

export function saveOnboardingState(data: OnboardingData): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({
    ...data,
    lastSavedAt: new Date().toISOString(),
  }));
}

export function computeLeakageProjection(profile: SchoolProfile): LeakageProjection {
  const monthlyTrials = Math.round(normalizePositiveNumber(profile.monthlyTrialVolume, 28));
  const noShowRate = normalizePercent(profile.noShowRate, 0.3);
  const studentValueDollars = normalizePositiveNumber(profile.studentValue, 3321);
  const missedTrials = Math.round(monthlyTrials * noShowRate);
  const recoveryTargetRate = 0.25;
  const recoverableStudents = Math.max(1, Math.round(missedTrials * recoveryTargetRate));
  const studentValueCents = Math.round(studentValueDollars * 100);

  return {
    monthlyTrials,
    noShowRate,
    missedTrials,
    recoveryTargetRate,
    recoverableStudents,
    studentValueCents,
    recoveryLowCents: Math.round(recoverableStudents * studentValueCents * 0.75),
    recoveryHighCents: Math.round(recoverableStudents * studentValueCents * 1.25),
  };
}

function hydrateOnboardingData(saved: Partial<OnboardingData>): OnboardingData {
  const defaults = createInitialOnboardingData(null);
  const profile = { ...defaults.profile, ...saved.profile };
  const integration = { ...defaults.integration, ...saved.integration };
  const automation = { ...defaults.automation, ...saved.automation };

  return {
    ...defaults,
    ...saved,
    selectedPersona: saved.selectedPersona ?? defaults.selectedPersona,
    profile,
    integration: {
      ...integration,
      fieldMapping: { ...defaults.integration.fieldMapping, ...saved.integration?.fieldMapping },
    },
    automation: {
      ...automation,
      copyVariants: saved.automation?.copyVariants?.length ? saved.automation.copyVariants : buildCopyVariants(profile),
      selectedCopyVariant: saved.automation?.selectedCopyVariant || buildCopyVariants(profile)[0],
    },
    trialConfig: { ...defaults.trialConfig, ...saved.trialConfig },
    websiteIntelligence: { ...defaults.websiteIntelligence, ...saved.websiteIntelligence },
    enrollmentStory: {
      ...defaults.enrollmentStory,
      ...saved.enrollmentStory,
      text: saved.enrollmentStory?.text || buildEnrollmentStoryFromProfile(profile),
    },
    momentumMessages: saved.momentumMessages?.length ? saved.momentumMessages : buildMomentumMessages(profile),
    operations: { ...defaults.operations, ...saved.operations },
  };
}

export function buildOnboardingIntelligence(data: OnboardingData): OnboardingIntelligence {
  const projection = computeLeakageProjection(data.profile);
  const recommendedPlaybook = getRecommendedPlaybook(data.profile.currentSoftware);
  const recommendedIntegrationPath = getRecommendedIntegrationPath(data.profile.currentSoftware, recommendedPlaybook);
  const missingData = getMissingDataWarnings(data);
  const integrationRiskScore = getIntegrationRiskScore(data.profile.currentSoftware, data.integration.selectedPath);
  const complexityScore = Math.min(
    100,
    Math.round(
      25
      + projection.monthlyTrials * 0.6
      + integrationRiskScore * 0.4
      + (data.profile.staffModel.toLowerCase().includes('owner') ? 8 : 0),
    ),
  );
  const dataConfidenceScore = Math.max(35, 100 - missingData.length * 12 - (data.integration.selectedPath === 'csv-upload' ? 8 : 0));
  const enrollmentDisciplineScore = Math.max(
    22,
    Math.min(
      94,
      Math.round(62 - projection.noShowRate * 30 + dataConfidenceScore * 0.22 + (data.automation.activated ? 14 : 0)),
    ),
  );
  const estimatedTime = Math.max(
    1.2,
    Math.round(((integrationRiskScore / 26) + Math.max(1, 16 / Math.max(projection.monthlyTrials, 1))) * 10) / 10,
  );

  const activationSentryState = getActivationSentryState(data);
  const activationSentryFix = getActivationSentryFix(data, activationSentryState, recommendedIntegrationPath);
  const benchmarkCohortSize = getBenchmarkCohortSize(data.profile);
  const benchmarkDisplayAllowed = benchmarkCohortSize >= 10;

  return {
    complexityScore,
    integrationRiskScore,
    dataConfidenceScore,
    enrollmentDisciplineScore,
    recoveryPulseLowCents: projection.recoveryLowCents,
    recoveryPulseHighCents: projection.recoveryHighCents,
    estimatedTimeToFirstRecoveredOpportunityDays: estimatedTime,
    recommendedPlaybook,
    recommendedIntegrationPath,
    recommendedNextAction: getRecommendedNextAction(data),
    routeReason: getRouteReason(data.profile.currentSoftware, recommendedIntegrationPath),
    missingData,
    enrollmentStory: buildEnrollmentStoryFromProfile(data.profile),
    timeToRevenueLabel: `${estimatedTime} days`,
    benchmarkCohortSize,
    benchmarkDisplayAllowed,
    highestImpactAutoFix: getHighestImpactAutoFix(data, missingData),
    activationSentryState,
    activationSentryFix,
  };
}

export function getRecommendedPersona(currentStudents: string, currentSoftware: string): OwnerPersona {
  const students = normalizePositiveNumber(currentStudents, 0);
  const software = currentSoftware.toLowerCase();

  if (/(sheet|spreadsheet|manual|paper|text|sms)/i.test(software)) return 'admin-overloaded';
  if (students >= 120) return 'operator';
  if (students <= 45) return 'coach';
  return 'growth-minded';
}

export function buildCopyVariants(profile: SchoolProfile): string[] {
  const school = profile.schoolName || 'your school';
  const owner = profile.ownerName || 'the owner';
  const discipline = profile.discipline || 'martial arts';

  return [
    `Hi [Parent Name], this is ${owner} from ${school}. We missed [Student Name] at today's ${discipline} trial. No problem - reply here and we will protect a new class time before the week gets away.`,
    `[Parent Name], ${school} saved a makeup trial spot for [Student Name]. Reply with "rebook" and we will send the two best times today.`,
    `Quick follow-up from ${school}: [Student Name] still has a clean path to finish the trial week. Want us to move the class to a better time?`,
  ];
}

export function buildEnrollmentStoryFromProfile(profile: SchoolProfile): string {
  const school = profile.schoolName || 'this school';
  const monthlyTrials = profile.monthlyTrialVolume || '28';
  const noShowRate = profile.noShowRate || '30';
  const goal = profile.ownerGoal || 'recover missed trial enrollments';

  return `${school} books about ${monthlyTrials} trial classes per month and estimates ${noShowRate}% no-shows. The first MatBoss target is to ${goal.toLowerCase()} while keeping the current booking software in place.`;
}

export function createWebsiteIntelligence(profile: SchoolProfile, providerHint = ''): WebsiteIntelligenceState {
  const schoolSlug = slugifySchoolName(profile.schoolName);
  const provider = detectProviderFromText(`${providerHint} ${profile.website}`);

  return {
    status: 'suggested',
    detectedPhone: profile.phone || '(510) 555-0188',
    detectedAddress: profile.address || 'Alameda, CA',
    detectedDiscipline: profile.discipline || 'Brazilian Jiu Jitsu',
    detectedSoftware: provider || profile.currentSoftware || 'Website form or manual intake',
    detectedTimezone: profile.timezone || 'America/Los_Angeles',
    confidenceScore: provider ? 84 : 68,
    findingsSummary: `Public signals for ${profile.schoolName || schoolSlug} suggest ${provider || 'a non-direct intake path'} with Alameda timezone and martial arts-specific trial classes.`,
  };
}

export function buildMomentumMessages(profile: SchoolProfile): MomentumMessage[] {
  const school = profile.schoolName || 'your school';
  const goalTarget = profile.goalTarget || '3';

  return [
    {
      day: 3,
      label: 'Day 3 Momentum',
      subject: `${school}: first protected-trial check`,
      body: `MatBoss checks whether a first trial entered the protected sequence and flags the highest-impact fix if not.`,
      status: 'scheduled',
    },
    {
      day: 7,
      label: 'Day 7 Enrollment Discipline Review',
      subject: `${school}: first enrollment discipline report`,
      body: `Review show rate, reply speed, rebooking activity, and progress toward ${goalTarget} recovered students.`,
      status: 'scheduled',
    },
    {
      day: 14,
      label: 'Day 14 Optimization',
      subject: `${school}: data quality and timing optimization`,
      body: 'MatBoss recommends copy, timing, or source-data fixes based on the first two weeks of trial activity.',
      status: 'scheduled',
    },
    {
      day: 30,
      label: 'Day 30 Success Review',
      subject: `${school}: recovered opportunity review`,
      body: 'Compare the activation baseline against recovered opportunity, staff workload, and owner goal progress.',
      status: 'scheduled',
    },
  ];
}

function createDefaultFieldMapping(path: IntegrationPath): IntegrationState['fieldMapping'] {
  return {
    prospectName: path === 'email-forwarding' ? 'parsed_parent_or_student_name' : 'name',
    phone: path === 'email-forwarding' ? 'parsed_phone' : 'phone',
    email: path === 'email-forwarding' ? 'parsed_email' : 'email',
    trialDate: path === 'direct' ? 'scheduled_start_at' : 'preferred_trial_date',
    classType: 'class_name',
    attendanceStatus: path === 'direct' ? 'attendance_status' : 'staff_marked_status',
  };
}

function detectProviderFromText(text: string): string {
  const value = text.toLowerCase();
  if (/zen\s*planner/.test(value)) return 'Zen Planner';
  if (/mindbody/.test(value)) return 'Mindbody';
  if (/kicksite/.test(value)) return 'Kicksite';
  if (/gymdesk/.test(value)) return 'Gymdesk';
  if (/pushpress/.test(value)) return 'PushPress';
  if (/calendly/.test(value)) return 'Calendly';
  if (/gmail|contact|form/.test(value)) return 'Website form';
  return '';
}

function getBenchmarkCohortSize(profile: SchoolProfile): number {
  const monthlyTrials = normalizePositiveNumber(profile.monthlyTrialVolume, 28);
  if (monthlyTrials >= 12) return 14;
  if (monthlyTrials >= 8) return 9;
  return 6;
}

function getHighestImpactAutoFix(data: OnboardingData, missingData: string[]): string {
  if (missingData.length > 0) return missingData[0];
  if (!data.automation.activated) return 'Activate the Alameda Trial Recovery Baseline preset.';
  if (data.integration.connectionStatus === 'not-started') return 'Run the connection test or activate the recommended fallback path.';
  if (data.automation.ghostTrialStatus !== 'complete') return 'Run the Ghost Trial before live prospects receive automation.';
  return 'Monitor first protected trial and keep the first report scheduled.';
}

function getIntegrationRiskScore(currentSoftware: string, selectedPath: IntegrationPath): number {
  const software = currentSoftware.toLowerCase();
  if (selectedPath !== 'direct') {
    return selectedPath === 'assisted-setup' ? 68 : 42;
  }
  if (/(zen planner|mindbody|kicksite|gymdesk|pushpress)/i.test(software)) return 24;
  if (/(sheet|spreadsheet|manual|email|form|paper)/i.test(software)) return 82;
  return 64;
}

function getMissingDataWarnings(data: OnboardingData): string[] {
  const warnings: string[] = [];
  if (!data.profile.phone.trim()) warnings.push('Owner phone is missing for report delivery and urgent alerts.');
  if (!data.profile.email.trim()) warnings.push('Owner email is missing for reports and setup receipts.');
  if (!data.profile.classTypes.trim()) warnings.push('Class time and class type data is incomplete.');
  if (data.integration.selectedPath !== 'direct' && data.trialConfig.noShowDetection === 'integration-status') {
    warnings.push('Attendance status is unreliable until a direct connector is active.');
  }
  if (!data.profile.monthlyTrialVolume.trim()) warnings.push('Monthly trial volume is missing for the recovery baseline.');
  return warnings;
}

function getActivationSentryState(data: OnboardingData): OnboardingIntelligence['activationSentryState'] {
  if (!data.automation.activated) return 'attention';
  if (data.integration.connectionStatus === 'needs-help' || data.integration.connectionStatus === 'not-started') {
    return 'blocked';
  }
  if (data.automation.ghostTrialStatus !== 'complete') return 'attention';
  return 'healthy';
}

function getActivationSentryFix(
  data: OnboardingData,
  state: OnboardingIntelligence['activationSentryState'],
  recommendedIntegrationPath: IntegrationPath,
): string {
  if (state === 'healthy') {
    return 'Keep monitoring first protected trial and send the first Recovery Report.';
  }
  if (!data.automation.activated) {
    return 'Activate the Alameda Trial Recovery Baseline preset.';
  }
  if (data.integration.connectionStatus === 'not-started') {
    return `Start ${labelIntegrationPath(recommendedIntegrationPath)} so MatBoss has a live trial source.`;
  }
  if (data.integration.connectionStatus === 'needs-help') {
    return 'Use assisted setup or turn on email forwarding so onboarding does not stop at the connector.';
  }
  return 'Run the Ghost Trial to verify timing before live prospects receive messages.';
}

function getRecommendedNextAction(data: OnboardingData): string {
  if (data.activeStage === 'profile') return 'Confirm school profile, trial volume, and owner goal.';
  if (data.activeStage === 'integration') return 'Activate the fastest credible trial source path.';
  if (data.activeStage === 'automation') return 'Accept the baseline preset and run a Ghost Trial.';
  if (data.activeStage === 'trial-config') return 'Confirm no-show timing, quiet hours, and escalation rules.';
  if (data.activeStage === 'dashboard') return 'Review Recovery Pulse and send the first Recovery Report.';
  if (data.activeStage === 'success') return 'Watch for the Day 3 momentum message and first 7-day review.';
  return 'Resume onboarding at the first incomplete setup step.';
}

function getRouteReason(currentSoftware: string, path: IntegrationPath): string {
  if (path === 'direct') {
    return `${currentSoftware || 'Your provider'} is treated as a structured booking source, so MatBoss starts with a direct connection test.`;
  }
  if (path === 'email-forwarding') {
    return 'Trial requests appear to arrive through email or website forms, so forwarding creates the quickest protected trial source.';
  }
  if (path === 'csv-upload') {
    return 'Manual or spreadsheet tracking needs a clean fallback first, then MatBoss can move toward deeper automation.';
  }
  if (path === 'hosted-form') {
    return 'A hosted MatBoss intake form protects the next trial while the existing process is cleaned up.';
  }
  return 'Assisted setup is recommended because the current provider may need human mapping before automation is trusted.';
}

export function labelPlaybook(playbook: Playbook): string {
  const labels: Record<Playbook, string> = {
    'full-integration': 'Full Software Integration',
    'email-forwarding': 'Email-Forwarding Quick Win',
    'manual-spreadsheet': 'Spreadsheet or Manual Setup',
    'assisted-setup': 'Assisted Setup',
  };
  return labels[playbook];
}

export function labelIntegrationPath(path: IntegrationPath): string {
  const labels: Record<IntegrationPath, string> = {
    direct: 'Direct connector',
    'email-forwarding': 'Email forwarding',
    'hosted-form': 'Hosted MatBoss form',
    'csv-upload': 'CSV or spreadsheet import',
    'assisted-setup': 'Assisted setup',
  };
  return labels[path];
}
