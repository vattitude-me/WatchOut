// Builds levels from gameConfig.json. Layouts are generated from a seed, then
// accepted only if the solver finds a safe route from the start at t = 0.
// If a layout fails, the generator retries with a new seed and, after a few
// tries, relaxes speed and gaps. Every shipped level is therefore solvable.

import { CONFIG, worldForLevel, type Range, type WorldDef } from './config';
import { planDuration, reachableTiles, solve, staticReachable } from './planner';
import { hashInt, hashString, Rng } from './rng';
import { LevelIndex } from './traffic';
import { isSafeRow, type BlockStyle, type Dir, type GemDef, type LaneDef, type Level, type RoadTraffic, type RowDef, type Tile, type VehicleDef, type VehicleType } from './types';

const T = CONFIG.mechanicTuning;
const RT = CONFIG.roadThemes;

interface BuildSpec {
  id: string;
  number: number;
  mode: Level['mode'];
  world: WorldDef;
  /** 0 at the first level of the world, 1 at the last. */
  progress: number;
  /** Levels into the world, used for speed growth. */
  index: number;
  mechanics: string[];
  /** Cows, deer or trains on some roads, or plain cars. */
  featured: RoadTraffic;
  seed: number;
}

class Builder {
  rows: RowDef[] = [];
  tiles: Tile[][] = [];
  lanes: LaneDef[] = [];
  buttons: Level['buttons'] = [];
  hasKey = false;
  vid = 0;
  W = CONFIG.grid.width;
  margin = CONFIG.grid.offscreenMargin;
  loop = CONFIG.grid.width + 2 * CONFIG.grid.offscreenMargin;
  constructor(public rng: Rng) {}

  addRow(def: RowDef): number {
    this.rows.push(def);
    this.tiles.push(Array.from({ length: this.W }, () => ({ kind: 'open' }) as Tile));
    return this.rows.length - 1;
  }

  fillLane(lane: LaneDef, gap: Range, mix: Partial<Record<VehicleType, number>>): void {
    const rng = this.rng;
    const start = rng.range(0, lane.loop);
    let cursor = 0;
    for (;;) {
      const type = rng.weighted(mix) as Exclude<VehicleType, 'barge' | 'train'>;
      const len = CONFIG.traffic.vehicles[type].len;
      if (cursor + len + gap[0] > lane.loop) break;
      lane.vehicles.push({ id: this.vid++, type, len, offset: (start + cursor + len / 2) % lane.loop, color: vehicleColor(rng, type) });
      cursor += len + rng.range(gap[0], gap[1]);
    }
  }

  /** One train per track. The longer loop keeps trains rare enough to read. */
  fillTrain(lane: LaneDef): void {
    const rng = this.rng;
    const len = RT.train.locoLen + rng.int(RT.train.cars[0], RT.train.cars[1]) * RT.train.carLen;
    lane.vehicles.push({ id: this.vid++, type: 'train', len, offset: rng.range(0, lane.loop), color: rng.pick(RT.train.colors) });
  }

  fillRiver(lane: LaneDef): void {
    const rng = this.rng;
    let cursor = rng.int(0, 3);
    for (;;) {
      const len = rng.int(T.bargeLen[0], T.bargeLen[1]);
      if (cursor + len + T.bargeGap[0] > lane.loop) break;
      lane.vehicles.push({ id: this.vid++, type: 'barge', len, offset: cursor, color: '#8B5A2B' });
      cursor += len + rng.int(T.bargeGap[0], T.bargeGap[1]);
    }
  }

  openTiles(rows: number[], avoid: (c: number, r: number) => boolean = () => false): [number, number][] {
    const out: [number, number][] = [];
    for (const r of rows) for (let c = 0; c < this.W; c++) if (this.tiles[r][c].kind === 'open' && !avoid(c, r)) out.push([c, r]);
    return out;
  }
}

function vehicleColor(rng: Rng, type: VehicleType): string {
  const t = CONFIG.traffic;
  if (type === 'taxi') return '#F0B400';
  if (type === 'sports') return rng.pick(t.sportsColors);
  if (type === 'bus') return rng.pick(t.busColors);
  if (type === 'truck') return rng.pick(t.truckColors);
  if (type === 'cow') return rng.pick(RT.cows.colors);
  if (type === 'deer') return rng.pick(RT.deer.colors);
  return rng.pick(t.carColors);
}

