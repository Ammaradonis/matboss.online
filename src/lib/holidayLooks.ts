// The Christmas looks for the homepage, switched on and off at /admin/christmas.
// Shared by the Netlify functions, the homepage and the admin page.
// Colours live in src/holiday.css, scenery in src/components/home/HolidayScene.tsx.

export const HOLIDAY_LOOKS = [
  { id: 'snowfall', name: 'Snow on the Mat', blurb: 'Midnight blue with falling snow and icicles along the top.', swatches: ['#060d1c', '#3070ec', '#93c5fd', '#ffffff'] },
  { id: 'lights', name: 'String Lights', blurb: 'Deep plum with a string of coloured bulbs that twinkle.', swatches: ['#0e0818', '#dc2626', '#facc15', '#22c55e'] },
  { id: 'candy', name: 'Candy Cane', blurb: 'Red and white stripes on the top bar, dividers and borders.', swatches: ['#120c0e', '#e11d48', '#ffffff', '#ffe4e6'] },
  { id: 'evergreen', name: 'Evergreen & Gold', blurb: 'Forest green with a pine garland, gold baubles and green buttons.', swatches: ['#04140d', '#16873f', '#eab308', '#dc2626'] },
  { id: 'aurora', name: 'Northern Lights', blurb: 'Green and violet aurora, stars and light snow over a pine forest.', swatches: ['#05081a', '#8b50f5', '#5eead4', '#34d399'] },
  { id: 'gift', name: 'Gift Wrap', blurb: 'Crimson wrapping paper tied with a gold ribbon and bow.', swatches: ['#2e060e', '#e6323c', '#f5c542', '#fde68a'] },
  { id: 'fireside', name: 'Fireside', blurb: 'Warm firelight, rising embers and stockings on the mantel.', swatches: ['#160c06', '#c8460e', '#fbbf24', '#b91c1c'] },
] as const;

export type HolidayLookId = (typeof HOLIDAY_LOOKS)[number]['id'];
export const HOLIDAY_LOOK_IDS: HolidayLookId[] = HOLIDAY_LOOKS.map((look) => look.id);

export function isHolidayLook(value: unknown): value is HolidayLookId {
  return HOLIDAY_LOOK_IDS.includes(value as HolidayLookId);
}

/** The looks that are on, in display order; null when the input is not a list of known looks. */
export function parseHolidayLooks(input: unknown): HolidayLookId[] | null {
  if (!Array.isArray(input) || !input.every(isHolidayLook)) return null;
  return HOLIDAY_LOOK_IDS.filter((id) => input.includes(id));
}
