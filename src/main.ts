import { ParticleCanvasPlayer } from "@test-cabinet/particle-runtime/canvas";
import type { ParticleSystem } from "@test-cabinet/particle-runtime";
import { assetFrames, assetUrl, particleSystem } from "./assets";
import {
  arcRadius,
  BASE_TOWERS,
  BOARD,
  chokeSlow,
  COMBOS,
  comboUpgradeCost,
  COMBO_LEVEL_MULTIPLIERS,
  COMBO_LEVEL_RANGE_BONUS,
  coilLeaps,
  DIFFICULTIES,
  ENEMIES,
  getCombo,
  getDifficulty,
  getMap,
  hpForWave,
  MAPS,
  PANEL,
  PALETTE,
  Phase,
  Priority,
  qualityColor,
  qualityDamage,
  qualityRange,
  QUALITY_KEYS,
  QUALITY_NAMES,
  REFINE_COSTS,
  REFINE_ODDS,
  regulatorAura,
  Screen,
  SPEED_OPTIONS,
  STAGE,
  STATUS,
  tierKey,
  towerAccent,
  type BaseTowerType,
  type ComboDef,
  type DifficultyId,
  type EnemyType,
  type MapDef,
  type MapId,
  type Vec2,
  waveBonus,
} from "./data";
import { Rng } from "./rng";

type TowerKind = "candidate" | "component" | "blocker" | "combo";

interface ButtonRect {
  action: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  disabled: boolean;
  onClick?: () => void;
}

interface StatusRect {
  action: "speed" | "pause" | "mute";
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  state: boolean | number;
  onClick?: () => void;
}

interface Tower {
  id: string;
  kind: TowerKind;
  type: BaseTowerType | string | null;
  quality: number | null;
  level: number | null;
  col: number;
  row: number;
  cx: number;
  cy: number;
  heading: number;
  fireCooldown: number;
  targetPriority: Priority | null;
  damageDealt: number;
  kills: number;
  auraRadius: number;
  auraBonus: number;
  damageBonus: number;
}

interface Unit {
  id: string;
  type: EnemyType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  baseSpeed: number;
  speed: number;
  bounty: number;
  leak: number;
  flying: boolean;
  waypointIndex: number;
  progress: number;
  path: Vec2[];
  pathIndex: number;
  slowFactor: number;
  slowUntil: number;
  burnDps: number;
  burnUntil: number;
  burnSourceId: string | null;
  invincible: boolean;
}

interface Projectile {
  id: string;
  type: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  damage: number;
  towerId: string;
  targetId: string | null;
  splashRadius?: number;
  chain?: { leaps: number; range: number; falloff: number; slow?: [number, number]; burn?: [number, number] };
  slow?: [number, number];
  burn?: [number, number];
  crit?: boolean;
}

interface SpawnEvent {
  at: number;
  type: EnemyType;
}

interface LiveEffect {
  player: ParticleCanvasPlayer;
  x: number;
  y: number;
  w: number;
  h: number;
  elapsed: number;
  life: number;
  name: string;
}

interface GameSnapshot {
  version: 2;
  screen: Screen;
  phase: Phase;
  paused: boolean;
  map: MapId | null;
  difficulty: DifficultyId | null;
  wave: number;
  totalWaves: number;
  waveActive: boolean;
  charge: number;
  integrity: number;
  refinement: number;
  qualityOdds: number[];
  stampsLeft: number;
  speed: number;
  muted: boolean;
  mazeLength: number;
  mazeRating: number;
  selected: string | null;
  combineSet: string[];
  overlays: { combos: boolean; dmgBoard: boolean };
  held: { active: boolean; col: number; row: number; legal: boolean } | null;
  entry: { col: number; row: number };
  collector: { col: number; row: number };
  waypoints: Array<{ index: number; col: number; row: number }>;
  units: unknown[];
  towers: unknown[];
  projectiles: unknown[];
  simTime: number;
}

const PRIORITIES: Priority[] = ["first", "last", "nearest", "strongest", "weakest"];
const BASE_TYPES: BaseTowerType[] = ["capacitor", "coil", "emitter", "arcnode", "discharge", "choke", "rectifier", "regulator"];

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function dist(a: Vec2, b: Vec2) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function tileCenter(col: number, row: number) {
  return { x: col * BOARD.tile + BOARD.tile / 2, y: BOARD.y + row * BOARD.tile + BOARD.tile / 2 };
}

function towerCenter(col: number, row: number) {
  return { x: 20 * (col + 1), y: BOARD.y + 20 * (row + 1) };
}

function waypointPlatformTiles(col: number, row: number) {
  const tiles = [
    { col: col - 1, row },
    { col, row },
    { col: col + 1, row },
  ];
  tiles.push({ col, row: row < 16 ? row + 1 : row - 1 });
  return tiles;
}

class AssetBank {
  images = new Map<string, HTMLImageElement>();
  audioBuffers = new Map<string, AudioBuffer>();
  animationFrames = new Map<string, HTMLImageElement[]>();
  particleSystems = new Map<string, ParticleSystem>();
  audioContext: AudioContext | null = null;
  masterGain: GainNode | null = null;
  muted = false;

  async loadImage(path: string) {
    if (this.images.has(path)) return this.images.get(path)!;
    const url = assetUrl(path);
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => undefined);
    this.images.set(path, image);
    return image;
  }

  getImage(path: string) {
    const existing = this.images.get(path);
    if (existing) return existing;
    const url = assetUrl(path);
    if (!url) return null;
    const image = new Image();
    image.src = url;
    image.decode().catch(() => undefined);
    this.images.set(path, image);
    return image;
  }

  async loadAnimation(prefix: string) {
    if (this.animationFrames.has(prefix)) return this.animationFrames.get(prefix)!;
    const frames = assetFrames(prefix);
    const loaded = await Promise.all(frames.map((url) => this.loadRaw(url)));
    this.animationFrames.set(prefix, loaded);
    return loaded;
  }

  async loadRaw(url: string) {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => undefined);
    return img;
  }

  getParticle(name: string) {
    if (!this.particleSystems.has(name)) {
      const system = particleSystem(`fx/${name}/system.json`) as ParticleSystem | undefined;
      if (system) this.particleSystems.set(name, system);
    }
    return this.particleSystems.get(name) ?? null;
  }

  async unlockAudio() {
    if (!this.audioContext) {
      this.audioContext = new AudioContext();
      this.masterGain = this.audioContext.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.6;
      this.masterGain.connect(this.audioContext.destination);
    }
    if (this.audioContext.state !== "running") {
      await this.audioContext.resume().catch(() => undefined);
    }
  }

  async loadAudio(path: string) {
    if (this.audioBuffers.has(path)) return this.audioBuffers.get(path)!;
    await this.unlockAudio();
    if (!this.audioContext) throw new Error("Audio context unavailable");
    const res = await fetch(assetUrl(path));
    const arr = await res.arrayBuffer();
    const buf = await this.audioContext.decodeAudioData(arr.slice(0));
    this.audioBuffers.set(path, buf);
    return buf;
  }

  async play(path: string, opts?: { loop?: boolean; gain?: number; rate?: number }) {
    if (this.muted) return null;
    await this.unlockAudio();
    if (!this.audioContext || !this.masterGain) return null;
    const buf = await this.loadAudio(path).catch(() => null);
    if (!buf) return null;
    const source = this.audioContext.createBufferSource();
    source.buffer = buf;
    source.loop = opts?.loop ?? false;
    source.playbackRate.value = opts?.rate ?? 1;
    const gain = this.audioContext.createGain();
    gain.gain.value = opts?.gain ?? 1;
    source.connect(gain);
    gain.connect(this.masterGain);
    source.start();
    return source;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain) this.masterGain.gain.value = muted ? 0 : 0.6;
  }
}

class Game {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  fxCanvas: HTMLCanvasElement;
  fxCtx: CanvasRenderingContext2D;
  assets = new AssetBank();
  rng = new Rng(1);
  screen: Screen = "title";
  phase: Phase = null;
  paused = false;
  autoStep = true;
  map: MapDef | null = null;
  difficulty = getDifficulty("medium");
  wave = 0;
  totalWaves = 0;
  charge = 10;
  integrity = 20;
  refinement = 0;
  stampsLeft = 5;
  speed = 1;
  muted = false;
  mazeLength = 0;
  mazeRating = 0;
  selectedId: string | null = null;
  combineSet = new Set<string>();
  overlays = { combos: false, dmgBoard: false };
  held: { active: boolean; col: number; row: number; legal: boolean } | null = null;
  towers: Tower[] = [];
  units: Unit[] = [];
  projectiles: Projectile[] = [];
  effects: LiveEffect[] = [];
  panelButtonsState: ButtonRect[] = [];
  menuButtonsState: ButtonRect[] = [];
  statusControlsState: StatusRect[] = [];
  mouse = { x: 0, y: 0, down: false };
  scale = 1;
  offset = { x: 0, y: 0 };
  lastTime = 0;
  accumulator = 0;
  simTime = 0;
  nextId = 1;
  nextRollOverride: { type: BaseTowerType; quality: number } | null = null;
  pathCache: Vec2[] = [];
  debugOverlay = false;
  hoverMaze = false;
  hoverTooltip = "";
  waveSpawns: SpawnEvent[] = [];
  waveClock = 0;
  music: AudioBufferSourceNode | null = null;
  selectedMapIndex = 0;
  selectedDifficultyIndex = 1;
  currentMenuHighlight = 0;
  previewMap: MapId = "substation";
  replayConfig: { map: MapId; difficulty: DifficultyId } = { map: "substation", difficulty: "medium" };

  constructor(root: HTMLElement) {
    this.root = root;
    this.canvas = document.createElement("canvas");
    this.canvas.width = STAGE.width;
    this.canvas.height = STAGE.height;
    this.canvas.style.imageRendering = "pixelated";
    this.canvas.style.background = PALETTE.bg;
    this.canvas.style.display = "block";
    this.fxCanvas = document.createElement("canvas");
    this.fxCanvas.width = STAGE.width;
    this.fxCanvas.height = STAGE.height;
    this.fxCanvas.style.position = "absolute";
    this.fxCanvas.style.left = "0";
    this.fxCanvas.style.top = "0";
    this.fxCanvas.style.pointerEvents = "none";
    this.fxCanvas.style.imageRendering = "pixelated";
    const container = document.createElement("div");
    container.style.position = "relative";
    container.append(this.canvas, this.fxCanvas);
    root.append(container);
    const ctx = this.canvas.getContext("2d");
    const fxCtx = this.fxCanvas.getContext("2d");
    if (!ctx || !fxCtx) throw new Error("Canvas unavailable");
    this.ctx = ctx;
    this.fxCtx = fxCtx;
    this.installStyles();
    this.installInput();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.preload();
    this.publishApi();
    requestAnimationFrame((t) => this.loop(t));
  }

