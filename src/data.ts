export type Screen =
  | "title"
  | "mapselect"
  | "difficultyselect"
  | "howto"
  | "playing"
  | "paused"
  | "victory"
  | "overload";

export type Phase = "build" | "wave" | "finale" | null;
export type MapId = "substation" | "switchyard" | "transformer";
export type DifficultyId = "easy" | "medium" | "hard";
export type BaseTowerType =
  | "capacitor"
  | "coil"
  | "emitter"
  | "arcnode"
  | "discharge"
  | "choke"
  | "rectifier"
  | "regulator";
export type EnemyType =
  | "mote"
  | "spark"
  | "slug"
  | "cluster"
  | "filament"
  | "dynamo"
  | "overload";
export type Priority = "first" | "last" | "nearest" | "strongest" | "weakest";

export interface Vec2 {
  x: number;
  y: number;
}

export interface Waypoint {
  index: number;
  col: number;
  row: number;
}

export interface MapDef {
  id: MapId;
  name: string;
  entry: { col: number; row: number };
  collector: { col: number; row: number };
  waypoints: Waypoint[];
  fixedBlocks: Array<{ c0: number; c1: number; r0: number; r1: number }>;
  description: string;
}

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  waves: number;
  baseMult: number;
  k: number;
  c: number;
  r: number;
}

export interface TowerBaseStat {
  range: number;
  fireRate: number;
  baseDamage: number;
  role: string;
}

export interface ComboAbility {
  kind: "splash" | "chain" | "slow" | "burn" | "crit" | "multishot" | "aura";
  value: number[];
}

export interface ComboDef {
  id: string;
  name: string;
  recipe: Array<{ type: BaseTowerType; quality: number }>;
  range: number;
  fireRate: number;
  damage: number;
  abilities: ComboAbility[];
  description: string;
}

export const STAGE = { width: 1280, height: 720 };
export const BOARD = { x: 0, y: 56, w: 1000, h: 664, cols: 50, rows: 33, tile: 20 };
export const PANEL = { x: 1000, y: 56, w: 280, h: 664 };
export const STATUS = { x: 0, y: 0, w: 1280, h: 56 };

export const PALETTE = {
  bg: "#080a0d",
  yard: "#12161b",
  grid: "#1d242c",
  housing: "#2b333c",
  entry: "#4ac6ff",
  collector: "#ff5a52",
  flow: "#3d7fa8",
  valid: "#2b4a3a",
  invalid: "#5a2b2b",
  charge: "#ffcf4a",
  integrity: "#46d6e6",
  arc: "#eaf6ff",
  capacitor: "#8fc4ff",
  coil: "#b98cff",
  emitter: "#7fe0c0",
  arcnode: "#ff9a46",
  discharge: "#ff5470",
  choke: "#66d9e8",
  rectifier: "#ff6b3d",
  regulator: "#b6e05a",
  combo: "#ffe9a8",
  scrap: "#7a8794",
  tuned: "#8fd0a0",
  charged: "#6cb6ff",
  primed: "#c78cff",
  tesla: "#ffe45a",
  blocker: "#4a4640",
  load: "#c4cbd6",
  dynamo: "#a45cff",
  alert: "#ff5a52",
  panel: "#141a20",
  text: "#e8eef5",
  text2: "#93a2b2",
  text3: "#5d6b7a",
};

export const QUALITY_NAMES = ["Scrap", "Tuned", "Charged", "Primed", "Tesla-Prime"];
export const QUALITY_KEYS = ["scrap", "tuned", "charged", "primed", "tesla"] as const;
export const QUALITY_MULTIPLIERS = [1, 3, 9, 40, 110];
export const COMBO_LEVEL_MULTIPLIERS = [0.5, 0.63, 0.78, 1.02];
export const COMBO_LEVEL_RANGE_BONUS = [0, 4, 8, 12];
export const REFINE_ODDS = [
  [1, 0, 0, 0, 0],
  [0.7, 0.3, 0, 0, 0],
  [0.6, 0.3, 0.1, 0, 0],
  [0.5, 0.3, 0.2, 0, 0],
  [0.4, 0.3, 0.2, 0.1, 0],
  [0.3, 0.3, 0.3, 0.1, 0],
  [0.2, 0.3, 0.3, 0.2, 0],
  [0.1, 0.3, 0.3, 0.3, 0],
  [0, 0.3, 0.3, 0.3, 0.1],
] as const;
export const REFINE_COSTS = [20, 50, 80, 110, 140, 170, 200, 230];
export const SPEED_OPTIONS = [1, 2, 4, 8];

