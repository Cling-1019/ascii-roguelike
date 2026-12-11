// What a turn does: the player's action, then the enemies, then the mountain
// itself (wind, poison). A turn is one keypress. Bumping an enemy attacks it;
// walking onto a gate changes region; gear is picked up by walking over it.

import { WEAPONS, ENEMIES, PLAYER } from './config.js';
import { chebyshev } from './random.js';
import { neighbours } from './path.js';

function enemyAt(world, x, y) {
  const region = world.regionAt(world.current);
  return region.enemies.find((e) => e.x === x && e.y === y) || null;
}

function featureAt(world, x, y) {
  const region = world.regionAt(world.current);
  return region.features.find((f) => f.x === x && f.y === y) || null;
}

function itemAt(world, x, y) {
  const region = world.regionAt(world.current);
  return region.items.find((i) => i.x === x && i.y === y) || null;
}

function damagePlayer(world, amount, verb, noun) {
  const p = world.player;
  p.hp -= amount;
  world.lastDamage = verb;
  world.addLog(`${verb} — ${amount} damage. (${Math.max(0, p.hp)}/${p.maxHp} HP)`);
  if (p.hp <= 0) {
    p.hp = 0;
    world.state = 'over';
    world.outcome = { kind: 'dead', cause: noun };
  }
}

function damageEnemy(world, enemy, amount, source) {
  enemy.hp -= amount;
  if (enemy.hp > 0) {
    world.addLog(`You hit the ${enemy.name.toLowerCase()} (${enemy.hp}/${enemy.maxHp}).`);
    return false;
  }
  const region = world.regionAt(world.current);
  region.enemies = region.enemies.filter((e) => e !== enemy);
  world.kills += 1;
  world.addLog(`You slew the ${enemy.name.toLowerCase()}! (${source})`);
  if (enemy.type === 'beast' && !world.questDone) {
    world.questDone = true;
    world.addLog('The Beast is dead. The pass is yours — carry the news home.');
    world.applyReturnChange();
  }
  return true;
}

function pickupAt(world) {
  const p = world.player;
  const region = world.regionAt(world.current);
  const item = itemAt(world, p.x, p.y);
  if (!item) return;
  region.items = region.items.filter((i) => i !== item);
  if (item.kind === 'gear') {
    p.gear[item.id] = true;
    const names = { cloak: 'Warm Cloak', torch: 'Torch', spear: 'Spear', lantern: 'Lantern', bow: 'Bow', hammer: 'Stone Hammer', key: 'Iron Key', axe: "Woodsman's Axe", boots: 'Stout Boots' };
    world.addLog(`Picked up ${names[item.id]}.`);
    if (item.id === 'spear' || item.id === 'bow' || item.id === 'axe' || item.id === 'torch') {
      p.weapons[item.id] = true;
      p.weapon = item.id;
      world.addLog(`You wield the ${names[item.id]}.`);
    }
  } else if (item.kind === 'consumable') {
    if (item.id === 'herb') {
      p.herbs += 1;
      world.addLog('Picked up healing herbs. (press H to use)');
    } else if (item.id === 'smoke') {
      p.smoke += 1;
      world.addLog('Picked up a smoke bomb. (press B to use)');
    } else if (item.id === 'arrows') {
      p.arrows += 6;
      world.addLog('Picked up 6 arrows.');
    }
  }
}

