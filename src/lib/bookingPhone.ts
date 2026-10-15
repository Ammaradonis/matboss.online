import { parsePhoneNumberFromString } from 'libphonenumber-js/min';

export type BookingPhoneCountry = 'US' | 'GB';

export const BOOKING_PHONE_ERROR = 'Please enter a complete U.S. or UK phone number, including the area code.';

export function phoneCountryForVisitor(country: unknown): BookingPhoneCountry {
  return typeof country === 'string' && ['GB', 'UK', 'GG', 'JE', 'IM'].includes(country.trim().toUpperCase())
    ? 'GB' : 'US';
}

/** Accept familiar punctuation, but never silently discard letters or extensions. */
function compactPhone(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 100) return null;
  const compact = value.normalize('NFKC').replace(/[\s()./\-\u2010-\u2015]/g, '');
  if (!/^\+?\d+$/.test(compact)) return null;
  if (compact.startsWith('00')) return `+${compact.slice(2)}`;
  // UK national area codes also start with 011 (e.g. Leeds 0113).
  if (compact.startsWith('011') && compact.length > 11) return `+${compact.slice(3)}`;
  // Pasted international numbers sometimes omit the plus sign.
  if (/^1\d{10}$/.test(compact) || /^44\d{9,11}$/.test(compact)) return `+${compact}`;
  return compact;
}

/** An explicit calling code wins over the IP default (e.g. a visitor travelling abroad). */
export function phoneCountryFromInput(value: string): BookingPhoneCountry | null {
  const compact = compactPhone(value);
  if (compact?.startsWith('+44')) return 'GB';
  if (compact?.startsWith('+1')) return 'US';
  return null;
}

/** Lenient input, canonical E.164 output. Length checks avoid rejecting newly issued ranges. */
export function normalizeBookingPhone(value: unknown, country: BookingPhoneCountry = 'US'): string | null {
  const compact = compactPhone(value);
  if (!compact) return null;
  const phone = parsePhoneNumberFromString(compact, { defaultCountry: country, extract: false });
  if (!phone?.isPossible() || !['1', '44'].includes(phone.countryCallingCode)) return null;
  if (!/^[1-9]\d*$/.test(phone.nationalNumber) || !/^\+[1-9]\d{1,14}$/.test(phone.number)) return null;
  return phone.number;
}