export const MAPS: MapDef[] = [
  {
    id: "substation",
    name: "The Substation",
    entry: { col: 0, row: 5 },
    collector: { col: 49, row: 20 },
    waypoints: [
      { index: 1, col: 44, row: 5 },
      { index: 2, col: 44, row: 27 },
      { index: 3, col: 5, row: 27 },
      { index: 4, col: 5, row: 14 },
      { index: 5, col: 36, row: 14 },
      { index: 6, col: 36, row: 20 },
    ],
    fixedBlocks: [],
    description: "Perimeter spiral with long foldable legs.",
  },
  {
    id: "switchyard",
    name: "The Switchyard",
    entry: { col: 25, row: 0 },
    collector: { col: 25, row: 32 },
    waypoints: [
      { index: 1, col: 5, row: 26 },
      { index: 2, col: 44, row: 6 },
      { index: 3, col: 5, row: 6 },
      { index: 4, col: 44, row: 26 },
      { index: 5, col: 24, row: 16 },
      { index: 6, col: 5, row: 16 },
    ],
    fixedBlocks: [],
    description: "Crossing star that contests the center band.",
  },
  {
    id: "transformer",
    name: "The Transformer Yard",
    entry: { col: 0, row: 2 },
    collector: { col: 0, row: 30 },
    waypoints: [
      { index: 1, col: 44, row: 5 },
      { index: 2, col: 24, row: 16 },
      { index: 3, col: 44, row: 28 },
      { index: 4, col: 24, row: 28 },
      { index: 5, col: 6, row: 28 },
      { index: 6, col: 6, row: 16 },
    ],
    fixedBlocks: [
      { c0: 12, c1: 19, r0: 6, r1: 12 },
      { c0: 30, c1: 37, r0: 20, r1: 26 },
    ],
    description: "Diagonal housings pre-shape the chokepoints.",
  },
];

export const DIFFICULTIES: DifficultyDef[] = [
  { id: "easy", name: "Easy", waves: 40, baseMult: 0.2, k: 0.5, c: 0.08, r: 1.09 },
  { id: "medium", name: "Medium", waves: 50, baseMult: 0.22, k: 1.17, c: 0.28, r: 1.145 },
  { id: "hard", name: "Hard", waves: 60, baseMult: 0.24, k: 1.3, c: 0.22, r: 1.15 },
];

export const BASE_TOWERS: Record<BaseTowerType, TowerBaseStat> = {
  capacitor: { range: 100, fireRate: 1.6, baseDamage: 6, role: "Balanced single-target bolt." },
  coil: { range: 110, fireRate: 1.0, baseDamage: 5, role: "Chain-lightning between nearby units." },
  emitter: { range: 88, fireRate: 4.5, baseDamage: 2, role: "Rapid anti-swarm spark spray." },
  arcnode: { range: 96, fireRate: 0.85, baseDamage: 5, role: "Area discharge on impact." },
  discharge: { range: 160, fireRate: 0.5, baseDamage: 18, role: "Slow, heavy long-range bolt." },
  choke: { range: 104, fireRate: 1.3, baseDamage: 3, role: "Single bolt that slows on hit." },
  rectifier: { range: 96, fireRate: 1.1, baseDamage: 2, role: "Single bolt that burns on hit." },
  regulator: { range: 0, fireRate: 0, baseDamage: 0, role: "Non-firing aura support node." },
};

export const ENEMIES: Record<
  EnemyType,
  { hp: number; speed: number; bounty: number; leak: number; flying: boolean; trait: string }
> = {
  mote: { hp: 44, speed: 60, bounty: 1, leak: 1, flying: false, trait: "baseline charge unit" },
  spark: { hp: 27, speed: 120, bounty: 1, leak: 1, flying: false, trait: "fast and fragile" },
  slug: { hp: 180, speed: 38, bounty: 3, leak: 2, flying: false, trait: "slow capacitive tank" },
  cluster: { hp: 16, speed: 72, bounty: 1, leak: 1, flying: false, trait: "arrives in dense packs" },
  filament: { hp: 74, speed: 85, bounty: 2, leak: 1, flying: true, trait: "flyer that ignores the maze" },
  dynamo: { hp: 1500, speed: 30, bounty: 40, leak: 5, flying: false, trait: "boss overload core" },
  overload: { hp: 99999999, speed: 54, bounty: 0, leak: 0, flying: false, trait: "invincible finale boss" },
};