  installStyles() {
    document.body.style.margin = "0";
    document.body.style.background = PALETTE.bg;
    document.body.style.color = PALETTE.text;
    document.body.style.fontFamily = 'ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", monospace';
    document.body.style.overflow = "hidden";
    this.root.style.width = "100vw";
    this.root.style.height = "100vh";
    this.root.style.display = "grid";
    this.root.style.placeItems = "center";
  }

  async preload() {
    const initial = [
      "board/substrate.png",
      "board/entry.png",
      "board/collector.png",
      "board/waypoint.png",
      "board/housing.png",
      "board/blocker.png",
      "icons/charge.png",
      "icons/integrity.png",
      "icons/wave.png",
      "audio/reactor-bed.wav",
    ];
    await Promise.all(initial.map((item) => this.assets.loadImage(item).catch(() => undefined)));
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.scale = Math.min(w / STAGE.width, h / STAGE.height);
    this.offset.x = (w - STAGE.width * this.scale) * 0.5;
    this.offset.y = (h - STAGE.height * this.scale) * 0.5;
    const style = `${STAGE.width * this.scale}px`;
    this.canvas.style.width = style;
    this.canvas.style.height = `${STAGE.height * this.scale}px`;
    this.fxCanvas.style.width = style;
    this.fxCanvas.style.height = `${STAGE.height * this.scale}px`;
  }

  installInput() {
    const toStage = (clientX: number, clientY: number) => ({
      x: (clientX - this.offset.x) / this.scale,
      y: (clientY - this.offset.y) / this.scale,
    });

    window.addEventListener("pointermove", (event) => {
      const p = toStage(event.clientX, event.clientY);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.pointerMove(p.x, p.y);
    });
    window.addEventListener("pointerdown", async (event) => {
      const p = toStage(event.clientX, event.clientY);
      this.mouse.down = true;
      await this.assets.unlockAudio();
      if (event.button === 2) {
        this.rightClick(p.x, p.y);
      } else {
        this.click(p.x, p.y);
      }
    });
    window.addEventListener("pointerup", () => {
      this.mouse.down = false;
    });
    window.addEventListener("contextmenu", (event) => event.preventDefault());
    window.addEventListener("keydown", async (event) => {
      if (event.repeat) return;
      await this.assets.unlockAudio();
      this.keyDown(event.code);
    });
  }

  publishApi() {
    const api = {
      version: 2 as const,
      reset: (options?: { seed?: number }) => {
        this.reset(options);
      },
      step: (ticks: number) => {
        if (!Number.isInteger(ticks) || ticks < 0) throw new Error("ticks must be a non-negative integer");
        this.autoStep = false;
        for (let i = 0; i < ticks; i += 1) this.tick(1 / 60);
      },
      setAutoStep: (enabled: boolean) => {
        this.autoStep = enabled;
      },
      snapshot: () => this.snapshot(),
      panelButtons: () => this.panelButtons(),
      menuButtons: () => this.menuButtons(),
      statusControls: () => this.statusControls(),
      startRun: (options?: { map?: MapId; difficulty?: DifficultyId }) =>
        this.startRun(options?.map ?? "substation", options?.difficulty ?? "medium"),
      setCharge: (amount: number) => {
        this.charge = amount;
      },
      setIntegrity: (amount: number) => {
        this.integrity = amount;
      },
      setRefinement: (level: number) => {
        this.refinement = clamp(level, 0, 8);
      },
      setWave: (n: number) => {
        this.wave = Math.max(0, n);
      },
      setNextRoll: (type: BaseTowerType | null, quality?: number) => {
        this.nextRollOverride = type ? { type, quality: quality ?? 1 } : null;
      },
      placeRock: (col: number, row: number) => this.placeRock(col, row),
      select: (id: string) => {
        this.selectedId = id;
      },
      setCombineSet: (ids: string[]) => {
        this.combineSet = new Set(ids);
      },
      keep: (id: string) => this.keep(id),
      downgrade: (id: string) => this.downgrade(id),
      combine: (id: string) => this.combine(id),
      dismantle: (id: string) => this.dismantle(id),
      setTargeting: (id: string, priority: Priority) => {
        const tower = this.findTower(id);
        if (tower) tower.targetPriority = priority;
      },
      upgradeQuality: () => this.upgradeQuality(),
      upgradeCombo: (id: string) => this.upgradeCombo(id),
      spawnUnit: (type: EnemyType, options?: { count?: number; wave?: number }) =>
        this.spawnManualUnits(type, options?.count ?? 1, options?.wave ?? (this.wave || 1)),
      setUnitHp: (id: string, hp: number) => {
        const unit = this.units.find((u) => u.id === id);
        if (unit && !unit.invincible) unit.hp = clamp(hp, 1, unit.maxHp);
      },
      keyDown: (code: string) => this.keyDown(code),
      keyUp: (_code: string) => undefined,
      press: (code: string) => this.keyDown(code),
      pointerMove: (x: number, y: number) => this.pointerMove(x, y),
      click: (x: number, y: number) => this.click(x, y),
      rightClick: (x: number, y: number) => this.rightClick(x, y),
      shiftClick: (x: number, y: number) => this.shiftClick(x, y),
    };
    (window as Window & { __foundry: typeof api }).__foundry = api;
  }

  reset(options?: { seed?: number }) {
    this.rng = new Rng(options?.seed ?? 1);
    this.screen = "title";
    this.phase = null;
    this.paused = false;
    this.autoStep = false;
    this.map = null;
    this.wave = 0;
    this.totalWaves = 0;
    this.charge = 10;
    this.integrity = 20;
    this.refinement = 0;
    this.stampsLeft = 5;
    this.speed = 1;
    this.selectedId = null;
    this.combineSet.clear();
    this.overlays = { combos: false, dmgBoard: false };
    this.held = null;
    this.towers = [];
    this.units = [];
    this.projectiles = [];
    this.effects = [];
    this.waveSpawns = [];
    this.waveClock = 0;
    this.mazeRating = 0;
    this.simTime = 0;
    this.pathCache = [];
  }

  startRun(mapId: MapId, difficultyId: DifficultyId) {
    this.replayConfig = { map: mapId, difficulty: difficultyId };
    this.map = getMap(mapId);
    this.difficulty = getDifficulty(difficultyId);
    this.screen = "playing";
    this.phase = "build";
    this.paused = false;
    this.wave = 0;
    this.totalWaves = this.difficulty.waves;
    this.charge = 10;
    this.integrity = 20;
    this.refinement = 0;
    this.stampsLeft = 5;
    this.selectedId = null;
    this.towers = [];
    this.units = [];
    this.projectiles = [];
    this.waveSpawns = [];
    this.waveClock = 0;
    this.effects = [];
    this.mazeRating = 0;
    this.overlays = { combos: false, dmgBoard: false };
    this.held = null;
    this.autoStep = true;
    this.recomputeMaze();
    this.loopMusic();
  }

  async loopMusic() {
    if (this.music) {
      try {
        this.music.stop();
      } catch {}
    }
    this.music = (await this.assets.play("audio/reactor-bed.wav", { loop: true, gain: 0.25 })) ?? null;
  }

  pointerMove(x: number, y: number) {
    if (this.held?.active) {
      const col = Math.floor(x / BOARD.tile);
      const row = Math.floor((y - BOARD.y) / BOARD.tile);
      this.held.col = col;
      this.held.row = row;
      this.held.legal = this.canPlace(col, row, true);
    }
    this.hoverMaze = x >= 330 && x <= 430 && y <= STATUS.h;
    this.hoverTooltip = "";
  }

  rightClick(_x: number, _y: number) {
    if (this.held?.active) {
      this.held = null;
      return;
    }
  }

  click(x: number, y: number) {
    if (this.screen !== "playing") {
      const menu = this.menuButtons();
      const hit = menu.find((btn) => !btn.disabled && x >= btn.x && y >= btn.y && x <= btn.x + btn.w && y <= btn.y + btn.h);
      hit?.onClick?.();
      return;
    }
    const status = this.statusControls();
    const statusHit = status.find((btn) => x >= btn.x && y >= btn.y && x <= btn.x + btn.w && y <= btn.y + btn.h);
    if (statusHit) {
      statusHit.onClick?.();
      return;
    }
    if (y <= STATUS.h && x >= 660 && x <= 740) {
      this.overlays.combos = !this.overlays.combos;
      return;
    }
    if (y <= STATUS.h && x >= 748 && x <= 870) {
      this.overlays.dmgBoard = !this.overlays.dmgBoard;
      return;
    }
    if (x >= PANEL.x + 16 && x <= PANEL.x + PANEL.w - 16 && y >= PANEL.y + 146 && y <= PANEL.y + 174) {
      this.upgradeQuality();
      return;
    }
    if (x >= PANEL.x + 16 && x <= PANEL.x + PANEL.w - 16 && y >= PANEL.y + 186 && y <= PANEL.y + 216) {
      this.armRock();
      return;
    }
    const panel = this.panelButtons();
    const panelHit = panel.find((btn) => !btn.disabled && x >= btn.x && y >= btn.y && x <= btn.x + btn.w && y <= btn.y + btn.h);
    if (panelHit) {
      panelHit.onClick?.();
      return;
    }
    if (this.held?.active) {
      this.placeRock(this.held.col, this.held.row);
      return;
    }
    if (x >= BOARD.x && x <= BOARD.x + 1000 && y >= BOARD.y && y <= BOARD.y + 660) {
      const tower = this.towers
        .slice()
        .reverse()
        .find((t) => x >= t.col * 20 && x <= t.col * 20 + 40 && y >= BOARD.y + t.row * 20 && y <= BOARD.y + t.row * 20 + 40);
      this.selectedId = tower?.id ?? null;
      if (!tower) this.combineSet.clear();
    }
  }

  shiftClick(x: number, y: number) {
    if (this.screen !== "playing") return;
    const tower = this.towers
      .slice()
      .reverse()
      .find((t) => x >= t.col * 20 && x <= t.col * 20 + 40 && y >= BOARD.y + t.row * 20 && y <= BOARD.y + t.row * 20 + 40);
    if (!tower || tower.kind === "blocker" || tower.kind === "combo") return;
    if (this.combineSet.has(tower.id)) this.combineSet.delete(tower.id);
    else this.combineSet.add(tower.id);
    this.selectedId = tower.id;
  }

