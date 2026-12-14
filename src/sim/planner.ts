// Level solver. A breadth-first search over (tile, time step, has-key, button
// phase). Each step lasts exactly one hop, so the plan can be replayed by the
// game. It is used three ways:
//   1. The generator and scripts/validate-levels.ts prove every level solvable.
//   2. The Arrow hint shows the next few moves of a plan from where you stand.
//   3. The Ghost Guide replays a full plan.

import { CONFIG } from './config';
import { bargeAt, bargeSteps, LevelIndex, tileDanger } from './traffic';
import { DIRS, OPPOSITE, type ButtonRuntime, type Dir, type Level } from './types';

export interface PlanStart { c: number; r: number; t: number; hasKey: boolean; btn: ButtonRuntime | null }
export type PlanAction = Dir | 'wait' | 'end';
export interface PlanNode { c: number; r: number; t: number; action: PlanAction }
export interface SolveOptions { goalRow?: number; horizon?: number; margin?: number }

/** Static movement rules: bounds, blocked tiles, gates and one-way arrows. */
export function canMove(level: Level, c: number, r: number, dir: Dir, hasKey: boolean): { c: number; r: number } | null {
  const d = DIRS[dir];
  const nc = c + d.dc;
  const nr = r + d.dr;
  if (nc < 0 || nc >= level.width || nr < 0 || nr >= level.rows.length) return null;
  const here = level.tiles[r]?.[c];
  if (here?.kind === 'oneway' && here.dir !== dir) return null;
  const there = level.tiles[nr]?.[nc];
  if (!there) return null;
  if (there.kind === 'blocked') return null;
  if (there.kind === 'gate' && !hasKey) return null;
  if (there.kind === 'oneway' && there.dir === OPPOSITE[dir]) return null;
  return { c: nc, r: nr };
}

/** Every tile you can walk to from the start if traffic is ignored (key states merged). */
export function reachableTiles(level: Level): Set<number> {
  const W = level.width;
  const R = level.rows.length;
  const seen = new Set<number>();
  const out = new Set<number>();
  const q: [number, number, number][] = [[level.start.c, level.start.r, 0]];
  const dirs: Dir[] = ['up', 'left', 'right', 'down'];
  while (q.length) {
    const [c, r, k] = q.shift()!;
    out.add(r * W + c);
    for (const d of dirs) {
      const m = canMove(level, c, r, d, k === 1);
      if (!m) continue;
      const nk = k || (level.tiles[m.r][m.c].kind === 'key' ? 1 : 0);
      const key = (nk * R + m.r) * W + m.c;
      if (seen.has(key)) continue;
      seen.add(key);
      q.push([m.c, m.r, nk]);
    }
  }
  return out;
}

/** Path check that ignores traffic. Cheap first filter for generated layouts. */
export function staticReachable(level: Level, goalRow = level.goalRow): boolean {
  const W = level.width;
  const seen = new Set<number>();
  const q: [number, number, number][] = [[level.start.c, level.start.r, 0]];
  seen.add(level.start.c + level.start.r * W);
  const dirs: Dir[] = ['up', 'left', 'right', 'down'];
  while (q.length) {
    const [c, r, k] = q.shift()!;
    if (r === goalRow) return true;
    for (const d of dirs) {
      const m = canMove(level, c, r, d, k === 1);
      if (!m) continue;
      const nk = k || (level.tiles[m.r][m.c].kind === 'key' ? 1 : 0);
      const key = (nk * level.rows.length + m.r) * W + m.c;
      if (seen.has(key)) continue;
      seen.add(key);
      q.push([m.c, m.r, nk]);
    }
  }
  return false;
}

const ACTIONS: (Dir | 'wait')[] = ['up', 'wait', 'left', 'right', 'down'];

