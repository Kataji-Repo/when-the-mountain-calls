// Run state and turn logic. DOM-free: render.js draws this state, input.js
// feeds it keys, shots.js stages it, and node tests drive it headlessly.
// A turn is one move, one encounter choice, one rest or one item use.

import { Rng } from './rng.js';
import { GEAR } from './lore.js';
import { BLOCKED, MAP_H, MAP_W, generateWorld } from './world.js';
import { buildEncounter, encounterActions, resolveEncounter } from './encounters.js';

export function newRun(seed) {
  const world = generateWorld(seed);
  const state = {
    world,
    rng: new Rng(`${seed}:run`),
    player: {
      region: world.start.region, x: world.start.x, y: world.start.y,
      hp: 20, maxHp: 20, stamina: 16, maxStamina: 16, supplies: 6,
      gear: [], salves: 0,
    },
    turn: 0,
    phase: 'play', // play | encounter | won | dead
    encounter: null,
    encounterCooldown: 4,
    lastSafe: { ...world.start },
    log: [],
    visited: new Set([0]),
    encountersWon: 0,
    encountersFled: 0,
    objectiveDone: false,
    deathCause: '',
  };
  log(state, `You stand at the trailhead of ${world.quest.passName}. Seed ${world.seed}.`);
  log(state, `Quest: ${world.quest.objectiveText}`);
  log(state, `Clue: ${world.quest.clue}`);
  return state;
}

