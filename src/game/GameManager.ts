// Top-level game flow: menus, starting and ending runs, rewards, hints,
// power-ups and settings. Owns the services and the render loop.

import * as THREE from 'three';
import { CONFIG, mechanicDef, worldForLevel } from '../sim/config';
import type { Dir, GemDef, Level, VehicleType } from '../sim/types';
import { AchievementService } from '../services/AchievementService';
import { AudioManager } from '../services/AudioManager';
import { DailyService } from '../services/DailyService';
import { EconomyService } from '../services/EconomyService';
import { HintService, type HintKind } from '../services/HintService';
import { LocalStorageSaveService, Profile } from '../services/SaveService';
import { StoreService } from '../services/StoreService';
import { UIManager } from '../ui/UIManager';
import { rowZ } from './coords';
import { Effects } from './Effects';
import { Input, type Action } from './Input';
import { LevelLoader } from './LevelLoader';
import { SceneRig } from './SceneRig';
import { Session, type HitKind, type RunResult, type SessionHooks } from './Session';

export type RunMode = { kind: 'campaign'; n: number } | { kind: 'daily' } | { kind: 'endless' };

export interface CompleteInfo {
  mode: RunMode;
  result: RunResult;
  pointsEarned: number;
  starBonus: number;
  bestTime?: number;
  firstDaily?: boolean;
  hasNext: boolean;
}

export class GameManager {
  rig: SceneRig;
  effects = new Effects();
  input: Input;
  audio = new AudioManager();
  profile = new Profile(new LocalStorageSaveService());
  economy = new EconomyService(this.profile);
  hints = new HintService(this.profile, this.economy);
  store = new StoreService(this.profile, this.economy);
  achievements = new AchievementService(this.profile, this.store);
  daily = new DailyService(this.profile, this.economy);
  loader = new LevelLoader();
  ui: UIManager;

