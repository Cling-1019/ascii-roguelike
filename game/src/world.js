// The mountain pass: nine seeded regions, one quest per seed, gear that gates
// danger, and a pass that changes when you turn back through it. This module owns
// generation, the world state and what the player can see. Combat lives in
// combat.js; rendering lives in render.js.

import { MAP, REGIONS, QUESTS, GEAR, ENEMIES, PLAYER } from './config.js';
import { createRandom, chebyshev } from './random.js';

const WALL = '#';
const FLOOR = '.';
const SCREE = ',';
const WATER = '~';
const PILLAR = '^';
const GATE_DOWN = '>';
const GATE_UP = '<';
const IRON_GATE = 'G';
const POISON = '%';
const GALE = '≈';

function makeGrid() {
  const grid = [];
  for (let y = 0; y < MAP.height; y += 1) grid.push(new Array(MAP.width).fill(WALL));
  return grid;
}

function carveRoom(grid, room) {
  for (let y = room.y; y < room.y + room.h; y += 1) {
    for (let x = room.x; x < room.x + room.w; x += 1) grid[y][x] = FLOOR;
  }
}

function carveCorridor(grid, x0, y0, x1, y1, record) {
  let x = x0;
  let y = y0;
  const step = (nx, ny) => {
    grid[ny][nx] = FLOOR;
    if (record) record.push({ x: nx, y: ny });
  };
  while (x !== x1) {
    x += x1 > x ? 1 : -1;
    step(x, y);
  }
  while (y !== y1) {
    y += y1 > y ? 1 : -1;
    step(x, y);
  }
}

function roomsOverlap(a, b) {
  return a.x < b.x + b.w + 2 && a.x + a.w + 2 > b.x && a.y < b.y + b.h + 2 && a.y + a.h + 2 > b.y;
}

function randomFloor(rng, grid, avoid) {
  for (let tries = 0; tries < 400; tries += 1) {
    const x = rng.int(1, MAP.width - 2);
    const y = rng.int(1, MAP.height - 2);
    if (grid[y][x] !== FLOOR && grid[y][x] !== SCREE) continue;
    if (avoid && avoid.some((p) => chebyshev(p.x, p.y, x, y) < 3)) continue;
    return { x, y };
  }
  return null;
}

