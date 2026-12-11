// Screenshot scenes behind ?shot=cover|encounter|return|end. Each scene plays
// the real rules forward from a fresh run with a simple autopilot (pathfind to
// gear, then the objective, then home; answer encounters by gear first), so
// every frame is a state a player can reach and the same seed always stages
// the same frame. The autopilot doubles as the headless play-test driver.

import { BLOCKED, MAP_H, MAP_W } from './world.js';
import { chooseEncounter, eat, hasGear, move, newRun, rest, useSalve } from './game.js';
import { encounterActions } from './encounters.js';

const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];

function stepCost(state, region, tile) {
  if (tile === '*' && !hasGear(state, 'axe')) return 7;
  if (tile === '/' && !hasGear(state, 'spikes')) return 7;
  if (tile === 'm' && !hasGear(state, 'charm')) return 5;
  if (tile === '~' && !hasGear(state, 'rope')) return 6;
  if (tile === ':' || tile === '%' || tile === ',') return 2;
  return 1;
}

// Dijkstra over (region, x, y) with a bucket queue (integer step costs).
// Gates are edges to the landing tile inside the neighbouring region, exactly
// as move() performs them.
function findPath(state, isTarget) {
  const start = { region: state.player.region, x: state.player.x, y: state.player.y };
  const key = (n) => `${n.region},${n.x},${n.y}`;
  const dist = new Map([[key(start), 0]]);
  const prev = new Map();
  const buckets = [[start]];
  let goal = null;
  for (let d = 0; d < buckets.length && !goal; d++) {
    const bucket = buckets[d];
    if (!bucket) continue;
    while (bucket.length) {
      const cur = bucket.pop();
      if (d > (dist.get(key(cur)) ?? Infinity)) continue;
      if (isTarget(cur) && (cur.region !== start.region || cur.x !== start.x || cur.y !== start.y)) {
        goal = cur;
        break;
      }
      const region = state.world.regions[cur.region];
      for (const [dx, dy] of DIRS) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
        const tile = region.tiles[ny][nx];
        let next;
        let cost;
        if (tile === 'D') {
          const gate = region.gates.find((g) => g.x === nx && g.y === ny);
          if (!gate) continue;
          const dest = state.world.regions[gate.to];
          const back = dest.gates.find((g) => g.to === cur.region);
          next = {
            region: gate.to,
            x: back.dir === 'W' ? 1 : back.dir === 'E' ? MAP_W - 2 : back.x,
            y: back.dir === 'N' ? 1 : back.dir === 'S' ? MAP_H - 2 : back.y,
          };
          cost = 2;
        } else {
          if (BLOCKED.has(tile) && !(tile === 'O' && hasGear(state, 'rope'))) continue;
          next = { region: cur.region, x: nx, y: ny };
          cost = stepCost(state, region, tile);
        }
        const nd = d + cost;
        if (nd < (dist.get(key(next)) ?? Infinity)) {
          dist.set(key(next), nd);
          prev.set(key(next), cur);
          (buckets[nd] ||= []).push(next);
        }
      }
    }
  }
  if (!goal) return null;
  const path = [];
  let cur = goal;
  while (cur && !(cur.region === start.region && cur.x === start.x && cur.y === start.y)) {
    path.unshift(cur);
    cur = prev.get(key(cur));
  }
  return path;
}

// Follow a cached path one step; recompute only when it runs out or the
// player is no longer where the path expects (fled, pushed, region changed).
function makeWalker(state, isTarget) {
  let path = null;
  return () => {
    const p = state.player;
    if (!path || path.length === 0) path = findPath(state, isTarget);
    if (!path || path.length === 0) return false;
    const next = path[0];
    if (next.region !== p.region) {
      // First node is across a gate and the player stands beside that gate:
      // step onto the gate tile and let move() carry them through.
      const region = state.world.regions[p.region];
      const gate = region.gates.find((g) => g.to === next.region);
      if (!gate || Math.abs(gate.x - p.x) > 1 || Math.abs(gate.y - p.y) > 1) {
        path = null;
        return true; // recompute next call
      }
      move(state, Math.sign(gate.x - p.x), Math.sign(gate.y - p.y));
      if (state.player.region === next.region) path.shift();
      else path = null;
      return true;
    }
    if (Math.abs(next.x - p.x) > 1 || Math.abs(next.y - p.y) > 1) {
      path = null;
      return true;
    }
    move(state, next.x - p.x, next.y - p.y);
    if (state.player.x === next.x && state.player.y === next.y && state.player.region === next.region) {
      path.shift();
    } else if (state.phase === 'play') {
      path = null;
    }
    return true;
  };
}