  keyDown(code: string) {
    if (code === "Backquote") {
      this.debugOverlay = !this.debugOverlay;
      return;
    }
    if (this.screen !== "playing") {
      this.handleMenuKey(code);
      return;
    }
    switch (code) {
      case "KeyB":
        this.armRock();
        break;
      case "KeyK":
        if (this.selectedId) this.keep(this.selectedId);
        break;
      case "KeyG":
        if (this.selectedId) this.downgrade(this.selectedId);
        break;
      case "KeyC":
        if (this.selectedId) this.combine(this.selectedId);
        break;
      case "KeyU":
        if (this.selectedId && this.findTower(this.selectedId)?.kind === "combo") this.upgradeCombo(this.selectedId);
        else this.upgradeQuality();
        break;
      case "KeyT":
        if (this.selectedId) this.cycleTargeting(this.selectedId);
        break;
      case "Delete":
      case "Backspace":
      case "KeyX":
        if (this.selectedId) this.dismantle(this.selectedId);
        break;
      case "KeyF":
        this.speed = SPEED_OPTIONS[(SPEED_OPTIONS.indexOf(this.speed) + 1) % SPEED_OPTIONS.length];
        break;
      case "Space":
        if (this.phase === "wave" || this.phase === "finale") this.paused = !this.paused;
        break;
      case "Escape":
        if (this.held?.active) this.held = null;
        else if (this.selectedId) {
          this.selectedId = null;
          this.combineSet.clear();
        } else if (this.screen === "playing") {
          this.screen = "paused";
        } else if (this.screen === "paused") {
          this.screen = "playing";
          this.paused = false;
        }
        break;
      case "KeyM":
        this.muted = !this.muted;
        this.assets.setMuted(this.muted);
        break;
      case "KeyV":
        this.overlays.combos = !this.overlays.combos;
        break;
      case "KeyL":
        this.overlays.dmgBoard = !this.overlays.dmgBoard;
        break;
      default:
        break;
    }
  }

  handleMenuKey(code: string) {
    const buttons = this.menuButtons();
    if (!buttons.length) return;
    if (code === "ArrowUp" || code === "KeyW") {
      this.currentMenuHighlight = (this.currentMenuHighlight + buttons.length - 1) % buttons.length;
    } else if (code === "ArrowDown" || code === "KeyS") {
      this.currentMenuHighlight = (this.currentMenuHighlight + 1) % buttons.length;
    } else if (code === "Enter" || code === "Space") {
      buttons[this.currentMenuHighlight]?.onClick?.();
    } else if (code === "Escape") {
      if (this.screen === "mapselect") this.screen = "title";
      else if (this.screen === "difficultyselect") this.screen = "mapselect";
      else if (this.screen === "howto") this.screen = "title";
      else if (this.screen === "paused") this.screen = "playing";
    }
  }

  armRock() {
    if (this.screen !== "playing" || this.phase !== "build" || this.stampsLeft <= 0) return;
    if (!this.held) this.held = { active: true, col: 0, row: 0, legal: false };
    this.held.active = true;
    this.held.col = clamp(Math.floor(this.mouse.x / BOARD.tile), 0, 48);
    this.held.row = clamp(Math.floor((this.mouse.y - BOARD.y) / BOARD.tile), 0, 31);
    this.held.legal = this.canPlace(this.held.col, this.held.row, true);
    void this.assets.play("audio/stamp.wav", { gain: 0.4 });
  }

  findTower(id: string | null) {
    return this.towers.find((tower) => tower.id === id) ?? null;
  }

  recomputeCenters() {
    for (const tower of this.towers) {
      const c = towerCenter(tower.col, tower.row);
      tower.cx = c.x;
      tower.cy = c.y;
    }
  }

  recomputeAuras() {
    for (const tower of this.towers) tower.damageBonus = 0;
    const sources = this.towers.filter((tower) => tower.kind !== "blocker" && tower.auraRadius > 0);
    for (const source of sources) {
      for (const target of this.towers) {
        if (target.id === source.id || target.kind === "blocker") continue;
        if ((target.type === "regulator" && target.kind !== "combo") || target.kind === "candidate") continue;
        if (dist(source, target) <= source.auraRadius) target.damageBonus = Math.min(1, target.damageBonus + source.auraBonus);
      }
    }
  }

  canPlace(col: number, row: number, considerReroll = false) {
    if (!this.map) return false;
    if (col < 0 || row < 0 || col > 48 || row > 31) return false;
    const allowedReroll = considerReroll
      ? this.towers.find((t) => t.kind === "blocker" && t.col === col && t.row === row) ?? null
      : null;
    for (let dc = 0; dc < 2; dc += 1) {
      for (let dr = 0; dr < 2; dr += 1) {
        const c = col + dc;
        const r = row + dr;
        for (const block of this.map.fixedBlocks) {
          if (c >= block.c0 && c <= block.c1 && r >= block.r0 && r <= block.r1) return false;
        }
        for (const wp of this.map.waypoints) {
          if (waypointPlatformTiles(wp.col, wp.row).some((tile) => tile.col === c && tile.row === r)) return false;
        }
        for (const tower of this.towers) {
          if (allowedReroll?.id === tower.id) continue;
          if (c >= tower.col && c < tower.col + 2 && r >= tower.row && r < tower.row + 2) return false;
        }
      }
    }
    const temp = { id: "__test", kind: "blocker" as const, type: null, quality: null, level: null, col, row, cx: 0, cy: 0, heading: 0, fireCooldown: 0, targetPriority: null, damageDealt: 0, kills: 0, auraRadius: 0, auraBonus: 0, damageBonus: 0 };
    const towers = allowedReroll ? this.towers.filter((t) => t.id !== allowedReroll.id) : this.towers.slice();
    towers.push(temp);
    return this.pathExistsWith(towers);
  }

  pathExistsWith(towers: Tower[]) {
    if (!this.map) return false;
    let from = this.map.entry;
    for (const waypoint of this.map.waypoints) {
      if (!this.findSegmentPath(from, waypoint, towers)) return false;
      from = waypoint;
    }
    return !!this.findSegmentPath(from, this.map.collector, towers);
  }

  occupancy(towers = this.towers) {
    const blocked = new Set<string>();
    const waypoint = new Set<string>();
    if (!this.map) return { blocked, waypoint };
    for (const block of this.map.fixedBlocks) {
      for (let c = block.c0; c <= block.c1; c += 1) {
        for (let r = block.r0; r <= block.r1; r += 1) blocked.add(`${c},${r}`);
      }
    }
    for (const wp of this.map.waypoints) {
      for (const tile of waypointPlatformTiles(wp.col, wp.row)) waypoint.add(`${tile.col},${tile.row}`);
    }
    for (const tower of towers) {
      for (let dc = 0; dc < 2; dc += 1) {
        for (let dr = 0; dr < 2; dr += 1) blocked.add(`${tower.col + dc},${tower.row + dr}`);
      }
    }
    return { blocked, waypoint };
  }

