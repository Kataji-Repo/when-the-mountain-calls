// Ordinary encounters and the choices inside them. Every encounter shows its
// intent and offers 3-4 actions whose costs are printed before you commit:
// fighting is always possible and always priced, the right gear ends things
// cheaply, supplies and stamina buy safety, and fleeing trades ground for
// breath. Which answer is right depends on what you carry and how hurt you
// are — that dependence is the game.

import { BEASTS, GEAR } from './lore.js';

const has = (player, gearId) => player.gear.includes(gearId);

// Action shape: { id, label, detail, needs } — needs names a gear id the
// player lacks, so the menu can show the locked answer and what would open it.
function beastActions(enc, player) {
  const beast = enc.beast;
  const weapon = has(player, 'axe') ? 'ice axe' : 'walking staff';
  const dmg = has(player, 'axe') ? '4-7' : '3-5';
  const nerveAction = {
    fire: { id: 'fire', label: 'Kindle fire with flint & tinder', gear: 'flint', detail: 'Flame breaks its nerve: it flees, you keep your blood.' },
    horn: { id: 'horn', label: 'Sound the bronze horn', gear: 'horn', detail: 'The note rolls off the rock: it breaks and runs.' },
    food: { id: 'feed', label: 'Throw it dried meat', gear: null, detail: 'Costs 2 supplies. Hunger answered, it lets you pass.' },
    charm: { id: 'ward', label: 'Raise the ward charm', gear: 'charm', detail: 'The mist thins around you: it will not cross the ward.' },
    ground: { id: 'ground', label: 'Take the high ground', gear: 'spikes', detail: 'Crampons hold the slab: its charge breaks below you.' },
  }[beast.nerve];
  return [
    { id: 'fight', label: `Fight with your ${weapon}`, detail: `You deal ${dmg}; it bites back for ${beast.bite}. It has ${enc.foeHp} HP.` },
    { ...nerveAction, needs: nerveAction.gear && !has(player, nerveAction.gear) ? GEAR[nerveAction.gear].name : null },
    ...(beast.nerve === 'food' ? [] : [{ id: 'feed', label: 'Throw it dried meat', detail: 'Costs 2 supplies. It may take the meal over you.' }]),
    { id: 'flee', label: 'Flee back the way you came', detail: 'Costs 3 stamina; it may snap at your heels for 2.' },
  ];
}

function hazardActions(enc, player) {
  const table = {
    brigands: [
      { id: 'fight', label: 'Fight the toll-takers', detail: `You deal ${has(player, 'axe') ? '4-7' : '3-5'}; their knives answer for 3. They have ${enc.foeHp} HP.` },
      { id: 'pay', label: 'Pay the toll', detail: 'Costs 3 supplies. They grin and wave you through.' },
      { id: 'horn', label: 'Sound the bronze horn', gear: 'horn', detail: 'They scatter: that note means wardens on the pass.' },
      { id: 'flee', label: 'Bolt uphill', detail: 'Costs 4 stamina; a thrown stone may find you for 2.' },
    ],
    rockfall: [
      { id: 'dash', label: 'Dash through the fall', detail: 'Fast, but falling stone may strike you for 4.' },
      { id: 'rope', label: 'Anchor with your rope and edge across', gear: 'rope', detail: 'Slow and safe: the rope takes the risk.' },
      { id: 'shelter', label: 'Shelter and wait it out', detail: 'Costs 3 stamina and time; the mountain settles.' },
      { id: 'climb', label: 'Climb around above', detail: 'Costs 4 stamina; loose scree may slide you for 2.' },
    ],
    ford: [
      { id: 'wade', label: 'Wade the surge', detail: 'The current may take your feet: 3 damage and soaked supplies.' },
      { id: 'rope', label: 'Rig a rope line and cross hand over hand', gear: 'rope', detail: 'Safe crossing; the rope earns its weight.' },
      { id: 'stones', label: 'Leap the standing stones', detail: 'Costs 2 stamina; a slip costs 3 HP, a clean crossing nothing.' },
      { id: 'wait', label: 'Wait for the ebb', detail: 'Costs 2 supplies and time; the water drops.' },
    ],
    storm: [
      { id: 'brace', label: 'Brace with your ice axe', gear: 'axe', detail: 'Planted steel: the gust breaks around you.' },
      { id: 'crawl', label: 'Crouch and crawl', detail: 'Costs 3 stamina; slow, cold, safe.' },
      { id: 'run', label: 'Run for the lee of the rocks', detail: has(player, 'spikes') ? 'Crampons bite: you make it cleanly.' : 'Without crampons the slab may throw you for 4.' },
      { id: 'wait', label: 'Wait out the gust', detail: 'The cold takes 2 HP while you huddle.' },
    ],
  };
  return table[enc.kind].map((a) => ({
    ...a,
    needs: a.gear && !has(player, a.gear) ? GEAR[a.gear].name : null,
  }));
}