// Encounter policy: gear answers first, supplies second, steel third, heels
// last. The quest beast is never fed off; heal between rounds instead.
function answerEncounter(state) {
  const enc = state.encounter;
  const actions = encounterActions(enc, state.player).filter((a) => !a.needs);
  const byId = (id) => actions.find((a) => a.id === id);
  if (state.player.hp <= 7 && state.player.salves > 0) useSalve(state);
  const gearAnswer = ['fire', 'horn', 'ward', 'ground', 'rope', 'brace'].map(byId).find(Boolean);
  if (gearAnswer) return chooseEncounter(state, gearAnswer.id);
  if (!enc.objective && state.player.supplies >= 5 && (byId('pay') || byId('feed'))) {
    return chooseEncounter(state, (byId('pay') || byId('feed')).id);
  }
  const safe = ['shelter', 'crawl', 'wait'].map(byId).find(Boolean);
  if (safe && !enc.objective) return chooseEncounter(state, safe.id);
  if (byId('fight') && (enc.objective || state.player.hp >= 11)) {
    return chooseEncounter(state, 'fight');
  }
  const bold = ['dash', 'stones', 'run', 'climb', 'wade'].map(byId).find(Boolean);
  if (bold) return chooseEncounter(state, bold.id);
  return chooseEncounter(state, 'flee');
}

function tend(state) {
  if (state.phase !== 'play') return;
  if (state.player.hp <= 6 && state.player.salves > 0) useSalve(state);
  else if (state.player.stamina <= 1 && state.player.supplies > 0) eat(state);
  else if (state.player.stamina <= 0) rest(state);
}

// Answer an open encounter until it closes (or the run ends).
function drainEncounter(state) {
  for (let i = 0; i < 40 && state.phase === 'encounter'; i++) answerEncounter(state);
}

// Walk until `done(state)` or the step budget runs out, answering encounters
// and tending wounds on the way. Returns true when done.
function walkUntil(state, isTarget, done, budget) {
  const step = makeWalker(state, isTarget);
  for (let i = 0; i < budget; i++) {
    if (done(state)) return true;
    if (state.phase === 'encounter') { answerEncounter(state); continue; }
    if (state.phase !== 'play') return done(state);
    tend(state);
    if (!step()) return done(state);
  }
  return done(state);
}

const gearTarget = (state) => (n) => state.world.regions[n.region].items
  .some((it) => it.x === n.x && it.y === n.y && !['salve', 'meat'].includes(it.gearId));

const objectiveTarget = (state) => (n) => {
  const region = state.world.regions[n.region];
  return region.objective && region.objective.x === n.x && region.objective.y === n.y;
};

const homeTarget = (state) => (n) => n.region === 0
  && n.x === state.world.start.x && n.y === state.world.start.y;

// Collect up to `count` permanent gear pieces, nearest first.
function gatherGear(state, count, budget) {
  let guard = 0;
  while (state.player.gear.length < count && state.phase === 'play' && guard++ < 6) {
    const before = state.player.gear.length;
    walkUntil(state, gearTarget(state), (s) => s.player.gear.length > before, budget);
    if (state.player.gear.length === before) break;
  }
}

/** Play a full run with the autopilot; used by scenes and headless tests. */
export function playRun(state, budget = 4000) {
  gatherGear(state, 4, 600);
  walkUntil(state, objectiveTarget(state), (s) => s.objectiveDone || s.phase === 'dead', budget);
  drainEncounter(state);
  if (state.objectiveDone && state.phase === 'play') {
    walkUntil(state, homeTarget(state), (s) => s.phase === 'won' || s.phase === 'dead', budget);
    drainEncounter(state);
    if (state.phase === 'play') {
      walkUntil(state, homeTarget(state), (s) => s.phase === 'won' || s.phase === 'dead', budget);
    }
  }
  return state;
}

export function stageShot(name, seed) {
  const state = newRun(seed);
  if (name === 'cover') {
    gatherGear(state, 2, 500);
    // Head up-pass a little so the frame shows a mid-mountain region — but not
    // the dark cave without a lantern, which would photograph as a black box.
    walkUntil(state, objectiveTarget(state), (s) => {
      const region = s.world.regions[s.player.region];
      return region.theme.band >= 1 && s.phase === 'play'
        && !(region.theme.dark && !s.player.gear.includes('lantern'));
    }, 400);
    drainEncounter(state);
    return state;
  }
  if (name === 'encounter') {
    gatherGear(state, 3, 600);
    // Walk the wild regions until a beast or brigand encounter opens, then
    // freeze on the choice; hazard encounters are answered and walked past.
    const step = makeWalker(state, objectiveTarget(state));
    for (let i = 0; i < 1600 && state.phase !== 'dead' && state.phase !== 'won'; i++) {
      if (state.phase === 'encounter') {
        if (state.encounter.kind === 'beast' || state.encounter.kind === 'brigands') break;
        answerEncounter(state);
        continue;
      }
      tend(state);
      if (!step()) break;
    }
    return state;
  }
  if (name === 'return') {
    gatherGear(state, 4, 600);
    walkUntil(state, objectiveTarget(state), (s) => s.objectiveDone || s.phase === 'dead', 2500);
    drainEncounter(state);
    // Walk home until standing in a changed region, so the frame shows the
    // altered pass and its announcement in the log.
    walkUntil(state, homeTarget(state),
      (s) => (s.world.regions[s.player.region].changed && s.phase === 'play')
        || s.phase === 'won' || s.phase === 'dead', 900);
    drainEncounter(state);
    return state;
  }
  // end: the whole run, outcome screen.
  return playRun(state);
}