function interact(world, feature) {
  const p = world.player;
  if (feature.kind === 'hermit') {
    if (!world.clue) {
      world.clue = world.clueText();
      world.addLog(`The hermit speaks: "${world.clue}"`);
    } else {
      world.addLog('The hermit nods. "The ninth hollow. Mind the gate, mind the wind."');
    }
    return true;
  }
  if (feature.kind === 'shrine') {
    if (world.questDone && world.returning) {
      world.questComplete = true;
      world.state = 'over';
      world.outcome = { kind: 'won' };
      world.addLog('You lay the quest to rest at the shrine. The pass is yours.');
    } else if (world.questDone) {
      world.addLog('The shrine waits. The quest is done — but you are not home yet.');
    } else {
      world.addLog('The shrine is cold. The quest lies ahead, in the ninth hollow.');
    }
    return true;
  }
  if (feature.kind === 'relic') {
    const region = world.regionAt(world.current);
    region.features = region.features.filter((f) => f !== feature);
    world.questDone = true;
    world.addLog('You lift the Lost Relic. It is warm, and heavy with the mountain.');
    world.applyReturnChange();
    return true;
  }
  if (feature.kind === 'idol') {
    if (p.gear.hammer) {
      const region = world.regionAt(world.current);
      region.features = region.features.filter((f) => f !== feature);
      world.questDone = true;
      world.addLog('The hammer falls. The idol splits, and the curse lifts like smoke.');
      world.applyReturnChange();
    } else {
      world.addLog('The idol will not break bare-handed. The stone hammer waits in the Ironworks.');
    }
    return true;
  }
  return false;
}

function meleeAttack(world, enemy) {
  const p = world.player;
  const weapon = WEAPONS[p.weapon];
  let damage = weapon.damage;
  if (enemy.type === 'wisp' && weapon.vsWisp) damage += weapon.vsWisp;
  return damageEnemy(world, enemy, damage, weapon.name);
}

function rangedAttack(world, dx, dy) {
  const p = world.player;
  const weapon = WEAPONS[p.weapon];
  if (weapon.range <= 1) {
    world.addLog(`The ${weapon.name.toLowerCase()} has no reach — press 2 for the spear, 3 for the bow.`);
    return false; // no turn spent
  }
  if (p.weapon === 'bow') {
    if (p.arrows <= 0) {
      world.addLog('No arrows left. Find more in the pass.');
      return false;
    }
    p.arrows -= 1;
  }
  // Walk the ray: the first enemy in the line, inside the range, is hit.
  let x = p.x;
  let y = p.y;
  for (let step = 1; step <= weapon.range; step += 1) {
    x += dx;
    y += dy;
    const tile = world.tileAt(x, y);
    if (tile === '#' || tile === '^' || tile === 'G') {
      world.addLog(`Your ${weapon.name.toLowerCase()} shot thuds into rock.`);
      return true;
    }
    const enemy = enemyAt(world, x, y);
    if (enemy) {
      damageEnemy(world, enemy, weapon.damage, weapon.name);
      return true;
    }
  }
  world.addLog(`Your ${weapon.name.toLowerCase()} shot finds only wind.`);
  return true;
}

function tryMove(world, dx, dy, sprint) {
  const p = world.player;
  const region = world.regionAt(world.current);
  const nx = p.x + dx;
  const ny = p.y + dy;
  const enemy = enemyAt(world, nx, ny);
  if (enemy) {
    meleeAttack(world, enemy);
    world.waits = 0;
    return { moved: false, changedRegion: false, bumped: true };
  }
  const feature = featureAt(world, nx, ny);
  if (feature) {
    interact(world, feature);
    world.waits = 0;
    return { moved: false, changedRegion: false, bumped: true };
  }
  if (!world.isWalkable(nx, ny, false)) {
    const tile = world.tileAt(nx, ny);
    if (tile === 'G') world.addLog('The iron gate is locked. Its key, or the side passage, will open the way.');
    return { moved: false, changedRegion: false, bumped: false };
  }
  // Sprint: a second tile in the same direction, if it is open.
  let steps = 1;
  if (sprint && p.stamina > 0) {
    const nx2 = nx + dx;
    const ny2 = ny + dy;
    if (world.isWalkable(nx2, ny2, false) && !enemyAt(world, nx2, ny2) && !featureAt(world, nx2, ny2)) {
      steps = 2;
      p.stamina -= 1;
      world.noise = 6;
    }
  }
  p.x = nx + dx * (steps - 1);
  p.y = ny + dy * (steps - 1);
  world.waits = 0;
  pickupAt(world);
  const tile = world.tileAt(p.x, p.y);
  if (tile === '>') {
    world.enterRegion(world.current + 1, 'down');
    pickupAt(world);
    return { moved: true, changedRegion: true };
  }
  if (tile === '<') {
    world.enterRegion(world.current - 1, 'up');
    pickupAt(world);
    return { moved: true, changedRegion: true };
  }
  return { moved: true, changedRegion: false };
}