function pickMechanics(n: number, world: WorldDef, rng: Rng): string[] {
  const unlocked = CONFIG.mechanics.filter((m) => m.introLevel <= n);
  const intro = unlocked.find((m) => m.introLevel === n);
  const out: string[] = intro ? [intro.id] : [];
  if (intro) return out; // a new mechanic gets a level to itself
  for (const m of rng.shuffle(unlocked.slice())) {
    if (out.length >= world.maxMechanics) break;
    if (rng.chance(m.chance)) out.push(m.id);
  }
  return out;
}

/** Builds one candidate layout. `relax` > 0 makes traffic slower and sparser. */
function buildCandidate(spec: BuildSpec, attempt: number, relax: number): Level {
  const rng = new Rng(hashInt(spec.seed + attempt * 104729));
  const b = new Builder(rng);
  const w = spec.world;
  const has = (m: string) => spec.mechanics.includes(m);
  const W = b.W;
  const maxSpeed = CONFIG.traffic.maxSpeed;

  const roadCount = Math.max(1, Math.round(w.roads[0] + (w.roads[1] - w.roads[0]) * spec.progress + (rng.next() - 0.5) * 0.6));
  const baseSpeed = Math.min(maxSpeed, w.baseSpeed * (1 + w.speedPerLevel * spec.index) * Math.pow(CONFIG.difficulty.relaxSpeedFactor, relax));
  const gapBonus = relax * CONFIG.difficulty.relaxGapBonus;

  // Plan the roads first: which is a river, which has the button.
  const riverRoad = has('platforms') ? rng.int(roadCount > 1 ? 1 : 0, roadCount - 1) : -1;
  const roadChoices = [...Array(roadCount).keys()].filter((i) => i !== riverRoad);
  const buttonRoad = has('buttons') && roadChoices.length ? rng.pick(roadChoices) : -1;

  // The featured kind takes over about half the roads. Trains skip the button road.
  const roadStyle: RoadTraffic[] = Array.from({ length: roadCount }, () => 'cars');
  if (spec.featured !== 'cars') {
    const styleRng = new Rng(hashInt(spec.seed ^ 0x6c8e9cf5) + attempt);
    const eligible = roadChoices.filter((i) => spec.featured !== 'train' || i !== buttonRoad);
    const k = Math.max(1, Math.round(eligible.length * RT.share));
    for (const i of styleRng.shuffle(eligible.slice()).slice(0, k)) roadStyle[i] = spec.featured;
  }

  // Start sidewalk.
  b.addRow({ kind: 'sidewalk', zone: 0 });
  const startC = Math.floor(W / 2);
  const medianRows: number[] = [];
  const preRoadRow: number[] = [];

  for (let i = 0; i < roadCount; i++) {
    preRoadRow[i] = b.rows.length - 1;
    if (i === riverRoad) {
      const n = rng.int(T.riverLanes[0], T.riverLanes[1]);
      let dir: 1 | -1 = rng.chance(0.5) ? 1 : -1;
      for (let j = 0; j < n; j++) {
        const row = b.addRow({ kind: 'water', zone: i, road: i });
        const lane: LaneDef = {
          id: b.lanes.length, row, road: i, kind: 'water', dir, speed: 0,
          step: rng.range(T.bargeStep[0], T.bargeStep[1]) / Math.pow(CONFIG.difficulty.relaxSpeedFactor, relax),
          loop: b.loop, vehicles: [],
        };
        b.fillRiver(lane);
        b.lanes.push(lane);
        dir = (dir * -1) as 1 | -1;
      }
    } else if (roadStyle[i] === 'train') {
      // Railway: one or two tracks, a fast train on each, no lights or lane changes.
      const n = rng.int(RT.train.tracks[0], RT.train.tracks[1]);
      const dir0: 1 | -1 = rng.chance(0.5) ? 1 : -1;
      const speed = Math.min(maxSpeed, Math.max(RT.train.minSpeed * Math.pow(CONFIG.difficulty.relaxSpeedFactor, relax), baseSpeed * RT.train.speedFactor));
      for (let j = 0; j < n; j++) {
        const row = b.addRow({ kind: 'road', zone: i, road: i, traffic: 'train' });
        const lane: LaneDef = {
          id: b.lanes.length, row, road: i, kind: 'traffic', dir: j % 2 ? ((dir0 * -1) as 1 | -1) : dir0,
          speed: Math.min(maxSpeed, speed * rng.range(0.95, 1.05)), loop: RT.train.loop, vehicles: [],
        };
        b.fillTrain(lane);
        b.lanes.push(lane);
      }
    } else {
      const style = roadStyle[i];
      const animal = style === 'cows' || style === 'deer' ? RT[style] : null;
      const early = spec.mode === 'campaign' && spec.index < 2;
      const laneCount = early ? w.lanes[0] : rng.int(w.lanes[0], w.lanes[1]);
      const closedLane = has('barriers') && laneCount >= 3 && rng.chance(T.closedLaneChance) ? rng.int(1, laneCount - 2) : -1;
      const firstDir: 1 | -1 = rng.chance(0.5) ? 1 : -1;
      const split = Math.ceil(laneCount / 2);
      const roadLanes: LaneDef[] = [];
      for (let j = 0; j < laneCount; j++) {
        const row = b.addRow({ kind: 'road', zone: i, road: i, closed: j === closedLane || undefined, traffic: animal ? style : undefined });
        if (j === closedLane) {
          // Construction: a closed lane full of cones. Walkable, no traffic.
          for (let c = 0; c < W; c++) if (rng.chance(0.45)) b.tiles[row][c] = { kind: 'blocked', style: 'cone' };
          continue;
        }
        const dir: 1 | -1 = j < split ? firstDir : ((firstDir * -1) as 1 | -1);
        let speed = baseSpeed * rng.range(0.88, 1.12);
        let gap: Range = [w.gap[0] + gapBonus, w.gap[1] + gapBonus];
        let mix = w.mix;
        if (animal) {
          mix = animal.mix;
          speed *= animal.speedFactor;
          gap = [gap[0] * animal.gapFactor, gap[1] * animal.gapFactor];
        } else if (w.sportsLaneChance && rng.chance(w.sportsLaneChance)) {
          mix = { sports: 1 };
          speed *= 1.3;
          gap = [gap[0] + 1, gap[1] + 1.5];
        }
        const lane: LaneDef = { id: b.lanes.length, row, road: i, kind: 'traffic', dir, speed: 0, loop: b.loop, vehicles: [] };
        if (i === buttonRoad) {
          lane.buttonId = 0;
          speed *= T.buttonSpeedFactor;
          gap = [gap[0] * T.buttonGapFactor, gap[1] * T.buttonGapFactor];
        } else if (has('lights') && rng.chance(w.lightChance ?? 0.5)) {
          lane.light = { green: rng.range(T.lightGreen[0], T.lightGreen[1]), red: rng.range(T.lightRed[0], T.lightRed[1]), phase: rng.range(0, 8) };
          gap = [gap[0] * T.lightGapFactor, gap[1] * T.lightGapFactor];
        }
        lane.speed = Math.min(maxSpeed, speed);
        b.fillLane(lane, gap, mix);
        b.lanes.push(lane);
        roadLanes.push(lane);
      }
      // Lane changers: adjacent same-direction lanes swap one lane's cars between them.
      if (has('weave') && i !== buttonRoad && !animal) {
        for (let j = 0; j + 1 < roadLanes.length; j++) {
          const A = roadLanes[j], B = roadLanes[j + 1];
          if (A.dir !== B.dir || A.light || B.light || B.row !== A.row + 1 || A.vehicles.some((v) => v.weave)) continue;
          if (!rng.chance(w.weaveChance ?? 0.4)) continue;
          B.vehicles = [];
          B.speed = A.speed;
          A.vehicles = [];
          b.fillLane(A, [w.gap[0] * 1.7 + gapBonus, w.gap[1] * 1.7 + gapBonus], w.mix);
          for (const v of A.vehicles) {
            v.weave = { rowB: B.row, period: rng.range(T.weavePeriod[0], T.weavePeriod[1]), phase: rng.range(0, 10), transition: T.weaveTransition };
          }
          j++;
        }
      }
    }

    // Safe ground after the road.
    const zone = i + 1;
    if (i < roadCount - 1) {
      if (has('maze') && w.mazeMedians) {
        const h = rng.chance(0.5) ? 3 : 5;
        for (let k = 0; k < h; k++) {
          const row = b.addRow({ kind: 'median', zone });
          medianRows.push(row);
          if (k % 2 === 1) {
            for (let c = 0; c < W; c++) b.tiles[row][c] = { kind: 'blocked', style: rng.pick<BlockStyle>(['barrier', 'planter', 'crate']) };
            const gaps = rng.int(1, 2);
            for (let g = 0; g < gaps; g++) b.tiles[row][rng.int(0, W - 1)] = { kind: 'open' };
          } else if (k > 0 && k < h - 1) {
            for (let c = 0; c < W; c++) if (rng.chance(0.3)) b.tiles[row][c] = { kind: 'blocked', style: 'cone' };
          }
        }
      } else if (has('fences') && rng.chance(0.75)) {
        medianRows.push(b.addRow({ kind: 'median', zone }));
        const fence = b.addRow({ kind: 'median', zone });
        medianRows.push(fence);
        for (let c = 0; c < W; c++) b.tiles[fence][c] = { kind: 'blocked', style: 'fence' };
        b.tiles[fence][rng.int(0, W - 1)] = { kind: 'open' };
      } else {
        const row = b.addRow({ kind: 'median', zone });
        medianRows.push(row);
        if (has('barriers') || has('maze')) {
          const fill = rng.range(T.barrierFill[0], T.barrierFill[1]);
          for (let c = 0; c < W; ) {
            if (rng.chance(fill)) {
              const run = rng.int(1, 3);
              const style = rng.pick<BlockStyle>(['cone', 'barrier', 'planter']);
              for (let k = 0; k < run && c < W; k++, c++) b.tiles[row][c] = { kind: 'blocked', style };
            } else c++;
          }
        }
      }
    } else {
      b.addRow({ kind: 'sidewalk', zone });
    }
  }

  const finalSidewalk = b.rows.length - 1;
  let goalRow = finalSidewalk;

  // Key and gate.
  if (has('keys')) {
    const fence = b.addRow({ kind: 'fence', zone: roadCount });
    for (let c = 0; c < W; c++) b.tiles[fence][c] = { kind: 'blocked', style: 'fence' };
    b.tiles[fence][rng.int(1, W - 2)] = { kind: 'gate' };
    goalRow = b.addRow({ kind: 'goal', zone: roadCount });
    const keyRows = medianRows.length ? medianRows : [0];
    const spots = b.openTiles(keyRows, (c, r) => r === 0 && Math.abs(c - startC) < 3);
    if (spots.length) {
      const [c, r] = rng.pick(spots);
      b.tiles[r][c] = { kind: 'key' };
      b.hasKey = true;
    } else {
      b.tiles[fence].forEach((t) => { if (t.kind === 'gate') t.kind = 'open'; });
    }
  } else {
    b.rows[goalRow].kind = 'goal';
  }

  // Pedestrian button on the curb below its road.
  if (buttonRoad >= 0) {
    const curb = preRoadRow[buttonRoad];
    const spots = b.openTiles([curb], (c, r) => r === 0 && c === startC);
    if (spots.length) {
      const [c, r] = rng.pick(spots);
      b.tiles[r][c] = { kind: 'button' };
      b.buttons.push({ id: 0, c, r, road: buttonRoad, duration: T.buttonDuration });
    }
  }

  // Steaming manholes on safe ground.
  if (has('hazards')) {
    const rowsForHaz = [...medianRows, finalSidewalk].filter((r) => b.rows[r].kind !== 'fence');
    const spots = rng.shuffle(b.openTiles(rowsForHaz));
    const count = rng.int(T.hazardCount[0], T.hazardCount[1]);
    for (let k = 0; k < count && k < spots.length; k++) {
      const [c, r] = spots[k];
      b.tiles[r][c] = {
        kind: 'hazard',
        hazard: { period: rng.range(T.hazardPeriod[0], T.hazardPeriod[1]), active: rng.range(T.hazardActive[0], T.hazardActive[1]), phase: rng.range(0, 5) },
      };
    }
  }

  // One-way arrows on a median.
  if (has('oneway') && medianRows.length) {
    const r = rng.pick(medianRows);
    const len = rng.int(T.onewayRun[0], T.onewayRun[1]);
    const c0 = rng.int(0, W - len);
    const dir: Dir = rng.pick<Dir>(['left', 'right', 'up']);
    for (let c = c0; c < c0 + len; c++) if (b.tiles[r][c].kind === 'open') b.tiles[r][c] = { kind: 'oneway', dir };
  }

  // Keep the start tile and its neighbours clear.
  for (let c = startC - 1; c <= startC + 1; c++) b.tiles[0][c] = { kind: 'open' };

  const mechanics = spec.mechanics.filter((m) => m !== 'maze' || w.mazeMedians);
  return {
    id: spec.id,
    number: spec.number,
    mode: spec.mode,
    world: w.id,
    theme: w.theme,
    night: w.night,
    width: W,
    margin: b.margin,
    rows: b.rows,
    tiles: b.tiles,
    lanes: b.lanes,
    start: { c: startC, r: 0 },
    goalRow,
    roadCount,
    hasKey: b.hasKey,
    buttons: b.buttons,
    gems: [],
    mechanics,
    featured: roadStyle.includes(spec.featured) ? spec.featured : 'cars',
    parTime: 0,
    solutionTime: 0,
    seed: spec.seed,
  };
}

