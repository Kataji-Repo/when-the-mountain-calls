// Keyboard turns. Arrows, WASD and vi-keys (hjkl + yubn diagonals) move;
// number keys answer encounters; the rest are single-letter camp actions.

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
};

/**
 * Wire keydown to game callbacks: onMove(dx, dy), onChoice(index), onRest,
 * onEat, onSalve, onHelp, onSeed, onRestart, onNewSeed. The handler reads the
 * current phase through getPhase so number keys only answer encounters and
 * movement keys rest while a choice is open. Note 's' is both WASD-down and
 * seed entry: WASD wins during play, seed entry is on [S] (shift) and the
 * outcome screen; 'u' is diagonal and salve likewise splits by case.
 */
export function bindInput(getPhase, cb) {
  window.addEventListener('keydown', (event) => {
    const key = event.key;
    const phase = getPhase();
    if (key.startsWith('Arrow') || key === ' ') event.preventDefault();

    if (phase === 'encounter') {
      if (/^[1-9]$/.test(key)) cb.onChoice(Number(key) - 1);
      else if (key === 'U') cb.onSalve();
      return;
    }
    if (phase === 'won' || phase === 'dead') {
      if (key === 'r') cb.onRestart();
      else if (key === 'n') cb.onNewSeed();
      else if (key === 's' || key === 'S') cb.onSeed();
      return;
    }
    if (key === 'S') { cb.onSeed(); return; }
    if (key === 'U') { cb.onSalve(); return; }
    if (key === '?') { cb.onHelp(); return; }
    if (key === 'r') { cb.onRestart(); return; }
    if (key === '.' || key === ' ') { cb.onRest(); return; }
    if (key === 'e') { cb.onEat(); return; }
    const move = MOVES[key] || MOVES[key.toLowerCase()];
    if (move) cb.onMove(move[0], move[1]);
  });
}
