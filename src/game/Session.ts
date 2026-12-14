// One play-through of a level (or an endless run): movement, collisions,
// crossings, keys, buttons, barges, respawns and the in-level hints.

import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import type { EndlessGenerator } from '../sim/LevelGenerator';
import { canMove, solve, type PlanNode } from '../sim/planner';
import {
  bargeAt, bargeSlide, bargeSteps, carAt, hazardActive, isLaneRed, LevelIndex,
} from '../sim/traffic';
import { DIRS, isSafeRow, type ButtonRuntime, type Dir, type GemDef, type Level, type VehicleType } from '../sim/types';
import { colX, groundY, rowZ } from './coords';
import type { Effects } from './Effects';
import { LevelView } from './LevelView';
import { Avatar, PlayerController } from './PlayerController';
import type { SceneRig } from './SceneRig';
import { TrafficSystem } from './TrafficSystem';
import { themeFor } from './coords';
import { pickRooftop, Victory } from './Victory';

export type HitKind = 'car' | 'water' | 'hazard';

export interface RunResult { level: Level; time: number; hits: number; stars: number; crossings: number; gems: number; gemTotal: number }

export interface SessionHooks {
  cross(points: number, at: THREE.Vector3): void;
  hit(kind: HitKind, shielded: boolean, at: THREE.Vector3, vehicle?: VehicleType): void;
  nearMiss(pan: number): void;
  honk(vehicle: VehicleType): void;
  trainBell(): void;
  /** The climber reached the roof. */
  victory(at: THREE.Vector3): void;
  /** The finish celebration is over. */
  victoryDone(): void;
  hop(): void;
  bump(): void;
  key(): void;
  button(): void;
  gate(): void;
  complete(r: RunResult): void;
  endlessOver(score: number): void;
  firstMove(): void;
  gem(g: GemDef, at: THREE.Vector3): void;
}

export interface Look { skin: string; hat: string; trail: string; hitFx: string; celebFx: string }

const RAD = CONFIG.player.hitRadius;

class Ghost {
  avatar = new Avatar();
  private i = 0;
  done = false;
  private endAt = 0;
  constructor(public plan: PlanNode[], look: Look, private s: Session) {
    this.avatar.setLook(look.skin, look.hat, true);
    this.avatar.model.scale.setScalar(1.15);
  }

  update(t: number): void {
    const p = this.plan;
    const lvl = this.s.level;
    const dt = CONFIG.player.hopTime;
    while (this.i + 1 < p.length && p[this.i + 1].t <= t) {
      this.i++;
      // The ghost presses the crossing button just like the plan expects.
      const n = p[this.i];
      if (lvl.tiles[n.r]?.[n.c]?.kind === 'button') this.s.pressButton(false);
    }
    const n = p[this.i];
    const a = this.avatar;
    if (this.i >= p.length - 1) {
      if (!this.endAt) this.endAt = t;
      a.root.position.set(colX(lvl, n.c), groundY(lvl, n.r), rowZ(n.r));
      a.root.scale.setScalar(Math.max(0.01, 1 - (t - this.endAt) * 1.5));
      if (t - this.endAt > 0.7) this.done = true;
      return;
    }
    const next = p[this.i + 1];
    const k = Math.min(1, (t - n.t) / dt);
    const lane = this.s.idx.laneByRow[n.r];
    const onWater = lvl.rows[n.r].kind === 'water' && lane;
    if (n.action !== 'wait' && n.action !== 'end') {
      const e = k * k * (3 - 2 * k);
      const x0 = colX(lvl, n.c) + (onWater ? bargeSlide(lane!, n.t) : 0);
      a.root.position.set(x0 + (colX(lvl, next.c) - x0) * e, groundY(lvl, next.r) + Math.sin(Math.PI * k) * 0.32, rowZ(n.r) + (rowZ(next.r) - rowZ(n.r)) * e);
      a.model.rotation.y = n.action === 'up' ? 0 : n.action === 'down' ? Math.PI : n.action === 'left' ? Math.PI / 2 : -Math.PI / 2;
    } else if (onWater) {
      const c = n.c + (bargeSteps(lane!, t) - bargeSteps(lane!, n.t)) * lane!.dir;
      a.root.position.set(colX(lvl, c) + bargeSlide(lane!, t), groundY(lvl, n.r) + 0.06, rowZ(n.r));
    } else {
      a.root.position.set(colX(lvl, n.c), groundY(lvl, n.r), rowZ(n.r));
    }
  }
}