/**
 * Campaign twist: level 1 and mechanic intro levels keep plain cars so the new
 * idea gets the stage. Every other level takes the next kind in the cycle.
 */
function featuredFor(n: number): RoadTraffic {
  const intros = new Set(CONFIG.mechanics.map((m) => m.introLevel));
  if (n < RT.fromLevel || intros.has(n)) return 'cars';
  let k = 0;
  for (let m = RT.fromLevel; m < n; m++) if (!intros.has(m)) k++;
  return RT.cycle[k % RT.cycle.length];
}

/**
 * Places the bonus pickups after a level is accepted. They are optional, so
 * they never affect solvability: a heart on safe ground and a diamond out on
 * a road, preferably near the edge so grabbing it is a detour.
 */
function placeGems(lvl: Level): void {
  const C = CONFIG.collectibles;
  const rng = new Rng(hashInt(lvl.seed ^ 0x2f6b9e1d));
  const W = lvl.width;
  const reach = reachableTiles(lvl);
  const safe: [number, number][] = [];
  const road: [number, number][] = [];
  for (let r = 0; r < lvl.rows.length; r++) {
    if (r === lvl.goalRow) continue;
    const row = lvl.rows[r];
    for (let c = 0; c < W; c++) {
      if (!reach.has(r * W + c) || lvl.tiles[r][c].kind !== 'open') continue;
      if (r === lvl.start.r && Math.abs(c - lvl.start.c) <= 1) continue;
      if (row.kind === 'road' && !row.closed) road.push([c, r]);
      else if (isSafeRow(row.kind) || row.closed) safe.push([c, r]);
    }
  }
  const gems: GemDef[] = [];
  const above = safe.filter(([, r]) => r > lvl.start.r);
  const heartSpot = above.length ? rng.pick(above) : safe.length ? rng.pick(safe) : road.length ? rng.pick(road) : null;
  if (heartSpot) gems.push({ id: 0, c: heartSpot[0], r: heartSpot[1], kind: 'heart' });
  if (lvl.mode !== 'campaign' || lvl.number >= C.diamondFromLevel) {
    const edge = road.filter(([c]) => c < C.edgeColumns || c >= W - C.edgeColumns);
    const pool = edge.length ? edge : road;
    if (pool.length) {
      const [c, r] = rng.pick(pool);
      gems.push({ id: 1, c, r, kind: 'diamond' });
    }
  }
  lvl.gems = gems;
}

