// Prints the invented FOMO lines a given visitor would see, so they can be
// reviewed before they go live. Nothing here is real; see src/lib/syntheticProof.ts.
//
//   node scripts/show-fomo-lines.mjs [US|GB] [STATE] [CITY] [lat] [lng]
//
import { build } from 'esbuild';

const [country = 'US', region = 'TX', city = 'Midland', lat, lng] = process.argv.slice(2);
const place = {
  country,
  region,
  city: city || null,
  latitude: lat === undefined ? null : Number(lat),
  longitude: lng === undefined ? null : Number(lng),
};

const output = await build({
  entryPoints: ['src/lib/syntheticProof.ts'],
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const fomo = await import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);

const seed = 424242;
console.log(`Visitor: ${city || '(no city)'}, ${region}, ${country}`);
console.log(`Nearest big city : ${fomo.nearestBigCity(place)}`);
console.log(`Regional hub     : ${fomo.regionalHub(place)}`);
console.log(`Region label     : ${fomo.regionLabel(place)}`);
console.log(`Rotation         : every ${fomo.SYNTHETIC_ROTATE_MS} ms\n`);

for (const tick of [0, 1, 2]) {
  console.log(`--- tick ${tick} (t=${(tick * fomo.SYNTHETIC_ROTATE_MS) / 1000}s) ---`);
  for (const message of fomo.syntheticProofMessages({ place, seed, tick, now: new Date() })) {
    console.log(`  [${message.tone.padEnd(6)}] ${message.text}`);
  }
}

console.log('\n--- slot labels on open times ---');
for (const id of [202610251500, 202610251530, 202610251600, 202610251630]) {
  console.log(`  slot ${id}: ${fomo.syntheticSlotLabels(id, seed)[0].text}`);
}