export class Session {
  root = new THREE.Group();
  level: Level;
  idx: LevelIndex;
  view: LevelView;
  traffic: TrafficSystem;
  player: PlayerController;
  clock = 0;
  elapsed = 0;
  started = false;
  complete = false;
  over = false;
  btn: ButtonRuntime | null = null;
  hasKey = false;
  gateOpened = false;
  maxZone = 0;
  maxRow = 0;
  lastSafe: { c: number; r: number };
  hits = 0;
  crossings = 0;
  dead = false;
  private deadTimer = 0;
  private deadKind: HitKind = 'car';
  invuln = 0;
  shield = false;
  slowmo = 0;
  private lastBargeSteps: number | null = null;
  private ghost: Ghost | null = null;
  private arrowTimer = 0;
  private arrowPlan: PlanNode[] | null = null;
  private arrowCursor = 0;
  private replanTimer = 0;
  private tutorialArrow: THREE.Mesh | null = null;
  private nearMissCooldown = 0;
  private victory: Victory | null = null;
  readonly playerPos = new THREE.Vector3();
  /** Gems picked up in this run. */
  readonly gotGems = new Set<number>();

  constructor(
    private rig: SceneRig,
    private fx: Effects,
    level: Level,
    public look: Look,
    private hooks: SessionHooks,
    private opts: { tutorial: boolean; colorblind: boolean; endless?: EndlessGenerator; pastGems?: Set<number>; reducedMotion?: boolean },
  ) {
    this.level = level;
    this.idx = opts.endless ? opts.endless.index : new LevelIndex(level);
    if (level.buttons[0]) this.btn = { shift: 0, redStart: null, duration: level.buttons[0].duration };
    const theme = themeFor(level.theme);
    this.view = new LevelView(level, theme);
    this.traffic = new TrafficSystem(level, level.night);
    this.player = new PlayerController(level);
    this.player.avatar.setLook(look.skin, look.hat);
    this.lastSafe = { ...level.start };
    this.player.reset(level.start.c, level.start.r);

    if (opts.endless) {
      opts.endless.ensureRows(CONFIG.endless.lookAheadRows);
      const first = this.view.buildRows(0, level.rows.length - 1, { bottom: true, top: false });
      this.view.addWavers(first);
    } else {
      const ch = this.view.buildRows(0, level.rows.length - 1, { bottom: true, top: true });
      this.view.addWavers(ch);
    }
    this.traffic.addLanes(level.lanes);
    this.traffic.onWarn = (row) => {
      if (!this.complete && !this.over && Math.abs(row - this.player.r) <= 8) this.hooks.trainBell();
    };

    this.root.add(this.view.root, this.traffic.root, this.player.avatar.root);
    rig.applyTheme(theme);
    rig.cancelPeek();
    rig.scene.add(this.root);
    this.updatePlayerPos(0);
    rig.snap(this.playerPos.x, this.playerPos.z);

    if (opts.tutorial) {
      const geo = new THREE.ConeGeometry(0.22, 0.4, 4);
      geo.rotateX(-Math.PI / 2);
      this.tutorialArrow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#FFE066' }));
      this.root.add(this.tutorialArrow);
    }
  }

  get isEndless(): boolean {
    return !!this.opts.endless;
  }

  set colorblind(v: boolean) {
    this.opts.colorblind = v;
  }

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------

  move(dir: Dir): void {
    if (this.dead || this.complete || this.over) return;
    if (this.player.hopping) {
      this.player.queued = dir;
      return;
    }
    this.doMove(dir);
  }