export interface GeneratedLevel { level: Level; attempts: number; relaxed: boolean; fallback: boolean }

function finalize(spec: BuildSpec): GeneratedLevel {
  const max = CONFIG.planner.maxAttempts;
  for (let attempt = 0; attempt < max; attempt++) {
    const relax = Math.max(0, attempt - 3);
    const lvl = buildCandidate(spec, attempt, relax);
    if (!staticReachable(lvl)) continue;
    const plan = solve(lvl, new LevelIndex(lvl), { c: lvl.start.c, r: lvl.start.r, t: 0, hasKey: false, btn: null });
    if (!plan) continue;
    lvl.solutionTime = planDuration(plan);
    lvl.parTime = Math.ceil(lvl.solutionTime * CONFIG.planner.parFactor + CONFIG.planner.parBonusSeconds);
    placeGems(lvl);
    return { level: lvl, attempts: attempt + 1, relaxed: relax > 0, fallback: false };
  }
  // Last resort: strip mechanics and slow everything down until it solves.
  for (let relax = 4; relax < 12; relax++) {
    const lvl = buildCandidate({ ...spec, mechanics: [] }, 999 + relax, relax);
    const plan = solve(lvl, new LevelIndex(lvl), { c: lvl.start.c, r: lvl.start.r, t: 0, hasKey: false, btn: null });
    if (!plan) continue;
    lvl.solutionTime = planDuration(plan);
    lvl.parTime = Math.ceil(lvl.solutionTime * CONFIG.planner.parFactor + CONFIG.planner.parBonusSeconds);
    placeGems(lvl);
    return { level: lvl, attempts: max + relax, relaxed: true, fallback: true };
  }
  throw new Error(`Level ${spec.id} could not be made solvable`);
}