export const COMBOS: ComboDef[] = [
  {
    id: "fusecluster",
    name: "Fuse Cluster",
    recipe: [
      { type: "regulator", quality: 1 },
      { type: "rectifier", quality: 1 },
      { type: "arcnode", quality: 1 },
    ],
    range: 108,
    fireRate: 1.0,
    damage: 40,
    abilities: [
      { kind: "splash", value: [55] },
      { kind: "burn", value: [0.4, 2.0] },
    ],
    description: "A splash bolt that also burns what it hits.",
  },
  {
    id: "staticweb",
    name: "Static Web",
    recipe: [
      { type: "coil", quality: 1 },
      { type: "capacitor", quality: 1 },
      { type: "choke", quality: 1 },
    ],
    range: 120,
    fireRate: 1.2,
    damage: 34,
    abilities: [
      { kind: "chain", value: [3, 80, 0.75] },
      { kind: "slow", value: [0.25, 1.2] },
    ],
    description: "A chaining bolt that slows every unit it forks through.",
  },
  {
    id: "slagdriver",
    name: "Slag Driver",
    recipe: [
      { type: "discharge", quality: 2 },
      { type: "discharge", quality: 1 },
      { type: "emitter", quality: 1 },
    ],
    range: 175,
    fireRate: 0.6,
    damage: 120,
    abilities: [{ kind: "crit", value: [0.25, 2.0] }],
    description: "A long-range heavy bolt that can land a critical hit.",
  },
  {
    id: "corroder",
    name: "Corroder",
    recipe: [
      { type: "rectifier", quality: 3 },
      { type: "regulator", quality: 3 },
      { type: "choke", quality: 2 },
    ],
    range: 110,
    fireRate: 1.1,
    damage: 40,
    abilities: [
      { kind: "burn", value: [0.6, 3.0] },
      { kind: "slow", value: [0.2, 1.0] },
      { kind: "aura", value: [80, 0.1] },
    ],
    description: "Burns and slows what it hits, and projects a damage aura.",
  },
  {
    id: "ionprism",
    name: "Ion Prism",
    recipe: [
      { type: "discharge", quality: 3 },
      { type: "rectifier", quality: 4 },
      { type: "emitter", quality: 2 },
    ],
    range: 140,
    fireRate: 0.9,
    damage: 220,
    abilities: [
      { kind: "splash", value: [50] },
      { kind: "burn", value: [0.5, 2.0] },
      { kind: "crit", value: [0.2, 1.8] },
    ],
    description: "A splash bolt that burns on impact and can crit.",
  },
  {
    id: "forkarray",
    name: "Fork Array",
    recipe: [
      { type: "emitter", quality: 3 },
      { type: "capacitor", quality: 3 },
      { type: "coil", quality: 2 },
    ],
    range: 118,
    fireRate: 1.8,
    damage: 100,
    abilities: [{ kind: "multishot", value: [3] }],
    description: "Fires at three separate targets at once.",
  },
  {
    id: "nullcore",
    name: "Null Core",
    recipe: [
      { type: "regulator", quality: 5 },
      { type: "capacitor", quality: 4 },
      { type: "arcnode", quality: 3 },
    ],
    range: 120,
    fireRate: 1.0,
    damage: 420,
    abilities: [
      { kind: "splash", value: [55] },
      { kind: "aura", value: [100, 0.2] },
    ],
    description: "A splash core wrapped in a strong damage aura.",
  },
  {
    id: "rupturenode",
    name: "Rupture Node",
    recipe: [
      { type: "discharge", quality: 5 },
      { type: "arcnode", quality: 4 },
      { type: "emitter", quality: 3 },
    ],
    range: 150,
    fireRate: 0.7,
    damage: 1770,
    abilities: [
      { kind: "splash", value: [60] },
      { kind: "burn", value: [0.5, 2.0] },
    ],
    description: "A heavy shot that detonates a large burning splash.",
  },
  {
    id: "blightcoil",
    name: "Blight Coil",
    recipe: [
      { type: "rectifier", quality: 5 },
      { type: "choke", quality: 4 },
      { type: "coil", quality: 2 },
    ],
    range: 128,
    fireRate: 1.1,
    damage: 375,
    abilities: [
      { kind: "chain", value: [3, 80, 0.7] },
      { kind: "burn", value: [0.6, 3.0] },
      { kind: "slow", value: [0.3, 1.5] },
    ],
    description: "A chaining bolt that both slows and burns everything it forks through.",
  },
  {
    id: "reactorpile",
    name: "Reactor Pile",
    recipe: [
      { type: "coil", quality: 5 },
      { type: "choke", quality: 3 },
      { type: "regulator", quality: 2 },
    ],
    range: 130,
    fireRate: 1.4,
    damage: 420,
    abilities: [
      { kind: "chain", value: [4, 85, 0.75] },
      { kind: "multishot", value: [2] },
    ],
    description: "Fires two heavy chain-lightning bolts at once.",
  },
  {
    id: "auroralance",
    name: "Aurora Lance",
    recipe: [
      { type: "choke", quality: 5 },
      { type: "coil", quality: 4 },
      { type: "discharge", quality: 4 },
    ],
    range: 190,
    fireRate: 0.7,
    damage: 1980,
    abilities: [
      { kind: "chain", value: [2, 75, 0.6] },
      { kind: "slow", value: [0.4, 1.8] },
    ],
    description: "Enormous reach and per-hit damage, a hard slow, and a chaining strike.",
  },
  {
    id: "singularity",
    name: "Singularity",
    recipe: [
      { type: "arcnode", quality: 5 },
      { type: "regulator", quality: 4 },
      { type: "rectifier", quality: 2 },
      { type: "arcnode", quality: 2 },
    ],
    range: 150,
    fireRate: 1.0,
    damage: 490,
    abilities: [
      { kind: "splash", value: [65] },
      { kind: "burn", value: [0.6, 2.5] },
      { kind: "crit", value: [0.3, 2.2] },
      { kind: "aura", value: [90, 0.15] },
    ],
    description: "Splash, burn, critical hits, and a damage aura in one tower.",
  },
];