export function solve(level: Level, idx: LevelIndex, start: PlanStart, opts: SolveOptions = {}): PlanNode[] | null {
  const dt = CONFIG.player.hopTime;
  const margin = opts.margin ?? CONFIG.player.hitRadius + CONFIG.planner.safetyMargin;
  const guard = CONFIG.planner.bargeLandingGuard;
  const goalRow = opts.goalRow ?? level.goalRow;
  const maxSteps = Math.ceil((opts.horizon ?? CONFIG.planner.horizon) / dt);
  const W = level.width;
  const R = level.rows.length;

  // Button phases: 0 = not pressed in this plan, 1 = pressed and finished, 2+i = red since redStarts[i].
  const def = level.buttons[0];
  const base: ButtonRuntime | null = def
    ? { shift: start.btn?.shift ?? 0, redStart: null, duration: def.duration }
    : null;
  const redStarts: number[] = [];
  const rtCache: (ButtonRuntime | null)[] = [];
  const runtime = (code: number): ButtonRuntime | null => {
    if (!base) return null;
    if (rtCache[code]) return rtCache[code];
    let rt: ButtonRuntime;
    if (code === 0) rt = base;
    else if (code === 1) rt = { shift: base.shift + base.duration, redStart: null, duration: base.duration };
    else rt = { shift: base.shift, redStart: redStarts[code - 2], duration: base.duration };
    rtCache[code] = rt;
    return rt;
  };
  const settle = (code: number, t: number): number =>
    code >= 2 && base && t >= redStarts[code - 2] + base.duration - 1e-9 ? 1 : code;

  let startCode = 0;
  if (base && start.btn?.redStart != null && start.t < start.btn.redStart + base.duration) {
    redStarts.push(start.btn.redStart);
    startCode = 2;
  }

  // Node storage as parallel arrays for speed.
  const NC: number[] = [], NR: number[] = [], NK: number[] = [], NP: number[] = [], PAR: number[] = [], ACT: number[] = [];
  const addNode = (c: number, r: number, k: number, p: number, parent: number, act: number): number => {
    NC.push(c); NR.push(r); NK.push(k); NP.push(p); PAR.push(parent); ACT.push(act);
    return NC.length - 1;
  };

  const danger = (c: number, r: number, t: number, code: number): boolean =>
    tileDanger(level, idx, c, r, t, runtime(code), margin);

  const root = addNode(start.c, start.r, start.hasKey ? 1 : 0, startCode, -1, -1);
  if (start.r === goalRow) return [{ c: start.c, r: start.r, t: start.t, action: 'end' }];
  let frontier = [root];

  for (let step = 0; step < maxSteps; step++) {
    const t0 = start.t + step * dt;
    const tm = t0 + dt / 2;
    const t1 = t0 + dt;
    const next = new Map<number, number>();

    for (const n of frontier) {
      const c = NC[n], r = NR[n], k = NK[n], code = NP[n];
      const row = level.rows[r];
      const water = row.kind === 'water';
      const lane = water ? idx.laneByRow[r] : undefined;

      for (let a = 0; a < ACTIONS.length; a++) {
        const act = ACTIONS[a];
        let tc = c, tr = r, tk = k, tcode = code;

        if (act === 'wait') {
          if (water && lane) {
            const sm = (bargeSteps(lane, tm) - bargeSteps(lane, t0)) * lane.dir;
            const s1 = (bargeSteps(lane, t1) - bargeSteps(lane, t0)) * lane.dir;
            if (c + sm < 0 || c + sm >= W) continue;
            tc = c + s1;
            if (tc < 0 || tc >= W) continue;
            if (!bargeAt(level, idx, r, tc, t1)) continue;
          } else {
            if (danger(c, r, tm, code) || danger(c, r, t1, code)) continue;
          }
        } else {
          const m = canMove(level, c, r, act, k === 1);
          if (!m) continue;
          tc = m.c;
          tr = m.r;
          const tile = level.tiles[tr][tc];
          if (tile.kind === 'key') tk = 1;
          if (tile.kind === 'button') {
            if (code === 1) continue; // a second press is not modelled
            if (code === 0) {
              redStarts.push(t1);
              tcode = redStarts.length + 1;
            }
          }
          // Source: you are still there for the first half of the hop.
          if (!water && danger(c, r, tm, code)) continue;
          const targetRow = level.rows[tr];
          if (targetRow.kind === 'water') {
            if (!bargeAt(level, idx, tr, tc, t1)) continue;
            const tl = idx.laneByRow[tr]!;
            if (bargeSteps(tl, t1 - guard) !== bargeSteps(tl, t1 + guard)) continue;
          } else {
            if (danger(tc, tr, tm, tcode) || danger(tc, tr, t1, tcode)) continue;
          }
        }

        tcode = settle(tcode, t1);
        const key = ((tcode * 2 + tk) * R + tr) * W + tc;
        if (next.has(key)) continue;
        const id = addNode(tc, tr, tk, tcode, n, a);
        next.set(key, id);
        if (tr === goalRow && (!level.hasKey || tk === 1)) return buildPath(id, start.t, dt);
      }
    }
    frontier = [...next.values()];
    if (!frontier.length) return null;
  }
  return null;

  function buildPath(end: number, t0: number, dtv: number): PlanNode[] {
    const chain: number[] = [];
    for (let n = end; n !== -1; n = PAR[n]) chain.push(n);
    chain.reverse();
    return chain.map((n, i) => ({
      c: NC[n],
      r: NR[n],
      t: t0 + i * dtv,
      action: i + 1 < chain.length ? ACTIONS[ACT[chain[i + 1]]] : 'end',
    }));
  }
}

/** Time from the first node to the last. */
export function planDuration(plan: PlanNode[]): number {
  return plan.length ? plan[plan.length - 1].t - plan[0].t : 0;
}