export function generateCampaignLevel(n: number): GeneratedLevel {
  const world = worldForLevel(n);
  const span = Math.max(1, world.levels[1] - world.levels[0]);
  const index = n - world.levels[0];
  const seed = hashInt(n * 7919 + CONFIG.seedSalt);
  const mechanics = pickMechanics(n, world, new Rng(seed ^ 0x5bd1e995));
  return finalize({ id: `L${n}`, number: n, mode: 'campaign', world, progress: Math.min(1, index / span), index, mechanics, featured: featuredFor(n), seed });
}

/** Same level for every player on a given day (seeded by the date). */
export function generateDailyLevel(dateKey: string): GeneratedLevel {
  const seed = hashString(`daily-${dateKey}-${CONFIG.seedSalt}`);
  const rng = new Rng(seed);
  const n = CONFIG.daily.baseLevel + rng.int(0, 30);
  const world = worldForLevel(n);
  const pool = CONFIG.mechanics.filter((m) => m.id !== 'maze' && m.introLevel <= n).map((m) => m.id);
  const mechanics = rng.shuffle(pool).slice(0, rng.int(2, 3));
  const span = Math.max(1, world.levels[1] - world.levels[0]);
  const index = Math.min(span, n - world.levels[0]);
  const featured = rng.pick(RT.cycle);
  return finalize({ id: `daily-${dateKey}`, number: n, mode: 'daily', world, progress: index / span, index, mechanics, featured, seed });
}