export function log(state, line) {
  state.log.push(line);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

export const regionOf = (state) => state.world.regions[state.player.region];
export const hasGear = (state, gearId) => state.player.gear.includes(gearId);

function hurt(state, amount, cause) {
  if (amount <= 0) return;
  state.player.hp -= amount;
  if (state.player.hp <= 0) {
    state.player.hp = 0;
    state.phase = 'dead';
    state.deathCause = cause;
    log(state, `You fall in ${regionOf(state).theme.name}. The mountain keeps what it catches.`);
  }
}

function spendStamina(state, amount) {
  state.player.stamina -= amount;
  if (state.player.stamina < 0) {
    const over = -state.player.stamina;
    state.player.stamina = 0;
    hurt(state, over, 'exhaustion on the pass');
    log(state, 'Exhaustion bites: the climb takes HP when stamina is gone. Rest [.] or eat [e].');
  }
}

// The pass answers back. Applied once, the moment the objective is done:
// seeded changes alter regions the player must cross again, so the return
// journey is a different problem from the climb.
function applyChanges(state) {
  const { world } = state;
  world.changed = true;
  log(state, 'THE PASS HAS CHANGED. The way back will not be the way up.');
  for (const change of world.changePlan) {
    log(state, change.note);
    if (change.kind === 'flood') {
      for (const region of world.regions) {
        if (!region.theme.water) continue;
        region.changed = true;
        region.changeNote = 'Flooded: the shallows are gone.';
        for (let y = 0; y < MAP_H; y++) {
          for (let x = 0; x < MAP_W; x++) {
            if (region.tiles[y][x] === '=') region.tiles[y][x] = '~';
          }
        }
      }
    } else if (change.kind === 'rockfall') {
      // Seal one gate between middle regions; the 3x3 grid still connects
      // around it, so the return detours rather than ends.
      const mid = world.regions.filter((r) => r.theme.band === 1);
      const from = mid[0];
      const gate = from.gates.find((g) => world.regions[g.to].theme.band === 1);
      if (gate) {
        from.tiles[gate.y][gate.x] = '%';
        from.changed = true;
        from.changeNote = 'Rockfall seals a gate.';
        const other = world.regions[gate.to];
        const back = other.gates.find((g) => g.to === from.idx);
        if (back) {
          other.tiles[back.y][back.x] = '%';
          other.changed = true;
          other.changeNote = 'Rockfall seals a gate.';
        }
      }
    } else if (change.kind === 'storm') {
      for (const region of world.regions) {
        if (!region.theme.slick) continue;
        region.changed = true;
        region.changeNote = 'Storm: slick stone everywhere.';
        region.theme = { ...region.theme, wild: region.theme.wild + 0.08 };
        for (let y = 1; y < MAP_H - 1; y++) {
          for (let x = 1; x < MAP_W - 1; x++) {
            if (region.tiles[y][x] === '.' && state.rng.chance(0.3)) region.tiles[y][x] = '/';
          }
        }
      }
    } else if (change.kind === 'beasts') {
      for (const region of world.regions) {
        if (region.theme.band !== 0 || region.idx === 0) continue;
        region.changed = true;
        region.changeNote = 'Beasts migrated down.';
        region.theme = { ...region.theme, wild: region.theme.wild * 2.2 };
      }
    } else if (change.kind === 'mist') {
      for (const region of world.regions) {
        if (region.theme.band !== 1) continue;
        region.changed = true;
        region.changeNote = 'Curse-mist rising.';
        for (let y = 1; y < MAP_H - 1; y++) {
          for (let x = 1; x < MAP_W - 1; x++) {
            if (region.tiles[y][x] === '.' && state.rng.chance(0.22)) region.tiles[y][x] = 'm';
          }
        }
      }
    }
  }
}

function completeObjective(state, line) {
  state.objectiveDone = true;
  state.world.quest.done = true;
  log(state, line);
  applyChanges(state);
  log(state, 'Now get back to the trailhead in region 1, alive.');
}

function checkWin(state) {
  const p = state.player;
  if (state.objectiveDone && p.region === 0 && p.x === state.world.start.x && p.y === state.world.start.y) {
    state.phase = 'won';
    log(state, 'The trailhead. Lamplight, soup, and a story nobody will quite believe. You made it back.');
  }
}

function pickupAt(state, region) {
  const p = state.player;
  const i = region.items.findIndex((it) => it.x === p.x && it.y === p.y);
  if (i === -1) return;
  const [item] = region.items.splice(i, 1);
  if (item.gearId === 'meat') {
    p.supplies += 3;
    log(state, 'You take dried meat (+3 supplies).');
  } else if (item.gearId === 'salve') {
    p.salves += 1;
    log(state, 'You take herb salve. Use with [U] to mend 6 HP.');
  } else if (!p.gear.includes(item.gearId)) {
    p.gear.push(item.gearId);
    log(state, `You take the ${GEAR[item.gearId].name} — it ${GEAR[item.gearId].blurb}.`);
  }
}

// Hazard tiles tax the step; the matching gear makes them free. This is where
// gear gates danger on the map itself, not only inside encounters.
function hazardStep(state, tile) {
  const p = state.player;
  const rng = state.rng;
  if (tile === '*' && !hasGear(state, 'axe') && rng.chance(0.35)) {
    hurt(state, 2, 'a fall on the ice');
    log(state, 'Your boots skate on ice: 2 damage. An ice axe would bite here.');
  } else if (tile === '/' && !hasGear(state, 'spikes') && rng.chance(0.35)) {
    hurt(state, 3, 'a fall from the ridge');
    log(state, 'The slick slab throws you: 3 damage. Crampons would hold.');
  } else if (tile === 'm' && !hasGear(state, 'charm')) {
    hurt(state, 1, 'the curse-mist');
    log(state, 'Curse-mist stings your lungs: 1 damage. A ward charm turns it aside.');
  } else if (tile === '~' && !hasGear(state, 'rope')) {
    hurt(state, 2, 'the floodwater');
    log(state, 'Deep water shoulders you about: 2 damage. A rope line would tame it.');
  }
}

function maybeEncounter(state, tile) {
  if (state.phase !== 'play' || state.encounterCooldown > 0 || state.turn < 3) return;
  const region = regionOf(state);
  let chance = region.theme.wild;
  if (tile === 'm' || tile === '*' || tile === '/') chance *= 1.5;
  if (!state.rng.chance(chance)) return;
  state.encounter = buildEncounter(state.rng, region, state.world.quest);
  state.phase = 'encounter';
  log(state, `${state.encounter.name}. Choose [1-${encounterActions(state.encounter, state.player).length}].`);
}

export function move(state, dx, dy) {
  if (state.phase !== 'play') return;
  const p = state.player;
  const region = regionOf(state);
  const nx = p.x + dx;
  const ny = p.y + dy;
  if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) return;
  const tile = region.tiles[ny][nx];

  if (tile === 'D') {
    const gate = region.gates.find((g) => g.x === nx && g.y === ny);
    if (!gate) return;
    const dest = state.world.regions[gate.to];
    const back = dest.gates.find((g) => g.to === region.idx);
    state.turn += 1;
    state.encounterCooldown = Math.max(0, state.encounterCooldown - 1);
    p.region = gate.to;
    // Land just inside the far gate, on the carved path.
    p.x = back.dir === 'W' ? 1 : back.dir === 'E' ? MAP_W - 2 : back.x;
    p.y = back.dir === 'N' ? 1 : back.dir === 'S' ? MAP_H - 2 : back.y;
    dest.visited = true;
    state.visited.add(dest.idx);
    state.lastSafe = { region: p.region, x: p.x, y: p.y };
    log(state, `Region ${dest.number} of 9: ${dest.theme.name}.${dest.changed ? ' ' + dest.changeNote : ''}`);
    if (dest.theme.dark && !hasGear(state, 'lantern')) {
      log(state, 'Darkness. Without a storm lantern you see only your own hands.');
    }
    checkWin(state);
    return;
  }

  if (tile === 'O' && !hasGear(state, 'rope')) {
    log(state, 'A chasm. Without a climbing rope, only the bridge crosses it.');
    return;
  }
  if (BLOCKED.has(tile) && tile !== 'O') return;

  state.lastSafe = { region: p.region, x: p.x, y: p.y };
  p.x = nx;
  p.y = ny;
  state.turn += 1;
  state.encounterCooldown = Math.max(0, state.encounterCooldown - 1);

  let cost = region.theme.band >= 1 ? 1 : 0;
  if (tile === ':' || tile === ',' || tile === '%') cost += 1;
  if (tile === 'O') cost += 2;
  if (cost > 0) spendStamina(state, cost);
  if (state.phase !== 'play') return;

  hazardStep(state, tile);
  if (state.phase !== 'play') return;

  pickupAt(state, region);

  if (tile === '!') {
    log(state, `The signpost reads: "${state.world.quest.clue}"`);
  }

  // Objective tiles: relic to take, altar rite, beast lair.
  if (region.objective && region.objective.x === p.x && region.objective.y === p.y && !state.objectiveDone) {
    const quest = state.world.quest;
    if (quest.type === 'relic') {
      region.tiles[p.y][p.x] = '.';
      region.objective = null;
      completeObjective(state, `You lift ${quest.relic}. It is heavier than it looks, and the wind notices.`);
      return;
    }
    if (quest.type === 'curse') {
      if (!hasGear(state, 'charm')) {
        hurt(state, 4, 'the curse at the altar');
        log(state, 'The rite without a ward charm tears at you: 4 damage.');
        if (state.phase !== 'play') return;
      }
      region.tiles[p.y][p.x] = '.';
      region.objective = null;
      completeObjective(state, `You speak the words backwards. ${quest.curse} breaks like ice on a lake.`);
      return;
    }
    if (quest.type === 'beast') {
      state.encounter = buildEncounter(state.rng, region, quest, true);
      state.phase = 'encounter';
      log(state, `${state.encounter.name}. Choose [1-${encounterActions(state.encounter, state.player).length}].`);
      return;
    }
  }

  checkWin(state);
  if (state.phase === 'play') maybeEncounter(state, tile);
}

