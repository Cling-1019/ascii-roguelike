// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the
// real rules forward from a fresh world, steered by an autopilot, so the frame is
// what a short game really looks like and the same seed always gives the same
// frame. Two pilots: careful (plays to win) and reckless (charges everything,
// never heals — it always dies, which is what the end scene needs).

import { WEAPONS, ENEMIES } from './config.js';
import { chebyshev } from './random.js';
import { findPath, neighbours } from './path.js';
import { playerAct } from './combat.js';

function regionOf(world) {
  return world.regionAt(world.current);
}

function enemyNear(world, radius) {
  const p = world.player;
  const region = regionOf(world);
  return region.enemies.filter((e) => chebyshev(e.x, e.y, p.x, p.y) <= radius);
}

function walkableForPilot(world) {
  // Like world.isWalkable, but an enemy on a tile does NOT block the path:
  // stepping onto a foe is how the pilot attacks it. Without this, a wolf
  // that wanders onto the only route makes the path flip around it every
  // turn and the pilot paces back and forth forever.
  return (x, y) => {
    const tile = world.tileAt(x, y);
    if (tile === '#' || tile === '^' || tile === '~') return false;
    if (tile === 'G' && !world.player.gear.key) return false;
    const region = regionOf(world);
    if (region.features.some((f) => f.x === x && f.y === y)) return false;
    if (world.player.x === x && world.player.y === y) return false;
    return true;
  };
}

function stepCost(world) {
  const p = world.player;
  return (x, y) => {
    const tile = world.tileAt(x, y);
    let cost = 0;
    if (tile === '≈' && !p.gear.cloak) cost += 3;
    if (tile === '%' && !p.gear.boots) cost += 3;
    // A foe on the way costs a fight: prefer a one-step detour, but do not
    // take a long loop to avoid one wolf — go through and kill it.
    const region = regionOf(world);
    if (region.enemies.some((e) => e.x === x && e.y === y)) cost += 2;
    return cost;
  };
}

/** Path to the nearest tile where `isGoal` holds, or null. */
function pathTo(world, isGoal) {
  const p = world.player;
  return findPath(p.x, p.y, isGoal, walkableForPilot(world), stepCost(world));
}

/** The tile the pilot wants to stand on to use a feature or a foe: next to it. */
function adjacentGoal(target) {
  return (x, y) => chebyshev(x, y, target.x, target.y) === 1;
}

function objective(world) {
  const p = world.player;
  const region = regionOf(world);
  // Gear in this region is always worth the detour: it opens the way.
  const gearHere = region.items.find((i) => i.kind === 'gear' && !p.gear[i.id]);
  if (gearHere) return { kind: 'item', target: gearHere };
  // The hermit, before the clue is learned.
  const hermit = region.features.find((f) => f.kind === 'hermit');
  if (hermit && !world.clue) return { kind: 'feature', target: hermit };
  if (!world.questDone) {
    const target = region.features.find((f) => f.kind === 'relic' || f.kind === 'idol');
    if (target) return { kind: 'feature', target };
    const beast = region.enemies.find((e) => e.type === 'beast');
    if (beast) return { kind: 'foe', target: beast };
    if (region.gateDown) return { kind: 'gate', target: region.gateDown };
    return null;
  }
  // The quest is done: carry it home.
  if (world.current === 0) {
    const shrine = region.features.find((f) => f.kind === 'shrine');
    if (shrine) return { kind: 'feature', target: shrine };
    return null;
  }
  if (region.gateUp) return { kind: 'gate', target: region.gateUp };
  return null;
}

function weaponDamage(world) {
  return WEAPONS[world.player.weapon].damage;
}

/** True when a straight shot from the player to (tx, ty) has no rock in the way. */
function hasClearShot(world, tx, ty) {
  const p = world.player;
  const dx = Math.sign(tx - p.x);
  const dy = Math.sign(ty - p.y);
  let x = p.x;
  let y = p.y;
  while (x !== tx || y !== ty) {
    x += dx;
    y += dy;
    if (x === tx && y === ty) return true;
    const tile = world.tileAt(x, y);
    if (tile === '#' || tile === '^' || tile === 'G') return false;
  }
  return true;
}