// ---------------------------------------------------------------------------
// Endless mode: rows are appended in chunks (one road + one median) as you go.
// ---------------------------------------------------------------------------

export class EndlessGenerator {
  level: Level;
  index: LevelIndex;
  private rng: Rng;
  chunks = 0;

  constructor(seed: number) {
    this.rng = new Rng(seed);
    const W = CONFIG.grid.width;
    this.level = {
      id: 'endless', number: 0, mode: 'endless', world: 2, theme: 'noon', night: false,
      width: W, margin: CONFIG.grid.offscreenMargin, rows: [], tiles: [], lanes: [],
      start: { c: Math.floor(W / 2), r: 0 }, goalRow: Number.MAX_SAFE_INTEGER, roadCount: 0,
      hasKey: false, buttons: [], gems: [], mechanics: [], featured: 'cars', parTime: 0, solutionTime: 0, seed,
    };
    this.level.rows.push({ kind: 'sidewalk', zone: 0 });
    this.level.tiles.push(Array.from({ length: W }, () => ({ kind: 'open' }) as Tile));
    this.index = new LevelIndex(this.level);
  }

  /** Appends chunks until the level reaches `row`. Returns the first new row index. */
  ensureRows(row: number): number {
    const first = this.level.rows.length;
    while (this.level.rows.length <= row) this.addChunk();
    return first;
  }

