// Builds the visitor geo directory from "US GEOGRAPHIC TARGETING .txt".
//
//   node scripts/build-geo-directory.mjs
//
// The source file is a collection of sentences of the form
//   "The <term> in <Place> are: A, B, C."
// This parses every one of them rather than hand-transcribing thousands of names,
// then writes the subdivisions the FOMO after-hours line names:
//
//   • US states  -> counties / parishes / boroughs and census areas / independent cities
//   • GB nations -> ceremonial counties (England), council areas (Scotland),
//                   principal areas (Wales), local government districts (N. Ireland)
//   • London boroughs, kept separate because Greater London has its own list
//
// Canadian provinces are parsed and discarded: the after-hours line is US/UK only.
//
// Output: netlify/functions/lib/geo-directory.json (small, read by the function)
import fs from 'node:fs';
import path from 'node:path';

const SOURCE = path.resolve('US GEOGRAPHIC TARGETING .txt');
const OUT = path.resolve('netlify/functions/lib/geo-directory.json');

const US_STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', DC: 'Washington, DC', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii',
  ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi',
  MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
  TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};
const NAME_TO_STATE = new Map(Object.entries(US_STATES).map(([code, name]) => [name.toLowerCase(), code]));

// The term each place actually uses, so the line reads correctly:
// "the counties in Texas", "the parishes in Louisiana", "the council areas in Scotland".
const GB_NATIONS = {
  England: { code: 'ENG', term: 'ceremonial county', termPlural: 'ceremonial counties' },
  Scotland: { code: 'SCT', term: 'council area', termPlural: 'council areas' },
  Wales: { code: 'WLS', term: 'principal area', termPlural: 'principal areas' },
  'Northern Ireland': { code: 'NIR', term: 'local government district', termPlural: 'local government districts' },
};

// The source states the term in the plural ("The counties in Texas are:"), so it
// is singularised here and the plural is stored alongside. Without this, "parishes"
// became "parishess" and the two branches disagreed on which form they held.
function singular(term) {
  if (term === 'boroughs and census areas') return 'borough and census area';
  // "-es" plurals: "parishes" -> "parish", not "parishe".
  if (/(?:ch|sh|ss|x|z)es$/.test(term)) return term.slice(0, -2);
  if (term.endsWith('ies')) return `${term.slice(0, -3)}y`;
  if (term.endsWith('s')) return term.slice(0, -1);
  return term;
}

const raw = fs.readFileSync(SOURCE, 'utf8');