/** The most dangerous foe in range of the equipped ranged weapon, if any. */
function rangedTarget(world) {
  const p = world.player;
  const weapon = WEAPONS[p.weapon];
  if (weapon.range <= 1) return null;
  if (p.weapon === 'bow' && p.arrows <= 0) return null;
  const region = regionOf(world);
  const danger = { beast: 5, brute: 4, spitter: 3, wolf: 2, wisp: 1 };
  let best = null;
  let bestScore = -1;
  for (const e of region.enemies) {
    const d = chebyshev(e.x, e.y, p.x, p.y);
    if (d < 2 || d > weapon.range) continue;
    // Ranged weapons fire along a straight line (8 directions).
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    if (dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy)) continue;
    if (!hasClearShot(world, e.x, e.y)) continue;
    const score = danger[e.type] * 10 - d;
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

/** The best weapon for the situation: the hardest-hitting melee weapon
 * (axe or spear, 2 damage) for a foe beside you, the bow for one at range.
 * The bow is a poor melee weapon — a pilot that keeps it wielded after
 * picking it up trades 2 damage a swing for 1 and dies to brutes. */
function chooseWeapon(world) {
  const p = world.player;
  const adjacent = enemyNear(world, 1);
  if (adjacent.length > 0) {
    const melee = ['axe', 'spear', 'dagger', 'torch'].filter((id) => p.weapons[id]);
    melee.sort((a, b) => WEAPONS[b].damage - WEAPONS[a].damage);
    return melee[0] || p.weapon;
  }
  const shot = rangedTarget(world);
  if (shot) {
    if (p.weapons.bow && p.arrows > 0) return 'bow';
    if (p.weapons.spear) return 'spear';
  }
  return p.weapon;
}

/**
 * One careful turn. Fights it can win, flees fights it cannot, uses herbs and
 * smoke, shoots from range where the line is clear, and walks to the objective
 * by the cheapest safe path. When the way is blocked by a foe, it goes and
 * clears the blocker instead of waiting at a wall.
 */
function carefulAction(world, caution) {
  const p = world.player;
  const region = regionOf(world);
  const adjacent = enemyNear(world, 1);
  const healAt = caution === 'high' ? 7 : 6;

  if (p.hp <= healAt && p.herbs > 0) return { type: 'herb' };
  const best = chooseWeapon(world);
  if (best !== p.weapon) return { type: 'equip', weapon: best };
  if (adjacent.length > 0) {
    // Deal with the most dangerous neighbour first, not the weakest: a
    // brute standing beside you hits for 2 while you waste a turn on a wisp.
    const dangerRank = { beast: 5, brute: 4, spitter: 3, wolf: 2, wisp: 1 };
    const threat = [...adjacent].sort((a, b) => dangerRank[b.type] - dangerRank[a.type])[0];
    const weakest = [...adjacent].sort((a, b) => a.hp - b.hp)[0];
    const canKillThreat = threat.hp <= weaponDamage(world);
    const canKillWeakest = weakest.hp <= weaponDamage(world);
    const bigNear = threat.type === 'brute' || threat.type === 'beast';
    if (bigNear && !canKillThreat) {
      // A brute or the beast beside you, and one swing will not drop it:
      // step back and shoot it from range instead of trading blows.
      const shot = rangedTarget(world);
      if (shot) return { type: 'ranged', dx: Math.sign(shot.x - p.x), dy: Math.sign(shot.y - p.y) };
    }
    if (canKillThreat) {
      return { type: 'move', dx: threat.x - p.x, dy: threat.y - p.y, sprint: false };
    }
    if (canKillWeakest || p.hp >= 6) {
      return { type: 'move', dx: weakest.x - p.x, dy: weakest.y - p.y, sprint: false };
    }
    if (adjacent.length >= 2 && p.smoke > 0) return { type: 'smoke' };
    // Flee: the step that puts the most distance between you and the foes.
    let best = null;
    let bestScore = -Infinity;
    for (const t of neighbours(p.x, p.y)) {
      if (!world.isWalkable(t.x, t.y, false)) continue;
      const nearest = Math.min(...region.enemies.map((e) => chebyshev(t.x, t.y, e.x, e.y)));
      const toward = objective(world);
      const goalDist = toward ? chebyshev(t.x, t.y, toward.target.x, toward.target.y) : 0;
      const score = nearest * 3 - goalDist;
      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
    }
    if (best) return { type: 'move', dx: best.x - p.x, dy: best.y - p.y, sprint: false };
    return { type: 'wait' };
  }
  // Shoot from range when the line is clear: brutes are slow, so kiting wins.
  const shot = rangedTarget(world);
  if (shot) {
    return { type: 'ranged', dx: Math.sign(shot.x - p.x), dy: Math.sign(shot.y - p.y) };
  }
  const goal = objective(world);
  if (!goal) return { type: 'wait' };
  let path = null;
  if (goal.kind === 'gate') {
    path = pathTo(world, (x, y) => x === goal.target.x && y === goal.target.y);
  } else {
    path = pathTo(world, adjacentGoal(goal.target));
  }
  if (path && path.length > 0) {
    const step = path[0];
    return { type: 'move', dx: step.x - p.x, dy: step.y - p.y, sprint: false };
  }
  if (path && path.length === 0) {
    // Already beside it: step onto it (a bump interacts) — or wait at a gate.
    if (goal.kind === 'gate') return { type: 'wait' };
    return { type: 'move', dx: goal.target.x - p.x, dy: goal.target.y - p.y, sprint: false };
  }
  // No path to the objective: a foe is standing in the only way through.
  // Go and clear the nearest blocker.
  if (region.enemies.length > 0) {
    let nearest = region.enemies[0];
    let best = chebyshev(p.x, p.y, nearest.x, nearest.y);
    for (const e of region.enemies) {
      const d = chebyshev(p.x, p.y, e.x, e.y);
      if (d < best) {
        best = d;
        nearest = e;
      }
    }
    const toFoe = pathTo(world, adjacentGoal(nearest));
    if (toFoe && toFoe.length > 0) {
      const step = toFoe[0];
      return { type: 'move', dx: step.x - p.x, dy: step.y - p.y, sprint: false };
    }
  }
  return { type: 'wait' };
}

/** One reckless turn: charge the nearest foe, never heal, never flee. */
function recklessAction(world) {
  const p = world.player;
  const region = regionOf(world);
  const adjacent = enemyNear(world, 1);
  if (adjacent.length > 0) {
    const foe = adjacent[0];
    return { type: 'move', dx: foe.x - p.x, dy: foe.y - p.y, sprint: false };
  }
  const nearestEnemy = () => {
    if (region.enemies.length === 0) return null;
    let nearest = region.enemies[0];
    let best = chebyshev(p.x, p.y, nearest.x, nearest.y);
    for (const e of region.enemies) {
      const d = chebyshev(p.x, p.y, e.x, e.y);
      if (d < best) {
        best = d;
        nearest = e;
      }
    }
    return nearest;
  };
  const foe = nearestEnemy();
  if (foe) {
    const path = pathTo(world, adjacentGoal(foe));
    if (path && path.length > 0) {
      const step = path[0];
      return { type: 'move', dx: step.x - p.x, dy: step.y - p.y, sprint: false };
    }
    // No path to the foe: charge at it greedily anyway — a reckless pilot
    // never stands still.
    let best = null;
    let bestDist = chebyshev(p.x, p.y, foe.x, foe.y);
    for (const t of neighbours(p.x, p.y)) {
      if (!world.isWalkable(t.x, t.y, false)) continue;
      const d = chebyshev(t.x, t.y, foe.x, foe.y);
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    if (best) return { type: 'move', dx: best.x - p.x, dy: best.y - p.y, sprint: false };
  }
  // No foes left here: push on through the gate. A reckless pilot does not
  // stop for gear — it wants the next fight. (It must not use objective(),
  // which prioritises uncollected gear and would leave it waiting.)
  const gate = world.returning ? region.gateUp : region.gateDown;
  if (gate) {
    const path = pathTo(world, (x, y) => x === gate.x && y === gate.y);
    if (path && path.length > 0) {
      const step = path[0];
      return { type: 'move', dx: step.x - p.x, dy: step.y - p.y, sprint: false };
    }
  }
  return { type: 'wait' };
}

function runPilot(world, pilot, maxTurns, stopWhen) {
  for (let turn = 0; turn < maxTurns; turn += 1) {
    if (world.state !== 'play') return world.state;
    if (stopWhen && stopWhen(world)) return 'stopped';
    const action = pilot === 'reckless' ? recklessAction(world) : carefulAction(world, pilot);
    // The pilot drives the same entry point the keyboard does.
    playerAct(world, action);
  }
  return world.state;
}

/** Play a whole run with one pilot until it ends (win or death). Test helper. */
export function playUntilEnd(world, pilot, maxTurns = 10000) {
  return runPilot(world, pilot, maxTurns, null);
}

/**
 * Set `world` to the named scene (start, play, return or end) and return the
 * screen to draw. The world is reset first, so every scene starts from the
 * same seed.
 */
export function stageShot(name, world) {
  world.reset();
  world.reset();
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    world.state = 'title';
    return { screen: 'title' };
  }
  world.state = 'play';
  if (name === 'play') {
    for (const caution of ['normal', 'high', 'high']) {
      world.reset();
      world.state = 'play';
      const result = runPilot(world, caution, 500, (w) => {
        if (w.current < 2) return false;
        if (Object.keys(w.player.gear).length < 2) return false;
        return enemyNear(w, 2).length > 0;
      });
      if (result === 'stopped' || world.state === 'play') return { screen: 'play' };
    }
    return { screen: 'play' };
  }
  if (name === 'return') {
    for (const caution of ['normal', 'high', 'high']) {
      world.reset();
      world.state = 'play';
      const result = runPilot(world, caution, 3000, (w) => w.returning && w.current <= 5);
      if (result === 'stopped') return { screen: 'play' };
      if (world.returning && world.state === 'play') return { screen: 'play' };
    }
    return { screen: 'play' };
  }
  // end: the reckless pilot charges everything and never heals. It always dies.
  runPilot(world, 'reckless', 20000, null);
  return { screen: world.state === 'over' ? 'over' : 'play' };
}
