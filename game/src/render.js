// What the player sees: the ASCII map, the side panel (seed, region, quest, clue,
// gear, weapon, health), the message log, and the title / end overlays. The map
// is one <pre> of coloured spans; the panel is plain HTML. Everything is drawn
// fresh each turn — the game is turn-based, so that is cheap and always right.

import { MAP, PALETTE, WEAPONS, GEAR } from './config.js';

const TILE_COLORS = {
  '#': PALETTE.wall,
  '.': PALETTE.floor,
  ',': PALETTE.scree,
  '~': PALETTE.water,
  '^': PALETTE.pillar,
  '>': PALETTE.gate,
  '<': PALETTE.gate,
  G: PALETTE.ironGate,
  '%': PALETTE.poison,
  '≈': PALETTE.gale,
};

const ENEMY_COLORS = {
  wolf: PALETTE.wolf,
  wisp: PALETTE.wisp,
  spitter: PALETTE.spitter,
  brute: PALETTE.brute,
  beast: PALETTE.beast,
};

const FEATURE_COLORS = {
  hermit: PALETTE.hermit,
  shrine: PALETTE.shrine,
  relic: PALETTE.relic,
  idol: PALETTE.idol,
};

function esc(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function bar(current, max, filled, empty, color) {
  let out = '';
  for (let i = 0; i < max; i += 1) {
    out += i < current
      ? `<span style="color:${color}">${filled}</span>`
      : `<span style="color:${PALETTE.hpBack}">${empty}</span>`;
  }
  return out;
}

export function createRenderer(root) {
  root.innerHTML = `
    <div id="topbar"></div>
    <div id="main">
      <div id="mapwrap"><pre id="map"></pre></div>
      <div id="panel"></div>
    </div>
    <div id="logbar"></div>
    <div id="overlay"></div>
  `;
  const topbar = root.querySelector('#topbar');
  const mapEl = root.querySelector('#map');
  const panelEl = root.querySelector('#panel');
  const logEl = root.querySelector('#logbar');
  const overlayEl = root.querySelector('#overlay');

  function cellAt(world, region, x, y) {
    const key = `${x},${y}`;
    const p = world.player;
    if (p.x === x && p.y === y) return `<span style="color:${PALETTE.player};font-weight:bold">@</span>`;
    if (!region.visible.has(key)) {
      if (!region.explored[y][x]) return ' ';
      const t = region.grid[y][x];
      return `<span style="color:${PALETTE.dim}">${esc(t)}</span>`;
    }
    const enemy = region.enemies.find((e) => e.x === x && e.y === y);
    if (enemy) return `<span style="color:${ENEMY_COLORS[enemy.type]};font-weight:bold">${esc(enemy.glyph)}</span>`;
    const feature = region.features.find((f) => f.x === x && f.y === y);
    if (feature) return `<span style="color:${FEATURE_COLORS[feature.kind]};font-weight:bold">${esc(feature.glyph)}</span>`;
    const item = region.items.find((i) => i.x === x && i.y === y);
    if (item) return `<span style="color:${PALETTE.item};font-weight:bold">${esc(item.glyph)}</span>`;
    const tile = region.grid[y][x];
    const color = TILE_COLORS[tile] || PALETTE.floor;
    const bold = tile === '>' || tile === '<' || tile === 'G';
    return `<span style="color:${color}${bold ? ';font-weight:bold' : ''}">${esc(tile)}</span>`;
  }

  function drawMap(world) {
    const region = world.regionAt(world.current);
    const lines = [];
    for (let y = 0; y < MAP.height; y += 1) {
      let line = '';
      for (let x = 0; x < MAP.width; x += 1) line += cellAt(world, region, x, y);
      lines.push(line);
    }
    mapEl.innerHTML = lines.join('\n');
  }

  function questLine(world) {
    if (world.questComplete) return `<span style="color:${PALETTE.good}">Quest complete — the pass is yours.</span>`;
    if (world.questDone) return `<span style="color:${PALETTE.warn}">Objective done — carry it home to the shrine in Region 1.</span>`;
    return `Objective: ${esc(world.quest.verb)} — in the ninth hollow.`;
  }

  function drawPanel(world) {
    const p = world.player;
    const region = world.regionAt(world.current);
    const ownedGear = Object.keys(GEAR).filter((id) => p.gear[id]);
    const gearHtml = ownedGear.length > 0
      ? ownedGear.map((id) => `<div>✓ ${esc(GEAR[id].name)} <span class="muted">— ${esc(GEAR[id].note)}</span></div>`).join('')
      : '<div class="muted">None yet — gear opens the way: cloak, lantern, key, boots.</div>';
    const weapon = WEAPONS[p.weapon];
    const weaponKeys = Object.entries(WEAPONS)
      .filter(([key]) => p.weapons[key])
      .map(([key, w]) => `<span class="${p.weapon === key ? 'hl' : ''}">${w.key} ${w.name}</span>`)
      .join(' · ');
    const clueHtml = world.clue
      ? `<div class="clue">“${esc(world.clue)}”</div>`
      : '<div class="muted">Clue: find the hermit in the second hollow — he knows the way.</div>';
    panelEl.innerHTML = `
      <div class="row"><span class="label">SEED</span> ${world.seed}</div>
      <div class="row"><span class="label">REGION</span> ${world.current + 1} / 9 — ${esc(region.name)}</div>
      <div class="row"><span class="label">QUEST</span> ${esc(world.quest.name)}</div>
      <div class="row indent">${questLine(world)}</div>
      ${clueHtml}
      ${world.returning ? '<div class="warnline">⚠ THE PASS HAS CHANGED — the way back is not the way you came.</div>' : ''}
      <div class="sect">GEAR</div>
      ${gearHtml}
      <div class="sect">WEAPON</div>
      <div>${esc(weapon.name)} — ${weapon.damage} dmg, reach ${weapon.range} ${p.weapon === 'bow' ? `(arrows: ${p.arrows})` : ''}</div>
      <div class="muted">${weaponKeys}</div>
      <div class="sect">CARRYING</div>
      <div>Herbs ×${p.herbs} <span class="muted">(H — heal 6)</span> · Smoke ×${p.smoke} <span class="muted">(B)</span></div>
      <div class="sect">HEALTH</div>
      <div>${bar(p.hp, p.maxHp, '♥', '♥', PALETTE.hp)} ${p.hp}/${p.maxHp}</div>
      <div class="sect">STAMINA</div>
      <div>${bar(p.stamina, p.maxStamina, '●', '○', PALETTE.stamina)} <span class="muted">Shift+move sprints (noisy)</span></div>
      <div class="row muted">Turns ${world.turns} · Foes slain ${world.kills}</div>
    `;
  }

  function drawLog(world) {
    const lines = world.log.slice(-4);
    logEl.innerHTML = lines.map((m) => `<div>${esc(m)}</div>`).join('');
  }

  function drawTopbar(world) {
    topbar.innerHTML = `
      <span class="title">WHEN THE MOUNTAIN CALLS</span>
      <span class="topright">an original ASCII roguelike · seed ${world.seed} · region ${world.current + 1}/9</span>
    `;
  }

  function drawOverlay(world, screen, help) {
    if (help) {
      overlayEl.innerHTML = `
        <div class="card">
          <h2>HOW TO PLAY</h2>
          <p><b>Move</b> — arrow keys or WASD. <b>Bump</b> a foe to attack it.</p>
          <p><b>F + direction</b> — use your weapon at range (spear: 2 tiles, bow: 4).</p>
          <p><b>1–5</b> — switch weapon. <b>H</b> — eat herbs (+6 HP). <b>B</b> — smoke bomb.</p>
          <p><b>Shift + move</b> — sprint two tiles (costs stamina, makes noise).</p>
          <p><b>.</b> — wait and rest (every 3rd wait heals 1 HP). <b>R</b> — new run. <b>?</b> — this help.</p>
          <p>Gear opens the way: the cloak beats the gale, the lantern lights the dark, the key opens the iron gate, the boots beat the poison.</p>
          <p>Finish the quest, then carry it home to the shrine in Region 1. Death ends the run.</p>
          <p class="muted">Press ? to close.</p>
        </div>`;
      overlayEl.style.display = 'flex';
      return;
    }
    if (screen === 'title') {
      overlayEl.innerHTML = `
        <div class="card">
          <h1>WHEN THE MOUNTAIN CALLS</h1>
          <p class="sub">An original ASCII roguelike · nine regions · one quest · death ends the run</p>
          <p><b>Quest — ${esc(world.quest.name)}:</b> ${esc(world.quest.verb)}, in the ninth hollow, then carry it home to the shrine.</p>
          <p>Seed ${world.seed} · Move with arrows / WASD · Bump a foe to attack · ? for help</p>
          <p class="cta">— Press any key to begin —</p>
        </div>`;
      overlayEl.style.display = 'flex';
      return;
    }
    if (screen === 'over' && world.outcome) {
      const won = world.outcome.kind === 'won';
      overlayEl.innerHTML = `
        <div class="card">
          <h1 class="${won ? 'good' : 'bad'}">${won ? 'THE PASS IS YOURS' : 'YOU DIED'}</h1>
          <p>${won ? 'The quest is done, and you walked home to tell it.' : `Slain by ${esc(world.outcome.cause || 'the mountain')} in Region ${world.current + 1}.`}</p>
          <p>Seed ${world.seed} · Regions reached ${world.current + 1}/9 · Turns ${world.turns} · Foes slain ${world.kills}</p>
          <p>Quest: ${esc(world.quest.name)} — ${world.questComplete ? 'complete' : world.questDone ? 'objective done, not carried home' : 'unfinished'}</p>
          <p class="cta">— Press R for a new run —</p>
          <p class="muted">All art is original ASCII drawn in code. No external assets. Built for make.fun.</p>
        </div>`;
      overlayEl.style.display = 'flex';
      return;
    }
    overlayEl.style.display = 'none';
    overlayEl.innerHTML = '';
  }

  function draw(world, screen, help) {
    drawTopbar(world);
    drawMap(world);
    drawPanel(world);
    drawLog(world);
    drawOverlay(world, screen, help);
  }

  return { draw };
}
