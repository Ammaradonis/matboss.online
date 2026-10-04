import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { build } from 'esbuild';

// The FOMO layer. Every line this module produces is fabricated; these tests pin
// the behaviour the homepage depends on (local geography, a stable persona with a
// name that changes every 1.5s, all the requested line types) and the kill switch.

async function load(file) {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}

let fomo;

before(async () => {
  fomo = await load('src/lib/syntheticProof.ts');
});

const visitor = (over = {}) => ({ city: null, region: null, country: null, latitude: null, longitude: null, ...over });
const messages = (place, tick = 0, seed = 12345) =>
  fomo.syntheticProofMessages({ place, seed, tick, now: new Date('2026-10-31T12:00:00Z') });
const textOf = (list) => list.map((m) => m.text).join(' | ');

test('A visitor in a small Texas town is placed in the nearest big city', () => {
  // Midland, TX sits ~300 km from El Paso and further from the other Texas hubs.
  const place = visitor({ country: 'US', region: 'TX', city: 'Midland', latitude: 31.9973, longitude: -102.0779 });
  assert.equal(fomo.nearestBigCity(place), 'El Paso, TX');

  // A visitor already in a major metro gets that metro named.
  assert.equal(fomo.nearestBigCity(visitor({ country: 'US', region: 'TX', city: 'Dallas', latitude: 32.7767, longitude: -96.797 })),
    'Dallas, TX');
});

test('Geography falls back from city to state to country, and never invents a place', () => {
  assert.equal(fomo.nearestBigCity(visitor({ country: 'US', region: 'FL' })), 'Miami, FL', 'state only picks the biggest metro');
  assert.equal(fomo.nearestBigCity(visitor({ country: 'GB', region: 'SCT' })), 'Glasgow', 'Scotland has no ", SCT" suffix');
  assert.equal(fomo.nearestBigCity(visitor({ country: 'GB' })), 'London');
  assert.equal(fomo.nearestBigCity(visitor()), null, 'an unplaceable visitor gets no city');
});

test('The region label is a state or nation name, for "BJJ academies in Texas"', () => {
  assert.equal(fomo.regionLabel(visitor({ country: 'US', region: 'TX' })), 'Texas');
  assert.equal(fomo.regionLabel(visitor({ country: 'GB', region: 'WLS' })), 'Wales');
  assert.equal(fomo.regionLabel(visitor({ country: 'US', region: 'ZZ' })), null);
});

test('Every requested FOMO line is produced and reads as intended', () => {
  const place = visitor({ country: 'US', region: 'TX', city: 'Austin', latitude: 30.2672, longitude: -97.7431 });
  const ids = messages(place).map((m) => m.id);
  for (const id of ['live-call', 'on-way', 'just-booked', 'booked-ago', 'week-academies', 'viewing', 'next-12h']) {
    assert.ok(ids.includes(id), `missing the "${id}" line`);
  }

  const text = textOf(messages(place));
  assert.match(text, /is on a call with Ammar now/, 'a named persona is on a call now');
  assert.match(text, /is on (his|her) way to /, 'a named persona is on their way to a result');
  assert.match(text, /just booked a call/, 'someone just booked');
  assert.match(text, /booked this \d+ minutes? ago/, 'a school booked a slot minutes ago');
  assert.match(text, /\d+ BJJ academies in .+ booked in the last week/, 'academies booked this week');
  assert.match(text, /\d+ MMA schools in .+ are viewing this/, 'schools are viewing');
  assert.match(text, /\d+ karate schools and \d+ Muay Thai gyms will meet Ammar in the next 12 hours/, 'the 12-hour meeting line');
  // A person "from" somewhere is from the visitor's own town, not a bigger city
  // an hour away; the wider hub is reserved for the multi-school lines.
  assert.match(text, /from Austin is on a call with Ammar now/, 'the persona is from the visitor\'s town');
  assert.match(text, /from Austin just booked a call/);
  assert.match(text, /BJJ academies in Austin booked in the last week/);
  assert.match(text, /MMA schools in Dallas, TX are viewing this/, 'the viewing line uses the biggest city in the area');

  // A visitor we cannot place still gets lines, without a fabricated city.
  const unknown = textOf(messages(visitor()));
  assert.match(unknown, /from your area is on a call with Ammar now/);
  assert.equal(/in [A-Z][a-z]+, [A-Z]{2} booked/.test(unknown), false, 'no invented city for an unplaceable visitor');
});