export function towerAccent(type: BaseTowerType) {
  return PALETTE[type];
}

export function qualityColor(quality: number) {
  return [PALETTE.scrap, PALETTE.tuned, PALETTE.charged, PALETTE.primed, PALETTE.tesla][quality - 1];
}

export function tierKey(quality: number) {
  return QUALITY_KEYS[quality - 1];
}

export function getDifficulty(id: DifficultyId) {
  return DIFFICULTIES.find((d) => d.id === id)!;
}

export function getMap(id: MapId) {
  return MAPS.find((m) => m.id === id)!;
}

export function getCombo(id: string) {
  return COMBOS.find((combo) => combo.id === id)!;
}

export function hpForWave(enemy: EnemyType, difficulty: DifficultyId, wave: number) {
  const base = ENEMIES[enemy].hp;
  const diff = getDifficulty(difficulty);
  const factor = diff.baseMult * ((1 + diff.k * (wave - 1)) + diff.c * (diff.r ** (wave - 1) - 1));
  return enemy === "overload" ? base : Math.max(1, Math.round(base * factor));
}

export function waveBonus(wave: number) {
  return 8 + 2 * wave;
}

export function comboUpgradeCost(comboId: string, nextLevel: number) {
  const combo = getCombo(comboId);
  const factors = [0.8, 1.5, 2.8];
  return Math.round(combo.damage * factors[nextLevel - 1]);
}

export function qualityDamage(type: BaseTowerType, quality: number) {
  return BASE_TOWERS[type].baseDamage * QUALITY_MULTIPLIERS[quality - 1];
}

export function qualityRange(type: BaseTowerType, quality: number) {
  return BASE_TOWERS[type].range + 8 * (quality - 1);
}

export function coilLeaps(quality: number) {
  return [2, 2, 3, 3, 4][quality - 1];
}

export function arcRadius(quality: number) {
  return 42 + 5 * (quality - 1);
}

export function chokeSlow(quality: number) {
  return 0.22 + 0.03 * (quality - 1);
}

export function regulatorAura(quality: number) {
  return { radius: 90 + 6 * (quality - 1), bonus: 0.1 + 0.03 * (quality - 1) };
}