/** True when (x, y) lies inside one of the region's rooms (not a corridor). */
function inRoom(rooms, x, y) {
  return rooms.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

/** A random floor tile inside a room, or null. Corridors stay clear so that
 * nothing the player must reach — gear, a foe it must clear — can be sealed
 * off by a single body standing in a one-tile passage. */
function randomFloorInRoom(rng, grid, rooms, avoid) {
  for (let tries = 0; tries < 400; tries += 1) {
    const p = randomFloor(rng, grid, avoid);
    if (p && inRoom(rooms, p.x, p.y)) return p;
  }
  return null;
}

/**
 * Flood-fill from (sx, sy) over tiles the player can ever walk on. Returns
 * the set of reachable "x,y" keys. The iron gate counts as passable here:
 * it opens with its key, and the side passage goes around it.
 */
function floodFill(grid, sx, sy) {
  const seen = new Set([`${sx},${sy}`]);
  const queue = [[sx, sy]];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP.width || ny >= MAP.height) continue;
      if (seen.has(`${nx},${ny}`)) continue;
      const t = grid[ny][nx];
      if (t === WALL || t === PILLAR || t === WATER) continue;
      if (dx !== 0 && dy !== 0) {
        const a = grid[y][nx];
        const b = grid[ny][x];
        if (a === WALL || a === PILLAR || a === WATER || b === WALL || b === PILLAR || b === WATER) continue;
      }
      seen.add(`${nx},${ny}`);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

function losClear(grid, x0, y0, x1, y1) {
  // Bresenham: true when no opaque tile stands between the two points.
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    if (!(x === x0 && y === y0) && !(x === x1 && y === y1)) {
      const t = grid[y][x];
      if (t === WALL || t === PILLAR || t === IRON_GATE) return false;
    }
    if (x === x1 && y === y1) return true;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

export function createWorld(seed) {
  let rng = createRandom(seed);
  let quest = QUESTS[seed % QUESTS.length];
  const world = {
    seed,
    rng,
    quest,
    questDone: false, // the objective (relic / idol / beast) is settled
    questComplete: false, // and the player has carried it home to the shrine
    returning: false,
    regions: new Array(9).fill(null),
    current: 0,
    turns: 0,
    kills: 0,
    waits: 0,
    clue: null,
    log: [],
    state: 'title',
    outcome: null, // { kind: 'dead'|'won', cause }
    player: {
      x: 0, y: 0, hp: PLAYER.maxHp, maxHp: PLAYER.maxHp,
      stamina: PLAYER.maxStamina, maxStamina: PLAYER.maxStamina,
      weapon: 'dagger',
      herbs: 1, smoke: 0, arrows: 0,
      gear: {}, // cloak, torch, spear, lantern, bow, hammer, key, axe, boots
      weapons: { dagger: true },
    },
  };

  function addLog(message) {
    world.log.push(message);
    if (world.log.length > 5) world.log.shift();
  }

  function gearForRegion(index) {
    return Object.entries(GEAR)
      .filter(([, g]) => g.found === index)
      .map(([id]) => id);
  }

  function generateRegion(index) {
    const region = {
      index,
      name: REGIONS[index].name,
      hazard: REGIONS[index].hazard,
      grid: makeGrid(),
      rooms: [],
      explored: [],
      visible: new Set(),
      enemies: [],
      items: [],
      features: [],
      mainCorridor: [], // the corridor the rockfall will block on the way back
      gateUp: null,
      gateDown: null,
      ironGate: null,
    };
    for (let y = 0; y < MAP.height; y += 1) region.explored.push(new Array(MAP.width).fill(false));

    // Rooms: 4, non-overlapping, spread across the map.
    let guard = 0;
    while (region.rooms.length < 4 && guard < 200) {
      guard += 1;
      const room = {
        x: rng.int(2, MAP.width - 16),
        y: rng.int(2, MAP.height - 9),
        w: rng.int(6, 14),
        h: rng.int(4, 7),
      };
      if (room.x + room.w > MAP.width - 2 || room.y + room.h > MAP.height - 2) continue;
      if (region.rooms.some((r) => roomsOverlap(r, room))) continue;
      region.rooms.push(room);
      carveRoom(region.grid, room);
    }
    region.rooms.sort((a, b) => a.x - b.x);
    if (region.rooms.length < 2) {
      // A degenerate roll: fall back to two fixed rooms so the region still plays.
      region.rooms = [
        { x: 3, y: 3, w: 12, h: 6 },
        { x: MAP.width - 16, y: MAP.height - 10, w: 12, h: 6 },
      ];
      region.rooms.forEach((r) => carveRoom(region.grid, r));
    }

    // Corridors between rooms, in x order; the middle one is the "main" route.
    for (let i = 0; i < region.rooms.length - 1; i += 1) {
      const a = region.rooms[i];
      const b = region.rooms[i + 1];
      const ax = a.x + Math.floor(a.w / 2);
      const ay = a.y + Math.floor(a.h / 2);
      const bx = b.x + Math.floor(b.w / 2);
      const by = b.y + Math.floor(b.h / 2);
      const record = i === 1 ? region.mainCorridor : null;
      carveCorridor(region.grid, ax, ay, bx, by, record);
    }
    // A back way along the bottom, so the region is never a dead end: the
    // rockfall on the way back blocks the main corridor, never the region.
    const first = region.rooms[0];
    const last = region.rooms[region.rooms.length - 1];
    carveCorridor(
      region.grid,
      first.x + Math.floor(first.w / 2), first.y + first.h - 1,
      last.x + Math.floor(last.w / 2), MAP.height - 3,
    );
    carveCorridor(
      region.grid,
      last.x + Math.floor(last.w / 2), MAP.height - 3,
      last.x + Math.floor(last.w / 2), last.y + Math.floor(last.h / 2),
    );

    // Pillars, water, scree: texture that also makes positioning matter.
    // Pillars and water stay inside rooms: a single one landing in a
    // one-tile corridor would seal the region off entirely.
    const pillarCount = rng.int(2, 4);
    for (let i = 0; i < pillarCount; i += 1) {
      const p = randomFloor(rng, region.grid);
      if (p && inRoom(region.rooms, p.x, p.y)) region.grid[p.y][p.x] = PILLAR;
    }
    const pools = rng.int(0, 2);
    for (let i = 0; i < pools; i += 1) {
      const p = randomFloor(rng, region.grid);
      if (!p || !inRoom(region.rooms, p.x, p.y)) continue;
      region.grid[p.y][p.x] = WATER;
      if (region.grid[p.y][p.x + 1] === FLOOR) region.grid[p.y][p.x + 1] = WATER;
    }
    for (let i = 0; i < 40; i += 1) {
      const p = randomFloor(rng, region.grid);
      if (p) region.grid[p.y][p.x] = SCREE;
    }

    // Gates: up in the first room, down in the last.
    const upRoom = region.rooms[0];
    const downRoom = region.rooms[region.rooms.length - 1];
    if (index > 0) {
      const gx = upRoom.x + 1;
      const gy = upRoom.y + 1;
      region.grid[gy][gx] = GATE_UP;
      region.gateUp = { x: gx, y: gy };
    }
    if (index < 8) {
      const gx = downRoom.x + downRoom.w - 2;
      const gy = downRoom.y + downRoom.h - 2;
      region.grid[gy][gx] = GATE_DOWN;
      region.gateDown = { x: gx, y: gy };
    }

    // The hazards, each with its fair price and its way around.
    if (region.hazard === 'gale') {
      // A band of wind across the middle of the region: it must be crossed.
      for (let y = 9; y <= 13; y += 1) {
        for (let x = 1; x < MAP.width - 1; x += 1) {
          if (region.grid[y][x] === FLOOR) region.grid[y][x] = GALE;
        }
      }
    }
    if (region.hazard === 'poison') {
      for (let i = 0; i < 9; i += 1) {
        const p = randomFloor(rng, region.grid);
        if (p) region.grid[p.y][p.x] = POISON;
      }
    }
    if (region.hazard === 'gate') {
      // The iron gate sits on the corridor into the last room; a side passage
      // runs around it, guarded, so the key is a shortcut, never a dead end.
      const mid = region.mainCorridor[Math.floor(region.mainCorridor.length / 2)];
      if (mid) {
        region.grid[mid.y][mid.x] = IRON_GATE;
        region.ironGate = { x: mid.x, y: mid.y };
        const side = [];
        carveCorridor(region.grid, mid.x - 3, mid.y, mid.x + 3, mid.y + 4, side);
        carveCorridor(region.grid, mid.x + 3, mid.y + 4, mid.x + 3, mid.y, side);
      }
    }

    // The shrine (region 1) and the hermit (region 2).
    if (index === 0) {
      const p = randomFloorInRoom(rng, region.grid, region.rooms, region.rooms.length ? [{ x: upRoom.x + 2, y: upRoom.y + 2 }] : null);
      region.features.push({ kind: 'shrine', glyph: 'O', name: 'Trailhead Shrine', x: p.x, y: p.y });
    }
    if (index === 1) {
      const room = region.rooms[1] || region.rooms[0];
      const p = { x: room.x + 2, y: room.y + 1 };
      region.features.push({ kind: 'hermit', glyph: 'H', name: 'Old Hermit', x: p.x, y: p.y });
    }

    // The quest's target, in the last room of the ninth region.
    if (index === 8) {
      const room = region.rooms[region.rooms.length - 1];
      const tx = room.x + Math.floor(room.w / 2);
      const ty = room.y + Math.floor(room.h / 2);
      if (quest.target === 'relic') {
        region.features.push({ kind: 'relic', glyph: '◆', name: 'The Lost Relic', x: tx, y: ty });
      } else if (quest.target === 'idol') {
        region.features.push({ kind: 'idol', glyph: '☠', name: 'The Cursed Idol', x: tx, y: ty });
      }
    }

    // Gear for this region, in the treasure room (the second room).
    const treasure = region.rooms[1] || region.rooms[0];
    for (const gearId of gearForRegion(index)) {
      if (gearId === 'hammer' && quest.target !== 'idol') continue;
      const p = randomFloorInRoom(rng, region.grid, region.rooms, [{ x: treasure.x + 2, y: treasure.y + 1 }]);
      if (!p) continue;
      region.items.push({ kind: 'gear', id: gearId, glyph: GEAR[gearId].glyph, x: p.x, y: p.y });
    }
    // Weapons that are not gear-gated sit with their region's gear.
    // Consumables, scattered.
    const consumables = [];
    if (index === 0) consumables.push('herb', 'herb');
    if (index === 1) consumables.push('herb');
    if (index === 2) consumables.push('smoke', 'herb');
    if (index === 3) consumables.push('herb');
    if (index === 4) consumables.push('arrows', 'arrows', 'herb');
    if (index === 5) consumables.push('herb', 'herb');
    if (index === 6) consumables.push('smoke', 'herb');
    if (index === 7) consumables.push('herb');
    if (index === 8) consumables.push('herb');
    for (const kind of consumables) {
      const p = randomFloor(rng, region.grid);
      if (!p) continue;
      const glyph = kind === 'herb' ? '+' : kind === 'smoke' ? '○' : '»';
      region.items.push({ kind: 'consumable', id: kind, glyph, x: p.x, y: p.y });
    }

    // Enemies, scaled to the region, kept away from the entry.
    const table = [
      [['wolf', 2]],
      [['wolf', 2], ['wisp', 1]],
      [['wolf', 2], ['wisp', 1]],
      [['wisp', 2], ['wolf', 1]],
      [['wisp', 2], ['spitter', 1]],
      [['spitter', 1], ['brute', 1], ['wisp', 1]],
      [['brute', 2], ['spitter', 1]],
      [['spitter', 2], ['brute', 1]],
      [['brute', 2], ['spitter', 1]],
    ];
    const entry = index > 0 ? region.gateUp : { x: upRoom.x + 2, y: upRoom.y + 2 };
    for (const [type, count] of table[index]) {
      for (let i = 0; i < count; i += 1) {
        const p = randomFloorInRoom(rng, region.grid, region.rooms, [entry]);
        if (!p) continue;
        region.enemies.push({
          type,
          name: ENEMIES[type].name,
          glyph: ENEMIES[type].glyph,
          x: p.x, y: p.y,
          hp: ENEMIES[type].hp, maxHp: ENEMIES[type].hp,
          confused: 0, skip: false,
        });
      }
    }
    if (index === 8) {
      // The beast dens in the last room, ringed by pillars for cover.
      const room = region.rooms[region.rooms.length - 1];
      const bx = room.x + Math.floor(room.w / 2);
      const by = room.y + 1;
      region.enemies.push({
        type: 'beast', name: ENEMIES.beast.name, glyph: ENEMIES.beast.glyph,
        x: bx, y: by, hp: ENEMIES.beast.hp, maxHp: ENEMIES.beast.hp,
        confused: 0, skip: false,
      });
    }
    // Safety net: no matter what the dice did, every room must be reachable
    // from the entrance. If a room's centre is cut off, carve a repair
    // corridor straight to it and re-check.
    const startPoint = region.gateUp || { x: region.rooms[0].x + 2, y: region.rooms[0].y + 2 };
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const seen = floodFill(region.grid, startPoint.x, startPoint.y);
      const stranded = region.rooms.filter((r) => {
        const cx = r.x + Math.floor(r.w / 2);
        const cy = r.y + Math.floor(r.h / 2);
        return !seen.has(`${cx},${cy}`);
      });
      if (stranded.length === 0) break;
      for (const r of stranded) {
        carveCorridor(region.grid, startPoint.x, startPoint.y,
          r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2), null);
      }
    }

    return region;
  }

  function regionAt(index) {
    if (!world.regions[index]) world.regions[index] = generateRegion(index);
    return world.regions[index];
  }

  function tileAt(x, y) {
    const region = regionAt(world.current);
    if (x < 0 || y < 0 || x >= MAP.width || y >= MAP.height) return WALL;
    return region.grid[y][x];
  }

  function isWalkable(x, y, forEnemy) {
    const t = tileAt(x, y);
    if (t === WALL || t === PILLAR || t === WATER) return false;
    if (t === IRON_GATE && !world.player.gear.key) return false;
    if (t === GATE_UP || t === GATE_DOWN) return true;
    const region = regionAt(world.current);
    // Features (shrine, hermit, relic, idol) are solid: you bump them to
    // interact, you never stand on them. Pathfinding must route around
    // them, or a pilot whose way to the gate runs through the shrine will
    // bump it forever without moving.
    if (region.features.some((f) => f.x === x && f.y === y)) return false;
    if (region.enemies.some((e) => e.x === x && e.y === y)) return false;
    if (!forEnemy && world.player.x === x && world.player.y === y) return false;
    return true;
  }

  function sightRadius() {
    const region = regionAt(world.current);
    if (region.hazard === 'dark' && !world.player.gear.lantern) return PLAYER.sightDark;
    if (world.player.gear.lantern) return PLAYER.sightLantern;
    if (world.player.gear.torch) return PLAYER.sight + 1;
    return PLAYER.sight;
  }

  function computeVisible() {
    const region = regionAt(world.current);
    const radius = sightRadius();
    const { x: px, y: py } = world.player;
    region.visible = new Set();
    for (let y = Math.max(0, py - radius); y <= Math.min(MAP.height - 1, py + radius); y += 1) {
      for (let x = Math.max(0, px - radius); x <= Math.min(MAP.width - 1, px + radius); x += 1) {
        if (chebyshev(px, py, x, y) > radius) continue;
        if (!losClear(region.grid, px, py, x, y)) continue;
        region.visible.add(`${x},${y}`);
        region.explored[y][x] = true;
      }
    }
  }

  function enterRegion(index, fromGate) {
    world.current = index;
    const region = regionAt(index);
    const p = world.player;
    if (fromGate === 'down' && region.gateUp) {
      p.x = region.gateUp.x;
      p.y = region.gateUp.y;
    } else if (fromGate === 'up' && region.gateDown) {
      p.x = region.gateDown.x;
      p.y = region.gateDown.y;
    } else {
      const room = region.rooms[0];
      p.x = room.x + 2;
      p.y = room.y + 2;
    }
    computeVisible();
    addLog(`Region ${index + 1} of 9 — ${region.name}.`);
    return region;
  }

  function clueText() {
    if (quest.target === 'relic') {
      return 'The relic sleeps in the ninth hollow, past the iron gate. The gale bites in the third — carry the warm cloak.';
    }
    if (quest.target === 'idol') {
      return 'The idol squats in the ninth hollow, and only the stone hammer breaks it. The gate wants its key; the spring wants boots.';
    }
    return 'The beast dens in the ninth hollow. Come with the axe and a full belly — it hits like a falling rock.';
  }

  function applyReturnChange() {
    if (world.returning) return;
    world.returning = true;
    // Triumph: finishing the quest steadies you for the way home.
    const p = world.player;
    p.hp = Math.min(p.maxHp, p.hp + 4);
    addLog('THE PASS HAS CHANGED — the way back is not the way you came.');
    // Region 6: a rockfall blocks the main corridor; the back way stays open.
    const r6 = regionAt(5);
    const cells = r6.mainCorridor.slice(2, 6);
    for (const c of cells) {
      if (r6.grid[c.y][c.x] === FLOOR) r6.grid[c.y][c.x] = WALL;
    }
    // Regions 5–7: the mountain wakes — fresh hunters on the trail.
    for (const index of [4, 5, 6]) {
      const region = regionAt(index);
      const away = { x: world.player.x, y: world.player.y };
      for (const type of ['wolf', 'wolf', 'brute']) {
        const p = randomFloorInRoom(rng, region.grid, region.rooms, [away]);
        if (!p) continue;
        region.enemies.push({
          type, name: ENEMIES[type].name, glyph: ENEMIES[type].glyph,
          x: p.x, y: p.y, hp: ENEMIES[type].hp, maxHp: ENEMIES[type].hp,
          confused: 0, skip: false,
        });
      }
    }
    // Region 3: a fresh crack opens a shortcut through the rock.
    const r3 = regionAt(2);
    const midY = 11;
    for (let x = 2; x < MAP.width - 2; x += 1) {
      if (r3.grid[midY][x] === WALL) r3.grid[midY][x] = FLOOR;
    }
    computeVisible();
  }

  function reset(newSeed) {
    // A fresh run: the same seed rebuilds the same pass, a new seed a new one.
    // The RNG is rebuilt either way, so a scene staged from a seed is always
    // the same scene.
    if (Number.isInteger(newSeed)) {
      world.seed = newSeed;
      seed = newSeed;
      quest = QUESTS[seed % QUESTS.length];
      world.quest = quest;
    }
    rng = createRandom(seed);
    world.rng = rng;
    world.questDone = false;
    world.questComplete = false;
    world.returning = false;
    world.regions = new Array(9).fill(null);
    world.current = 0;
    world.turns = 0;
    world.kills = 0;
    world.waits = 0;
    world.clue = null;
    world.log = [];
    world.state = 'title';
    world.outcome = null;
    world.player = {
      x: 0, y: 0, hp: PLAYER.maxHp, maxHp: PLAYER.maxHp,
      stamina: PLAYER.maxStamina, maxStamina: PLAYER.maxStamina,
      weapon: 'dagger',
      herbs: 1, smoke: 0, arrows: 0,
      gear: {},
      weapons: { dagger: true },
    };
    enterRegion(0, null);
    addLog(`Seed ${seed}. ${quest.name}: ${quest.verb}.`);
    addLog('Reach the ninth hollow, then carry it home to the shrine.');
  }

  // First entry: the trailhead.
  enterRegion(0, null);
  addLog(`Seed ${seed}. ${quest.name}: ${quest.verb}.`);
  addLog('Reach the ninth hollow, then carry it home to the shrine.');

  // The returned object IS the world: callers must see its fields change as
  // the game runs, so the functions are attached to it, not to a copy.
  world.addLog = addLog;
  world.tileAt = tileAt;
  world.isWalkable = isWalkable;
  world.computeVisible = computeVisible;
  world.enterRegion = enterRegion;
  world.regionAt = regionAt;
  world.clueText = clueText;
  world.applyReturnChange = applyReturnChange;
  world.reset = reset;
  return world;
}