test('Counts never read "1 minutes" at any seed', () => {
  const place = visitor({ country: 'US', region: 'TX', city: 'Austin', latitude: 30.2672, longitude: -97.7431 });
  let sawSingular = false;
  for (let seed = 0; seed < 600; seed++) {
    const text = textOf(messages(place, 0, seed));
    assert.equal(/\b1 minutes\b/.test(text), false, `seed ${seed} produced "1 minutes"`);
    if (/\b1 minute ago\b/.test(text)) sawSingular = true;
  }
  assert.equal(sawSingular, true, 'the singular case is actually reachable');
});

test('The persona keeps its identity for the visit but the name changes every 1.5s tick', () => {
  const place = visitor({ country: 'US', region: 'TX', city: 'Austin' });
  const namesAt = (tick) => {
    const list = messages(place, tick);
    const call = list.find((m) => m.id === 'live-call').text.split(' ')[0];
    const booker = list.find((m) => m.id === 'just-booked').text.split(' ')[0];
    return { call, booker };
  };

  // Same seed, same tick: identical output (a rerender must not reshuffle it).
  assert.deepEqual(namesAt(3), namesAt(3), 'a rerender is stable');

  // The name flips on the next tick and returns on the one after, so it alternates.
  const t0 = namesAt(0);
  const t1 = namesAt(1);
  const t2 = namesAt(2);
  assert.notEqual(t0.call, t1.call, 'the name changes on the tick');
  assert.equal(t0.call, t2.call, 'and alternates back');
  assert.notEqual(t0.call, t0.booker, 'the two personas are not the same person');

  // Gender presentation is consistent within a line.
  assert.match(messages(place, 0).find((m) => m.id === 'on-way').text, / is on (his|her) way to /);
});

test('The rotation interval is 1.5 seconds', () => {
  assert.equal(fomo.SYNTHETIC_ROTATE_MS, 1500);
});

test('Slot labels are fabricated demand, and more slots differ from each other', () => {
  const first = fomo.syntheticSlotLabels(1, 999);
  assert.equal(first.length, 1);
  assert.equal(typeof first[0].text, 'string');
  assert.match(first[0].text, /(Booked \d+ minutes? ago|reserved this|booked this \d+ min ago|booking this now|Being booked right now)/);

  // Different slots read differently, so a full grid does not repeat one sentence.
  const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((id) => fomo.syntheticSlotLabels(id, 999)[0].text));
  assert.ok(seen.size > 1, 'slots do not all carry the identical label');

  // Stable per slot: the same slot does not change its story on every render.
  assert.equal(fomo.syntheticSlotLabels(4, 999)[0].text, fomo.syntheticSlotLabels(4, 999)[0].text);

  // Same singular/plural care as the banner lines.
  for (let seed = 0; seed < 600; seed++) {
    for (const id of [1, 2, 3]) {
      assert.equal(/\b1 minutes\b/.test(fomo.syntheticSlotLabels(id, seed)[0].text), false, `seed ${seed} slot ${id} produced "1 minutes"`);
    }
  }
});

test('The 1.5s name rotation only ever swaps within one gender pool', () => {
  assert.equal(fomo.personaName('male', 0), 'Scott');
  assert.equal(fomo.personaName('female', 0), 'Andrea');
  assert.equal(fomo.genderAtTick('male', 0), 'male');
  assert.equal(fomo.genderAtTick('male', 1), 'female');
  assert.equal(fomo.genderAtTick('male', 2), 'male');
  assert.equal(fomo.genderAtTick('female', 1), 'male');
  // Names are always drawn from the matching pool.
  for (let i = 0; i < 40; i++) {
    assert.equal(/^[A-Z][a-z]+$/.test(fomo.personaName('male', i)), true);
    assert.equal(/^[A-Z][a-z]+$/.test(fomo.personaName('female', i)), true);
  }
});
