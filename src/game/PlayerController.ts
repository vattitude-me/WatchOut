// The player character: one tile per input with a short hop. Holds the
// logical tile (c, r) plus the in-between position used for drawing and for
// collision while a hop is in progress.

import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import type { Dir, Level } from '../sim/types';
import { MATERIALS } from '../render/GeoBuilder';
import { buildCharacter, buildHat, pair } from '../render/models';
import { colX, groundY, rowZ } from './coords';

const FACING: Record<Dir, number> = { up: 0, down: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };
const ghostMat = new THREE.MeshBasicMaterial({ color: '#9DF3FF', transparent: true, opacity: 0.7, depthWrite: false });

export class Avatar {
  root = new THREE.Group();
  bob = new THREE.Group();
  model = new THREE.Group();
  private blob: THREE.Mesh;

  constructor() {
    this.root.add(this.bob);
    this.bob.add(this.model);
    this.blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.3, 16),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.position.y = 0.012;
    this.root.add(this.blob);
  }

  setLook(skin: string, hat: string, ghost = false): void {
    for (const c of [...this.model.children]) {
      this.model.remove(c);
      c.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    const p = pair();
    const top = buildCharacter(p, skin);
    buildHat(p, hat, top);
    const lit = p.lit.build();
    const glow = p.glow.build();
    if (lit) {
      const m = new THREE.Mesh(lit, ghost ? ghostMat : MATERIALS.lit);
      m.castShadow = !ghost;
      this.model.add(m);
    }
    if (glow) this.model.add(new THREE.Mesh(glow, ghost ? ghostMat : MATERIALS.glow));
    this.blob.visible = !ghost;
  }

  setBlobY(y: number): void {
    this.blob.position.y = y + 0.012 - this.root.position.y;
  }
}

export class PlayerController {
  avatar = new Avatar();
  c = 0;
  r = 0;
  facing: Dir = 'up';
  hopping = false;
  hopT = 0;
  fromC = 0;
  fromR = 0;
  /** Barge slide offset (tiles) at the start of the hop, so hops off a moving barge look smooth. */
  private fromSlide = 0;
  queued: Dir | null = null;
  squash = 0;
  sink = 0;
  flatten = 0;

  constructor(public level: Level) {}

  reset(c: number, r: number): void {
    this.c = c;
    this.r = r;
    this.hopping = false;
    this.hopT = 0;
    this.queued = null;
    this.facing = 'up';
    this.sink = 0;
    this.flatten = 0;
    this.squash = 0;
    this.avatar.model.rotation.set(0, 0, 0);
    this.avatar.model.scale.set(1, 1, 1);
  }

  startHop(dir: Dir, to: { c: number; r: number }, slide: number): void {
    this.fromC = this.c;
    this.fromR = this.r;
    this.fromSlide = slide;
    this.c = to.c;
    this.r = to.r;
    this.facing = dir;
    this.hopping = true;
    this.hopT = 0;
  }

  /** Advances the hop. Returns true on the frame the hop lands. */
  update(dt: number): boolean {
    let landed = false;
    if (this.hopping) {
      this.hopT += dt / CONFIG.player.hopTime;
      if (this.hopT >= 1) {
        this.hopT = 1;
        this.hopping = false;
        this.squash = 1;
        landed = true;
      }
    }
    this.squash = Math.max(0, this.squash - dt * 6);
    return landed;
  }

  /** Column-space x used for collisions (continuous while hopping). */
  get collX(): number {
    if (!this.hopping) return this.c;
    return this.fromC + this.fromSlide + (this.c - this.fromC - this.fromSlide) * this.hopT;
  }

  /** The row the body counts as being in right now. */
  get collRow(): number {
    return this.hopping && this.hopT < 0.5 ? this.fromR : this.r;
  }

  /** Writes the avatar transform. `slide` is the barge offset when riding one. */
  draw(slide: number, time: number): void {
    const lvl = this.level;
    const a = this.avatar;
    let x: number, z: number, y: number;
    if (this.hopping) {
      const t = this.hopT;
      const e = t * t * (3 - 2 * t);
      const fx = colX(lvl, this.fromC) + this.fromSlide;
      x = fx + (colX(lvl, this.c) - fx) * e;
      z = rowZ(this.fromR) + (rowZ(this.r) - rowZ(this.fromR)) * e;
      const y0 = groundY(lvl, this.fromR) + (this.level.rows[this.fromR]?.kind === 'water' ? 0.06 : 0);
      const y1 = groundY(lvl, this.r) + (this.level.rows[this.r]?.kind === 'water' ? 0.06 : 0);
      y = y0 + (y1 - y0) * e;
      a.bob.position.y = Math.sin(Math.PI * t) * 0.32;
    } else {
      x = colX(lvl, this.c) + slide;
      z = rowZ(this.r);
      y = groundY(lvl, this.r) + (this.level.rows[this.r]?.kind === 'water' ? 0.06 + Math.sin(time * 2) * 0.02 : 0);
      a.bob.position.y = 0;
    }
    a.root.position.set(x, y - this.sink, z);
    const target = FACING[this.facing];
    let d = target - a.model.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    a.model.rotation.y += d * 0.5;
    const s = this.squash;
    if (this.flatten > 0) {
      a.model.scale.set(1 + this.flatten * 0.5, Math.max(0.15, 1 - this.flatten * 0.85), 1 + this.flatten * 0.5);
    } else {
      a.model.scale.set(1 + s * 0.18, 1 - s * 0.22, 1 + s * 0.18);
    }
  }
}
