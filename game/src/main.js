// Boot and the one screen state machine: title, play, over, and help on top of
// any of them. The game is turn-based, so there is no frame loop: a keypress is
// a turn, and the screen is drawn fresh after it.
//
// ?seed=N fixes the pass. ?shot=start|play|return|end (with &seed=N) stages
// that scene instead of running the game, paints it twice and sets
// window.__shotReady for a screenshot.

import { createWorld } from './world.js';
import { playerAct } from './combat.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const world = createWorld(seed);
const renderer = createRenderer(document.getElementById('game'));
const status = document.getElementById('status');

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = 'title';
  let help = false;

  function draw() {
    renderer.draw(world, screen, help);
  }

  function startGame() {
    world.state = 'play';
    screen = 'play';
    announce(`Playing. ${world.quest.name}.`);
    draw();
  }

  createInput(world, (action) => {
    if (action.type === 'help') {
      help = !help;
      draw();
      return;
    }
    if (help) return; // help open: only ? closes it
    if (action.type === 'redraw') {
      draw();
      return;
    }
    if (screen === 'title') {
      if (action.type === 'restart') return;
      startGame();
      return;
    }
    if (screen === 'over') {
      if (action.type === 'restart') {
        // A new run gets a new seed: R means a fresh mountain, not a replay.
        world.reset(Math.floor(Math.random() * 4294967296));
        screen = 'play';
        world.state = 'play';
        announce('A new run begins.');
        draw();
      }
      return;
    }
    // screen === 'play'
    if (action.type === 'any' || action.type === 'restart') return;
    playerAct(world, action);
    if (world.state === 'over') {
      screen = 'over';
      announce(world.outcome.kind === 'won' ? 'The pass is yours.' : `You died — ${world.outcome.cause}.`);
    }
    draw();
  });

  announce('When the Mountain Calls. Press any key to begin.');
  draw();
}

if (shot) runShot(shot);
else runGame();
