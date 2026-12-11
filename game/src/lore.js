// The pass's vocabulary: region themes by altitude, gear and the dangers it
// opens, quest shapes, beasts and clue wording. Pure data; world.js places it,
// encounters.js spends it, render.js names it.

// Altitude bands run south (low) to north (high). Region numbers follow the
// 3x3 grid from the south-west trailhead (1) to the north-east summit (9).
export const REGION_THEMES = [
  { band: 0, name: 'Trailhead Pines', short: 'Pines', ground: '.', scatter: 'T', wild: 0.008 },
  { band: 0, name: 'The Low Ford', short: 'Ford', ground: '.', scatter: 'T', wild: 0.014, water: true },
  { band: 0, name: 'Marsh of Reeds', short: 'Marsh', ground: ',', scatter: 't', wild: 0.018, mist: true },
  { band: 1, name: 'Scree Slopes', short: 'Scree', ground: ':', scatter: '^', wild: 0.024 },
  { band: 1, name: 'Gorge of Bells', short: 'Gorge', ground: '.', scatter: '#', wild: 0.026, chasm: true },
  { band: 1, name: 'The Dark Cave', short: 'Cave', ground: '.', scatter: '#', wild: 0.028, dark: true },
  { band: 2, name: 'Icefall Steps', short: 'Icefall', ground: '*', scatter: '^', wild: 0.032, ice: true },
  { band: 2, name: 'Knife Ridge', short: 'Ridge', ground: '.', scatter: '^', wild: 0.034, slick: true },
  { band: 2, name: 'Summit Shrine', short: 'Summit', ground: '*', scatter: '^', wild: 0.024, ice: true, shrine: true },
];

// Gear found in the pass. `opens` names the danger it answers; encounters and
// hazard tiles check for it by id. `glyph` is how it lies on the map.
export const GEAR = {
  axe:    { name: 'ice axe',      glyph: 'a', opens: 'ice',    blurb: 'bites into icefall and frozen steps' },
  lantern:{ name: 'storm lantern',glyph: 'l', opens: 'dark',   blurb: 'pushes the cave dark back' },
  charm:  { name: 'ward charm',   glyph: 'c', opens: 'mist',   blurb: 'turns curse-mist aside' },
  rope:   { name: 'climbing rope',glyph: 'r', opens: 'chasm',  blurb: 'crosses chasms and floodwater' },
  spikes: { name: 'crampons',     glyph: 's', opens: 'slick',  blurb: 'grips the knife ridge' },
  horn:   { name: 'bronze horn',  glyph: 'h', opens: 'beast',  blurb: 'breaks a beast\'s nerve with its note' },
  flint:  { name: 'flint & tinder',glyph:'f', opens: 'fire',   blurb: 'kindles fire that beasts and ice fear' },
  salve:  { name: 'herb salve',   glyph: '+', opens: 'wounds', blurb: 'use with [U]: mend 6 HP', consumable: true },
  meat:   { name: 'dried meat',   glyph: '%', opens: 'hunger', blurb: 'adds 3 supplies', consumable: true },
};

export const RELICS = [
  'the Ember Bell', 'the Ninth Prayer Wheel', 'the Sky-Iron Mirror',
  'the Widow\'s Lantern', 'the First Surveyor\'s Chain', 'the Rain Saint\'s Cup',
];

export const BEASTS = [
  { name: 'snow leopard', glyph: 'L', hp: 9,  bite: 3, nerve: 'fire',  note: 'It circles downwind, tail low. It fears open flame.' },
  { name: 'rock ape',     glyph: 'A', hp: 13, bite: 4, nerve: 'horn',  note: 'It beats the scree and bares yellow teeth. Loud bronze unsettles it.' },
  { name: 'pass wolf',    glyph: 'W', hp: 8,  bite: 3, nerve: 'food',  note: 'Ribs show through its coat. It is hungry more than angry.' },
  { name: 'ibex bull',    glyph: 'I', hp: 12, bite: 4, nerve: 'ground',note: 'It stamps and lowers its horns. High ground would blunt its charge.' },
  { name: 'mist lynx',    glyph: 'Y', hp: 7,  bite: 4, nerve: 'charm', note: 'Its eyes shine in the curse-mist. Wards keep it at bay.' },
];

export const CURSES = [
  'the Hollow Wind', 'the Bell That Rings Itself', 'the Long Thaw',
  'the Saint\'s Regret', 'the Ninth Winter',
];

// Compass words for clue directions on the 3x3 grid (dx east, dy north).
export function compassWord(dx, dy) {
  const ns = dy > 0 ? 'north' : dy < 0 ? 'south' : '';
  const ew = dx > 0 ? 'east' : dx < 0 ? 'west' : '';
  if (ns && ew) return `${ns}-${ew}`;
  return ns || ew || 'here';
}

// The pass is named per seed, so two seeds read as two different mountains.
export const PASS_NAMES = [
  'Kharu Pass', 'the Veyra Saddle', 'Toma\'s Stair', 'the Ashen Col',
  'Sefin Pass', 'the Widow\'s Teeth', 'Orun Saddle', 'the Pale Stair',
];

export const CREDITS = 'When the Mountain Calls — design, code and ASCII art by Kataji-Repo. No external assets; drawn with text alone.';