  private addChunk(): void {
    const E = CONFIG.endless;
    const lvl = this.level;
    const W = lvl.width;
    const d = this.chunks;
    const speed = Math.min(CONFIG.traffic.maxSpeed, E.startSpeed * (1 + E.speedPerScore * d));
    const world = CONFIG.worlds[Math.min(2, 1 + Math.floor(d / 12))];
    const maxLanes = Math.min(E.lanes[1], E.lanes[0] + Math.floor(d / 4));
    const startRow = lvl.rows.length - 1;

    for (let tries = 0; tries < 8; tries++) {
      const rng = this.rng;
      const b = new Builder(rng);
      b.vid = 100000 + d * 100;
      const style: RoadTraffic = d < RT.endlessFrom ? 'cars' : (rng.weighted(RT.endless) as RoadTraffic);
      const train = style === 'train';
      const animal = style === 'cows' || style === 'deer' ? RT[style] : null;
      const laneCount = train ? rng.int(RT.train.tracks[0], RT.train.tracks[1]) : rng.int(E.lanes[0], maxLanes);
      const firstDir: 1 | -1 = rng.chance(0.5) ? 1 : -1;
      const roadIdx = d;
      const baseRow = lvl.rows.length;
      const lanes: LaneDef[] = [];
      const rows: RowDef[] = [];
      const tiles: Tile[][] = [];
      for (let j = 0; j < laneCount; j++) {
        rows.push({ kind: 'road', zone: d, road: roadIdx, traffic: style === 'cars' ? undefined : style });
        tiles.push(Array.from({ length: W }, () => ({ kind: 'open' }) as Tile));
        const slow = 1 + tries * -0.05;
        const lane: LaneDef = {
          id: 10000 + d * 10 + j, row: baseRow + j, road: roadIdx, kind: 'traffic',
          dir: j < Math.ceil(laneCount / 2) ? firstDir : ((firstDir * -1) as 1 | -1),
          speed: train
            ? Math.min(CONFIG.traffic.maxSpeed, Math.max(RT.train.minSpeed, speed * RT.train.speedFactor) * slow)
            : Math.min(CONFIG.traffic.maxSpeed, speed * rng.range(0.88, 1.12) * slow * (animal ? animal.speedFactor : 1)),
          loop: train ? RT.train.loop : b.loop, vehicles: [],
        };
        const f = animal ? animal.gapFactor : 1;
        if (train) b.fillTrain(lane);
        else b.fillLane(lane, [(world.gap[0] + tries * 0.4) * f, (world.gap[1] + tries * 0.4) * f], animal ? animal.mix : world.mix);
        lanes.push(lane);
      }
      rows.push({ kind: 'median', zone: d + 1 });
      tiles.push(Array.from({ length: W }, () => ({ kind: 'open' }) as Tile));

      lvl.rows.push(...rows);
      lvl.tiles.push(...tiles);
      lvl.lanes.push(...lanes);
      for (const l of lanes) this.index.addLane(l);
      const goal = lvl.rows.length - 1;

      // Validate from a few start columns and times, since you can arrive any time.
      let ok = true;
      for (const [c, t] of [[Math.floor(W / 2), 0], [2, 5.3], [W - 3, 11.7]] as [number, number][]) {
        if (!solve(lvl, this.index, { c, r: startRow, t, hasKey: false, btn: null }, { goalRow: goal, horizon: 25 })) {
          ok = false;
          break;
        }
      }
      if (ok) {
        // Sometimes a heart floats over one of the new lanes.
        if (rng.chance(CONFIG.collectibles.endlessHeartChance)) {
          lvl.gems.push({ id: lvl.gems.length, c: rng.int(1, W - 2), r: baseRow + rng.int(0, laneCount - 1), kind: 'heart' });
        }
        this.chunks++;
        lvl.roadCount = this.chunks;
        return;
      }
      lvl.rows.length -= rows.length;
      lvl.tiles.length -= tiles.length;
      lvl.lanes.length -= lanes.length;
      this.index = new LevelIndex(lvl);
    }
    // Should not happen: add a plain sidewalk so the run can continue.
    lvl.rows.push({ kind: 'median', zone: d });
    lvl.tiles.push(Array.from({ length: W }, () => ({ kind: 'open' }) as Tile));
  }
}

export type { VehicleDef };