  private doMove(dir: Dir): void {
    const p = this.player;
    const m = canMove(this.level, p.c, p.r, dir, this.hasKey);
    if (!m || (this.isEndless && m.r < this.maxRow - CONFIG.endless.keepBehindRows + 4)) {
      p.facing = dir;
      this.hooks.bump();
      return;
    }
    if (!this.started) {
      this.started = true;
      this.hooks.firstMove();
      if (this.tutorialArrow) {
        this.root.remove(this.tutorialArrow);
        this.tutorialArrow = null;
      }
    }
    const lane = this.idx.laneByRow[p.r];
    const slide = this.level.rows[p.r].kind === 'water' && lane ? bargeSlide(lane, this.clock) : 0;
    this.fx.trail(this.look.trail, this.playerPos.x, this.playerPos.y, this.playerPos.z);
    p.startHop(dir, m, slide);
    this.lastBargeSteps = null;
    this.hooks.hop();
  }

  // ---------------------------------------------------------------------------
  // Main update
  // ---------------------------------------------------------------------------

  update(realDt: number): void {
    const rate = this.slowmo > 0 ? CONFIG.powerups.slowmo.factor : 1;
    this.slowmo = Math.max(0, this.slowmo - realDt);
    this.clock += realDt * rate;
    if (this.started && !this.complete && !this.over) this.elapsed += realDt;
    this.invuln = Math.max(0, this.invuln - realDt);

    if (this.btn?.redStart != null && this.clock >= this.btn.redStart + this.btn.duration) {
      this.btn.shift += this.btn.duration;
      this.btn.redStart = null;
    }

    const p = this.player;
    if (this.dead) {
      this.deadTimer -= realDt;
      if (this.deadKind === 'water') p.sink = Math.min(0.8, p.sink + realDt * 1.2);
      if (this.deadTimer <= 0) {
        if (this.isEndless) {
          if (!this.over) {
            this.over = true;
            this.hooks.endlessOver(this.crossings);
          }
        } else this.respawn();
      }
    } else if (!this.complete && !this.over) {
      if (p.update(realDt)) this.onLand();
      this.carry();
      this.checkDanger();
    }

    this.ghost?.update(this.clock);
    if (this.ghost?.done) {
      this.root.remove(this.ghost.avatar.root);
      this.ghost = null;
    }
    this.updateArrow(realDt);
    if (this.victory) this.tickVictory(realDt);
    else this.updatePlayerPos(realDt);
    this.updateWorld(realDt);
  }

  /** True while the finish climb is still playing. */
  get celebrating(): boolean {
    return !!this.victory && !this.victory.done;
  }

