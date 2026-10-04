// End-to-end check of the shipped pipeline: the real trained US locality index,
// the real visitor-timezone decision, and a real schedule across tonight's
// autumn fall-back. Bundles the actual TypeScript modules, so this exercises
// production code paths rather than a re-implementation.
//
//   node scripts/check-dst-transition.mjs
import { build } from 'esbuild';

async function load(file) {
  const out = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
}

const locality = await load('netlify/functions/lib/locality-zone.ts');
const zt = await load('src/lib/zonedTime.ts');
const availability = await load('src/lib/availability.ts');

let failures = 0;
const check = (label, actual, expected) => {
  const ok = actual === expected;
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${actual}${ok ? '' : ` (expected ${expected})`}`);
};

console.log('--- the trained index resolves multi-zone states correctly ---');
// Texas: El Paso is Mountain, Dallas is Central. Same state, different clock.
check('TX 79901 (El Paso)', locality.localityZone({ country: 'US', region: 'TX', postalCode: '79901' }).zone, 'America/Denver');
check('TX 75201 (Dallas)', locality.localityZone({ country: 'US', region: 'TX', postalCode: '75201' }).zone, 'America/Chicago');
check('TX city el paso', locality.localityZone({ country: 'US', region: 'TX', city: 'El Paso' }).zone, 'America/Denver');
check('TX city dallas', locality.localityZone({ country: 'US', region: 'TX', city: 'Dallas' }).zone, 'America/Chicago');
// Arizona: Phoenix never shifts; the state's other zone is the Navajo Nation.
check('AZ 85001 (Phoenix)', locality.localityZone({ country: 'US', region: 'AZ', postalCode: '85001' }).zone, 'America/Phoenix');
// Florida: Miami Eastern, Pensacola Central.
check('FL 33101 (Miami)', locality.localityZone({ country: 'US', region: 'FL', postalCode: '33101' }).zone, 'America/New_York');
check('FL 32501 (Pensacola)', locality.localityZone({ country: 'US', region: 'FL', postalCode: '32501' }).zone, 'America/Chicago');
// A single-zone state resolves from the state alone, and is marked precise.
check('CA state alone is precise', locality.localityZone({ country: 'US', region: 'CA' }).precise, true);
// A multi-zone state with nothing else is a guess, and says so.
check('TX state alone is not precise', locality.localityZone({ country: 'US', region: 'TX' }).precise, false);
check('14 multi-zone states known', Object.keys(JSON.parse(
  (await import('node:fs')).readFileSync('netlify/functions/lib/us-locality-zones.json', 'utf8')).stateZones).length, 14);

console.log('\n--- the offsets either side of tonight\'s fall-back ---');
const before = new Date('2026-11-01T05:30:00.000Z'); // 01:30 EDT
const after = new Date('2026-11-01T06:30:00.000Z');  // 01:30 EST
check('01:30 EDT offset', zt.formatUtcOffset(before, 'America/New_York'), '-04:00');
check('01:30 EST offset', zt.formatUtcOffset(after, 'America/New_York'), '-05:00');
check('both read 01:30', `${zt.getZonedParts(before, 'America/New_York').time24}/${zt.getZonedParts(after, 'America/New_York').time24}`, '01:30/01:30');
check('an hour apart in UTC', (after.getTime() - before.getTime()) / 3600000, 1);
// Phoenix has no DST; Denver does. So they agree in winter (both -07:00) and
// diverge by an hour in summer. Denver's fall-back is 02:00 MDT = 08:00 UTC on
// 2026-11-01, which is why 06:30 and 08:59 UTC are both still MDT.
check('Denver still MDT at 01:30 local', zt.formatUtcOffset(after, 'America/Denver'), '-06:00');
check('Phoenix never shifts in November', zt.formatUtcOffset(after, 'America/Phoenix'), '-07:00');
check('Denver before its shift (01:59 MDT)', zt.formatUtcOffset(new Date('2026-11-01T07:59:00Z'), 'America/Denver'), '-06:00');
check('Denver after its shift (02:00 MDT -> 01:00 MST)', zt.formatUtcOffset(new Date('2026-11-01T08:00:00Z'), 'America/Denver'), '-07:00');
check('Denver reads 01:00 again after falling back', zt.getZonedParts(new Date('2026-11-01T08:30:00Z'), 'America/Denver').time24, '01:30');
check('Phoenix unmoved in July', zt.formatUtcOffset(new Date('2026-07-15T12:00:00Z'), 'America/Phoenix'), '-07:00');
check('Denver moved in July', zt.formatUtcOffset(new Date('2026-07-15T12:00:00Z'), 'America/Denver'), '-06:00');
// The point of the state's two zones: same clock in winter, an hour apart in summer.
// Both must be compared after Denver's own 08:00 UTC transition, or Denver is
// still on MDT and the two are an hour apart for a different reason.
const winter = new Date('2026-11-01T12:00:00Z');
check('Phoenix and Denver agree after both settled',
  zt.formatUtcOffset(winter, 'America/Denver') === zt.formatUtcOffset(winter, 'America/Phoenix'), true);
check('...and both read -07:00', zt.formatUtcOffset(winter, 'America/Denver'), '-07:00');
check('Phoenix and Denver differ in July',
  zt.formatUtcOffset(new Date('2026-07-15T12:00:00Z'), 'America/Denver') === zt.formatUtcOffset(new Date('2026-07-15T12:00:00Z'), 'America/Phoenix'), false);

console.log('\n--- a real schedule across the fall-back day ---');
const empty = Object.fromEntries(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  .map((k) => [k, { enabled: false, blocks: [] }]));
const config = availability.parseAvailabilityConfig({
  timezone: 'America/New_York', calendar_style: 'fomo', synthetic_proof: true,
  slot_duration_minutes: 30, booking_window_days: 91, min_notice_hours: 0,
  blackout_dates: [], weekly_schedule: { ...empty, sunday: { enabled: true, blocks: [{ start: '00:00', end: '24:00' }] } },
}).config;
const starts = availability.slotStartsBetween(config, new Date('2026-11-01T04:00:00Z'), new Date('2026-11-02T05:00:00Z'));
const duplicateWallTimes = starts.filter((d) => zt.getZonedParts(d, 'America/New_York').time24 === '01:30');
check('25-hour day keeps 50 half-hour slots', starts.length, 50);
check('01:30 occurs twice', duplicateWallTimes.length, 2);
check('both 01:30 slots are bookable', duplicateWallTimes.every((d) => availability.isScheduledStart(config, d)), true);
// The spring-forward day, six months out, must not gain a phantom duplicate.
const spring = availability.slotStartsBetween(
  { ...config, weekly_schedule: { ...empty, sunday: { enabled: true, blocks: [{ start: '00:00', end: '24:00' }] } } },
  new Date('2027-03-14T05:00:00Z'), new Date('2027-03-15T04:00:00Z'));
check('23-hour day keeps 46 slots', spring.length, 46);
check('no 02:30 on the spring day', spring.some((d) => zt.getZonedParts(d, 'America/New_York').time24 === '02:30'), false);

console.log(`\n${failures ? `${failures} CHECK(S) FAILED` : 'all checks passed'}`);
process.exitCode = failures ? 1 : 0;
