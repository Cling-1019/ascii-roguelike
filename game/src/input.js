// Keyboard to action. Arrows and WASD move; F then a direction fires the ranged
// weapon; 1–5 switch weapons; H herbs; B smoke; . waits; ? help; R restarts.
// Movement never needs a loop — the game is turn-based, so one keypress is one
// turn, and the handler hands the action straight to the game.

const DIRS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
};

const WEAPON_KEYS = { 1: 'dagger', 2: 'spear', 3: 'bow', 4: 'axe', 5: 'torch' };

export function createInput(world, onAction) {
  let aiming = false;

  function cancelAim() {
    if (!aiming) return;
    aiming = false;
    world.addLog('You lower your weapon.');
  }

  function handle(event) {
    const key = event.key;
    if (key === '?' ) {
      onAction({ type: 'help' });
      return;
    }
    if (aiming) {
      if (key === 'Escape') {
        cancelAim();
        onAction({ type: 'redraw' });
        return;
      }
      const dir = DIRS[key];
      if (dir) {
        aiming = false;
        onAction({ type: 'ranged', dx: dir[0], dy: dir[1] });
        return;
      }
      cancelAim();
      return;
    }
    if (key === 'f' || key === 'F') {
      aiming = true;
      world.addLog('Aim: press a direction (arrows / WASD). Esc cancels.');
      onAction({ type: 'redraw' });
      return;
    }
    const dir = DIRS[key];
    if (dir) {
      onAction({ type: 'move', dx: dir[0], dy: dir[1], sprint: event.shiftKey });
      return;
    }
    if (key === '.' || key === ' ') {
      onAction({ type: 'wait' });
      return;
    }
    if (WEAPON_KEYS[key]) {
      onAction({ type: 'equip', weapon: WEAPON_KEYS[key] });
      return;
    }
    if (key === 'h' || key === 'H') {
      onAction({ type: 'herb' });
      return;
    }
    if (key === 'b' || key === 'B') {
      onAction({ type: 'smoke' });
      return;
    }
    if (key === 'r' || key === 'R') {
      onAction({ type: 'restart' });
      return;
    }
    // Any other key on the title screen starts the game.
    onAction({ type: 'any' });
  }

  document.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    handle(event);
  });

  return { isAiming: () => aiming };
}
