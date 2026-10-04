import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { build } from 'esbuild';

// The slot fog: real slots, fabricated states. These pin the properties that keep
// it from looking broken - a usable number of open slots every day, stability for
// one visitor, and a full re-roll when the visitor or the epoch changes.

async function load(file) {
  const output = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
}

let fog;
before(async () => { fog = await load('src/lib/slotFog.ts'); });

// A realistic week: ten slots on weekdays, six Saturday, four Sunday.
const day = (dateStr, count) => [dateStr, Array.from({ length: count }, (_, i) => Number(`${dateStr.replace(/-/g, '')}${String(9 + i).padStart(2, '0')}00`))];
const week = Object.fromEntries([
  day('2026-11-02', 10), day('2026-11-03', 10), day('2026-11-04', 10), day('2026-11-05', 10),
  day('2026-11-06', 10), day('2026-11-07', 6), day('2026-11-08', 4),
]);

test('Every day keeps genuinely available slots, so the grid is never dead', () => {
  // The failure this guards against: fogging every slot, which reads as a broken page.
  // The floor is the invariant; the ceiling is only the density, which varies by day.
  let days = 0; let openTotal = 0; let openMin = Infinity; let openMax = 0;
  for (const key of ['a', 'b', 'c', 'random-visitor-42', '203.0.113.9']) {
    for (let epoch = 0; epoch < 40; epoch++) {
      const grid = fog.fogSlotsByDay(week, { visitorKey: key, epoch });
      for (const states of Object.values(grid)) {
        const open = fog.countAvailable(states);
        assert.ok(open >= 3, `${key}/${epoch} had a day with only ${open} open`);
        days++; openTotal += open;
        openMin = Math.min(openMin, open); openMax = Math.max(openMax, open);
      }
    }
  }
  const average = openTotal / days;
  assert.ok(average > 2.4 && average < 3.8, `average open per 10-slot day was ${average.toFixed(2)}, expected about 3`);
  // Each slot is an independent draw, so a single day can be slack; the population
  // is what has to be scarce. This is the check that the density is really applied.
  const scarceDays = openTotal / days < 5;
  assert.ok(scarceDays, 'days should average fewer than half their slots open');
});

test('A day with fewer slots than the floor stays entirely open', () => {
  const tiny = { '2026-11-09': [202611090900, 202611090930] };
  const grid = fog.fogSlotsByDay(tiny, { visitorKey: 'x', epoch: 0, minAvailablePerDay: 3 });
  assert.equal(fog.countAvailable(grid['2026-11-09']), 2, 'cannot fog below the floor');
});

test('Density lands in the requested band, and viewing is the rarer state', () => {
  let slots = 0; let unavailable = 0; let viewing = 0; let booked = 0;
  for (let epoch = 0; epoch < 200; epoch++) {
    const grid = fog.fogSlotsByDay(week, { visitorKey: 'density-check', epoch, density: 0.7 });
    for (const states of Object.values(grid)) {
      for (const state of Object.values(states)) {
        slots++;
        if (state !== 'available') unavailable++;
        if (state === 'viewing') viewing++;
        if (state === 'booked') booked++;
      }
    }
  }
  const density = unavailable / slots;
  assert.ok(density > 0.55 && density < 0.8, `density ${density.toFixed(3)} outside the expected band`);
  assert.ok(viewing > 0 && booked > 0, 'both unavailable states are used');
  assert.ok(booked > viewing * 2, `booked (${booked}) should dominate viewing (${viewing})`);
});

test('One visitor sees a stable grid across renders, and epochs re-roll it', () => {
  const first = fog.fogSlotsByDay(week, { visitorKey: 'stable', epoch: 0 });
  const again = fog.fogSlotsByDay(week, { visitorKey: 'stable', epoch: 0 });
  assert.deepEqual(first, again, 'the same visitor and epoch must not reshuffle on every render');

  // The 180-day rollover must actually change what is shown.
  const later = fog.fogSlotsByDay(week, { visitorKey: 'stable', epoch: 1 });
  assert.notDeepEqual(first, later, 'a new epoch must re-roll the grid');

  // A different address sees a different grid.
  const other = fog.fogSlotsByDay(week, { visitorKey: 'somebody-else', epoch: 0 });
  assert.notDeepEqual(first, other, 'a different visitor must see a different grid');
});

test('Slot states are only ever the three known values', () => {
  const grid = fog.fogSlotsByDay(week, { visitorKey: 'values', epoch: 3 });
  for (const states of Object.values(grid)) {
    for (const state of Object.values(states)) {
      assert.ok(['available', 'viewing', 'booked'].includes(state), `unexpected state ${state}`);
    }
  }
});

test('Every real slot gets a state, and no slot is invented', () => {
  const grid = fog.fogSlotsByDay(week, { visitorKey: 'coverage', epoch: 0 });
  for (const [dateStr, slotIds] of Object.entries(week)) {
    const states = grid[dateStr];
    assert.equal(Object.keys(states).length, slotIds.length, `${dateStr} lost or gained slots`);
    for (const id of slotIds) assert.ok(id in states, `slot ${id} has no state`);
  }
  // Nothing outside the real slots appears.
  const stray = Object.values(grid).flatMap((states) => Object.keys(states)).filter((id) => !Object.values(week).flat().includes(Number(id)));
  assert.equal(stray.length, 0, `fog invented slots: ${stray.slice(0, 3).join(', ')}`);
});
