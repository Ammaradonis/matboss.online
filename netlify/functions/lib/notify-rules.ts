import { getZonedParts, zonedTimeToDate } from '../../../src/lib/zonedTime';
import {
  atLeast, CATEGORY_LABELS, type Category, type NotificationSettings, type Severity, type Verification,
} from '../../../src/lib/notificationModel';

// The notification rules, as pure functions of an event, the settings and the
// time: whether an event pushes now, waits for quiet hours to end, joins the
// daily digest, or stays in the app; plus retry, escalation and digest timing.

/** Per-source overrides, set on a website monitor. */
export interface SourceRouting {
  severity?: Severity | null;
  push?: 'default' | 'always' | 'never';
  quietBypass?: boolean;
  maxPerHour?: number | null;
  cooldownMinutes?: number | null;
}

export interface RouteInput {
  category: Category;
  severity: Severity;
  routing?: SourceRouting | null;
  /** A newer version of an event already on record (same thread). */
  isUpdate?: boolean;
  /** An important state change (unavailable → orderable): never held back by cooldown or rate limits. */
  transition?: boolean;
  lastThreadPushAt?: Date | null;
  sourcePushesLastHour?: number;
  /** Test alerts: push regardless of the rules. */
  force?: boolean;
}

export type Route =
  | { action: 'push' }
  | { action: 'hold'; until: Date; reason: string }
  | { action: 'digest'; reason: string }
  | { action: 'feed'; reason: string };

const DAY_MS = 86_400_000;
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** When the quiet hours `now` falls in end, or null outside quiet hours. */
export function quietHoursEnd(now: Date, settings: NotificationSettings): Date | null {
  const { enabled, start, end } = settings.quietHours;
  if (!enabled || start === end) return null;
  const { dateStr, time24 } = getZonedParts(now, settings.timeZone);
  const overnight = start > end;
  const quiet = overnight ? time24 >= start || time24 < end : time24 >= start && time24 < end;
  if (!quiet) return null;
  return zonedTimeToDate(overnight && time24 >= start ? addDays(dateStr, 1) : dateStr, end, settings.timeZone);
}

/** An unverified source never becomes critical unless the admin set that severity for it. */
export function effectiveSeverity(severity: Severity, verification: Verification | undefined, explicit = false): Severity {
  return verification === 'unverified' && severity === 'critical' && !explicit ? 'high' : severity;
}

export function routeEvent(input: RouteInput, settings: NotificationSettings, now: Date): Route {
  if (input.force) return { action: 'push' };
  const rule = settings.categories[input.category];
  const label = CATEGORY_LABELS[input.category];
  const routing = input.routing ?? {};
  const critical = input.severity === 'critical';

  if (routing.push === 'never') return { action: 'feed', reason: 'Phone alerts are off for this source.' };
  if (routing.push !== 'always') {
    if (!atLeast(input.severity, rule.minSeverity)) return { action: 'feed', reason: `Below the minimum severity for ${label}.` };
    if (rule.delivery === 'feed') return { action: 'feed', reason: `${label} are set to in-app only.` };
    if (rule.delivery === 'digest' && !critical) return { action: 'digest', reason: `${label} go to the daily digest.` };
  }

  if (input.isUpdate && !input.transition && !critical && input.lastThreadPushAt) {
    const cooldown = (routing.cooldownMinutes ?? settings.limits.cooldownMinutes) * 60_000;
    if (now.getTime() - input.lastThreadPushAt.getTime() < cooldown) {
      return { action: 'feed', reason: 'Changed again within the cooldown, so it is updated in the app only.' };
    }
  }

  const perHour = routing.maxPerHour ?? settings.limits.perSourcePerHour;
  if (!critical && !input.transition && (input.sourcePushesLastHour ?? 0) >= perHour) {
    return { action: 'digest', reason: 'This source reached its hourly alert limit, so it joins the next digest.' };
  }

  const quietEnd = quietHoursEnd(now, settings);
  if (quietEnd && !routing.quietBypass && !(critical && settings.quietHours.allowCritical)) {
    return { action: 'hold', until: quietEnd, reason: 'Quiet hours: sent when they end.' };
  }
  return { action: 'push' };
}

// A push that reached no device is retried after these delays, then given up.
const RETRY_DELAYS_MINUTES = [1, 5, 15, 60, 180, 360];
export const MAX_PUSH_RETRIES = RETRY_DELAYS_MINUTES.length;
export const retryDelayMs = (retryCount: number) => RETRY_DELAYS_MINUTES[Math.min(retryCount, MAX_PUSH_RETRIES - 1)] * 60_000;

export interface EscalationState {
  severity: Severity;
  escalations: number;
  last_push_at: Date | string | null;
  read_at: Date | string | null;
  acknowledged_at: Date | string | null;
  archived_at: Date | string | null;
  dismissed_at: Date | string | null;
}

/** When an unacknowledged important event is pushed again, or null if it will not be. */
export function escalationDueAt(event: EscalationState, settings: NotificationSettings): Date | null {
  const rule = settings.escalation;
  if (!rule.enabled || !atLeast(event.severity, rule.minSeverity) || event.escalations >= rule.maxRepeats) return null;
  if (event.read_at || event.acknowledged_at || event.archived_at || event.dismissed_at || !event.last_push_at) return null;
  return new Date(new Date(event.last_push_at).getTime() + rule.afterMinutes * 60_000);
}

/** The digest goes out once a day, from the digest time in the admin's time zone. */
export function digestDue(now: Date, settings: NotificationSettings, lastDigestDate: string | null): { due: boolean; date: string } {
  const { dateStr, time24 } = getZonedParts(now, settings.timeZone);
  return { due: time24 >= settings.digest.time && lastDigestDate !== dateStr, date: dateStr };
}
