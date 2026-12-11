// Pass generation: nine regions on a 3x3 grid (1 = south-west trailhead,
// 9 = north-east summit), one quest with a true clue, gear placed before the
// dangers it opens, and a seeded plan for how the pass changes on the way
// back. Pure and DOM-free: the same seed always builds the same mountain.

import { Rng } from './rng.js';
import { BEASTS, CURSES, GEAR, PASS_NAMES, REGION_THEMES, RELICS, compassWord } from './lore.js';

export const MAP_W = 36;
export const MAP_H = 19;

// Tiles that stop movement outright. Hazards (ice, mist, water, slick) stay
// passable at a cost, so gear turns danger cheap rather than locking the run;
// the chasm is the one hard gate, and its bridge keeps it honest.
export const BLOCKED = new Set(['#', '^', 'T', 'O']);

export const regionCol = (idx) => idx % 3;
export const regionRow = (idx) => Math.floor(idx / 3);
export const regionIndex = (col, row) => row * 3 + col;

function blankMap(theme) {
  const wall = theme.band === 2 ? '^' : '#';
  const tiles = [];
  for (let y = 0; y < MAP_H; y++) {
    const row = [];
    for (let x = 0; x < MAP_W; x++) {
      row.push(x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1 ? wall : theme.ground);
    }
    tiles.push(row);
  }
  return tiles;
}

// Scatter blobs of one glyph by short random walks, keeping the middle clear
// enough that carved paths and features stay reachable.
function scatter(rng, tiles, glyph, blobs, size) {
  for (let b = 0; b < blobs; b++) {
    let x = rng.range(2, MAP_W - 3);
    let y = rng.range(2, MAP_H - 3);
    for (let s = 0; s < size; s++) {
      if (x > 0 && y > 0 && x < MAP_W - 1 && y < MAP_H - 1) tiles[y][x] = glyph;
      x += rng.range(-1, 1);
      y += rng.range(-1, 1);
      x = Math.max(1, Math.min(MAP_W - 2, x));
      y = Math.max(1, Math.min(MAP_H - 2, y));
    }
  }
}

// Carve an L-shaped corridor of plain ground between two points. Corridors from
// every gate to the centre guarantee the region graph is walkable whatever the
// scatter did; hazards may tax the walk, never seal it.
function carve(tiles, x0, y0, x1, y1, ground) {
  let x = x0;
  let y = y0;
  while (x !== x1) { tiles[y][x] = ground; x += Math.sign(x1 - x); }
  while (y !== y1) { tiles[y][x] = ground; y += Math.sign(y1 - y); }
  tiles[y][x] = ground;
}

function buildRegion(rng, idx, theme) {
  const tiles = blankMap(theme);
  const col = regionCol(idx);
  const row = regionRow(idx);
  const gates = [];
  // Gates sit on shared edges at a seeded offset; the neighbour builds its own
  // gate on the same edge, and stepping on one lands you at the other.
  if (row < 2) gates.push({ dir: 'N', x: rng.range(8, MAP_W - 9), y: 0, to: regionIndex(col, row + 1) });
  if (row > 0) gates.push({ dir: 'S', x: rng.range(8, MAP_W - 9), y: MAP_H - 1, to: regionIndex(col, row - 1) });
  if (col < 2) gates.push({ dir: 'E', x: MAP_W - 1, y: rng.range(4, MAP_H - 5), to: regionIndex(col + 1, row) });
  if (col > 0) gates.push({ dir: 'W', x: 0, y: rng.range(4, MAP_H - 5), to: regionIndex(col - 1, row) });

  scatter(rng, tiles, theme.scatter, 7, 9);
  if (theme.band >= 1) scatter(rng, tiles, '#', 4, 6);
  if (theme.water) {
    // A river down the middle with one shallows crossing; floodwater on the
    // return journey can take the shallows away.
    const rx = rng.range(14, MAP_W - 15);
    const fordY = rng.range(5, MAP_H - 6);
    for (let y = 1; y < MAP_H - 1; y++) {
      tiles[y][rx] = '~';
      tiles[y][rx + 1] = '~';
    }
    tiles[fordY][rx] = '=';
    tiles[fordY][rx + 1] = '=';
  }
  if (theme.mist) scatter(rng, tiles, 'm', 5, 8);
  if (theme.chasm) {
    const cy = rng.range(6, MAP_H - 7);
    const bridgeX = rng.range(8, MAP_W - 9);
    for (let x = 1; x < MAP_W - 1; x++) tiles[cy][x] = 'O';
    tiles[cy][bridgeX] = '=';
  }
  if (theme.slick) scatter(rng, tiles, '/', 6, 8);
  if (theme.ice) scatter(rng, tiles, '^', 5, 6);

  const cx = Math.floor(MAP_W / 2);
  const cy = Math.floor(MAP_H / 2);
  for (const g of gates) {
    const gx = g.dir === 'W' ? 1 : g.dir === 'E' ? MAP_W - 2 : g.x;
    const gy = g.dir === 'N' ? 1 : g.dir === 'S' ? MAP_H - 2 : g.y;
    carve(tiles, gx, gy, cx, cy, theme.ground === '*' ? '*' : '.');
    tiles[g.y][g.x] = 'D';
  }
  tiles[cy][cx] = theme.ground;

  return {
    idx, number: idx + 1, theme, tiles, gates,
    items: [], sign: null, objective: null, visited: false,
    changed: false, changeNote: '',
  };
}