// "The counties in Texas are: A, B, C." — one sentence per place, possibly wrapped.
// The word before "in" is the term ("counties", "boroughs and census areas"), and the
// place runs up to "are:"/"is:". Anchoring on that keeps names containing " in " and
// trailing citation markers like "[1, 2, 3]" out of the way.
const SENTENCE = /The\s+([A-Za-z][A-Za-z ,\-]*?)\s+in\s+([A-Za-z][A-Za-z .'\-]*?)\s+(?:are|is):\s*([^\n]+)/g;

/** Drops trailing footnote markers a citation left behind ("Newry, Mourne and Down [1, 2]"). */
const cleanArea = (name) => name
  .replace(/\[\s*\d+(?:\s*,\s*\d+)*\s*\]/g, '')
  .replace(/[.;\s]+$/, '')
  .replace(/\s+/g, ' ')
  .trim();

const states = {};   // "TX" -> { name, term, termPlural, areas: [...] }
const nations = {};  // "ENG" -> { name, term, termPlural, areas: [...] }
let londonBoroughs = null;
const canadian = [];
const unmatched = [];

for (const match of raw.matchAll(SENTENCE)) {
  const [, termRaw, placeRaw, listRaw] = match;
  const term = termRaw.trim().toLowerCase();
  const place = placeRaw.trim().replace(/\s+/g, ' ');
  // Citations must go before splitting on commas: "[1, 2, 3]" would otherwise
  // become three bogus areas called "1", "2" and "3".
  const areas = listRaw
    .replace(/\[\s*\d+(?:\s*,\s*\d+)*\s*\]/g, '')
    .split(',')
    .map(cleanArea)
    .filter(Boolean);
  if (!areas.length) continue;

  // The London boroughs belong to Greater London, which is itself an English county.
  if (/^Greater London$/i.test(place)) {
    londonBoroughs = { term: 'London borough', termPlural: 'London boroughs', areas };
    continue;
  }

  const stateCode = NAME_TO_STATE.get(place.toLowerCase());
  if (stateCode) {
    // Prefer the richest term when a state appears twice (counties + independent cities).
    const existing = states[stateCode];
    if (!existing || areas.length > existing.areas.length) {
      states[stateCode] = { name: place, term: singular(term), termPlural: term, areas };
    }
    continue;
  }

  const nation = GB_NATIONS[place];
  if (nation) {
    nations[nation.code] = { name: place, term: nation.term, termPlural: nation.termPlural, areas };
    continue;
  }

  // Canadian provinces and Austrian districts land here; they are not used.
  if (/Alberta|British Columbia|Saskatchewan|Manitoba|Ontario|Quebec|Nova Scotia|New Brunswick|Newfoundland|Yukon|Nunavut|Northwest Territories|Austria|Vienna/i.test(place)) {
    canadian.push(place);
    continue;
  }
  unmatched.push(place);
}

// The source file is comma-delimited, but four names in it contain commas or are
// misspelled. These are repaired here rather than silently mis-served, and are
// listed so the correction is auditable instead of hidden in the parser.
const CORRECTIONS = {
  'nations.NIR': [
    // "Armagh City, Banbridge and Craigavon" and "Newry, Mourne and Down" are single
    // districts; the comma split made four entries out of two.
    ['Armagh City', 'Banbridge and Craigavon', 'Armagh City, Banbridge and Craigavon'],
    ['Newry', 'Mourne and Down', 'Newry, Mourne and Down'],
    ['Belfast City', null, 'Belfast'],
  ],
  'londonBoroughs': [
    // Typo in the source: the borough is Hammersmith and Fulham.
    ['Hammersmith and Fulfilled', null, 'Hammersmith and Fulham'],
  ],
};

function applyCorrections(entry, rules) {
  if (!entry || !rules) return 0;
  let applied = 0;
  for (const [from, mergeWith, to] of rules) {
    const index = entry.areas.indexOf(from);
    if (index < 0) continue;
    if (mergeWith === null) {
      entry.areas[index] = to;
      applied++;
      continue;
    }
    const next = entry.areas[index + 1];
    if (next !== mergeWith) continue;
    entry.areas.splice(index, 2, to);
    applied++;
  }
  return applied;
}

let corrected = 0;
corrected += applyCorrections(nations.NIR, CORRECTIONS['nations.NIR']);
corrected += applyCorrections(londonBoroughs, CORRECTIONS.londonBoroughs);

const missingStates = Object.keys(US_STATES).filter((code) => !states[code]);
const missingNations = Object.entries(GB_NATIONS).filter(([, nation]) => !nations[nation.code]).map(([name]) => name);

const directory = {
  generated: new Date().toISOString().slice(0, 10),
  source: path.basename(SOURCE),
  states,
  nations,
  londonBoroughs,
};

if (!process.env.DRY_RUN) fs.writeFileSync(OUT, JSON.stringify(directory));

const totalAreas = Object.values(states).reduce((n, s) => n + s.areas.length, 0)
  + Object.values(nations).reduce((n, s) => n + s.areas.length, 0)
  + (londonBoroughs?.areas.length ?? 0);

console.log(`parsed US states      : ${Object.keys(states).length}/50${missingStates.length ? ` MISSING ${missingStates.join(',')}` : ''}`);
console.log(`parsed GB nations     : ${Object.keys(nations).length}/4${missingNations.length ? ` MISSING ${missingNations.join(',')}` : ''}`);
console.log(`London boroughs       : ${londonBoroughs?.areas.length ?? 0}`);
console.log(`total subdivisions    : ${totalAreas}`);
console.log(`skipped (not used)    : ${[...new Set(canadian)].join(', ') || 'none'}`);
console.log(`source corrections    : ${corrected} (see CORRECTIONS in this script)`);
if (unmatched.length) console.log(`UNMATCHED places      : ${[...new Set(unmatched)].join(', ')}`);
console.log(`wrote ${path.relative(process.cwd(), OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(1)} KB)`);

// Spot-check a few known lists so a parser regression is obvious. These counts are
// from the source file itself; where they disagree with the official figure the
// source is what the line will quote, so the source wins.
const expect = [
  ['states.TX', states.TX?.areas.length, 254, 'Texas counties'],
  ['states.LA', states.LA?.areas.length, 64, 'Louisiana parishes'],
  ['states.HI', states.HI?.areas.length, 5, 'Hawaii counties'],
  ['states.DE', states.DE?.areas.length, 3, 'Delaware counties'],
  ['states.CA', states.CA?.areas.length, 58, 'California counties'],
  ['states.GA', states.GA?.areas.length, 159, 'Georgia counties'],
  ['nations.ENG', nations.ENG?.areas.length, 47, 'English ceremonial counties in the source'],
  ['nations.SCT', nations.SCT?.areas.length, 32, 'Scottish council areas'],
  ['nations.WLS', nations.WLS?.areas.length, 22, 'Welsh principal areas'],
  ['nations.NIR', nations.NIR?.areas.length, 11, 'NI local government districts'],
  ['londonBoroughs', londonBoroughs?.areas.length, 33, 'London boroughs'],
];
let wrong = 0;
for (const [label, actual, expected, what] of expect) {
  const ok = actual === expected;
  if (!ok) wrong++;
  console.log(`${ok ? 'ok  ' : 'CHECK'} ${label.padEnd(16)} ${String(actual).padStart(4)} (${what}; expected ${expected})`);
}
if (wrong) console.log(`${wrong} list(s) differ from the expected count - verify before trusting.`);

// Any area name that still carries a bracket or is absurdly long is a parse failure.
const odd = [];
for (const [code, entry] of Object.entries({ ...states, ...nations, LDN: londonBoroughs })) {
  for (const area of entry?.areas ?? []) {
    if (/[[\]]/.test(area) || area.length > 60 || /^\d/.test(area)) odd.push(`${code}: ${area}`);
  }
}
console.log(odd.length ? `SUSPECT names: ${odd.slice(0, 8).join(' | ')}` : 'no malformed area names');
