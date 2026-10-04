import type { TimeSlot, BookingFormData, BookingConfirmation } from '../types';
import {
  DEFAULT_BOOKING_POLICY,
  filterBookableSlots,
  isSlotBookable,
  slotEndsAt,
  slotPolicyError,
  slotStartsAt,
  type BookingPolicy,
} from './bookingRules';
import { enqueueBookingAlert } from './bookingOutbox';
import { formatHumanDateTime, formatUtcOffset, getZonedParts } from './timezone';

const API_BASE = '/.netlify/functions';
const ATTEMPT_TIMEOUT_MS = 8000;
const RETRY_DELAYS_MS = [600, 1800];

// The schedule's notice and window, as last reported by the server.
let currentPolicy: BookingPolicy = DEFAULT_BOOKING_POLICY;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Retries network failures, timeouts and 5xx responses. Returns the last response, or null if none arrived. */
async function withRetries(send: () => Promise<Response>): Promise<Response | null> {
  let res: Response | null = null;
  for (let attempt = 0; ; attempt++) {
    try {
      res = await send();
    } catch {
      res = null;
    }
    if ((res && res.status < 500) || attempt >= RETRY_DELAYS_MS.length) return res;
    await sleep(RETRY_DELAYS_MS[attempt]);
  }
}

export interface Availability {
  slots: TimeSlot[];
  policy: BookingPolicy;
}

/** Open slots for one UTC month, from the schedule saved at /admin/availability-config. */
export async function fetchAvailability(year: number, month: number): Promise<Availability> {
  const res = await withRetries(() =>
    fetchWithTimeout(`${API_BASE}/get-availability?year=${year}&month=${month + 1}&format=utc`));
  if (!res?.ok) throw new Error('Open times could not be loaded.');
  const data = await res.json();
  currentPolicy = data.policy ?? DEFAULT_BOOKING_POLICY;
  return { slots: filterBookableSlots(data.slots, new Date(), currentPolicy), policy: currentPolicy };
}

function newRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function bookSlot(
  slot: TimeSlot,
  formData: BookingFormData,
  timezone: string
): Promise<BookingConfirmation> {
  if (!isSlotBookable(slot, new Date(), currentPolicy)) {
    throw new Error(slotPolicyError(currentPolicy));
  }

  // One id per booking, so retries (and late re-sends) alert the admin once.
  const request = { slot_id: slot.id, slot_format: 'utc', request_id: newRequestId(), ...formData, timezone };
  const res = await withRetries(() => fetchWithTimeout(`${API_BASE}/book-slot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  }));

  if (res?.ok) {
    const result = await res.json().catch(() => null);
    if (result?.booking_id) {
      const confirmation: BookingConfirmation = {
        booking_id: result.booking_id,
        slot_date: result.slot_date,
        start_time: result.start_time,
        end_time: result.end_time,
        owner_name: result.owner_name,
        school_name: result.school_name,
        email: result.email,
      };
      sendToWebhook(formData, confirmation, slot, timezone);
      // Booked, but the phone alert did not go out: keep re-sending it in the background.
      if (result.alerted === false) enqueueBookingAlert({ ...request, booking_id: confirmation.booking_id });
      return confirmation;
    }
  }

  // Client/business errors (4xx): surface the specific message
  if (res && res.status < 500 && !res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Booking failed. Please try again.');
  }

  // The server could not be reached: confirm locally, keep the email automation,
  // and deliver the admin's phone alert once the server answers again.
  const dateStr = slot.slot_date.replace(/-/g, '');
  const rand = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  const confirmation: BookingConfirmation = {
    booking_id: `MAT-${dateStr}-${rand}`,
    slot_date: slot.slot_date,
    start_time: slot.start_time,
    end_time: slot.end_time,
    owner_name: formData.owner_name,
    school_name: formData.school_name,
    email: formData.email,
  };
  sendToWebhook(formData, confirmation, slot, timezone);
  enqueueBookingAlert({ ...request, booking_id: confirmation.booking_id });
  return confirmation;
}

const WEBHOOK_URL = 'https://hook.eu1.make.com/yibfibqog07hbmut2jizf71k9u1jsqxy';

// The Make.com scenario reads its schedule fields in Pacific time.
const MAKE_TIMEZONE = 'America/Los_Angeles';

function formatScheduleDateTime(dateStr: string, timeStr: string): string {
  const [hours, minutes] = timeStr.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const h = hours % 12 || 12;
  const time = minutes === 0 ? `${h} ${period}` : `${h}:${String(minutes).padStart(2, '0')} ${period}`;
  const date = new Date(dateStr + 'T12:00:00');
  const day = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  return `${day} at ${time}`;
}

function sendToWebhook(
  formData: BookingFormData,
  confirmation: BookingConfirmation,
  slot: TimeSlot,
  visitorTimeZone: string,
): void {
  const startsAt = slotStartsAt(slot);
  const start = getZonedParts(startsAt, MAKE_TIMEZONE);
  const end = getZonedParts(slotEndsAt(slot), MAKE_TIMEZONE);
  fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      booking_id: confirmation.booking_id,
      school_name: formData.school_name,
      owner_name: formData.owner_name,
      email: formData.email,
      phone: formData.phone,
      num_students: formData.num_students,
      current_software: formData.current_software,
      website: formData.website || '',
      monthly_trial_volume: formData.monthly_trial_volume || 0,
      biggest_challenge: formData.biggest_challenge || '',
      sms_opt_in: formData.sms_opt_in,
      sms_opt_in_use_cases: formData.sms_opt_in ? ['account notifications', 'customer care', 'events'] : [],
      // Pacific fields keep the existing automation working unchanged.
      slot_date: `${start.dateStr}T00:00:00`,
      start_time: `${start.dateStr}T${start.time24}:00`,
      end_time: `${start.dateStr}T${end.time24}:00`,
      timezone: 'Pacific',
      'date-time': formatScheduleDateTime(start.dateStr, start.time24),
      Make_timestamp: `${start.dateStr}T${start.time24}:00${formatUtcOffset(startsAt, MAKE_TIMEZONE)}`,
      // The booker's own zone, for confirmations they can read at a glance.
      start_time_utc: startsAt.toISOString(),
      visitor_timezone: visitorTimeZone,
      visitor_date_time: formatHumanDateTime(startsAt, visitorTimeZone),
    }),
  }).catch(() => {});
}
