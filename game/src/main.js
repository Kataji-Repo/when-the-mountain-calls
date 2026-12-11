// Boot and wiring: read the seed (and screenshot scene) from the URL, start
// the run, connect keyboard turns to game logic, and redraw after every turn.

import { chooseEncounter, eat, move, newRun, rest, useSalve } from './game.js';
import { encounterActions } from './encounters.js';
import { BANNER, CONTROLS, LEGEND, render } from './render.js';
import { bindInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const els = {
  banner: document.getElementById('banner'),
  map: document.getElementById('map'),
  panel: document.getElementById('panel'),
  log: document.getElementById('log'),
  encounter: document.getElementById('encounter'),
  end: document.getElementById('end'),
  help: document.getElementById('help'),
  legend: document.getElementById('legend'),
  controls: document.getElementById('controls'),
  credits: document.getElementById('credits'),
};

els.banner.textContent = BANNER;
els.legend.textContent = LEGEND;
els.controls.textContent = CONTROLS;

let seed = params.get('seed') || 'kharu-1';
let state = params.has('shot') ? stageShot(params.get('shot'), seed) : newRun(seed);

function draw() {
  render(state, els);
}

function restart(nextSeed) {
  seed = nextSeed;
  state = newRun(seed);
  els.help.classList.remove('show');
  draw();
}

bindInput(() => state.phase, {
  onMove(dx, dy) { move(state, dx, dy); draw(); },
  onChoice(index) {
    if (state.phase !== 'encounter') return;
    const actions = encounterActions(state.encounter, state.player);
    const action = actions[index];
    if (action && !action.needs) chooseEncounter(state, action.id);
    draw();
  },
  onRest() { rest(state); draw(); },
  onEat() { eat(state); draw(); },
  onSalve() { useSalve(state); draw(); },
  onHelp() { els.help.classList.toggle('show'); },
  onSeed() {
    const entered = window.prompt('Seed for the pass (same seed, same mountain):', seed);
    if (entered) restart(entered.trim());
  },
  onRestart() { restart(seed); },
  onNewSeed() { restart(`pass-${Math.floor(Math.random() * 100000)}`); },
});

draw();