export function chooseEncounter(state, actionId) {
  if (state.phase !== 'encounter' || !state.encounter) return;
  const enc = state.encounter;
  const actions = encounterActions(enc, state.player);
  const action = actions.find((a) => a.id === actionId);
  if (!action || action.needs) return;

  const result = resolveEncounter(enc, actionId, state.player, state.rng);
  state.turn += 1;
  enc.foeHp = result.foeHp;
  for (const line of result.lines) log(state, line);
  state.player.supplies = Math.max(0, state.player.supplies + result.supplies);
  if (result.stamina < 0) spendStamina(state, -result.stamina);
  if (result.hp < 0) hurt(state, -result.hp, enc.kind === 'beast' ? `the ${enc.beast.name}` : enc.name.toLowerCase());
  if (state.phase === 'dead') {
    state.encounter = null;
    return;
  }

  if (result.over) {
    state.encounter = null;
    state.phase = 'play';
    state.encounterCooldown = 8;
    if (result.fled) {
      state.encountersFled += 1;
      state.player.region = state.lastSafe.region;
      state.player.x = state.lastSafe.x;
      state.player.y = state.lastSafe.y;
    } else if (result.won) {
      state.encountersWon += 1;
      if (enc.objective && !state.objectiveDone) {
        const region = regionOf(state);
        if (region.objective) {
          region.tiles[region.objective.y][region.objective.x] = '.';
          region.objective = null;
        }
        completeObjective(state, `The ${state.world.quest.beast.name} is driven from its lair, and the pass breathes again.`);
      }
    }
  }
}

export function rest(state) {
  if (state.phase !== 'play') return;
  state.turn += 1;
  state.encounterCooldown = Math.max(0, state.encounterCooldown - 1);
  state.player.stamina = Math.min(state.player.maxStamina, state.player.stamina + 8);
  log(state, 'You rest, melt snow, and let your legs stop arguing. (+8 stamina)');
}

export function eat(state) {
  if (state.phase !== 'play') return;
  if (state.player.supplies < 1) {
    log(state, 'No supplies left to eat.');
    return;
  }
  state.turn += 1;
  state.player.supplies -= 1;
  state.player.stamina = Math.min(state.player.maxStamina, state.player.stamina + 4);
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + 1);
  log(state, 'Dried meat and hard cheese. (+4 stamina, +1 HP)');
}

export function useSalve(state) {
  if (state.phase !== 'play' && state.phase !== 'encounter') return;
  if (state.player.salves < 1) {
    log(state, 'No herb salve in your pack.');
    return;
  }
  state.player.salves -= 1;
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + 6);
  log(state, 'Herb salve stings, then soothes. (+6 HP)');
}

export function outcomeSummary(state) {
  const quest = state.world.quest;
  return {
    won: state.phase === 'won',
    title: quest.title,
    seed: state.world.seed,
    passName: quest.passName,
    turns: state.turn,
    regionsVisited: state.visited.size,
    encountersWon: state.encountersWon,
    encountersFled: state.encountersFled,
    hpLeft: state.player.hp,
    deathCause: state.deathCause,
    objectiveDone: state.objectiveDone,
  };
}
