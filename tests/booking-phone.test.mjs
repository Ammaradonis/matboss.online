import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

async function load(file) {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}
const { normalizeBookingPhone, phoneCountryForVisitor, phoneCountryFromInput } = await load('src/lib/bookingPhone.ts');

test('UK local, international and optional trunk-zero formats produce the same E.164 number', () => {
  for (const input of ['07700 900123', '7700900123', '(07700) 900-123', '+44 7700 900123',
    '+44 (0)7700 900123', '+4407700900123', '0044 (0) 7700 900123', '44 7700 900123',
    '4407700900123', '011 44 7700 900123', ' ０７７００ ９００１２３ ', '07700\u00a0900\u2011123']) {
    assert.equal(normalizeBookingPhone(input, 'GB'), '+447700900123', input);
  }
  assert.equal(normalizeBookingPhone('020 7946 0958', 'GB'), '+442079460958');
  assert.equal(normalizeBookingPhone('0113 496 0123', 'GB'), '+441134960123', '011 is also a UK area-code prefix');
  assert.equal(normalizeBookingPhone('0800 1111', 'GB'), '+448001111', 'short UK freephone numbers remain usable');
});

test('U.S. area codes, punctuation and pasted country codes are accepted without duplication', () => {
  for (const input of ['4155550123', '(415) 555-0123', '415.555.0123', '+1 (415) 555-0123',
    '1 415 555 0123', '0014155550123', '011 1 415 555 0123']) {
    assert.equal(normalizeBookingPhone(input, 'US'), '+14155550123', input);
  }
});

test('Explicit international codes override the selected country and normalization is idempotent', () => {
  assert.equal(normalizeBookingPhone('+44 (0)7700 900123', 'US'), '+447700900123');
  assert.equal(normalizeBookingPhone('+1 (415) 555-0123', 'GB'), '+14155550123');
  for (const value of ['+447700900123', '+14155550123', '+448001111']) {
    assert.equal(normalizeBookingPhone(value), value);
  }
  assert.equal(phoneCountryFromInput('0044 (0)7700 900123'), 'GB');
  assert.equal(phoneCountryFromInput('+1 (415) 555-0123'), 'US');
  assert.equal(phoneCountryFromInput('07700 900123'), null);
});

test('Incomplete, malformed, extended and unsupported numbers cannot become webhook phone values', () => {
  for (const input of ['', '123', '415555012', '41555501234567', '0000000000', '+44007700900123',
    '+49 1512 3456789', '++14155550123', '415+5550123', 'call 4155550123', '4155550123 ext 4',
    '4155550123#4', '4155550123;ext=4', '4155550123/07700900123', 4155550123, null, {}, '1'.repeat(101)]) {
    assert.equal(normalizeBookingPhone(input), null, JSON.stringify(input));
  }
});

test('IP country selects UK or U.S., with a usable fallback when geolocation is unavailable', () => {
  for (const country of ['GB', 'gb', ' UK ', 'GG', 'JE', 'IM']) assert.equal(phoneCountryForVisitor(country), 'GB');
  for (const country of ['US', 'DE', '', null, undefined, {}]) assert.equal(phoneCountryForVisitor(country), 'US');
});

test('The API boundary normalizes even callers bypassing the form, and invalid numbers trigger no requests', async (t) => {
  const { bookSlot } = await load('src/lib/api.ts');
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    requests.push({ url, body: JSON.parse(init.body) });
    return Response.json({ booking_id: 'MAT-PHONE-TEST', alerted: true });
  });
  const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const slot = { id: Number(`${date.replaceAll('-', '')}1200`), slot_date: date,
    start_time: '12:00', end_time: '12:30', is_booked: false };
  const form = { school_name: 'Test Academy', owner_name: 'Test Owner', email: 'test@example.invalid',
    phone: '+44 (0)7700 900123', num_students: 85, current_software: 'None', sms_opt_in: false };
  await bookSlot(slot, form, 'Europe/London');
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, '/.netlify/functions/book-slot');
  assert.match(requests[1].url, /^https:\/\/hook.eu1.make.com\//);
  for (const request of requests) assert.equal(request.body.phone, '+447700900123');
  assert.equal(form.phone, '+44 (0)7700 900123', 'normalization does not mutate the caller input');
  await assert.rejects(bookSlot(slot, { ...form, phone: '123' }, 'Europe/London'), /complete U.S. or UK phone number/);
  assert.equal(requests.length, 2, 'neither booking nor webhook is called for invalid input');
});