function enemyStep(world, enemy) {
  const p = world.player;
  const region = world.regionAt(world.current);
  const dist = chebyshev(enemy.x, enemy.y, p.x, p.y);
  const sense = Math.max(ENEMIES[enemy.type].sense, world.noise || 0);
  if (enemy.confused > 0) {
    enemy.confused -= 1;
    const options = neighbours(enemy.x, enemy.y).filter((t) => world.isWalkable(t.x, t.y, true) && !enemyAt(world, t.x, t.y));
    if (options.length > 0) {
      const pick = options[Math.floor(world.rng.next() * options.length)];
      enemy.x = pick.x;
      enemy.y = pick.y;
    }
    return;
  }
  if (enemy.type === 'brute') {
    enemy.skip = !enemy.skip;
    if (enemy.skip) return; // brutes move every other turn: slow, but they hit hard
  }
  if (dist <= 1) {
    // Adjacent: attack. Wolves hunt in a pack — three or more beside you
    // hit harder. A lone wolf or a pair is a fair fight.
    let damage = ENEMIES[enemy.type].damage;
    if (enemy.type === 'wolf') {
      const pack = region.enemies.filter((e) => e.type === 'wolf' && chebyshev(e.x, e.y, p.x, p.y) <= 1).length;
      if (pack >= 3) damage += 1;
    }
    const noun = enemy.type === 'beast' ? 'the Beast' : `a ${enemy.name.toLowerCase()}`;
    const subject = enemy.type === 'beast' ? 'The Beast' : `The ${enemy.name.toLowerCase()}`;
    damagePlayer(world, damage, `${subject} hits you`, noun);
    return;
  }
  if (enemy.type === 'spitter') {
    if (dist <= ENEMIES.spitter.ranged && world.tileAt(enemy.x, enemy.y) !== '#') {
      // Ranged shot, needs a clear line.
      let blocked = false;
      let x = enemy.x;
      let y = enemy.y;
      const sx = Math.sign(p.x - enemy.x);
      const sy = Math.sign(p.y - enemy.y);
      for (let i = 1; i < dist; i += 1) {
        x += sx;
        y += sy;
        const t = world.tileAt(x, y);
        if (t === '#' || t === '^' || t === 'G') {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        damagePlayer(world, ENEMIES.spitter.damage, 'The spitter spits venom', 'a spitter');
        return;
      }
    }
    if (dist > ENEMIES.spitter.ranged && dist <= sense) {
      moveToward(world, enemy, p.x, p.y);
    }
    return;
  }
  if (enemy.type === 'wisp') {
    // Wisps drift; they only chase when you are close.
    if (dist <= 4) moveToward(world, enemy, p.x, p.y);
    else {
      const options = neighbours(enemy.x, enemy.y).filter((t) => world.isWalkable(t.x, t.y, true) && !enemyAt(world, t.x, t.y));
      if (options.length > 0) {
        const pick = options[Math.floor(world.rng.next() * options.length)];
        enemy.x = pick.x;
        enemy.y = pick.y;
      }
    }
    return;
  }
  if (dist <= sense) moveToward(world, enemy, p.x, p.y);
}

function moveToward(world, enemy, tx, ty) {
  const options = neighbours(enemy.x, enemy.y)
    .filter((t) => world.isWalkable(t.x, t.y, true) && !enemyAt(world, t.x, t.y) && !(world.player.x === t.x && world.player.y === t.y));
  if (options.length === 0) return;
  let best = options[0];
  let bestDist = chebyshev(best.x, best.y, tx, ty);
  for (const t of options) {
    const d = chebyshev(t.x, t.y, tx, ty);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  enemy.x = best.x;
  enemy.y = best.y;
}

function enemiesAct(world) {
  const region = world.regionAt(world.current);
  const snapshot = [...region.enemies];
  for (const enemy of snapshot) {
    if (world.state !== 'play') return;
    if (!region.enemies.includes(enemy)) continue; // it died mid-round
    enemyStep(world, enemy);
  }
  world.noise = 0;
}

function hazards(world) {
  const p = world.player;
  const region = world.regionAt(world.current);
  const tile = world.tileAt(p.x, p.y);
  if (region.hazard === 'gale' && tile === '≈' && !p.gear.cloak) {
    damagePlayer(world, 1, 'The howling gale bites you', 'the howling gale');
  }
  if (region.hazard === 'poison' && tile === '%' && !p.gear.boots) {
    damagePlayer(world, 2, 'The poisoned spring burns you', 'the poisoned spring');
  }
}

function endTurn(world, changedRegion) {
  world.turns += 1;
  const p = world.player;
  if (p.stamina < p.maxStamina) p.stamina += 1;
  if (changedRegion) {
    world.computeVisible();
    return; // stepping through a gate, the new region's hunters get no free turn
  }
  enemiesAct(world);
  if (world.state === 'play') hazards(world);
  world.computeVisible();
}

/**
 * One player action. `action` is { type: 'move', dx, dy, sprint } |
 * { type: 'wait' } | { type: 'ranged', dx, dy } | { type: 'herb' } |
 * { type: 'smoke' } | { type: 'equip', weapon } | { type: 'restart' }.
 * Equip is free; everything else that does something costs a turn.
 */
export function playerAct(world, action) {
  if (world.state === 'over') {
    if (action.type === 'restart') world.reset();
    return;
  }
  if (world.state !== 'play') return;
  const p = world.player;
  if (action.type === 'equip') {
    if (!p.weapons[action.weapon]) {
      world.addLog(`You do not carry that weapon yet.`);
      return;
    }
    if (p.weapon !== action.weapon) {
      p.weapon = action.weapon;
      world.addLog(`You wield the ${WEAPONS[action.weapon].name.toLowerCase()}.`);
    }
    return; // switching weapons is free
  }
  if (action.type === 'herb') {
    if (p.herbs <= 0) {
      world.addLog('No herbs left.');
      return;
    }
    if (p.hp >= p.maxHp) {
      world.addLog('You are already hale.');
      return;
    }
    p.herbs -= 1;
    p.hp = Math.min(p.maxHp, p.hp + 6);
    world.addLog(`You chew the herbs. (+6 HP, now ${p.hp}/${p.maxHp})`);
    world.waits = 0;
    endTurn(world, false);
    return;
  }
  if (action.type === 'smoke') {
    if (p.smoke <= 0) {
      world.addLog('No smoke bombs left.');
      return;
    }
    p.smoke -= 1;
    const region = world.regionAt(world.current);
    let caught = 0;
    for (const e of region.enemies) {
      if (chebyshev(e.x, e.y, p.x, p.y) <= 4) {
        e.confused = 3;
        caught += 1;
      }
    }
    world.addLog(caught > 0 ? `Smoke! ${caught} ${caught === 1 ? 'foe loses' : 'foes lose'} your trail.` : 'Smoke blooms — but no foe is near enough to lose you.');
    world.waits = 0;
    endTurn(world, false);
    return;
  }
  if (action.type === 'wait') {
    world.waits += 1;
    if (world.waits > 0 && world.waits % 2 === 0 && p.hp < p.maxHp) {
      p.hp += 1;
      world.addLog(`You catch your breath. (+1 HP, now ${p.hp}/${p.maxHp})`);
    } else {
      world.addLog('You wait, listening to the mountain.');
    }
    endTurn(world, false);
    return;
  }
  if (action.type === 'ranged') {
    const spent = rangedAttack(world, action.dx, action.dy);
    if (spent) {
      world.waits = 0;
      endTurn(world, false);
    }
    return;
  }
  if (action.type === 'move') {
    const result = tryMove(world, action.dx, action.dy, action.sprint);
    if (result.moved) endTurn(world, result.changedRegion);
    else if (result.bumped && world.state === 'play') {
      // Bumping a foe or a feature still passes the turn; walking into a
      // wall does not.
      endTurn(world, false);
    }
    return;
  }
}
