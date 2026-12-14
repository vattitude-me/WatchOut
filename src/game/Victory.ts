// The finish celebration: after the goal line the character hops to the
// building ahead, climbs a fire escape ladder up its front, pulls onto the
// roof, plants a flag and cheers. Purely visual, so it never affects scoring.

import * as THREE from 'three';
import { GeoBuilder, MATERIALS } from '../render/GeoBuilder';
import { flagCloth, flagPole, ladder } from '../render/models';
import type { Avatar } from './PlayerController';

export interface Rooftop { x0: number; x1: number; h: number; zFront: number; style: string }

const HOP_TIME = 0.26;
const MANTLE_TIME = 0.4;
const CHEER_TIME = 1.5;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Picks the flat roof nearest to x. Houses are skipped because their roofs are pitched. */
export function pickRooftop(roofs: Rooftop[], x: number): Rooftop | null {
  let best: Rooftop | null = null;
  let bestD = Infinity;
  for (const r of roofs) {
    if (r.style === 'house' || r.x1 - r.x0 < 1.2) continue;
    const cx = Math.min(Math.max(x, r.x0 + 0.45), r.x1 - 0.45);
    const d = Math.abs(cx - x);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

export class Victory {
  root = new THREE.Group();
  private t = 0;
  private cheered = false;
  private finished = false;
  private readonly from: THREE.Vector3;
  private readonly x: number;
  private readonly wallZ: number;
  private readonly roofZ: number;
  private readonly h: number;
  private readonly hops: number;
  private readonly tApproach: number;
  private readonly tClimb: number;
  private readonly ladderMesh: THREE.Mesh;
  private readonly flag = new THREE.Group();
  private readonly cloth: THREE.Mesh;

  constructor(start: THREE.Vector3, roof: Rooftop) {
    this.from = start.clone();
    this.x = Math.min(Math.max(start.x, roof.x0 + 0.45), roof.x1 - 0.45);
    this.wallZ = roof.zFront + 0.26;
    this.roofZ = roof.zFront - 0.42;
    this.h = roof.h + 0.12;
    const dist = Math.hypot(this.x - start.x, this.wallZ - start.z);
    this.hops = Math.max(1, Math.round(dist / 0.9));
    this.tApproach = this.hops * HOP_TIME;
    this.tClimb = Math.min(2.4, Math.max(0.9, 0.35 + this.h * 0.16));

    const lb = new GeoBuilder();
    ladder(lb, this.h + 0.35);
    this.ladderMesh = new THREE.Mesh(lb.build()!, MATERIALS.lit);
    this.ladderMesh.castShadow = true;
    this.ladderMesh.position.set(this.x, 0, roof.zFront + 0.07);
    this.ladderMesh.scale.y = 0.001;
    this.root.add(this.ladderMesh);

    const pb = new GeoBuilder();
    flagPole(pb);
    const cb = new GeoBuilder();
    flagCloth(cb);
    this.flag.add(new THREE.Mesh(pb.build()!, MATERIALS.lit));
    this.cloth = new THREE.Mesh(cb.build()!, MATERIALS.lit);
    this.cloth.position.y = 1.3;
    this.flag.add(this.cloth);
    this.flag.position.set(this.x + 0.5, this.h, this.roofZ - 0.15);
    this.flag.visible = false;
    this.root.add(this.flag);
  }

  get done(): boolean {
    return this.finished;
  }

  /** Poses the avatar for this frame. Returns 'cheer' when the roof is reached and 'done' when the show ends. */
  update(dt: number, a: Avatar): 'cheer' | 'done' | null {
    this.t += dt;
    const t = this.t;
    const tA = this.tApproach;
    const tB = this.tClimb;
    let ev: 'cheer' | 'done' | null = null;
    let x = this.x, y = this.h, z = this.roofZ, bob = 0, sway = 0, face = 0, blobY = 0;

    // The ladder slides down the wall while the character runs over.
    this.ladderMesh.scale.y = Math.max(0.001, smooth(Math.min(1, t / Math.max(0.25, tA))));

    if (t < tA) {
      const u = t / tA;
      const hopU = (u * this.hops) % 1;
      const e = smooth(u);
      x = lerp(this.from.x, this.x, e);
      z = lerp(this.from.z, this.wallZ, e);
      y = this.from.y;
      bob = Math.sin(Math.PI * hopU) * 0.3;
    } else if (t < tA + tB) {
      // Climb rung by rung: a pull, a short pause, the next pull.
      const u = (t - tA) / tB;
      const n = Math.max(3, Math.round(this.h / 0.45));
      const k = Math.floor(u * n);
      const f = u * n - k;
      x = this.x;
      z = this.wallZ;
      y = (this.h * (k + smooth(Math.min(1, f * 1.4)))) / n;
      sway = Math.sin(u * n * Math.PI) * 0.2;
    } else if (t < tA + tB + MANTLE_TIME) {
      const u = (t - tA - tB) / MANTLE_TIME;
      z = lerp(this.wallZ, this.roofZ, smooth(u));
      bob = Math.sin(Math.PI * u) * 0.35;
      blobY = u > 0.5 ? this.h : 0;
    } else {
      if (!this.cheered) {
        this.cheered = true;
        this.flag.visible = true;
        ev = 'cheer';
      }
      const u = t - tA - tB - MANTLE_TIME;
      face = Math.PI;
      blobY = this.h;
      bob = Math.abs(Math.sin(u * 8)) * 0.3 * Math.max(0, 1 - u / CHEER_TIME);
      const pop = Math.min(1, u * 4);
      this.flag.scale.set(1, pop, 1);
      if (u > CHEER_TIME && !this.finished) {
        this.finished = true;
        ev = 'done';
      }
    }
    this.cloth.rotation.y = Math.sin(t * 7) * 0.35;

    a.root.position.set(x, y, z);
    a.bob.position.y = bob;
    let d = face - a.model.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    a.model.rotation.y += d * 0.25;
    a.model.rotation.z = sway;
    a.model.scale.set(1, 1, 1);
    a.setBlobY(blobY);
    return ev;
  }
}