export function encounterActions(enc, player) {
  const actions = enc.kind === 'beast' ? beastActions(enc, player) : hazardActions(enc, player);
  // Supply answers lock when the pack is empty, naming what would open them,
  // exactly as gear answers do.
  for (const action of actions) {
    if (action.id === 'feed' && player.supplies < 2) action.needs = '2 supplies';
    if (action.id === 'pay' && player.supplies < 3) action.needs = '3 supplies';
  }
  return actions;
}

/**
 * Build an encounter for a region. `objectiveBeast` forces the quest beast at
 * its lair, stronger and unwilling to be fed off.
 */
export function buildEncounter(rng, region, quest, objectiveBeast = false) {
  if (objectiveBeast && quest.beast) {
    return {
      kind: 'beast', beast: quest.beast, objective: true,
      name: `The ${quest.beast.name} of the lair`,
      foeHp: quest.beast.hp + 5,
      intent: `${quest.beast.note} This is the beast of your quest: drive it out.`,
    };
  }
  const kinds = ['beast', 'beast', 'brigands'];
  if (region.theme.band >= 1) kinds.push('rockfall');
  if (region.theme.water || region.theme.mist) kinds.push('ford');
  if (region.theme.band === 2) kinds.push('storm', 'rockfall');
  const kind = rng.pick(kinds);
  if (kind === 'beast') {
    const beast = rng.pick(BEASTS);
    return {
      kind, beast, objective: false,
      name: `A ${beast.name} bars the way`,
      foeHp: beast.hp,
      intent: beast.note,
    };
  }
  const flavor = {
    brigands: ['Toll-takers step from the pines', 'Three knives, one ledger: "Passage costs, climber."'],
    rockfall: ['The slope lets go above you', 'Stone drums down the gully, dust rising.'],
    ford: ['The ford runs sudden and brown', 'Meltwater shoulders through the crossing, knee-deep and rising.'],
    storm: ['A gust comes hunting along the ridge', 'It leans on you like a hand, looking for the edge.'],
  }[kind];
  return {
    kind, beast: null, objective: false,
    name: flavor[0], intent: flavor[1],
    foeHp: kind === 'brigands' ? 10 : 0,
  };
}

/**
 * Resolve one chosen action. Returns the log lines and the effects for
 * game.js to apply: { lines, hp, stamina, supplies, foeHp, over, fled, won }.
 * `over` ends the encounter; a fight that leaves the foe standing does not.
 */