  private tickVictory(dt: number): void {
    const ev = this.victory!.update(dt, this.player.avatar);
    this.player.avatar.root.visible = true;
    this.playerPos.copy(this.player.avatar.root.position);
    if (ev === 'cheer') {
      this.fx.celebrate(this.look.celebFx, this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.hooks.victory(this.playerPos.clone());
    } else if (ev === 'done') this.hooks.victoryDone();
  }

  private carry(): void {
    const p = this.player;
    if (p.hopping) return;
    const row = this.level.rows[p.r];
    if (row.kind !== 'water') {
      this.lastBargeSteps = null;
      return;
    }
    const lane = this.idx.laneByRow[p.r]!;
    const steps = bargeSteps(lane, this.clock);
    if (this.lastBargeSteps === null) this.lastBargeSteps = steps;
    if (steps !== this.lastBargeSteps) {
      p.c += (steps - this.lastBargeSteps) * lane.dir;
      this.lastBargeSteps = steps;
      if (p.c < 0 || p.c >= this.level.width) {
        p.c = Math.max(0, Math.min(this.level.width - 1, p.c));
        this.hit('water');
      }
    }
  }

  private checkDanger(): void {
    if (this.dead || this.invuln > 0) return;
    const p = this.player;
    const row = p.collRow;
    const kind = this.level.rows[row]?.kind;
    const v = kind === 'road' ? carAt(this.level, this.idx, row, p.collX, this.clock, this.btn, RAD) : null;
    if (v) {
      this.hit('car', v.type);
      return;
    }
    if (!p.hopping) {
      const tile = this.level.tiles[p.r][p.c];
      if (tile.hazard && hazardActive(tile.hazard, this.clock)) this.hit('hazard');
    }
  }

  private onLand(): void {
    const p = this.player;
    const lvl = this.level;
    const row = lvl.rows[p.r];
    const tile = lvl.tiles[p.r][p.c];
    this.fx.dust(this.playerPos.x, groundY(lvl, p.r), rowZ(p.r));
    if (row.kind === 'water') {
      if (!bargeAt(lvl, this.idx, p.r, p.c, this.clock)) {
        this.hit('water');
        return;
      }
      this.lastBargeSteps = bargeSteps(this.idx.laneByRow[p.r]!, this.clock);
    }
    if (isSafeRow(row.kind) && tile.kind !== 'hazard') this.lastSafe = { c: p.c, r: p.r };
    const gem = lvl.gems.find((g) => g.c === p.c && g.r === p.r && !this.gotGems.has(g.id));
    if (gem) {
      this.gotGems.add(gem.id);
      const at = new THREE.Vector3(colX(lvl, gem.c), groundY(lvl, gem.r) + 0.55, rowZ(gem.r));
      this.fx.pop(at.x, at.y, at.z, gem.kind === 'heart' ? '#FF4F79' : '#5EE6FF');
      this.hooks.gem(gem, at);
    }
    if (tile.kind === 'key' && !this.hasKey) {
      this.hasKey = true;
      this.hooks.key();
    }
    if (tile.kind === 'button') this.pressButton(true);
    if (tile.kind === 'gate' && !this.gateOpened) {
      this.gateOpened = true;
      this.hooks.gate();
    }
    if (isSafeRow(row.kind) && row.zone > this.maxZone) {
      const gained = row.zone - this.maxZone;
      this.maxZone = row.zone;
      this.crossings += gained;
      this.hooks.cross(gained, this.playerPos.clone());
    }
    this.maxRow = Math.max(this.maxRow, p.r);
    if (this.isEndless) this.extendEndless();
    if (p.r === lvl.goalRow && !this.isEndless) {
      this.finish();
      return;
    }
    if (p.queued) {
      const q = p.queued;
      p.queued = null;
      this.doMove(q);
    }
  }

  pressButton(byPlayer: boolean): void {
    if (!this.btn || this.btn.redStart !== null) return;
    this.btn.redStart = this.clock;
    if (byPlayer || this.ghost) this.hooks.button();
  }

  private hit(kind: HitKind, vehicle?: VehicleType): void {
    const p = this.player;
    if (this.shield) {
      this.shield = false;
      this.invuln = CONFIG.player.shieldInvulnerability;
      this.fx.setShield(false);
      this.fx.pop(this.playerPos.x, this.playerPos.y + 0.5, this.playerPos.z, '#56B4E9');
      this.hooks.hit(kind, true, this.playerPos.clone(), vehicle);
      if (kind === 'water') {
        // A shield cannot keep you afloat: put you back on the last safe tile.
        p.reset(this.lastSafe.c, this.lastSafe.r);
      }
      return;
    }
    this.dead = true;
    this.deadKind = kind;
    this.deadTimer = CONFIG.player.respawnDelay;
    this.hits++;
    const x = Math.round(p.collX);
    p.r = p.collRow;
    p.c = Math.max(0, Math.min(this.level.width - 1, x));
    p.hopping = false;
    p.queued = null;
    if (kind === 'water') {
      this.fx.splash(this.playerPos.x, this.playerPos.z);
    } else {
      p.flatten = kind === 'car' ? 1 : 0.4;
      this.fx.hit(this.look.hitFx, this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.fx.setDizzy(true);
    }
    this.arrowPlan = null;
    this.hooks.hit(kind, false, this.playerPos.clone(), vehicle);
  }

  private respawn(): void {
    this.dead = false;
    this.fx.setDizzy(false);
    this.player.reset(this.lastSafe.c, this.lastSafe.r);
    this.lastBargeSteps = null;
    this.fx.pop(colX(this.level, this.lastSafe.c), 0.4, rowZ(this.lastSafe.r), '#FFFFFF');
  }

  private finish(): void {
    this.complete = true;
    const t = this.elapsed;
    const par = this.level.parTime;
    let stars = 1;
    if (this.hits === 0 && t <= par) stars = 3;
    else if (this.hits <= CONFIG.stars.hitsForTwo && t <= par * CONFIG.stars.parSlackForTwo) stars = 2;
    this.fx.celebrate(this.look.celebFx, this.playerPos.x, this.playerPos.y, this.playerPos.z);
    const roof = this.opts.reducedMotion ? null : pickRooftop(this.view.rooftops, this.playerPos.x);
    if (roof) {
      this.victory = new Victory(this.playerPos, roof);
      this.root.add(this.victory.root);
    }
    this.hooks.complete({ level: this.level, time: t, hits: this.hits, stars, crossings: this.crossings, gems: this.gotGems.size, gemTotal: this.level.gems.length });
  }

  private extendEndless(): void {
    const gen = this.opts.endless!;
    const before = this.level.rows.length;
    const lanesBefore = this.level.lanes.length;
    gen.ensureRows(this.player.r + CONFIG.endless.lookAheadRows);
    this.idx = gen.index;
    if (this.level.rows.length > before) {
      this.view.buildRows(before, this.level.rows.length - 1, { bottom: false, top: false });
      this.traffic.addLanes(this.level.lanes.slice(lanesBefore));
    }
    this.view.dropBelow(this.maxRow - CONFIG.endless.keepBehindRows);
  }

  // ---------------------------------------------------------------------------
  // Hints and power-ups
  // ---------------------------------------------------------------------------

  private planStart() {
    const p = this.player;
    const remaining = p.hopping ? (1 - p.hopT) * CONFIG.player.hopTime : 0;
    return {
      c: p.c, r: p.r, t: this.clock + remaining, hasKey: this.hasKey,
      btn: this.btn ? { ...this.btn } : null,
    };
  }

  /** A route from where you stand, or null if there is none right now. */
  findPlan(): PlanNode[] | null {
    if (this.dead || this.complete) return null;
    let goalRow: number | undefined;
    if (this.isEndless) {
      const zone = this.level.rows[this.player.r].zone;
      goalRow = this.level.rows.findIndex((row, i) => i > this.player.r && row.kind === 'median' && row.zone > zone);
      if (goalRow < 0) return null;
    }
    return solve(this.level, this.idx, this.planStart(), { horizon: 60, goalRow });
  }

  startGhost(plan: PlanNode[]): void {
    if (this.ghost) this.root.remove(this.ghost.avatar.root);
    this.ghost = new Ghost(plan, this.look, this);
    this.root.add(this.ghost.avatar.root);
  }

  startArrow(plan: PlanNode[]): void {
    this.arrowPlan = plan;
    this.arrowCursor = 0;
    this.arrowTimer = CONFIG.hints.arrow.duration;
  }

  get arrowActive(): boolean {
    return this.arrowTimer > 0;
  }

  get ghostActive(): boolean {
    return !!this.ghost;
  }

  private updateArrow(dt: number): void {
    if (this.arrowTimer <= 0) return;
    this.arrowTimer -= dt;
    this.replanTimer -= dt;
    if (this.arrowTimer <= 0 || this.complete) {
      this.arrowTimer = 0;
      this.fx.setFootprints([]);
      return;
    }
    const p = this.player;
    const plan = this.arrowPlan;
    let ok = false;
    if (plan && !this.dead) {
      for (let j = this.arrowCursor; j < Math.min(plan.length, this.arrowCursor + 16); j++) {
        if (plan[j].c === p.c && plan[j].r === p.r && plan[j].t >= this.clock - 0.35) {
          this.arrowCursor = j;
          ok = true;
          break;
        }
      }
      if (ok) {
        let i = this.arrowCursor;
        while (i < plan.length && plan[i].action === 'wait') i++;
        if (i < plan.length && plan[i].action !== 'end' && plan[i].t < this.clock - 0.35 && !p.hopping) ok = false;
      }
    }
    if (!ok && !this.dead && !p.hopping && this.replanTimer <= 0) {
      this.replanTimer = CONFIG.hints.arrow.replanInterval;
      this.arrowPlan = this.findPlan();
      this.arrowCursor = 0;
    }
    const items: { x: number; y: number; z: number; ry: number; go: boolean }[] = [];
    if (this.arrowPlan && !this.dead) {
      const pl = this.arrowPlan;
      let first = true;
      for (let i = this.arrowCursor; i + 1 < pl.length && items.length < CONFIG.hints.arrow.steps; i++) {
        const a = pl[i].action;
        if (a === 'wait' || a === 'end') continue;
        const n = pl[i + 1];
        const d = DIRS[a];
        items.push({
          x: colX(this.level, n.c), y: groundY(this.level, n.r) + 0.02, z: rowZ(n.r),
          ry: Math.atan2(-d.dc, d.dr),
          go: first && this.clock >= pl[i].t - 0.1,
        });
        first = false;
      }
    }
    this.fx.setFootprints(items);
  }

  activateShield(): void {
    this.shield = true;
    this.fx.setShield(true);
  }

  activateSlowmo(): void {
    this.slowmo = CONFIG.powerups.slowmo.duration;
  }

  // ---------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------

  private updatePlayerPos(_dt: number): void {
    const p = this.player;
    const lane = this.idx.laneByRow[p.r];
    const slide = !p.hopping && this.level.rows[p.r]?.kind === 'water' && lane ? bargeSlide(lane, this.clock) : 0;
    p.draw(slide, this.clock);
    if (this.invuln > 0) p.avatar.root.visible = Math.floor(this.invuln * 12) % 2 === 0;
    else p.avatar.root.visible = true;
    this.playerPos.copy(p.avatar.root.position);
    if (this.tutorialArrow) {
      this.tutorialArrow.position.set(this.playerPos.x, 1.4 + Math.abs(Math.sin(this.clock * 4)) * 0.3, this.playerPos.z - 0.6);
    }
  }

  private updateWorld(dt: number): void {
    const p = this.player;
    const btnRed = !!this.btn && this.btn.redStart !== null;
    this.view.update({
      clock: this.clock, dt, playerX: this.playerPos.x, playerZ: this.playerPos.z, hasKey: this.hasKey,
      btnRed, btnProgress: btnRed ? (this.clock - this.btn!.redStart!) / this.btn!.duration : 0, colorblind: this.opts.colorblind,
      gemState: (id) => (this.gotGems.has(id) ? 'gone' : this.opts.pastGems?.has(id) ? 'faded' : 'live'),
    });
    const misses = this.traffic.update(
      this.clock, this.btn, { x: p.collX, row: p.collRow, alive: !this.dead && !this.complete },
      this.opts.colorblind, this.isEndless ? this.maxRow - CONFIG.endless.keepBehindRows : -Infinity,
    );
    const exposed = p.hopping || this.level.rows[p.r]?.kind === 'road' || this.level.rows[p.r]?.kind === 'water';
    this.nearMissCooldown = Math.max(0, this.nearMissCooldown - dt);
    if (exposed && misses.length && this.nearMissCooldown <= 0) {
      this.nearMissCooldown = CONFIG.traffic.nearMissCooldown;
      this.hooks.nearMiss((misses[0].x - this.playerPos.x) / 6);
    }
    if (!this.dead && !this.complete && this.level.rows[p.r]?.kind === 'road' && !p.hopping) {
      const lane = this.idx.laneByRow[p.r];
      const honk = lane && isLaneRed(lane, this.clock, this.btn) ? null : this.traffic.shouldHonk(this.clock, dt, this.btn, { x: p.c, row: p.r });
      if (honk) this.hooks.honk(honk);
    }
    this.fx.update(dt, this.playerPos);
    this.rig.follow(this.playerPos.x, this.playerPos.z, this.victory ? this.playerPos.y : 0);
  }

  /** Keeps the traffic animating behind menus without gameplay. */
  idle(dt: number): void {
    this.clock += dt;
    if (this.victory) this.tickVictory(dt);
    this.updateWorld(dt);
  }

  dispose(): void {
    this.rig.scene.remove(this.root);
    this.view.dispose();
    this.traffic.dispose();
    this.fx.clear();
  }
}