// Tiles reachable on foot from the region centre and gate landings, treating
// walls, peaks, pines and chasms as blocked (the bridge tile crosses). Gear,
// signs and objectives are only placed on reachable ground, so nothing the
// quest needs can hide in a sealed pocket of scatter.
function reachableTiles(region) {
  const seen = new Set();
  const queue = [];
  const push = (x, y) => {
    const key = `${x},${y}`;
    if (seen.has(key) || x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return;
    if (BLOCKED.has(region.tiles[y][x])) return;
    seen.add(key);
    queue.push([x, y]);
  };
  push(Math.floor(MAP_W / 2), Math.floor(MAP_H / 2));
  for (const g of region.gates) {
    push(g.dir === 'W' ? 1 : g.dir === 'E' ? MAP_W - 2 : g.x,
      g.dir === 'N' ? 1 : g.dir === 'S' ? MAP_H - 2 : g.y);
  }
  while (queue.length) {
    const [x, y] = queue.pop();
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
    push(x + 1, y + 1); push(x - 1, y - 1); push(x + 1, y - 1); push(x - 1, y + 1);
  }
  return seen;
}

// A reachable plain-ground tile away from gates and the centre, for placing
// gear, signs and objectives.
function freeTile(rng, region, taken) {
  if (!region.reachable) region.reachable = reachableTiles(region);
  for (let tries = 0; tries < 300; tries++) {
    const x = rng.range(2, MAP_W - 3);
    const y = rng.range(2, MAP_H - 3);
    const key = `${x},${y}`;
    if (taken.has(key) || !region.reachable.has(key)) continue;
    const t = region.tiles[y][x];
    if (t !== '.' && t !== ',' && t !== ':' && t !== '*') continue;
    taken.add(key);
    return { x, y };
  }
  return { x: Math.floor(MAP_W / 2), y: Math.floor(MAP_H / 2) };
}

// Gear homes by altitude band: each piece lies in a band below the danger it
// opens, so a careful climber is equipped before the pass asks the question.
const GEAR_HOME_BAND = {
  rope: 0, lantern: 0, flint: 0, charm: 1, horn: 1, axe: 1, spikes: 1,
};

function placeGear(rng, regions) {
  const taken = regions.map(() => new Set());
  for (const [gearId, band] of Object.entries(GEAR_HOME_BAND)) {
    const homes = regions.filter((r) => r.theme.band === band && r.idx !== 0);
    const home = rng.pick(homes.length ? homes : regions.slice(1, 4));
    const spot = freeTile(rng, home, taken[home.idx]);
    home.items.push({ x: spot.x, y: spot.y, gearId });
  }
  // Consumables sprinkled along the way up.
  for (const gearId of ['salve', 'meat', 'salve', 'meat']) {
    const home = rng.pick(regions.slice(1, 8));
    const spot = freeTile(rng, home, taken[home.idx]);
    home.items.push({ x: spot.x, y: spot.y, gearId });
  }
  return taken;
}

function buildQuest(rng, regions) {
  const type = rng.pick(['relic', 'curse', 'beast']);
  const passName = rng.pick(PASS_NAMES);
  let objectiveRegion;
  let title;
  let objectiveText;
  let beast = null;
  let relic = null;
  let curse = null;

  if (type === 'relic') {
    objectiveRegion = rng.pick([6, 7, 8]);
    relic = rng.pick(RELICS);
    title = `Recover ${relic}`;
    objectiveText = `Take ${relic} from region ${objectiveRegion + 1} (${regions[objectiveRegion].theme.name}) and carry it back to the trailhead in region 1.`;
  } else if (type === 'curse') {
    objectiveRegion = 8;
    curse = rng.pick(CURSES);
    title = `Break ${curse}`;
    objectiveText = `Climb to the Summit Shrine in region 9, break ${curse} at the altar, then escape back to the trailhead in region 1.`;
  } else {
    objectiveRegion = rng.pick([5, 6, 7, 8]);
    beast = rng.pick(BEASTS);
    title = `Drive out the ${beast.name}`;
    objectiveText = `The ${beast.name} lairs in region ${objectiveRegion + 1} (${regions[objectiveRegion].theme.name}). Drive it out, then return to the trailhead in region 1.`;
  }

  const dx = regionCol(objectiveRegion) - regionCol(0);
  const dy = regionRow(objectiveRegion) - regionRow(0);
  let gearHint;
  if (type === 'relic') gearHint = 'Ice guards the high places: an ice axe earns its weight.';
  else if (type === 'curse') gearHint = 'Curse-mist pools below the shrine: a ward charm turns it aside.';
  else if (beast.nerve === 'fire') gearHint = 'It fears open flame: carry flint & tinder.';
  else if (beast.nerve === 'horn') gearHint = 'Loud bronze unsettles it: find the bronze horn.';
  else if (beast.nerve === 'food') gearHint = 'It is hungry: dried meat may buy your life.';
  else if (beast.nerve === 'charm') gearHint = 'It hunts in curse-mist: a ward charm keeps it back.';
  else gearHint = 'High ground blunts its charge: crampons hold the ridge.';
  const clue = `The way lies ${compassWord(dx, dy)}, to region ${objectiveRegion + 1}. ${gearHint}`;

  return {
    type, passName, title, objectiveText, clue, objectiveRegion,
    beast, relic, curse, done: false,
  };
}

// How the pass answers back once the objective is done. Two or three changes,
// seeded; each names the region it alters so the log can announce it and the
// map can show it. A sealed gate never isolates a region on a 3x3 grid.
function planChanges(rng, regions, quest) {
  const options = [
    { kind: 'flood', note: 'Meltwater has taken the ford: the shallows are gone, the river runs deep.' },
    { kind: 'rockfall', note: 'A rockfall seals one of the pass gates under rubble. The way back is not the way up.' },
    { kind: 'storm', note: 'A storm sits on the ridge: slick stone everywhere, and the wind hunts.' },
    { kind: 'beasts', note: 'Beasts have migrated down into the low regions, hungry and bold.' },
    { kind: 'mist', note: 'Curse-mist rises through the middle regions, thick as wool.' },
  ];
  const chosen = rng.shuffled(options).slice(0, quest.type === 'curse' ? 3 : 2);
  return chosen;
}

export function generateWorld(seed) {
  const rng = new Rng(`${seed}:world`);
  // Themes shuffled within their altitude band; trailhead and summit fixed.
  const low = rng.shuffled(REGION_THEMES.filter((t) => t.band === 0 && t.name !== 'Trailhead Pines'));
  const mid = rng.shuffled(REGION_THEMES.filter((t) => t.band === 1));
  const high = rng.shuffled(REGION_THEMES.filter((t) => t.band === 2 && t.name !== 'Summit Shrine'));
  const themes = [
    REGION_THEMES[0], low[0], low[1],
    mid[0], mid[1], mid[2],
    high[0], high[1], REGION_THEMES[8],
  ];
  const regions = themes.map((theme, idx) => buildRegion(rng, idx, theme));
  const taken = placeGear(rng, regions);
  const quest = buildQuest(rng, regions);

  // The clue sign stands at the trailhead where every run begins.
  const signSpot = freeTile(rng, regions[0], taken[0]);
  regions[0].sign = { x: signSpot.x, y: signSpot.y };
  regions[0].tiles[signSpot.y][signSpot.x] = '!';

  // Objective marker in its region, ringed by the danger its gear answers:
  // forcing through without the gear is possible, and priced in blood.
  const home = regions[quest.objectiveRegion];
  const spot = freeTile(rng, home, taken[home.idx]);
  const ring = quest.type === 'curse' ? 'm' : home.theme.ice ? '*' : home.theme.mist ? 'm' : ':';
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const x = spot.x + dx;
      const y = spot.y + dy;
      if (x > 0 && y > 0 && x < MAP_W - 1 && y < MAP_H - 1 && home.tiles[y][x] !== 'D') {
        home.tiles[y][x] = ring;
      }
    }
  }
  home.objective = { x: spot.x, y: spot.y, kind: quest.type };
  home.tiles[spot.y][spot.x] = quest.type === 'relic' ? '&' : quest.type === 'curse' ? '+' : quest.beast.glyph;

  const start = { region: 0, x: Math.floor(MAP_W / 2), y: MAP_H - 4 };
  regions[0].tiles[start.y][start.x] = '.';
  regions[0].visited = true;

  return {
    seed: String(seed),
    regions,
    quest,
    start,
    changePlan: planChanges(rng, regions, quest),
    changed: false,
  };
}

export { GEAR };
