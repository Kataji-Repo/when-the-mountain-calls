// Drawing the run: ASCII map, side panel naming seed / region / quest / clue /
// gear, message log, encounter choices and the outcome screen. Everything the
// brief requires is on screen at once, sized to stay legible when shrunk.

import { CREDITS, GEAR } from './lore.js';
import { MAP_H, MAP_W } from './world.js';
import { encounterActions } from './encounters.js';
import { hasGear, outcomeSummary, regionOf } from './game.js';

const TILE_CLASS = {
  '#': 'wall', '^': 'peak', 'T': 'pine', 't': 'reed', '.': 'ground', ',': 'marsh',
  ':': 'scree', '*': 'ice', '~': 'water', '=': 'shallows', 'O': 'chasm', 'm': 'mist',
  '%': 'rubble', 'D': 'gate', '!': 'sign', '&': 'relic', '+': 'shrine', '/': 'slick',
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function bar(value, max, cls) {
  const filled = Math.max(0, Math.min(10, Math.round((value / max) * 10)));
  return `<span class="bar ${cls}">${'█'.repeat(filled)}${'░'.repeat(10 - filled)}</span> ${value}/${max}`;
}

function mapHtml(state) {
  const region = regionOf(state);
  const p = state.player;
  const dark = region.theme.dark && !hasGear(state, 'lantern');
  const itemAt = new Map(region.items.map((it) => [`${it.x},${it.y}`, it.gearId]));
  const lines = [];
  for (let y = 0; y < MAP_H; y++) {
    let line = '';
    for (let x = 0; x < MAP_W; x++) {
      if (x === p.x && y === p.y) {
        line += '<span class="tile player">@</span>';
        continue;
      }
      if (dark && Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) > 2) {
        line += '<span class="tile dark"> </span>';
        continue;
      }
      const gearId = itemAt.get(`${x},${y}`);
      if (gearId) {
        line += `<span class="tile gear" title="${esc(GEAR[gearId].name)}">${GEAR[gearId].glyph}</span>`;
        continue;
      }
      const tile = region.tiles[y][x];
      const cls = TILE_CLASS[tile] || 'beast';
      line += `<span class="tile ${cls}">${esc(tile)}</span>`;
    }
    lines.push(line);
  }
  return lines.join('\n');
}

function passMapHtml(state) {
  // 3x3 mini-map, north at the top: current region lit, visited dimmed in,
  // objective marked *, trailhead marked H for home.
  const rows = [];
  for (let row = 2; row >= 0; row--) {
    const cells = [];
    for (let col = 0; col < 3; col++) {
      const idx = row * 3 + col;
      const region = state.world.regions[idx];
      let mark = String(idx + 1);
      if (idx === state.world.quest.objectiveRegion && !state.objectiveDone) mark += '*';
      else if (idx === 0) mark += 'H';
      else mark += ' ';
      const cls = idx === state.player.region ? 'here'
        : state.visited.has(idx) ? 'seen' : 'unseen';
      cells.push(`<span class="cell ${cls}" title="${esc(region.theme.name)}">[${mark}]</span>`);
    }
    rows.push(cells.join(' '));
  }
  return rows.join('\n');
}

function panelHtml(state) {
  const region = regionOf(state);
  const quest = state.world.quest;
  const p = state.player;
  const gearList = p.gear.length
    ? p.gear.map((id) => `<li>${esc(GEAR[id].name)}</li>`).join('')
    : '<li class="dim">none yet — the pass provides</li>';
  return `
    <div class="panel-title">${esc(quest.passName)}</div>
    <div class="row"><span>Seed</span><b>${esc(state.world.seed)}</b></div>
    <div class="row"><span>Region</span><b>${region.number} of 9 — ${esc(region.theme.name)}</b></div>
    ${region.changed ? `<div class="changed">${esc(region.changeNote)}</div>` : ''}
    <div class="quest"><span>Quest:</span> ${esc(quest.title)}${state.objectiveDone ? ' — done, get home' : ''}</div>
    <div class="clue"><span>Clue:</span> ${esc(quest.clue)}</div>
    <div class="row"><span>HP</span><span>${bar(p.hp, p.maxHp, 'hp')}</span></div>
    <div class="row"><span>Stamina</span><span>${bar(p.stamina, p.maxStamina, 'st')}</span></div>
    <div class="row"><span>Supplies</span><b>${p.supplies}</b><span>Salves</span><b>${p.salves}</b><span>Turn</span><b>${state.turn}</b></div>
    <div class="gear-title">Gear carried</div>
    <ul class="gear">${gearList}</ul>
    <div class="gear-title">The pass (north up, * objective, H home)</div>
    <pre class="passmap">${passMapHtml(state)}</pre>`;
}

