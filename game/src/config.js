// Every tuning number and colour in one place. The map is a fixed 56x24 grid of
// monospace cells; the page lays it out at 1280x720, so no rule below depends on
// the window size. Colours are chosen to stay legible when a screenshot is shrunk.

export const MAP = { width: 56, height: 24 };

export const PLAYER = {
  maxHp: 14,
  maxStamina: 5,
  sight: 5, // tiles, without a lantern
  sightLantern: 8,
  sightDark: 3, // region 5 (Dark Hollow) without a lantern
};

export const REGIONS = [
  { name: 'Trailhead', hazard: null },
  { name: "Hermit's Hollow", hazard: null },
  { name: 'Howling Gale', hazard: 'gale' },
  { name: 'Lantern Deep', hazard: null },
  { name: 'Dark Hollow', hazard: 'dark' },
  { name: 'Ironworks', hazard: null },
  { name: 'The Old Gate', hazard: 'gate' },
  { name: 'Poisoned Spring', hazard: 'poison' },
  { name: 'The Summit', hazard: null },
];

export const QUESTS = [
  { id: 'relic', name: 'The Lost Relic', verb: 'Recover the relic', target: 'relic' },
  { id: 'curse', name: "The Mountain's Curse", verb: 'Break the curse', target: 'idol' },
  { id: 'beast', name: 'The Beast of the Pass', verb: 'Drive out the beast', target: 'beast' },
];

// Gear: where it is found (0-based region index), what it opens. Each gate has
// a fair price and a fair way around it, so the choice is real, never a dead end.
export const GEAR = {
  cloak: { name: 'Warm Cloak', glyph: 'C', found: 1, note: 'stops the gale' },
  torch: { name: 'Torch', glyph: 'T', found: 1, note: '+1 vs wisps, +1 sight' },
  spear: { name: 'Spear', glyph: 'Y', found: 2, note: 'reach 2' },
  lantern: { name: 'Lantern', glyph: 'L', found: 3, note: 'sight 8, lights the dark' },
  bow: { name: 'Bow', glyph: 'B', found: 4, note: 'range 4' },
  hammer: { name: 'Stone Hammer', glyph: 'H', found: 5, note: 'breaks the idol' },
  key: { name: 'Iron Key', glyph: 'K', found: 5, note: 'opens the gate' },
  axe: { name: "Woodsman's Axe", glyph: 'A', found: 6, note: '2 damage' },
  boots: { name: 'Stout Boots', glyph: 'U', found: 6, note: 'stops poison' },
};

export const WEAPONS = {
  dagger: { name: 'Dagger', glyph: '!', damage: 1, range: 1, key: '1' },
  spear: { name: 'Spear', glyph: 'Y', damage: 2, range: 2, key: '2' },
  bow: { name: 'Bow', glyph: 'B', damage: 1, range: 4, key: '3', ammo: 'arrows' },
  axe: { name: "Woodsman's Axe", glyph: 'A', damage: 2, range: 1, key: '4' },
  torch: { name: 'Torch', glyph: 'T', damage: 1, range: 1, key: '5', vsWisp: 1 },
};

// Enemies: hp, damage, how they move, how far they sense you.
export const ENEMIES = {
  wolf: { name: 'Wolf', glyph: 'w', hp: 2, damage: 1, sense: 8, speed: 1, pack: true },
  wisp: { name: 'Wisp', glyph: 'o', hp: 1, damage: 1, sense: 6, speed: 1, drift: true },
  spitter: { name: 'Spitter', glyph: 's', hp: 1, damage: 1, sense: 9, speed: 1, ranged: 3 },
  brute: { name: 'Brute', glyph: 'B', hp: 4, damage: 2, sense: 7, speed: 0.5 },
  beast: { name: 'The Beast', glyph: 'X', hp: 4, damage: 2, sense: 12, speed: 1 },
};

export const PALETTE = {
  bg: '#0d1117',
  panel: '#161b22',
  panelLine: '#30363d',
  text: '#e6edf3',
  muted: '#8b949e',
  dim: '#484f58',
  title: '#f0c94c',
  player: '#ffd700',
  floor: '#6e7681',
  scree: '#565d66',
  wall: '#8b7355',
  pillar: '#78716c',
  water: '#38bdf8',
  gate: '#34d399',
  ironGate: '#d1d5db',
  poison: '#a3e635',
  gale: '#93c5fd',
  wolf: '#f87171',
  wisp: '#7dd3fc',
  spitter: '#c084fc',
  brute: '#ef4444',
  beast: '#ff2222',
  hermit: '#4ade80',
  relic: '#facc15',
  idol: '#a78bfa',
  shrine: '#f0c94c',
  item: '#22d3ee',
  herb: '#4ade80',
  hp: '#f85149',
  hpBack: '#3d1215',
  stamina: '#58a6ff',
  good: '#3fb950',
  warn: '#d29922',
  bad: '#f85149',
};

export const FONT = '"IBM Plex Mono", "Cascadia Mono", Consolas, "Courier New", monospace';