  session: Session | null = null;
  mode: RunMode | null = null;
  playing = false;
  paused = false;
  private runPoints = 0;
  private last = 0;
  private fps = 60;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.rig = new SceneRig(canvas);
    this.rig.scene.add(this.effects.root);
    this.input = new Input(canvas);
    this.input.onMove = (d) => this.move(d);
    this.input.onAction = (a) => this.action(a);
    this.input.onAny = () => {
      this.audio.unlock();
      // Any key or tap during the finish climb skips straight to the results.
      // Deferred so the same keypress does not also press a button on that screen.
      if (this.pendingComplete && performance.now() - this.completedAt > 450) window.setTimeout(() => this.showPendingComplete(), 0);
    };
    window.addEventListener('pointerdown', () => this.audio.unlock(), { capture: true });
    this.ui = new UIManager(uiRoot, this);
    this.applySettings();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.playing && !this.paused) this.pause();
    });
  }

  start(): void {
    this.toTitle();
    requestAnimationFrame((t) => this.loop(t));
  }

  // ---------------------------------------------------------------------------
  // Loop
  // ---------------------------------------------------------------------------

  private loop(t: number): void {
    const dt = Math.min(0.05, (t - (this.last || t)) / 1000);
    this.last = t;
    if (dt > 0) this.fps = this.fps * 0.95 + (1 / dt) * 0.05;
    if (this.session) {
      if (this.playing && !this.paused) this.session.update(dt);
      else if (!this.playing) this.session.idle(dt);
    }
    if (!this.paused || this.rig.peeking) this.rig.update(dt);
    this.rig.render();
    this.ui.frame(dt);
    requestAnimationFrame((tt) => this.loop(tt));
  }

  get currentFps(): number {
    return this.fps;
  }

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------

  /** Live street scene behind the menus. */
  private backdrop(): void {
    this.endSession();
    const n = Math.min(CONFIG.levelCount, Math.max(1, this.profile.data.unlocked));
    const level = this.loader.campaign(n);
    this.session = new Session(this.rig, this.effects, level, this.look(), this.silentHooks(), { tutorial: false, colorblind: this.profile.data.settings.colorblind });
    this.rig.attract = true;
    this.rig.snap(0, rowZ(Math.floor(level.rows.length / 3)));
    this.audio.playMusic(worldForLevel(n).music);
  }

  toTitle(): void {
    this.playing = false;
    this.paused = false;
    this.input.enabled = false;
    if (!this.session || this.mode) this.backdrop();
    this.mode = null;
    this.ui.showTitle();
  }

  toMap(): void {
    this.playing = false;
    this.paused = false;
    this.input.enabled = false;
    if (!this.session || this.mode) this.backdrop();
    this.mode = null;
    this.ui.showMap();
  }

  private endSession(): void {
    this.pendingComplete = null;
    this.session?.dispose();
    this.session = null;
    this.rig.attract = false;
  }

  playLevel(n: number): void {
    if (n > this.profile.data.unlocked || n > CONFIG.levelCount) return;
    this.begin({ kind: 'campaign', n }, this.loader.campaign(n));
  }

  playDaily(): void {
    this.begin({ kind: 'daily' }, this.loader.daily(this.daily.today));
  }

  playEndless(): void {
    if (!this.endlessUnlocked) return;
    const gen = this.loader.endless();
    this.begin({ kind: 'endless' }, gen.level, gen);
  }

  get endlessUnlocked(): boolean {
    return this.profile.data.unlocked > CONFIG.endless.unlockLevel;
  }

  private begin(mode: RunMode, level: Level, endless?: import('../sim/LevelGenerator').EndlessGenerator): void {
    this.endSession();
    this.mode = mode;
    this.runPoints = 0;
    const tutorial = mode.kind === 'campaign' && mode.n === 1 && !this.profile.data.seenTutorial;
    const pastGems = mode.kind === 'endless' ? undefined : new Set(this.profile.data.gems[level.id] ?? []);
    this.session = new Session(this.rig, this.effects, level, this.look(), this.hooks(), {
      tutorial, colorblind: this.profile.data.settings.colorblind, endless, pastGems,
      reducedMotion: this.profile.data.settings.reducedMotion,
    });
    this.playing = true;
    this.paused = false;
    this.input.enabled = true;
    this.audio.playMusic(mode.kind === 'endless' ? CONFIG.worlds[1].music : worldForLevel(level.number || 1).music);
    this.ui.showHUD(tutorial);

    // Introduce a new mechanic the first time it appears.
    if (mode.kind === 'campaign') {
      const fresh = level.mechanics.find((m) => !this.profile.data.seenMechanics.includes(m));
      if (fresh) {
        const def = mechanicDef(fresh);
        if (def) {
          this.paused = true;
          this.input.enabled = false;
          this.ui.showMechanic(def, () => {
            this.profile.data.seenMechanics.push(fresh);
            this.profile.commit();
            this.paused = false;
            this.input.enabled = true;
          });
        }
      }
    }
  }

  restart(): void {
    if (!this.mode) return;
    const m = this.mode;
    if (m.kind === 'campaign') this.playLevel(m.n);
    else if (m.kind === 'daily') this.playDaily();
    else this.playEndless();
  }

  get nextLevel(): number | null {
    if (this.mode?.kind !== 'campaign') return null;
    const n = this.mode.n + 1;
    return n <= CONFIG.levelCount && n <= this.profile.data.unlocked ? n : null;
  }

  next(): void {
    const n = this.nextLevel;
    if (n) this.playLevel(n);
  }

  pause(): void {
    if (!this.playing || !this.session || this.session.complete || this.session.over) return;
    this.paused = true;
    this.input.enabled = false;
    this.ui.showPause();
  }

  resume(): void {
    if (!this.playing) return;
    this.paused = false;
    this.input.enabled = true;
    this.ui.showHUD(false);
  }

  private move(d: Dir): void {
    if (!this.playing || this.paused) return;
    this.session?.move(d);
  }

  private action(a: Action): void {
    if (a === 'pause') {
      if (this.playing && !this.paused) this.pause();
      else if (this.playing && this.paused && this.ui.current === 'pause') this.resume();
      return;
    }
    if (!this.playing || this.paused) return;
    if (a === 'restart') this.restart();
    else if (a === 'hint') this.ui.openHints();
    else if (a === 'slowmo' || a === 'shield') this.usePowerup(a);
    else if (a === 'next') {
      if (this.session?.complete) this.next();
    }
  }

  // ---------------------------------------------------------------------------
  // Hints and power-ups
  // ---------------------------------------------------------------------------

  /** Called after the player confirmed. Charges only if the hint can run. */
  useHint(kind: HintKind): void {
    const s = this.session;
    if (!s || s.complete || s.over) return;
    if (kind === 'peek') {
      if (!this.hints.consume(kind)) return this.notEnough();
      const top = s.isEndless ? Math.min(s.level.rows.length - 1, s.player.r + 24) : s.level.goalRow;
      const bottom = s.isEndless ? Math.max(0, s.player.r - 2) : 0;
      this.rig.peek(rowZ(top), rowZ(bottom), CONFIG.hints.peek.duration);
    } else {
      const plan = s.findPlan();
      if (!plan) {
        this.audio.error();
        this.ui.toast('No safe route from this exact spot right now. Wait a moment or step back, then try again. You were not charged.');
        return;
      }
      if (!this.hints.consume(kind)) return this.notEnough();
      if (kind === 'arrow') s.startArrow(plan);
      else s.startGhost(plan);
    }
    this.audio.hint();
    this.checkAchievements();
  }

  private notEnough(): void {
    this.audio.error();
    this.ui.toast('Not enough points. Cross more roads to earn some.');
  }

  powerupUnlocked(kind: 'shield' | 'slowmo'): boolean {
    return this.profile.data.unlocked > CONFIG.powerups[kind].unlockLevel;
  }

  usePowerup(kind: 'shield' | 'slowmo'): void {
    const s = this.session;
    if (!s || s.complete || s.dead || !this.powerupUnlocked(kind)) return;
    const inv = this.profile.data.inventory;
    if (inv[kind] <= 0) {
      this.audio.error();
      this.ui.toast(`No ${kind === 'shield' ? 'Shields' : 'Slow-Mos'} left. Get more in the store.`);
      return;
    }
    if (kind === 'shield' && s.shield) return;
    if (kind === 'slowmo' && s.slowmo > 0) return;
    inv[kind]--;
    this.profile.commit();
    if (kind === 'shield') {
      s.activateShield();
      this.audio.shield();
    } else {
      s.activateSlowmo();
      this.audio.slowmo();
    }
  }

  // ---------------------------------------------------------------------------
  // Session events
  // ---------------------------------------------------------------------------

  look() {
    const e = this.profile.data.equipped;
    return { skin: e.skin, hat: e.hat, trail: e.trail, hitFx: e.hitFx, celebFx: e.celebFx };
  }

  private silentHooks(): SessionHooks {
    const noop = () => {};
    return {
      cross: noop, hit: noop, nearMiss: noop, honk: noop, hop: noop, bump: noop, key: noop,
      button: noop, gate: noop, complete: noop, endlessOver: noop, firstMove: noop, gem: noop,
      trainBell: noop, victory: noop, victoryDone: noop,
    };
  }

  private hooks(): SessionHooks {
    return {
      cross: (points, at) => this.onCross(points, at),
      hit: (kind, shielded, at, vehicle) => this.onHit(kind, shielded, at, vehicle),
      nearMiss: (pan) => {
        this.audio.whoosh(pan);
        this.rig.addShake(CONFIG.camera.shakeNearMiss);
        this.profile.data.stats.nearMisses++;
        this.ui.float('WHOOSH!', this.rig.project(this.session!.playerPos.clone().add(new THREE.Vector3(0, 1.2, 0))), 'whoosh');
      },
      honk: (v) => {
        if (v === 'cow') this.audio.moo();
        else if (v === 'deer') this.audio.snort();
        else if (v === 'train') this.audio.trainHorn();
        else this.audio.horn();
      },
      trainBell: () => this.audio.bell(),
      victory: () => this.audio.fanfare(),
      victoryDone: () => this.showPendingComplete(),
      hop: () => this.audio.hop(),
      bump: () => this.audio.click(),
      key: () => {
        this.audio.key();
        this.ui.toast('Key collected. The gate will open for you.');
      },
      button: () => this.audio.button(),
      gate: () => this.audio.gate(),
      complete: (r) => this.onComplete(r),
      gem: (g, at) => this.onGem(g, at),
      endlessOver: (score) => this.onEndlessOver(score),
      firstMove: () => {
        if (!this.profile.data.seenTutorial) {
          this.profile.data.seenTutorial = true;
          this.profile.commit();
        }
        this.ui.hideTutorial();
      },
    };
  }

  private onCross(points: number, at: THREE.Vector3): void {
    const earned = this.economy.earn(points * CONFIG.economy.pointsPerCrossing);
    this.runPoints += earned;
    this.profile.data.stats.crossings += points;
    this.profile.commit();
    this.audio.ding(this.session?.crossings ?? 0);
    this.ui.float(`+${earned}`, this.rig.project(at.clone().add(new THREE.Vector3(0, 1.1, 0))), 'points');
    this.ui.bumpPoints();
    this.checkAchievements();
  }

  /** Full value the first time a gem is taken in a level, a small amount on replays. */
  private onGem(g: GemDef, at: THREE.Vector3): void {
    const C = CONFIG.collectibles;
    const d = this.profile.data;
    const level = this.session!.level;
    let value = C[g.kind].points;
    if (this.mode?.kind !== 'endless') {
      const list = (d.gems[level.id] ??= []);
      if (list.includes(g.id)) value = C.repeatPoints;
      else list.push(g.id);
    }
    d.stats.gemsCollected++;
    this.profile.commit();
    const earned = this.economy.earn(value);
    this.runPoints += earned;
    this.audio.gem(g.kind);
    this.ui.float(`+${earned}`, this.rig.project(at.clone().add(new THREE.Vector3(0, 0.6, 0))), g.kind === 'heart' ? 'gem-heart' : 'gem-diamond');
    this.ui.bumpPoints();
    this.checkAchievements();
  }

  private onHit(kind: HitKind, shielded: boolean, at: THREE.Vector3, vehicle?: VehicleType): void {
    if (shielded) {
      this.audio.shield();
      this.ui.float('SHIELD!', this.rig.project(at.clone().add(new THREE.Vector3(0, 1.2, 0))), 'shield');
      return;
    }
    if (kind === 'water') this.audio.splash();
    else this.audio.bonk();
    if (vehicle === 'cow') this.audio.moo();
    this.rig.addShake(CONFIG.camera.shakeHit);
    this.profile.data.stats.hits++;
    this.profile.commit();
    const word = kind === 'water' ? 'SPLASH!' : vehicle === 'cow' ? 'MOO!' : vehicle === 'deer' ? 'BOING!' : vehicle === 'train' ? 'TOOT TOOT!' : 'BONK!';
    this.ui.float(word, this.rig.project(at.clone().add(new THREE.Vector3(0, 1.2, 0))), 'bonk');
  }

  /** Results waiting for the finish climb to end (or to be skipped). */
  private pendingComplete: CompleteInfo | null = null;
  private completedAt = 0;

  private showPendingComplete(): void {
    const info = this.pendingComplete;
    if (!info) return;
    this.pendingComplete = null;
    this.ui.showComplete(info);
  }

  private onComplete(r: RunResult): void {
    this.input.enabled = false;
    this.audio.jingle();
    const d = this.profile.data;
    const mode = this.mode!;
    let starBonus = 0;
    let bestTime: number | undefined;
    let firstDaily: boolean | undefined;
    if (mode.kind === 'campaign') {
      const id = r.level.id;
      const prev = d.levels[id];
      d.levels[id] = {
        stars: Math.max(prev?.stars ?? 0, r.stars),
        bestTime: Math.min(prev?.bestTime ?? Infinity, Math.round(r.time * 10) / 10),
        noHit: (prev?.noHit ?? false) || r.hits === 0,
        clears: (prev?.clears ?? 0) + 1,
      };
      bestTime = d.levels[id].bestTime;
      const claimed = d.starBonusClaimed[id] ?? 0;
      if (r.stars > claimed) {
        starBonus = (r.stars - claimed) * CONFIG.economy.starBonusPerNewStar;
        d.starBonusClaimed[id] = r.stars;
      }
      d.unlocked = Math.min(CONFIG.levelCount, Math.max(d.unlocked, mode.n + 1));
      if (mode.n === CONFIG.levelCount) d.unlocked = CONFIG.levelCount;
      d.stats.levelsCleared++;
      this.profile.commit();
      if (starBonus) this.economy.earn(starBonus);
    } else if (mode.kind === 'daily') {
      firstDaily = this.daily.recordFinish(r.time);
      bestTime = this.daily.bestToday();
      if (firstDaily) starBonus = CONFIG.economy.dailyChallengeBonus;
    }
    this.checkAchievements();
    const info: CompleteInfo = {
      mode, result: r, pointsEarned: this.runPoints + starBonus, starBonus, bestTime, firstDaily,
      hasNext: mode.kind === 'campaign' && mode.n < CONFIG.levelCount,
    };
    this.pendingComplete = info;
    this.completedAt = performance.now();
    // With the climb, results wait for it (with a safety timeout). Without it, a short beat.
    window.setTimeout(() => {
      if (this.pendingComplete === info) this.showPendingComplete();
    }, this.session?.celebrating ? 9000 : 900);
  }

  private onEndlessOver(score: number): void {
    this.input.enabled = false;
    const d = this.profile.data;
    const best = d.stats.endlessBest;
    const isBest = score > best;
    d.stats.endlessBest = Math.max(best, score);
    this.profile.commit();
    this.checkAchievements();
    this.ui.showEndlessOver(score, d.stats.endlessBest, isBest, this.runPoints);
  }

  checkAchievements(): void {
    for (const a of this.achievements.check()) {
      this.audio.achievement();
      this.ui.achievementToast(a);
    }
  }

  // ---------------------------------------------------------------------------
  // Settings and cosmetics
  // ---------------------------------------------------------------------------

  applySettings(): void {
    const s = this.profile.data.settings;
    this.audio.setVolumes(s.music, s.sfx);
    document.body.classList.toggle('colorblind', s.colorblind);
    document.body.classList.toggle('reduced-motion', s.reducedMotion);
    this.effects.reducedMotion = s.reducedMotion;
    this.rig.reducedMotion = s.reducedMotion;
    this.rig.setQuality(s.quality);
    if (this.session) this.session.colorblind = s.colorblind;
    this.ui.applyDpad();
  }

  /** Re-dresses the character after a store change. */
  refreshLook(): void {
    if (!this.session) return;
    this.session.look = this.look();
    this.session.player.avatar.setLook(this.session.look.skin, this.session.look.hat);
  }

  claimDaily(): number {
    const r = this.daily.claim();
    if (r) {
      this.audio.buy();
      this.checkAchievements();
    }
    return r;
  }

  resetProgress(): void {
    this.profile.reset();
    this.applySettings();
    this.toTitle();
  }
}