function encounterHtml(state) {
  const enc = state.encounter;
  if (!enc) return '';
  const actions = encounterActions(enc, state.player);
  const items = actions.map((a, i) => {
    if (a.needs) {
      return `<li class="locked">[${i + 1}] ${esc(a.label)} <em>— needs ${esc(a.needs)}</em></li>`;
    }
    return `<li>[${i + 1}] <b>${esc(a.label)}</b><span class="detail">${esc(a.detail)}</span></li>`;
  }).join('');
  const foe = enc.foeHp > 0 ? `<div class="foe">Its fight: ${enc.foeHp} HP left</div>` : '';
  return `
    <div class="enc-name">${esc(enc.name)}</div>
    <div class="enc-intent">${esc(enc.intent)}</div>
    ${foe}
    <ol class="enc-actions">${items}</ol>
    <div class="enc-foot">Your HP ${state.player.hp} · stamina ${state.player.stamina} · supplies ${state.player.supplies} — choose with [1-${actions.length}]</div>`;
}

function endHtml(state) {
  if (state.phase !== 'won' && state.phase !== 'dead') return '';
  const s = outcomeSummary(state);
  const head = s.won ? 'THE PASS IS CROSSED' : 'THE MOUNTAIN KEEPS YOU';
  const story = s.won
    ? `${esc(s.title)} — done, and you came back down alive.`
    : `Death by ${esc(s.deathCause || 'the pass')} in ${esc(regionOf(state).theme.name)}. ${s.objectiveDone ? 'The quest was done; the return was not.' : 'The quest dies with you.'}`;
  return `
    <div class="end-head ${s.won ? 'won' : 'dead'}">${head}</div>
    <div class="end-story">${story}</div>
    <div class="end-stats">
      Seed <b>${esc(s.seed)}</b> · ${esc(s.passName)} · ${s.turns} turns ·
      ${s.regionsVisited} of 9 regions seen · encounters won ${s.encountersWon}, fled ${s.encountersFled}
      ${s.won ? `· HP left ${s.hpLeft}` : ''}
    </div>
    <div class="end-keys">[r] climb again on this seed &nbsp; [n] new seed &nbsp; [s] enter a seed</div>`;
}

export const BANNER = [
  '        /\\            /\\',
  '       /  \\    /\\    /  \\       WHEN THE',
  '      / /\\ \\  /  \\  / /\\ \\      MOUNTAIN CALLS',
  '     /_/  \\_\\/____\\/_/  \\_\\     an ASCII roguelike of nine regions',
].join('\n');

export const LEGEND = '@ you · D gate · ! clue sign · & relic · + shrine · m curse-mist · * ice · / slick · ~ deep water · = shallows · O chasm · % rubble · letters = gear';
export const CONTROLS = 'Move: arrows / WASD / hjkl + diagonals yubn · wait [.] · eat [e] · salve [U] · help [?] · seed [S] · restart [r]';

export function render(state, els) {
  els.map.innerHTML = mapHtml(state);
  els.panel.innerHTML = panelHtml(state);
  els.log.innerHTML = state.log.slice(-5).map((line) => `<div>${esc(line)}</div>`).join('');
  els.encounter.innerHTML = encounterHtml(state);
  els.encounter.classList.toggle('show', state.phase === 'encounter');
  els.end.innerHTML = endHtml(state);
  els.end.classList.toggle('show', state.phase === 'won' || state.phase === 'dead');
  els.credits.textContent = CREDITS;
}
