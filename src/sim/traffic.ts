// Deterministic traffic math. Every vehicle position is a pure function of the
// traffic clock, so the solver, the hint system and the renderer all agree on
// where each car is at any time. That is what makes "every level is solvable"
// checkable and lets the Ghost Guide replay a route exactly.

import type { ButtonRuntime, HazardDef, LaneDef, Level, VehicleDef } from './types';

export const mod = (a: number, n: number): number => ((a % n) + n) % n;

/**
 * Effective time of a lane. Traffic lights and pedestrian buttons freeze a lane,
 * which we model as the lane's own clock standing still.
 */
export function laneEff(lane: LaneDef, t: number, btn: ButtonRuntime | null): number {
  if (lane.light) {
    const { green, red, phase } = lane.light;
    const u = t + phase;
    const cyc = green + red;
    const n = Math.floor(u / cyc);
    const r = u - n * cyc;
    return n * green + Math.min(r, green);
  }
  if (btn && lane.buttonId !== undefined) {
    if (btn.redStart !== null) {
      if (t < btn.redStart + btn.duration) return btn.redStart - btn.shift;
      return t - btn.shift - btn.duration;
    }
    return t - btn.shift;
  }
  return t;
}

/** Light state for drawing: 'green', 'amber' (last second of green) or 'red'. */
export function lightState(lane: LaneDef, t: number): 'green' | 'amber' | 'red' {
  if (!lane.light) return 'green';
  const { green, red, phase } = lane.light;
  const r = mod(t + phase, green + red);
  if (r >= green) return 'red';
  return r > green - 1 ? 'amber' : 'green';
}

export function isLaneRed(lane: LaneDef, t: number, btn: ButtonRuntime | null): boolean {
  if (lane.light) return lightState(lane, t) === 'red';
  if (btn && lane.buttonId !== undefined && btn.redStart !== null) return t < btn.redStart + btn.duration;
  return false;
}

/** Vehicle centre in column space (column 0 is the leftmost playable tile). */
export function vehicleX(level: Level, lane: LaneDef, v: VehicleDef, eff: number): number {
  return mod(v.offset + lane.dir * lane.speed * eff, lane.loop) - level.margin;
}

export interface WeaveState { inA: boolean; inB: boolean; blend: number; signal: boolean }

/** Lane-changing vehicles alternate between lane A and lane B on a fixed period. */
export function weaveState(v: VehicleDef, t: number): WeaveState {
  const w = v.weave!;
  const u = mod(t + w.phase, w.period);
  const half = w.period / 2;
  const T = w.transition;
  if (u < half - T) return { inA: true, inB: false, blend: 0, signal: u > half - T - 1.2 };
  if (u < half) return { inA: true, inB: true, blend: (u - (half - T)) / T, signal: true };
  if (u < w.period - T) return { inA: false, inB: true, blend: 1, signal: u > w.period - T - 1.2 };
  return { inA: true, inB: true, blend: 1 - (u - (w.period - T)) / T, signal: true };
}

export function bargeSteps(lane: LaneDef, eff: number): number {
  return Math.floor(eff / lane.step!);
}

/** Leftmost loop-space column of a barge. */
export function bargeLeftLoop(lane: LaneDef, v: VehicleDef, eff: number): number {
  return mod(Math.round(v.offset) + lane.dir * bargeSteps(lane, eff), lane.loop);
}

export function bargeCovers(level: Level, lane: LaneDef, v: VehicleDef, eff: number, c: number): boolean {
  const left = bargeLeftLoop(lane, v, eff);
  return mod(c + level.margin - left, lane.loop) < v.len;
}

/** Visual slide of barges: they glide during the last 30% of each step. */
export function bargeSlide(lane: LaneDef, eff: number): number {
  const ph = mod(eff / lane.step!, 1);
  if (ph < 0.7) return 0;
  const k = (ph - 0.7) / 0.3;
  return lane.dir * k * k * (3 - 2 * k);
}

export function hazardActive(h: HazardDef, t: number): boolean {
  return mod(t + h.phase, h.period) < h.active;
}

export interface RowEntry { lane: LaneDef; v: VehicleDef; slot: 'a' | 'b' }

/** Per-row lookup of the vehicles that can occupy each row. */
export class LevelIndex {
  byRow: RowEntry[][] = [];
  laneByRow: (LaneDef | undefined)[] = [];
  constructor(public level: Level) {
    for (const lane of level.lanes) this.addLane(lane);
  }
  addLane(lane: LaneDef): void {
    this.laneByRow[lane.row] = lane;
    for (const v of lane.vehicles) {
      this.push(lane.row, { lane, v, slot: 'a' });
      if (v.weave) this.push(v.weave.rowB, { lane, v, slot: 'b' });
    }
  }
  private push(row: number, e: RowEntry): void {
    (this.byRow[row] ||= []).push(e);
  }
  dropBelow(row: number): void {
    for (let r = 0; r < row; r++) {
      this.byRow[r] = [];
      this.laneByRow[r] = undefined;
    }
  }
}

/** Distance between two column positions, taking the lane loop wrap into account. */
function wrapDist(a: number, b: number, loop: number): number {
  return Math.abs(mod(a - b + loop / 2, loop) - loop / 2);
}

/** Returns the vehicle hitting a body at column x in a traffic row, or null. */
export function carAt(
  level: Level, idx: LevelIndex, r: number, x: number, t: number, btn: ButtonRuntime | null, radius: number,
): VehicleDef | null {
  const list = idx.byRow[r];
  if (!list) return null;
  for (const e of list) {
    if (e.lane.kind !== 'traffic') continue;
    if (e.v.weave) {
      const ws = weaveState(e.v, t);
      if (e.slot === 'a' ? !ws.inA : !ws.inB) continue;
    }
    const vx = vehicleX(level, e.lane, e.v, laneEff(e.lane, t, btn));
    if (wrapDist(vx, x, e.lane.loop) < e.v.len / 2 + radius) return e.v;
  }
  return null;
}

/** True when a barge covers integer column c of a water row. */
export function bargeAt(level: Level, idx: LevelIndex, r: number, c: number, t: number): boolean {
  const lane = idx.laneByRow[r];
  if (!lane || lane.kind !== 'water') return false;
  for (const v of lane.vehicles) if (bargeCovers(level, lane, v, t, c)) return true;
  return false;
}

/** True when standing on tile (c, r) at time t is deadly. */
export function tileDanger(
  level: Level, idx: LevelIndex, c: number, r: number, t: number, btn: ButtonRuntime | null, radius: number,
): boolean {
  const row = level.rows[r];
  if (!row) return false;
  if (row.kind === 'road') {
    if (carAt(level, idx, r, c, t, btn, radius)) return true;
  } else if (row.kind === 'water') {
    if (!bargeAt(level, idx, r, c, t)) return true;
  }
  const tile = level.tiles[r]?.[c];
  if (tile?.hazard && hazardActive(tile.hazard, t)) return true;
  return false;
}