export function resolveEncounter(enc, actionId, player, rng) {
  const out = { lines: [], hp: 0, stamina: 0, supplies: 0, foeHp: enc.foeHp, over: false, fled: false, won: false };
  const bite = enc.beast ? enc.beast.bite : 3;

  switch (actionId) {
    case 'fight': {
      const dealt = has(player, 'axe') ? rng.range(4, 7) : rng.range(3, 5);
      out.foeHp -= dealt;
      if (out.foeHp <= 0) {
        out.over = true;
        out.won = true;
        out.lines.push(enc.kind === 'beast'
          ? `Your blow lands true (${dealt}). The ${enc.beast.name} breaks and is gone over the scree.`
          : `Your blow lands true (${dealt}). The toll-takers scatter into the pines.`);
      } else {
        out.hp -= bite;
        out.lines.push(`You deal ${dealt}; it answers for ${bite}. ${out.foeHp} HP of fight left in it.`);
      }
      break;
    }
    case 'fire':
      out.over = true; out.won = true;
      out.lines.push('Flint sparks, tinder catches: fire blooms between you. The beast flinches from the flame and flees.');
      break;
    case 'horn':
      out.over = true; out.won = true;
      out.lines.push(enc.kind === 'beast'
        ? 'The bronze horn speaks. The beast\'s nerve breaks; it is gone before the echo dies.'
        : 'The horn\'s note rolls down the pass. The toll-takers vanish: wardens may be near.');
      break;
    case 'ward':
      out.over = true; out.won = true;
      out.lines.push('You raise the ward charm. The mist thins, and the lynx will not cross the circle it makes.');
      break;
    case 'ground':
      out.over = true; out.won = true;
      out.stamina -= 2;
      out.lines.push('Crampons bite the slab. From above, its charge breaks harmlessly below you; it loses heart and goes.');
      break;
    case 'feed': {
      if (player.supplies < 2) {
        out.lines.push('Your pack holds no meat to throw. It keeps coming.');
        out.hp -= bite;
        break;
      }
      out.supplies -= 2;
      out.over = true;
      out.won = enc.beast && enc.beast.nerve === 'food' && !enc.objective;
      if (enc.objective) {
        out.over = false;
        out.lines.push('It takes the meat but holds its lair. This one must be driven out, not fed.');
      } else if (out.won) {
        out.lines.push('It falls on the meat, hunger answered, and lets you pass with a look almost grateful.');
      } else if (rng.chance(0.65)) {
        out.won = true;
        out.lines.push('It snatches the meat and drags it aside. You slip past while it feeds.');
      } else {
        out.over = false;
        out.hp -= bite;
        out.lines.push('It ignores the meat. Teeth find you for ' + bite + ' before you wrench free.');
      }
      break;
    }
    case 'pay':
      if (player.supplies < 3) {
        out.lines.push('"No supplies? Then we take it in hide." A knife opens your arm for 3.');
        out.hp -= 3;
      } else {
        out.supplies -= 3;
        out.over = true; out.won = true;
        out.lines.push('You pay the toll in dried meat and salt. They wave you through, almost polite.');
      }
      break;
    case 'flee': {
      out.over = true; out.fled = true;
      out.stamina -= enc.kind === 'brigands' ? 4 : 3;
      if (rng.chance(0.5)) {
        out.hp -= 2;
        out.lines.push('You break away, but not cleanly: 2 damage as you go.');
      } else {
        out.lines.push('You break away clean, lungs burning, ground given up.');
      }
      break;
    }
    case 'dash':
      out.over = true;
      if (rng.chance(0.45)) { out.hp -= 4; out.lines.push('A stone the size of a loaf finds your shoulder: 4 damage, but you are through.'); }
      else out.lines.push('You dash through the drum of falling stone untouched.');
      out.won = true;
      break;
    case 'rope':
      out.over = true; out.won = true; out.stamina -= 1;
      out.lines.push(enc.kind === 'ford'
        ? 'Rope rigged bank to bank, you cross hand over hand above the surge.'
        : 'Anchored by your rope, you edge across the fall line in safety.');
      break;
    case 'shelter':
      out.over = true; out.won = true; out.stamina -= 3;
      out.lines.push('You shelter under an overhang while the mountain rearranges itself, then walk on.');
      break;
    case 'climb':
      out.over = true; out.won = true; out.stamina -= 4;
      if (rng.chance(0.35)) { out.hp -= 2; out.lines.push('Scree slides under you: 2 damage, but you top out above the fall.'); }
      else out.lines.push('You climb around above the fall, slow and sure.');
      break;
    case 'wade':
      out.over = true; out.won = true;
      if (rng.chance(0.5)) { out.hp -= 3; out.supplies -= 1; out.lines.push('The current takes your feet: 3 damage and a soaked pack before you haul out.'); }
      else out.lines.push('You wade the surge thigh-deep and keep your footing.');
      break;
    case 'stones':
      out.over = true; out.won = true; out.stamina -= 2;
      if (rng.chance(0.4)) { out.hp -= 3; out.lines.push('A stone turns under you: 3 damage in the cold rush.'); }
      else out.lines.push('Stone to stone, dry-shod, while the ford mutters below.');
      break;
    case 'wait':
      out.over = true; out.won = true;
      if (enc.kind === 'storm') { out.hp -= 2; out.lines.push('You huddle through the gust; the cold takes 2 HP for its trouble.'); }
      else { out.supplies -= 2; out.lines.push('You wait, eat, and watch the water drop. The crossing is easy by dusk.'); }
      break;
    case 'brace':
      out.over = true; out.won = true;
      out.lines.push('Axe planted, weight low: the gust breaks around you and spends itself on the drop.');
      break;
    case 'crawl':
      out.over = true; out.won = true; out.stamina -= 3;
      out.lines.push('On hands and knees you crawl the ridge while the wind claws at your pack.');
      break;
    case 'run':
      out.over = true; out.won = true; out.stamina -= 2;
      if (!has(player, 'spikes') && rng.chance(0.55)) { out.hp -= 4; out.lines.push('The slab throws you: 4 damage before the rocks catch you.'); }
      else out.lines.push('You run the ridge and dive into the lee as the gust arrives.');
      break;
    default:
      out.lines.push('You hesitate, and the moment decides for you.');
      out.hp -= bite;
  }
  return out;
}