  findSegmentPath(from: { col: number; row: number }, to: { col: number; row: number }, towers = this.towers) {
    const { blocked } = this.occupancy(towers);
    const start = `${from.col},${from.row}`;
    const goal = `${to.col},${to.row}`;
    const open = new Set([start]);
    const came = new Map<string, string>();
    const g = new Map<string, number>([[start, 0]]);
    const f = new Map<string, number>([[start, Math.hypot(to.col - from.col, to.row - from.row)]]);
    const dirs = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, Math.SQRT2],
      [1, -1, Math.SQRT2],
      [-1, 1, Math.SQRT2],
      [-1, -1, Math.SQRT2],
    ] as const;
    while (open.size) {
      let current = "";
      let best = Infinity;
      for (const key of open) {
        const value = f.get(key) ?? Infinity;
        if (value < best) {
          best = value;
          current = key;
        }
      }
      if (current === goal) {
        const tiles = [current];
        while (came.has(current)) {
          current = came.get(current)!;
          tiles.push(current);
        }
        return tiles.reverse().map((node) => {
          const [c, r] = node.split(",").map(Number);
          return tileCenter(c, r);
        });
      }
      open.delete(current);
      const [cc, rr] = current.split(",").map(Number);
      for (const [dc, dr, cost] of dirs) {
        const nc = cc + dc;
        const nr = rr + dr;
        if (nc < 0 || nr < 0 || nc >= BOARD.cols || nr >= BOARD.rows) continue;
        if (blocked.has(`${nc},${nr}`) && `${nc},${nr}` !== goal) continue;
        if (Math.abs(dc) + Math.abs(dr) === 2) {
          if (blocked.has(`${cc + dc},${rr}`) || blocked.has(`${cc},${rr + dr}`)) continue;
        }
        const next = `${nc},${nr}`;
        const tentative = (g.get(current) ?? Infinity) + cost;
        if (tentative < (g.get(next) ?? Infinity)) {
          came.set(next, current);
          g.set(next, tentative);
          f.set(next, tentative + Math.hypot(to.col - nc, to.row - nr));
          open.add(next);
        }
      }
    }
    return null;
  }

  recomputeMaze() {
    if (!this.map) return;
    const full: Vec2[] = [];
    let from = this.map.entry;
    let length = 0;
    for (const target of [...this.map.waypoints, this.map.collector]) {
      const segment = this.findSegmentPath(from, target);
      if (!segment) return;
      for (let i = 0; i < segment.length; i += 1) {
        if (full.length && i === 0) continue;
        full.push(segment[i]);
      }
      for (let i = 1; i < segment.length; i += 1) {
        length += dist(segment[i - 1], segment[i]) / BOARD.tile;
      }
      from = target;
    }
    this.pathCache = full;
    this.mazeLength = length;
    this.recomputeCenters();
    this.recomputeAuras();
  }

  randomRoll() {
    if (this.nextRollOverride) {
      const roll = this.nextRollOverride;
      this.nextRollOverride = null;
      return roll;
    }
    return {
      type: BASE_TYPES[this.rng.int(BASE_TYPES.length)],
      quality: this.rng.weightedIndex(REFINE_ODDS[this.refinement]) + 1,
    };
  }

  placeRock(col: number, row: number) {
    if (this.screen !== "playing" || this.phase !== "build" || this.stampsLeft <= 0) return false;
    if (!this.canPlace(col, row, true)) return false;
    const rerollTarget = this.towers.find((tower) => tower.kind === "blocker" && tower.col === col && tower.row === row);
    if (rerollTarget) this.towers = this.towers.filter((tower) => tower.id !== rerollTarget.id);
    const roll = this.randomRoll();
    const center = towerCenter(col, row);
    this.towers.push({
      id: `tower-${this.nextId++}`,
      kind: "candidate",
      type: roll.type,
      quality: roll.quality,
      level: null,
      col,
      row,
      cx: center.x,
      cy: center.y,
      heading: 0,
      fireCooldown: 0,
      targetPriority: null,
      damageDealt: 0,
      kills: 0,
      auraRadius: roll.type === "regulator" ? regulatorAura(roll.quality).radius : 0,
      auraBonus: roll.type === "regulator" ? regulatorAura(roll.quality).bonus : 0,
      damageBonus: 0,
    });
    this.stampsLeft -= 1;
    this.selectedId = this.towers[this.towers.length - 1].id;
    this.recomputeMaze();
    this.spawnEffect("build-spark", center.x - 40, center.y - 40, 80, 80, 0.75);
    void this.assets.play("audio/stamp.wav", { gain: 0.45, rate: 0.95 + this.rng.next() * 0.1 });
    if (this.stampsLeft > 0) this.armRock();
    else this.held = null;
    return true;
  }

  finalizeHarvest(keptIds: string[], resultId: string) {
    for (const tower of this.towers) {
      if (tower.kind === "candidate" && !keptIds.includes(tower.id) && tower.id !== resultId) {
        tower.kind = "blocker";
        tower.type = null;
        tower.quality = null;
        tower.targetPriority = null;
        tower.auraRadius = 0;
        tower.auraBonus = 0;
      }
    }
    this.phase = "wave";
    this.wave += 1;
    this.waveClock = 0;
    this.waveSpawns = this.composeWave(this.wave);
    this.stampsLeft = 0;
    this.held = null;
    void this.assets.play("audio/settle.wav", { gain: 0.35 });
  }

  keep(id: string) {
    const tower = this.findTower(id);
    if (!tower || tower.kind !== "candidate" || this.phase !== "build") return;
    tower.kind = "component";
    if (tower.type !== "regulator") tower.targetPriority = "first";
    this.finalizeHarvest([tower.id], tower.id);
  }

  downgrade(id: string) {
    const tower = this.findTower(id);
    if (!tower || tower.kind !== "candidate" || this.phase !== "build" || !tower.quality || tower.quality <= 1) return;
    tower.kind = "component";
    tower.quality -= 1;
    if (tower.type === "regulator") {
      const aura = regulatorAura(tower.quality);
      tower.auraRadius = aura.radius;
      tower.auraBonus = aura.bonus;
    } else {
      tower.targetPriority = "first";
    }
    this.finalizeHarvest([tower.id], tower.id);
  }

  candidateIds() {
    return this.towers.filter((tower) => tower.kind === "candidate").map((tower) => tower.id);
  }

  towerCanQualityCombine(initiator: Tower, partner: Tower) {
    return (
      initiator.kind !== "blocker" &&
      initiator.kind !== "combo" &&
      partner.kind !== "blocker" &&
      partner.kind !== "combo" &&
      initiator.type === partner.type &&
      initiator.quality === partner.quality &&
      initiator.quality !== null &&
      initiator.quality < 5
    );
  }

  findQualityPartner(initiator: Tower) {
    const pool = this.combineSet.size > 1 ? [...this.combineSet].map((id) => this.findTower(id)).filter(Boolean) as Tower[] : this.towers;
    return pool.find((tower) => tower.id !== initiator.id && this.towerCanQualityCombine(initiator, tower)) ?? null;
  }

  findRecipeMatch(initiator: Tower) {
    if (initiator.kind === "combo" || initiator.kind === "blocker" || !initiator.type || !initiator.quality) return null;
    const pool = this.combineSet.size > 1
      ? [...this.combineSet].map((id) => this.findTower(id)).filter(Boolean) as Tower[]
      : this.towers.filter((tower) => tower.kind !== "blocker" && tower.kind !== "combo");
    for (const combo of COMBOS) {
      const remaining = combo.recipe.map((item) => `${item.type}@${item.quality}`);
      const chosen: Tower[] = [];
      const sorted = pool
        .filter((tower) => tower.id === initiator.id || tower.kind === "candidate" || tower.kind === "component")
        .sort((a, b) => Number(b.kind === "candidate") - Number(a.kind === "candidate"));
      for (const tower of sorted) {
        const tag = `${tower.type}@${tower.quality}`;
        const idx = remaining.indexOf(tag);
        if (idx >= 0) {
          remaining.splice(idx, 1);
          chosen.push(tower);
        }
      }
      if (!remaining.length && chosen.some((tower) => tower.id === initiator.id)) return { combo, towers: chosen };
    }
    return null;
  }

  combine(id: string) {
    const initiator = this.findTower(id);
    if (!initiator || initiator.kind === "blocker" || initiator.kind === "combo") return;
    const recipe = this.findRecipeMatch(initiator);
    if (recipe) {
      this.combineRecipe(initiator, recipe.combo, recipe.towers);
      return;
    }
    const partner = this.findQualityPartner(initiator);
    if (partner) this.combineQuality(initiator, partner);
  }

  combineQuality(initiator: Tower, partner: Tower) {
    if (!initiator.type || !initiator.quality) return;
    const spendsFresh = initiator.kind === "candidate" || partner.kind === "candidate";
    initiator.kind = "component";
    initiator.quality += 1;
    initiator.targetPriority = initiator.type === "regulator" ? null : initiator.targetPriority ?? "first";
    if (initiator.type === "regulator") {
      const aura = regulatorAura(initiator.quality);
      initiator.auraRadius = aura.radius;
      initiator.auraBonus = aura.bonus;
    }
    partner.kind = "blocker";
    partner.type = null;
    partner.quality = null;
    partner.targetPriority = null;
    const usedFresh = initiator.kind === "candidate" || partner.kind === "candidate";
    this.spawnEffect("combine-flash", initiator.cx - 50, initiator.cy - 50, 100, 100, 0.85);
    void this.assets.play("audio/combine.wav", { gain: 0.45 });
    this.recomputeMaze();
    if (this.phase === "build" && spendsFresh) {
      this.finalizeHarvest([initiator.id], initiator.id);
    }
  }

  combineRecipe(initiator: Tower, combo: ComboDef, towers: Tower[]) {
    const spendsFresh = towers.some((tower) => tower.kind === "candidate");
    initiator.kind = "combo";
    initiator.type = combo.id;
    initiator.quality = null;
    initiator.level = 0;
    initiator.targetPriority = "first";
    initiator.auraRadius = 0;
    initiator.auraBonus = 0;
    for (const ability of combo.abilities) {
      if (ability.kind === "aura") {
        initiator.auraRadius = ability.value[0];
        initiator.auraBonus = ability.value[1];
      }
    }
    for (const tower of towers) {
      if (tower.id === initiator.id) continue;
      tower.kind = "blocker";
      tower.type = null;
      tower.quality = null;
      tower.targetPriority = null;
      tower.auraRadius = 0;
      tower.auraBonus = 0;
    }
    this.spawnEffect("combine-flash", initiator.cx - 60, initiator.cy - 60, 120, 120, 0.95);
    void this.assets.play("audio/combine.wav", { gain: 0.55, rate: 0.9 });
    this.recomputeMaze();
    if (this.phase === "build" && spendsFresh) {
      this.finalizeHarvest([initiator.id], initiator.id);
    }
  }

  dismantle(id: string) {
    if (this.phase !== "build") return;
    this.towers = this.towers.filter((tower) => tower.id !== id);
    if (this.selectedId === id) this.selectedId = null;
    this.combineSet.delete(id);
    this.recomputeMaze();
  }

  upgradeQuality() {
    const cost = REFINE_COSTS[this.refinement];
    if (cost === undefined || this.charge < cost) return;
    this.charge -= cost;
    this.refinement += 1;
  }

  upgradeCombo(id: string) {
    const tower = this.findTower(id);
    if (!tower || tower.kind !== "combo" || tower.level === null || tower.level >= 3 || typeof tower.type !== "string") return;
    const cost = comboUpgradeCost(tower.type, tower.level + 1);
    if (this.charge < cost) return;
    this.charge -= cost;
    tower.level += 1;
  }

  cycleTargeting(id: string) {
    const tower = this.findTower(id);
    if (!tower || !tower.targetPriority) return;
    tower.targetPriority = PRIORITIES[(PRIORITIES.indexOf(tower.targetPriority) + 1) % PRIORITIES.length];
  }

  composeWave(wave: number) {
    const events: SpawnEvent[] = [];
    const push = (type: EnemyType, count: number, spacing = 0.65, start = events.length ? events[events.length - 1].at + spacing : 0) => {
      for (let i = 0; i < count; i += 1) events.push({ at: start + i * spacing, type });
    };
    const base = 6 + wave;
    push("mote", Math.max(4, Math.floor(base * 0.5)));
    if (wave > 2) push("spark", Math.floor(base * 0.35), 0.42);
    if (wave > 6) push("cluster", Math.floor(base * 0.45), 0.26);
    if (wave > 8) push("slug", Math.max(1, Math.floor(wave / 6)), 1.2);
    if (wave % 4 === 0) push("filament", Math.max(2, Math.floor(wave / 4)), 0.5);
    if (wave === Math.round(this.totalWaves / 2) || wave === this.totalWaves) push("dynamo", 1, 1.5);
    return events.sort((a, b) => a.at - b.at);
  }

  spawnManualUnits(type: EnemyType, count: number, wave: number) {
    if (!this.map) return;
    this.phase = type === "overload" ? "finale" : "wave";
    for (let i = 0; i < count; i += 1) this.spawnUnit(type, wave);
  }

  spawnUnit(type: EnemyType, wave: number) {
    if (!this.map) return;
    const center = tileCenter(this.map.entry.col, this.map.entry.row);
    const stat = ENEMIES[type];
    const path = type === "filament" ? this.straightLinePath() : this.pathCache.slice();
    this.units.push({
      id: `unit-${this.nextId++}`,
      type,
      x: center.x,
      y: center.y,
      hp: hpForWave(type === "overload" ? "dynamo" : type, this.difficulty.id, wave),
      maxHp: hpForWave(type === "overload" ? "dynamo" : type, this.difficulty.id, wave),
      baseSpeed: stat.speed,
      speed: stat.speed,
      bounty: stat.bounty,
      leak: stat.leak,
      flying: stat.flying,
      waypointIndex: 1,
      progress: 0,
      path,
      pathIndex: 0,
      slowFactor: 1,
      slowUntil: 0,
      burnDps: 0,
      burnUntil: 0,
      burnSourceId: null,
      invincible: type === "overload",
    });
  }

  straightLinePath() {
    if (!this.map) return [];
    return [this.map.entry, ...this.map.waypoints, this.map.collector].map((node) => tileCenter(node.col, node.row));
  }

  towerStats(tower: Tower) {
    if (tower.kind === "blocker") return { range: 0, damage: 0, fireRate: 0, abilities: [] as string[] };
    if (tower.kind === "combo" && tower.type) {
      const combo = getCombo(tower.type);
      const level = tower.level ?? 0;
      return {
        range: combo.range + COMBO_LEVEL_RANGE_BONUS[level],
        damage: Math.round(combo.damage * COMBO_LEVEL_MULTIPLIERS[level] * (1 + tower.damageBonus)),
        fireRate: combo.fireRate,
        abilities: combo.abilities.map((ability) => ability.kind),
      };
    }
    const type = tower.type as BaseTowerType;
    if (!type || !tower.quality) return { range: 0, damage: 0, fireRate: 0, abilities: [] as string[] };
    if (type === "regulator") return { range: 0, damage: 0, fireRate: 0, abilities: ["aura"] };
    return {
      range: qualityRange(type, tower.quality),
      damage: Math.round(qualityDamage(type, tower.quality) * (1 + tower.damageBonus)),
      fireRate: BASE_TOWERS[type].fireRate,
      abilities:
        type === "coil"
          ? ["chain"]
          : type === "arcnode"
            ? ["splash"]
            : type === "choke"
              ? ["slow"]
              : type === "rectifier"
                ? ["burn"]
                : [],
    };
  }

  tick(dt: number) {
    if (this.screen !== "playing") return;
    if (this.phase && this.paused && this.screen === "playing") return;
    this.simTime += dt;
    this.updateWave(dt);
    this.updateUnits(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.updateEffects(dt);
    this.checkWaveState();
  }

  updateWave(dt: number) {
    if (this.phase !== "wave") return;
    this.waveClock += dt;
    while (this.waveSpawns.length && this.waveSpawns[0].at <= this.waveClock) {
      const event = this.waveSpawns.shift()!;
      this.spawnUnit(event.type, this.wave);
    }
  }

  updateUnits(dt: number) {
    for (let i = this.units.length - 1; i >= 0; i -= 1) {
      const unit = this.units[i];
      if (this.simTime > unit.slowUntil) unit.slowFactor = 1;
      unit.speed = unit.baseSpeed * unit.slowFactor;
      if (this.simTime <= unit.burnUntil && unit.burnDps > 0) {
        const burn = unit.burnDps * dt;
        if (unit.invincible) this.mazeRating += burn;
        else unit.hp -= burn;
      }
      if (!unit.invincible && unit.hp <= 0) {
        this.killUnit(unit);
        this.units.splice(i, 1);
        continue;
      }
      const next = unit.path[unit.pathIndex + 1];
      if (!next) {
        if (unit.invincible) {
          this.screen = "victory";
          this.phase = null;
        } else {
          this.integrity -= unit.leak;
          this.spawnEffect("leak-alarm", BOARD.w - 80, BOARD.y + 320, 120, 120, 0.8);
          void this.assets.play("audio/leak.wav", { gain: 0.45 });
          this.units.splice(i, 1);
          if (this.integrity <= 0) {
            this.screen = "overload";
            this.phase = null;
          }
        }
        continue;
      }
      const segment = dist(unit, next);
      if (segment <= unit.speed * dt) {
        unit.x = next.x;
        unit.y = next.y;
        unit.pathIndex += 1;
        unit.progress = unit.pathIndex;
        unit.waypointIndex = Math.min((this.map?.waypoints.length ?? 0) + 1, unit.pathIndex + 1);
      } else {
        const t = (unit.speed * dt) / segment;
        unit.x = lerp(unit.x, next.x, t);
        unit.y = lerp(unit.y, next.y, t);
        unit.progress = unit.pathIndex + t;
      }
    }
  }

  updateTowers(dt: number) {
    const firing = this.towers.filter((tower) => tower.kind === "component" || tower.kind === "combo");
    for (const tower of firing) {
      const stats = this.towerStats(tower);
      if (!stats.fireRate || !stats.damage || !stats.range) continue;
      tower.fireCooldown -= dt;
      const candidates = this.units.filter((unit) => dist(unit, tower) <= stats.range);
      if (!candidates.length) continue;
      if (tower.fireCooldown > 0) continue;
      const count = tower.kind === "combo" && tower.type ? (getCombo(tower.type).abilities.find((a) => a.kind === "multishot")?.value[0] ?? 1) : 1;
      const chosen = this.chooseTargets(candidates, tower, count);
      tower.fireCooldown = 1 / stats.fireRate;
      for (const target of chosen) this.fireAt(tower, target, stats.damage);
    }
  }

  chooseTargets(units: Unit[], tower: Tower, count: number) {
    const priority = tower.targetPriority ?? "first";
    const sorted = units.slice().sort((a, b) => this.priorityScore(b, tower, priority) - this.priorityScore(a, tower, priority));
    return sorted.slice(0, count);
  }

  priorityScore(unit: Unit, tower: Tower, priority: Priority) {
    if (priority === "first") return unit.progress * 1000 - unit.hp * 0.01;
    if (priority === "last") return -unit.progress * 1000;
    if (priority === "nearest") return -dist(unit, tower);
    if (priority === "strongest") return unit.hp * 10 + unit.progress;
    return -unit.hp * 10 + unit.progress;
  }

  fireAt(tower: Tower, target: Unit, damage: number) {
    const dx = target.x - tower.cx;
    const dy = target.y - tower.cy;
    const heading = Math.atan2(dy, dx);
    tower.heading = heading;
    const speed = 320;
    const combo = tower.kind === "combo" && tower.type ? getCombo(tower.type) : null;
    const proj: Projectile = {
      id: `proj-${this.nextId++}`,
      type: String(tower.type),
      x: tower.cx,
      y: tower.cy,
      vx: Math.cos(heading) * speed,
      vy: Math.sin(heading) * speed,
      heading,
      damage,
      towerId: tower.id,
      targetId: target.id,
    };
    if (tower.kind === "combo" && combo) {
      for (const ability of combo.abilities) {
        if (ability.kind === "splash") proj.splashRadius = ability.value[0];
        if (ability.kind === "chain") proj.chain = { leaps: ability.value[0], range: ability.value[1], falloff: ability.value[2] };
        if (ability.kind === "slow") proj.slow = [ability.value[0], ability.value[1]];
        if (ability.kind === "burn") proj.burn = [ability.value[0], ability.value[1]];
        if (ability.kind === "crit" && this.rng.next() < ability.value[0]) {
          proj.damage *= ability.value[1];
          proj.crit = true;
        }
      }
    } else if (tower.type === "coil" && tower.quality) {
      proj.chain = { leaps: coilLeaps(tower.quality), range: 70, falloff: 0.7 };
    } else if (tower.type === "arcnode" && tower.quality) {
      proj.splashRadius = arcRadius(tower.quality);
    } else if (tower.type === "choke" && tower.quality) {
      proj.slow = [chokeSlow(tower.quality), 1.2];
    } else if (tower.type === "rectifier" && tower.quality) {
      proj.burn = [0.5, 2.0];
    }
    this.projectiles.push(proj);
    this.spawnFireEffect(tower, proj);
  }

  spawnFireEffect(tower: Tower, proj: Projectile) {
    if (proj.chain) this.spawnEffect("chain-lightning", tower.cx, tower.cy - 40, 220, 80, 0.4);
    else if (proj.splashRadius) this.spawnEffect("discharge-ring", tower.cx - 70, tower.cy - 70, 140, 140, 0.7);
    else if (tower.type === "emitter") this.spawnEffect("spark-spray", tower.cx, tower.cy - 40, 140, 80, 0.45);
    else this.spawnEffect("arc-bolt", tower.cx, tower.cy - 30, 180, 60, 0.35);
    const audio =
      tower.type === "coil"
        ? "audio/chain.wav"
        : tower.type === "arcnode" || tower.type === "discharge"
          ? "audio/discharge.wav"
          : "audio/zap.wav";
    void this.assets.play(audio, { gain: 0.3, rate: 0.95 + this.rng.next() * 0.1 });
  }

  updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const proj = this.projectiles[i];
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      const target = proj.targetId ? this.units.find((unit) => unit.id === proj.targetId) ?? null : null;
      if (!target) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (dist(proj, target) < 12) {
        this.resolveImpact(proj, target);
        this.projectiles.splice(i, 1);
      }
    }
  }

  resolveImpact(proj: Projectile, target: Unit) {
    const victims = proj.splashRadius
      ? this.units.filter((unit) => dist(unit, target) <= proj.splashRadius!)
      : [target];
    let chainVictims = victims.slice();
    if (proj.chain) {
      const hit = [target];
      let last = target;
      let dmg = proj.damage;
      for (let i = 0; i < proj.chain.leaps; i += 1) {
        const next = this.units
          .filter((unit) => !hit.includes(unit) && dist(unit, last) <= proj.chain!.range)
          .sort((a, b) => dist(a, last) - dist(b, last))[0];
        if (!next) break;
        hit.push(next);
        last = next;
      }
      chainVictims = hit;
      let scaled = proj.damage;
      for (const unit of hit) {
        this.applyDamage(unit, scaled, proj.towerId, proj.slow, proj.burn);
        scaled *= proj.chain.falloff;
      }
    } else {
      for (const unit of chainVictims) this.applyDamage(unit, proj.damage, proj.towerId, proj.slow, proj.burn);
    }
    this.spawnEffect("impact-burst", target.x - 30, target.y - 30, 60, 60, proj.crit ? 0.55 : 0.35);
    void this.assets.play(proj.burn ? "audio/burn.wav" : proj.slow ? "audio/slow.wav" : "audio/kill.wav", { gain: 0.2 });
  }

  applyDamage(unit: Unit, amount: number, towerId: string, slow?: [number, number], burn?: [number, number]) {
    if (unit.invincible) {
      this.mazeRating += amount;
    } else {
      unit.hp -= amount;
    }
    const tower = this.findTower(towerId);
    if (tower) tower.damageDealt += amount;
    if (slow) {
      unit.slowFactor = Math.min(unit.slowFactor, 1 - slow[0]);
      unit.slowUntil = this.simTime + slow[1];
      this.spawnEffect("slow-snap", unit.x - 25, unit.y - 25, 50, 50, 0.4);
    }
    if (burn) {
      const burnDps = amount * burn[0];
      if (burnDps > unit.burnDps) unit.burnDps = burnDps;
      unit.burnUntil = this.simTime + burn[1];
      unit.burnSourceId = towerId;
      this.spawnEffect("burn-dot", unit.x - 25, unit.y - 25, 50, 50, 0.8);
    }
  }

  killUnit(unit: Unit) {
    const source = unit.burnSourceId ? this.findTower(unit.burnSourceId) : null;
    this.charge += unit.bounty;
    const killer = source ?? this.findTower(this.projectiles.find((p) => p.targetId === unit.id)?.towerId ?? null);
    if (killer) killer.kills += 1;
    this.spawnEffect("death-burst", unit.x - 40, unit.y - 40, unit.type === "dynamo" ? 120 : 80, unit.type === "dynamo" ? 120 : 80, unit.type === "dynamo" ? 0.9 : 0.6);
    void this.assets.play("audio/kill.wav", { gain: 0.35 });
  }

  updateEffects(dt: number) {
    this.fxCtx.clearRect(0, 0, STAGE.width, STAGE.height);
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      const fx = this.effects[i];
      fx.elapsed += dt;
      this.fxCtx.save();
      this.fxCtx.translate(fx.x, fx.y);
      fx.player.update(dt);
      this.fxCtx.restore();
      if (fx.elapsed > fx.life) this.effects.splice(i, 1);
    }
  }

  spawnEffect(name: string, x: number, y: number, w: number, h: number, life: number) {
    const system = this.assets.getParticle(name);
    if (!system) return;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const player = new ParticleCanvasPlayer(system, ctx, { clear: true, composite: "lighter" });
    this.effects.push({ player, x, y, w, h, elapsed: 0, life, name });
  }

  checkWaveState() {
    if (this.screen !== "playing") return;
    if (this.phase === "wave" && !this.waveSpawns.length && !this.units.length) {
      this.charge += waveBonus(this.wave);
      if (this.wave >= this.totalWaves) {
        this.phase = "finale";
        this.spawnManualUnits("overload", 1, this.wave);
      } else {
        this.phase = "build";
        this.stampsLeft = 5;
        this.held = null;
        this.selectedId = null;
        this.waveClock = 0;
      }
    }
  }

  panelButtons() {
    if (this.screen !== "playing" || this.phase === null || !this.selectedId || this.held?.active) {
      this.panelButtonsState = [];
      return [];
    }
    const tower = this.findTower(this.selectedId);
    if (!tower) return [];
    const slots: ButtonRect[] = [];
    const baseX = PANEL.x + 16;
    let y = 355;
    const push = (action: string, label: string, disabled: boolean, onClick?: () => void) => {
      slots.push({ action, label, x: baseX, y, w: PANEL.w - 32, h: 24, disabled, onClick });
      y += 30;
    };
    if (tower.kind === "candidate") {
      push("keep", "KEEP", this.phase !== "build", () => this.keep(tower.id));
      push("downgrade", `DOWNGRADE ${tower.quality && tower.quality > 1 ? QUALITY_NAMES[tower.quality - 2] : "—"}`, this.phase !== "build" || !tower.quality || tower.quality <= 1, () => this.downgrade(tower.id));
      push("combine", "COMBINE", !this.findQualityPartner(tower) && !this.findRecipeMatch(tower), () => this.combine(tower.id));
      const recipe = this.findRecipeMatch(tower);
      push("comborecipe", recipe ? `COMBINE SPECIAL -> ${recipe.combo.name}` : "COMBINE SPECIAL", !recipe, () => this.combine(tower.id));
      push("targeting", "TARGETING", true);
      push("remove", "DISMANTLE", this.phase !== "build", () => this.dismantle(tower.id));
    } else if (tower.kind === "component") {
      push("keep", "KEEP", true);
      push("downgrade", "DOWNGRADE", true);
      push("combine", "COMBINE", !this.findQualityPartner(tower) && !this.findRecipeMatch(tower), () => this.combine(tower.id));
      const recipe = this.findRecipeMatch(tower);
      push("comborecipe", recipe ? `COMBINE SPECIAL -> ${recipe.combo.name}` : "COMBINE SPECIAL", !recipe, () => this.combine(tower.id));
      if (tower.type !== "regulator") {
        push("targeting", `TARGETING: ${tower.targetPriority?.toUpperCase() ?? "FIRST"}`, false, () => this.cycleTargeting(tower.id));
      }
      push("remove", "DISMANTLE", this.phase !== "build", () => this.dismantle(tower.id));
    } else if (tower.kind === "combo") {
      push("comboupgrade", `UPGRADE L${(tower.level ?? 0) + 1}`, tower.level === 3 || this.charge < comboUpgradeCost(String(tower.type), (tower.level ?? 0) + 1), () => this.upgradeCombo(tower.id));
      push("targeting", `TARGETING: ${tower.targetPriority?.toUpperCase() ?? "FIRST"}`, false, () => this.cycleTargeting(tower.id));
      push("remove", "DISMANTLE", this.phase !== "build", () => this.dismantle(tower.id));
    } else {
      push("remove", "DISMANTLE", this.phase !== "build", () => this.dismantle(tower.id));
    }
    this.panelButtonsState = slots;
    return slots;
  }

  menuButtons() {
    const buttons: ButtonRect[] = [];
    const cx = 520;
    let y = 290;
    const push = (action: string, label: string, onClick: () => void) => {
      buttons.push({ action, label, x: cx, y, w: 240, h: 34, disabled: false, onClick });
      y += 46;
    };
    if (this.screen === "title") {
      push("salvage", "SALVAGE", () => { this.screen = "mapselect"; this.currentMenuHighlight = 0; });
      push("howto", "HOW TO PLAY", () => { this.screen = "howto"; this.currentMenuHighlight = 0; });
    } else if (this.screen === "mapselect") {
      push("map-substation", "THE SUBSTATION", () => { this.previewMap = "substation"; this.screen = "difficultyselect"; });
      push("map-switchyard", "THE SWITCHYARD", () => { this.previewMap = "switchyard"; this.screen = "difficultyselect"; });
      push("map-transformer", "THE TRANSFORMER YARD", () => { this.previewMap = "transformer"; this.screen = "difficultyselect"; });
      push("back", "BACK", () => { this.screen = "title"; });
    } else if (this.screen === "difficultyselect") {
      push("difficulty-easy", "EASY", () => this.startRun(this.previewMap, "easy"));
      push("difficulty-medium", "MEDIUM", () => this.startRun(this.previewMap, "medium"));
      push("difficulty-hard", "HARD", () => this.startRun(this.previewMap, "hard"));
      push("back", "BACK", () => { this.screen = "mapselect"; });
    } else if (this.screen === "howto") {
      push("back", "BACK", () => { this.screen = "title"; });
    } else if (this.screen === "paused") {
      push("resume", "RESUME", () => { this.screen = "playing"; this.paused = false; });
      push("restart", "RESTART", () => this.startRun(this.replayConfig.map, this.replayConfig.difficulty));
      push("quit", "QUIT TO MENU", () => this.reset({ seed: 1 }));
    } else if (this.screen === "victory" || this.screen === "overload") {
      push("again", this.screen === "victory" ? "PLAY AGAIN" : "TRY AGAIN", () => this.startRun(this.replayConfig.map, this.replayConfig.difficulty));
      push("menu", "MENU", () => this.reset({ seed: 1 }));
    }
    this.menuButtonsState = buttons;
    return buttons;
  }

  statusControls() {
    if (this.screen !== "playing") {
      this.statusControlsState = [];
      return [];
    }
    this.statusControlsState = [
      { action: "speed", label: `${this.speed}x`, x: 1070, y: 12, w: 52, h: 30, state: this.speed, onClick: () => { this.speed = SPEED_OPTIONS[(SPEED_OPTIONS.indexOf(this.speed) + 1) % SPEED_OPTIONS.length]; } },
      { action: "pause", label: this.paused ? "PAUSED" : "PAUSE", x: 1130, y: 12, w: 66, h: 30, state: this.paused, onClick: () => { if (this.phase === "wave" || this.phase === "finale") this.paused = !this.paused; } },
      { action: "mute", label: this.muted ? "MUTED" : "MUTE", x: 1202, y: 12, w: 60, h: 30, state: this.muted, onClick: () => { this.muted = !this.muted; this.assets.setMuted(this.muted); } },
    ];
    return this.statusControlsState;
  }

  snapshot(): GameSnapshot {
    return {
      version: 2,
      screen: this.screen,
      phase: this.phase,
      paused: this.paused,
      map: this.map?.id ?? null,
      difficulty: this.difficulty?.id ?? null,
      wave: this.wave,
      totalWaves: this.totalWaves,
      waveActive: this.phase === "wave" || this.phase === "finale" || this.units.length > 0 || this.waveSpawns.length > 0,
      charge: this.charge,
      integrity: this.integrity,
      refinement: this.refinement,
      qualityOdds: [...REFINE_ODDS[this.refinement]],
      stampsLeft: this.stampsLeft,
      speed: this.speed,
      muted: this.muted,
      mazeLength: this.mazeLength,
      mazeRating: this.mazeRating,
      selected: this.selectedId,
      combineSet: [...this.combineSet],
      overlays: { ...this.overlays },
      held: this.held ? { ...this.held } : null,
      entry: this.map ? { ...this.map.entry } : { col: 0, row: 0 },
      collector: this.map ? { ...this.map.collector } : { col: 0, row: 0 },
      waypoints: this.map?.waypoints.map((w) => ({ ...w })) ?? [],
      units: this.units.map((unit) => ({
        id: unit.id,
        type: unit.type,
        x: unit.x,
        y: unit.y,
        hp: unit.hp,
        maxHp: unit.maxHp,
        speed: unit.speed,
        baseSpeed: unit.baseSpeed,
        flying: unit.flying,
        waypointIndex: unit.waypointIndex,
        progress: unit.progress,
        slowFactor: unit.slowFactor,
        slowUntil: unit.slowUntil,
        burnDps: unit.burnDps,
        burnUntil: unit.burnUntil,
        invincible: unit.invincible,
      })),
      towers: this.towers.map((tower) => {
        const stats = this.towerStats(tower);
        return {
          id: tower.id,
          kind: tower.kind,
          type: tower.type,
          quality: tower.quality,
          level: tower.level,
          col: tower.col,
          row: tower.row,
          cx: tower.cx,
          cy: tower.cy,
          range: stats.range,
          damage: stats.damage,
          fireRate: stats.fireRate,
          targeting: tower.targetPriority,
          heading: tower.heading,
          firing: tower.fireCooldown > 0,
          kills: tower.kills,
          damageDealt: tower.damageDealt,
          auraRadius: tower.auraRadius,
          auraBonus: tower.auraBonus,
          abilities: stats.abilities,
        };
      }),
      projectiles: this.projectiles.map((p) => ({ id: p.id, x: p.x, y: p.y, vx: p.vx, vy: p.vy, type: p.type, heading: p.heading, damage: p.damage, targetId: p.targetId })),
      simTime: this.simTime,
    };
  }

  loop(time: number) {
    const dt = Math.min(0.25, (time - this.lastTime) / 1000 || 0);
    this.lastTime = time;
    if (this.autoStep) {
      this.accumulator += dt * this.speed;
      const step = 1 / 60;
      while (this.accumulator >= step) {
        this.tick(step);
        this.accumulator -= step;
      }
    }
    this.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  render() {
    this.ctx.clearRect(0, 0, STAGE.width, STAGE.height);
    this.ctx.fillStyle = PALETTE.bg;
    this.ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    if (this.screen === "playing" || this.screen === "paused" || this.screen === "victory" || this.screen === "overload") {
      this.renderBoard();
      this.renderStatusBar();
      this.renderPanel();
      if (this.overlays.combos) this.renderComboBook();
      if (this.overlays.dmgBoard) this.renderDamageBoard();
      if (this.debugOverlay) this.renderDebug();
    }
    if (this.screen !== "playing") this.renderScreen();
  }

  drawSprite(path: string, x: number, y: number, w: number, h: number, rotation = 0) {
    const img = this.assets.getImage(path);
    if (!img) return;
    if (!img.complete || img.naturalWidth === 0) return;
    this.ctx.save();
    this.ctx.translate(x + w / 2, y + h / 2);
    this.ctx.rotate(rotation);
    this.ctx.drawImage(img, -w / 2, -h / 2, w, h);
    this.ctx.restore();
  }

  drawFrame(prefix: string, frame: number, x: number, y: number, w: number, h: number) {
    this.drawSprite(`${prefix}/frame-${frame}.png`, x, y, w, h);
  }

  renderBoard() {
    for (let c = 0; c < BOARD.cols; c += 1) {
      for (let r = 0; r < BOARD.rows; r += 1) {
        this.drawSprite("board/substrate.png", c * 20, BOARD.y + r * 20, 20, 20);
        this.ctx.strokeStyle = PALETTE.grid;
        this.ctx.strokeRect(c * 20, BOARD.y + r * 20, 20, 20);
      }
    }
    this.ctx.fillStyle = PALETTE.text3;
    this.ctx.fillRect(0, 716, BOARD.w, 4);
    if (!this.map) return;
    for (const block of this.map.fixedBlocks) {
      for (let c = block.c0; c <= block.c1; c += 2) {
        for (let r = block.r0; r <= block.r1; r += 2) this.drawSprite("board/housing.png", c * 20, BOARD.y + r * 20, 40, 40);
      }
    }
    for (const wp of this.map.waypoints) {
      for (const tile of waypointPlatformTiles(wp.col, wp.row)) {
        this.ctx.fillStyle = "#17212a";
        this.ctx.fillRect(tile.col * 20, BOARD.y + tile.row * 20, 20, 20);
      }
      this.ctx.fillStyle = PALETTE.flow;
      this.ctx.font = "14px ui-monospace, monospace";
      this.ctx.fillText(String(wp.index), wp.col * 20 + 7, BOARD.y + wp.row * 20 + 14);
      this.drawSprite("board/waypoint.png", wp.col * 20, BOARD.y + wp.row * 20, 20, 20);
    }
    this.drawSprite("board/entry.png", this.map.entry.col * 20 - 10, BOARD.y + this.map.entry.row * 20 - 10, 40, 40);
    this.drawSprite("board/collector.png", this.map.collector.col * 20 - 10, BOARD.y + this.map.collector.row * 20 - 10, 40, 40);
    if (this.hoverMaze) this.renderPath();
    for (const tower of this.towers) this.renderTower(tower);
    for (const projectile of this.projectiles) this.renderProjectile(projectile);
    for (const unit of this.units) this.renderUnit(unit);
    if (this.held?.active) this.renderHeld();
  }

  renderPath() {
    if (this.pathCache.length < 2) return;
    this.ctx.strokeStyle = PALETTE.flow;
    this.ctx.lineWidth = 3;
    this.ctx.beginPath();
    this.ctx.moveTo(this.pathCache[0].x, this.pathCache[0].y);
    for (let i = 1; i < this.pathCache.length; i += 1) this.ctx.lineTo(this.pathCache[i].x, this.pathCache[i].y);
    this.ctx.stroke();
    this.ctx.lineWidth = 1;
  }

  renderTower(tower: Tower) {
    const x = tower.col * 20;
    const y = BOARD.y + tower.row * 20;
    const frame = Math.floor(this.simTime * 8) % 4;
    this.ctx.save();
    if (this.overlays.dmgBoard && this.hoverTooltip.startsWith("dmg:") && this.hoverTooltip.slice(4) !== tower.id) this.ctx.globalAlpha = 0.25;
    if (tower.kind === "blocker") {
      this.drawSprite("board/blocker.png", x, y, 40, 40);
    } else {
      if (tower.kind === "combo") {
        this.drawSprite(`combos/${tower.type}.png`, x, y, 40, 40, tower.type ? tower.heading : 0);
        this.drawFrame(`animations/combos/${tower.type}`, frame, x, y, 40, 40);
      } else if (tower.type) {
        const key = tower.kind === "candidate" || tower.kind === "component" ? `${tower.type}-${tierKey(tower.quality ?? 1)}.png` : "";
        this.drawSprite(`components/${key}`, x, y, 40, 40, tower.type !== "regulator" ? tower.heading : 0);
        this.drawFrame(`animations/components/${tower.type}`, frame, x, y, 40, 40);
      }
      this.ctx.fillStyle = tower.kind === "combo" ? PALETTE.combo : qualityColor(tower.quality ?? 1);
      this.ctx.font = "10px ui-monospace, monospace";
      this.ctx.fillText(tower.kind === "combo" ? `L${tower.level}` : String(tower.quality), x + 4, y + 12);
      if (tower.kind === "candidate") {
        this.ctx.strokeStyle = PALETTE.alert;
        this.ctx.strokeRect(x + 5, y + 5, 30, 30);
      }
    }
    if (tower.id === this.selectedId) {
      const stats = this.towerStats(tower);
      if (stats.range > 0) {
        this.ctx.strokeStyle = "rgba(143,196,255,0.35)";
        this.ctx.beginPath();
        this.ctx.arc(tower.cx, tower.cy, stats.range, 0, Math.PI * 2);
        this.ctx.stroke();
      }
      this.ctx.strokeStyle = PALETTE.arc;
      this.ctx.strokeRect(x, y, 40, 40);
    }
    this.ctx.restore();
  }

  renderProjectile(proj: Projectile) {
    const map: Record<string, string> = {
      capacitor: "projectiles/capacitor.png",
      emitter: "projectiles/emitter.png",
      discharge: "projectiles/discharge.png",
      choke: "projectiles/choke.png",
      rectifier: "projectiles/rectifier.png",
    };
    const path = map[proj.type] ?? "projectiles/capacitor.png";
    this.drawSprite(path, proj.x - 10, proj.y - 10, 20, 20, proj.heading);
  }

  renderUnit(unit: Unit) {
    const frame = Math.floor(this.simTime * 8) % 4;
    this.drawSprite(`load/${unit.type}.png`, unit.x - 14, unit.y - 14, 28, 28);
    this.drawFrame(`animations/load/${unit.type}`, frame, unit.x - 14, unit.y - 14, 28, 28);
    this.ctx.save();
    this.ctx.fillStyle = "#000";
    this.ctx.fillRect(unit.x - 12, unit.y - 16, 24, 4);
    if (!unit.invincible) {
      this.ctx.fillStyle = unit.hp / unit.maxHp < 0.25 ? PALETTE.alert : PALETTE.integrity;
      this.ctx.fillRect(unit.x - 12, unit.y - 16, 24 * clamp(unit.hp / unit.maxHp, 0, 1), 4);
    }
    this.ctx.restore();
  }

  renderHeld() {
    if (!this.held) return;
    this.ctx.fillStyle = this.held.legal ? "rgba(70,208,122,0.35)" : "rgba(255,77,77,0.35)";
    this.ctx.fillRect(this.held.col * 20, BOARD.y + this.held.row * 20, 40, 40);
    this.ctx.strokeStyle = this.held.legal ? "#46d07a" : "#ff4d4d";
    this.ctx.strokeRect(this.held.col * 20, BOARD.y + this.held.row * 20, 40, 40);
  }

  renderStatusBar() {
    this.ctx.fillStyle = PALETTE.panel;
    this.ctx.fillRect(STATUS.x, STATUS.y, STATUS.w, STATUS.h);
    this.ctx.fillStyle = PALETTE.text;
    this.ctx.font = "16px ui-monospace, monospace";
    this.ctx.fillText(`CHARGE ${this.charge}`, 18, 34);
    this.ctx.fillStyle = this.integrity <= 5 ? PALETTE.alert : PALETTE.integrity;
    this.ctx.fillText(`GRID ${this.integrity}`, 170, 34);
    this.ctx.fillStyle = PALETTE.text;
    const waveText =
      this.phase === "build"
        ? `BUILD / WAVE ${Math.min(this.wave + 1, this.totalWaves || 1)} / ${this.totalWaves || 0}`
        : this.phase === "finale"
          ? `OVERLOAD / RATING ${Math.round(this.mazeRating)}`
          : `WAVE ${this.wave} / ${this.totalWaves}`;
    this.ctx.fillText(waveText, 320, 34);
    this.ctx.fillStyle = PALETTE.text2;
    this.ctx.fillText(`MAZE ${this.mazeLength.toFixed(1)}t`, 520, 34);
    this.ctx.fillStyle = this.overlays.combos ? PALETTE.combo : PALETTE.text2;
    this.ctx.fillText("COMBOS", 670, 34);
    this.ctx.fillStyle = this.overlays.dmgBoard ? PALETTE.combo : PALETTE.text2;
    this.ctx.fillText("DMG BOARD", 760, 34);
    for (const control of this.statusControls()) {
      this.ctx.fillStyle = control.action === "pause" && control.state === true ? PALETTE.alert : PALETTE.housing;
      this.ctx.fillRect(control.x, control.y, control.w, control.h);
      this.ctx.fillStyle = PALETTE.text;
      this.ctx.fillText(control.label, control.x + 8, control.y + 20);
    }
  }

  renderPanel() {
    this.ctx.fillStyle = PALETTE.panel;
    this.ctx.fillRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    this.ctx.fillStyle = PALETTE.text;
    this.ctx.font = "14px ui-monospace, monospace";
    this.ctx.fillText(`ROLL ODDS R${this.refinement}`, PANEL.x + 16, PANEL.y + 24);
    REFINE_ODDS[this.refinement].forEach((odd, index) => {
      this.ctx.fillStyle = qualityColor(index + 1);
      this.ctx.fillText(`${QUALITY_NAMES[index]} ${(odd * 100).toFixed(0)}%`, PANEL.x + 16, PANEL.y + 46 + index * 18);
    });
    const refineCost = REFINE_COSTS[this.refinement];
    this.ctx.fillStyle = refineCost !== undefined && this.charge >= refineCost ? PALETTE.charge : PALETTE.text3;
    this.ctx.fillRect(PANEL.x + 16, PANEL.y + 146, PANEL.w - 32, 28);
    this.ctx.fillStyle = "#000";
    this.ctx.fillText(refineCost !== undefined ? `UPGRADE QUALITY / ${refineCost}` : "UPGRADE QUALITY / MAX", PANEL.x + 24, PANEL.y + 165);
    this.ctx.fillStyle = this.phase === "build" && this.stampsLeft > 0 ? PALETTE.flow : PALETTE.text3;
    this.ctx.fillRect(PANEL.x + 16, PANEL.y + 186, PANEL.w - 32, 30);
    this.ctx.fillStyle = "#000";
    this.ctx.fillText(`STAMP / FREE / ${this.stampsLeft} LEFT`, PANEL.x + 24, PANEL.y + 206);
    const selected = this.findTower(this.selectedId);
    if (selected) this.renderInspector(selected);
    else this.renderNextWavePreview();
  }

  renderInspector(tower: Tower) {
    const y = PANEL.y + 236;
    this.ctx.fillStyle = PALETTE.text;
    this.ctx.fillText(String(tower.type ?? "BLOCKER").toUpperCase(), PANEL.x + 16, y);
    const stats = this.towerStats(tower);
    if (tower.kind === "combo") {
      this.ctx.fillStyle = PALETTE.combo;
      this.ctx.fillText(`LEVEL ${tower.level}`, PANEL.x + 16, y + 20);
    } else if (tower.quality) {
      this.ctx.fillStyle = qualityColor(tower.quality);
      this.ctx.fillText(QUALITY_NAMES[tower.quality - 1], PANEL.x + 16, y + 20);
    }
    this.ctx.fillStyle = PALETTE.text2;
    this.ctx.fillText(`DMG ${Math.round(stats.damage)}  RNG ${Math.round(stats.range)}  RATE ${stats.fireRate.toFixed(2)}`, PANEL.x + 16, y + 42);
    this.ctx.fillText(`KILLS ${tower.kills}  DEALT ${Math.round(tower.damageDealt)}`, PANEL.x + 16, y + 60);
    if (tower.auraRadius > 0) this.ctx.fillText(`AURA ${tower.auraRadius}px / +${Math.round(tower.auraBonus * 100)}%`, PANEL.x + 16, y + 78);
    for (const button of this.panelButtons()) {
      this.ctx.fillStyle = button.disabled ? PALETTE.text3 : PALETTE.housing;
      this.ctx.fillRect(button.x, button.y, button.w, button.h);
      this.ctx.fillStyle = button.disabled ? "#222" : PALETTE.text;
      this.ctx.fillText(button.label, button.x + 8, button.y + 17);
    }
  }

  renderNextWavePreview() {
    this.ctx.fillStyle = PALETTE.text;
    this.ctx.fillText("NEXT WAVE", PANEL.x + 16, PANEL.y + 260);
    const preview = this.composeWave(Math.min(this.totalWaves || 1, this.wave + 1));
    const counts = new Map<string, number>();
    for (const spawn of preview) counts.set(spawn.type, (counts.get(spawn.type) ?? 0) + 1);
    let y = PANEL.y + 286;
    for (const [type, count] of counts) {
      this.ctx.fillStyle = PALETTE.text2;
      this.ctx.fillText(`${type.toUpperCase()} x${count}`, PANEL.x + 16, y);
      y += 18;
    }
    this.ctx.fillStyle = PALETTE.text3;
    this.ctx.fillText(this.phase === "build" ? (this.wave === 0 ? "KEEP OR COMBINE A ROLL TO START" : "KEEP OR COMBINE A ROLL TO SEND") : "LIVE WAVE", PANEL.x + 16, PANEL.y + 430);
  }

  renderComboBook() {
    this.ctx.fillStyle = "rgba(8,10,13,0.88)";
    this.ctx.fillRect(80, 80, 500, 560);
    this.ctx.fillStyle = PALETTE.combo;
    this.ctx.fillText("COMBINATION TOWERS", 100, 110);
    let y = 140;
    for (const combo of COMBOS) {
      this.ctx.fillStyle = PALETTE.text;
      this.ctx.fillText(combo.name, 100, y);
      this.ctx.fillStyle = PALETTE.text2;
      this.ctx.fillText(combo.recipe.map((item) => `${item.type}@${item.quality}`).join(" + "), 100, y + 16);
      this.ctx.fillText(combo.description, 100, y + 32);
      y += 52;
      if (y > 610) break;
    }
  }

  renderDamageBoard() {
    this.ctx.fillStyle = "rgba(8,10,13,0.88)";
    this.ctx.fillRect(610, 80, 280, 300);
    this.ctx.fillStyle = PALETTE.combo;
    this.ctx.fillText("DMG BOARD", 628, 110);
    const ranked = this.towers
      .filter((tower) => tower.kind !== "blocker")
      .slice()
      .sort((a, b) => b.damageDealt - a.damageDealt)
      .slice(0, 8);
    let y = 138;
    for (const tower of ranked) {
      this.ctx.fillStyle = PALETTE.text;
      this.ctx.fillText(`${String(tower.type).toUpperCase()} ${Math.round(tower.damageDealt)}`, 628, y);
      y += 24;
    }
  }

  renderDebug() {
    const snap = this.snapshot();
    this.ctx.fillStyle = "rgba(0,0,0,0.7)";
    this.ctx.fillRect(12, 68, 280, 160);
    this.ctx.fillStyle = PALETTE.text;
    this.ctx.font = "12px ui-monospace, monospace";
    const lines = [
      `screen=${snap.screen}`,
      `phase=${snap.phase}`,
      `paused=${snap.paused}`,
      `wave=${snap.wave}/${snap.totalWaves}`,
      `charge=${snap.charge} integrity=${snap.integrity} refine=R${snap.refinement}`,
      `stamps=${snap.stampsLeft} speed=${snap.speed}`,
      `units=${this.units.length} towers=${this.towers.length}`,
      `selected=${snap.selected ?? "none"}`,
    ];
    lines.forEach((line, index) => this.ctx.fillText(line, 22, 88 + index * 18));
  }

  renderScreen() {
    this.ctx.fillStyle = "rgba(8,10,13,0.68)";
    this.ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    this.ctx.fillStyle = PALETTE.text;
    this.ctx.font = "48px ui-monospace, monospace";
    if (this.screen === "title") {
      this.ctx.fillText("ARC FOUNDRY", 420, 180);
      this.ctx.font = "18px ui-monospace, monospace";
      this.ctx.fillStyle = PALETTE.text2;
      this.ctx.fillText("Electro-industrial tower defense in a derelict substation yard.", 330, 220);
    } else if (this.screen === "mapselect") {
      this.ctx.fillText("MAP SELECT", 430, 140);
      this.ctx.font = "18px ui-monospace, monospace";
      MAPS.forEach((map, index) => {
        this.ctx.fillStyle = PALETTE.text2;
        this.ctx.fillText(`${map.name} — ${map.description}`, 140, 210 + index * 100);
      });
    } else if (this.screen === "difficultyselect") {
      this.ctx.fillText("DIFFICULTY", 430, 140);
      this.ctx.font = "18px ui-monospace, monospace";
      DIFFICULTIES.forEach((diff, index) => {
        this.ctx.fillStyle = PALETTE.text2;
        this.ctx.fillText(`${diff.name} — ${diff.waves} waves / toughness ${diff.baseMult.toFixed(2)} ${diff.k.toFixed(2)} ${diff.c.toFixed(2)} ${diff.r.toFixed(3)}`, 140, 210 + index * 90);
      });
    } else if (this.screen === "howto") {
      this.ctx.fillText("HOW TO PLAY", 420, 140);
      this.ctx.font = "16px ui-monospace, monospace";
      const lines = [
        "Stop the Load from reaching the grounding collector.",
        "STAMP places a free rock that rolls a random component on landing.",
        "You get 5 stamps per build phase and harvest exactly one roll.",
        "KEEP, DOWNGRADE, or a fresh-consuming COMBINE starts the wave.",
        "Every unkept rock hardens into an inert blocker and lengthens the maze.",
        "Flyers appear every fourth wave and ignore walls.",
        "Use B K C G U T F V L M Space Esc.",
      ];
      lines.forEach((line, index) => this.ctx.fillText(line, 140, 220 + index * 28));
    } else if (this.screen === "paused") {
      this.ctx.fillText("PAUSED", 500, 180);
    } else if (this.screen === "victory") {
      this.ctx.fillText("VICTORY", 500, 180);
      this.ctx.font = "20px ui-monospace, monospace";
      this.ctx.fillText(`Maze Rating ${Math.round(this.mazeRating)}`, 480, 240);
      this.ctx.fillText(`Grid Integrity ${this.integrity}`, 480, 272);
      this.ctx.fillText(`Waves Survived ${this.totalWaves}`, 480, 304);
    } else if (this.screen === "overload") {
      this.ctx.fillStyle = PALETTE.alert;
      this.ctx.fillText("OVERLOAD", 470, 180);
      this.ctx.font = "20px ui-monospace, monospace";
      this.ctx.fillStyle = PALETTE.text;
      this.ctx.fillText(`Wave Reached ${this.wave}`, 500, 248);
    }
    this.ctx.font = "20px ui-monospace, monospace";
    const menu = this.menuButtons();
    menu.forEach((button, index) => {
      this.ctx.fillStyle = index === this.currentMenuHighlight ? PALETTE.combo : PALETTE.housing;
      this.ctx.fillRect(button.x, button.y, button.w, button.h);
      this.ctx.fillStyle = "#000";
      this.ctx.fillText(button.label, button.x + 12, button.y + 23);
    });
  }
}

const app = document.getElementById("app");
if (!app) throw new Error("Missing root");
new Game(app);
