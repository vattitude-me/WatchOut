// Builds the visible city for a level: ground, markings, tile objects, street
// props, buildings and small animated details. Static parts are merged into a
// few meshes per chunk; animated parts are listed in `dynamics`.

import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import { Rng } from '../sim/rng';
import { hazardActive, mod } from '../sim/traffic';
import { isSafeRow, type GemDef, type Level, type Tile } from '../sim/types';
import { GeoBuilder, MATERIALS } from '../render/GeoBuilder';
import * as M from '../render/models';
import { colX, groundY, ROAD_Y, rowZ, type Theme } from './coords';
import type { Rooftop } from './Victory';

export interface ViewCtx {
  clock: number;
  dt: number;
  playerX: number;
  playerZ: number;
  hasKey: boolean;
  btnRed: boolean;
  btnProgress: number;
  colorblind: boolean;
  gemState: (id: number) => 'live' | 'faded' | 'gone';
}

interface Dyn { update(ctx: ViewCtx): void }

export interface Chunk { group: THREE.Group; dynamics: Dyn[]; fromRow: number; toRow: number }

const H = CONFIG.grid.visualHalfWidth;

export class LevelView {
  root = new THREE.Group();
  chunks: Chunk[] = [];
  gateOpened = false;
  /** Buildings beyond the goal, for the finish climb. */
  rooftops: Rooftop[] = [];

  constructor(public level: Level, public theme: Theme) {}

  /** Builds rows [from, to]. `ends` adds the buildings before row 0 and after the goal. */
  buildRows(from: number, to: number, ends: { bottom: boolean; top: boolean }): Chunk {
    const lvl = this.level;
    const th = this.theme;
    const night = lvl.night;
    const rng = new Rng(lvl.seed + from * 31);
    const p: M.Pair = { lit: new GeoBuilder(), glow: new GeoBuilder(), add: new GeoBuilder() };
    const ground = new GeoBuilder();
    const dyn: Dyn[] = [];
    const group = new THREE.Group();
    const half = lvl.width / 2;

    for (let r = from; r <= to; r++) {
      const row = lvl.rows[r];
      if (!row) continue;
      const z = rowZ(r);
      const below = lvl.rows[r - 1];
      const above = lvl.rows[r + 1];
      if (isSafeRow(row.kind)) {
        const col = row.kind === 'median' ? th.median : th.sidewalk;
        ground.box(H * 2, 0.24, 1, 0, -0.24, z, col);
        // Paving grid inside the playable area makes tiles easy to read.
        for (let c = 0; c < lvl.width; c++) {
          if ((c + r) % 2 === 0) ground.plane(0.96, 0.96, colX(lvl, c), 0.003, z, th.sidewalkAlt);
        }
        // Darker ground outside the play area marks the edges.
        for (const s of [-1, 1]) ground.plane(H - half, 1, s * (half + (H - half) / 2), 0.002, z, M.shade(col, 0.88));
        if (below && !isSafeRow(below.kind)) ground.box(H * 2, 0.08, 0.14, 0, -0.06, z + 0.45, th.curb);
        if (above && !isSafeRow(above.kind)) ground.box(H * 2, 0.08, 0.14, 0, -0.06, z - 0.45, th.curb);
        // Bollards at the play-area edge.
        for (const s of [-1, 1]) {
          p.lit.cyl(0.07, 0.08, 0.36, s * (half + 0.12), 0, z, '#5C6470', 6);
          p.glow.box(0.1, 0.04, 0.1, s * (half + 0.12), 0.34, z, night ? '#FFB000' : '#F0E442');
        }
        if (row.kind === 'goal') {
          for (let c = 0; c < lvl.width; c++) {
            for (let k = 0; k < 2; k++) {
              ground.plane(0.48, 0.24, colX(lvl, c) - 0.25 + ((c + k) % 2) * 0.5, 0.006, z + 0.36 - k * 0.24, '#FFFFFF');
            }
          }
        }
        this.sideProps(p, rng, r, row.kind, night);
      } else if (row.kind === 'road' && (row.traffic === 'train' || row.traffic === 'cows')) {
        const first = !below || below.kind !== 'road' || below.road !== row.road;
        const last = !above || above.kind !== 'road' || above.road !== row.road;
        if (row.traffic === 'train') {
          // Ballast, sleepers and two rails.
          ground.box(H * 2, 0.2, 1, 0, ROAD_Y - 0.2, z, '#8C857B');
          for (let x = -H; x < H; x += 0.55) ground.box(0.2, 0.04, 0.82, x, ROAD_Y, z, '#6B4F3A');
          for (const s of [-1, 1]) {
            ground.box(H * 2, 0.06, 0.07, 0, ROAD_Y + 0.03, z + s * 0.27, '#A9AFB7');
            ground.plane(H * 2, 0.025, 0, ROAD_Y + 0.092, z + s * 0.27, '#E3E7EC');
          }
          for (const s of [-1, 1]) {
            if (first) M.crossbuck(p, s * (half + 0.6), z + 0.65);
            if (last) M.crossbuck(p, s * (half + 0.6), z - 0.65);
          }
        } else {
          // Country lane: packed dirt with wheel ruts and grassy edges.
          const dirt = '#B08D5F';
          ground.box(H * 2, 0.2, 1, 0, ROAD_Y - 0.2, z, dirt);
          for (const s of [-1, 1]) ground.plane(H * 2, 0.09, 0, ROAD_Y + 0.003, z + s * 0.22, M.shade(dirt, 0.86));
          if (first) ground.plane(H * 2, 0.14, 0, ROAD_Y + 0.004, z + 0.43, th.grass);
          if (last) ground.plane(H * 2, 0.14, 0, ROAD_Y + 0.004, z - 0.43, th.grass);
          for (let k = 0; k < 10; k++) ground.plane(rng.range(0.1, 0.3), 0.08, rng.range(-H, H), ROAD_Y + 0.005, z + rng.range(-0.35, 0.35), M.shade(th.grass, 0.9));
          if (first) M.animalSign(p, -(half + 0.6), z + 0.7, 'cows');
          if (last) M.animalSign(p, half + 0.6, z - 0.7, 'cows');
        }
      } else if (row.kind === 'road') {
        ground.box(H * 2, 0.2, 1, 0, ROAD_Y - 0.2, z, row.closed ? M.shade(th.road, 1.15) : th.road);
        if (row.traffic === 'deer') {
          if (!below || below.kind !== 'road' || below.road !== row.road) M.animalSign(p, -(half + 0.6), z + 0.7, 'deer');
          if (!above || above.kind !== 'road' || above.road !== row.road) M.animalSign(p, half + 0.6, z - 0.7, 'deer');
        }
        if (row.closed) {
          for (let x = -H; x < H; x += 1.2) ground.plane(0.5, 0.1, x, ROAD_Y + 0.004, z, '#E35B00', 0.7);
          for (const s of [-1, 1]) M.barrier(p, s * (half + 0.6), z);
        }
        // Lane markings between this lane and the next.
        if (above?.kind === 'road' && above.road === row.road) {
          const la = lvl.lanes.find((l) => l.row === r);
          const lb = lvl.lanes.find((l) => l.row === r + 1);
          const opposite = la && lb && la.dir !== lb.dir;
          if (opposite) {
            ground.plane(H * 2, 0.05, 0, ROAD_Y + 0.004, z - 0.47, th.center);
            ground.plane(H * 2, 0.05, 0, ROAD_Y + 0.004, z - 0.53, th.center);
          } else {
            for (let x = -H; x < H; x += 1.5) ground.plane(0.7, 0.06, x + 0.35, ROAD_Y + 0.004, z - 0.5, th.lane);
          }
        }
        if (!below || below.kind !== 'road') ground.plane(H * 2, 0.05, 0, ROAD_Y + 0.004, z + 0.42, th.lane);
        if (!above || above.kind !== 'road') ground.plane(H * 2, 0.05, 0, ROAD_Y + 0.004, z - 0.42, th.lane);
      } else if (row.kind === 'water') {
        ground.box(H * 2, 0.1, 1, 0, -0.42, z, th.water);
        for (let x = -H; x < H; x += rng.range(2, 5)) ground.plane(rng.range(0.6, 1.6), 0.04, x, -0.315, z + rng.range(-0.3, 0.3), M.shade(th.water, 1.35));
        if (!below || below.kind !== 'water') ground.box(H * 2, 0.36, 0.16, 0, -0.36, z + 0.5, '#8D8A84');
        if (!above || above.kind !== 'water') ground.box(H * 2, 0.36, 0.16, 0, -0.36, z - 0.5, '#8D8A84');
      }

      // Tiles
      for (let c = 0; c < lvl.width; c++) {
        const tile = lvl.tiles[r][c];
        const x = colX(lvl, c);
        const gy = groundY(lvl, r);
        if (tile.kind === 'blocked') {
          p.lit.group(0, gy, 0, 0, () => this.blocker(p, tile, x, z));
        } else if (tile.kind === 'oneway') {
          ground.plane(0.86, 0.86, x, gy + 0.008, z, '#0072B2');
          const ry = tile.dir === 'up' ? 0 : tile.dir === 'down' ? Math.PI : tile.dir === 'left' ? Math.PI / 2 : -Math.PI / 2;
          ground.group(x, gy + 0.012, z, ry, () => {
            ground.plane(0.16, 0.36, 0, 0, 0.12, '#FFFFFF');
            ground.tri(0.5, 0, 0.001, -0.16, '#FFFFFF');
          });
        } else if (tile.kind === 'hazard') {
          ground.cyl(0.4, 0.4, 0.02, x, gy, z, '#3A3A3A', 12);
          dyn.push(this.manhole(group, tile, x, gy, z));
        } else if (tile.kind === 'key') {
          dyn.push(this.keyObj(group, x, z));
        } else if (tile.kind === 'button') {
          dyn.push(this.buttonObj(group, x, z));
        } else if (tile.kind === 'gate') {
          dyn.push(this.gateObj(group, x, z));
        }
      }
    }

    if (ends.bottom) this.buildingRow(p, rng, 4.4, -1, false);
    if (ends.top) {
      const zTop = rowZ(lvl.goalRow) - 1.4;
      ground.box(H * 2, 0.24, 2.4, 0, -0.24, zTop + 0.3, th.sidewalk);
      ground.box(H * 2, 0.2, 40, 0, -0.26, zTop - 20, th.grass);
      this.buildingRow(p, rng, zTop - 0.6, 1, th.tall);
      // Finish arch
      const half2 = lvl.width / 2 + 0.3;
      const gz = rowZ(lvl.goalRow);
      for (const s of [-1, 1]) p.lit.box(0.18, 2.1, 0.18, s * half2, 0, gz, '#F5F5F5');
      for (let i = 0; i < 14; i++) {
        p.lit.box((half2 * 2) / 14, 0.32, 0.1, -half2 + ((i + 0.5) * half2 * 2) / 14, 2.0, gz, i % 2 ? '#111111' : '#FFFFFF');
      }
    }
    if (ends.bottom) {
      ground.box(H * 2, 0.24, 4, 0, -0.24, 2.5, th.sidewalk);
      ground.box(H * 2, 0.2, 30, 0, -0.26, 17, th.grass);
    }

    const gMesh = meshOf(ground, MATERIALS.lit, false);
    if (gMesh) {
      gMesh.receiveShadow = true;
      group.add(gMesh);
    }
    const lit = meshOf(p.lit, MATERIALS.lit, true);
    if (lit) group.add(lit);
    const glow = meshOf(p.glow, MATERIALS.glow, false);
    if (glow) group.add(glow);
    const add = meshOf(p.add!, MATERIALS.glowAdd, false);
    if (add) {
      add.renderOrder = 2;
      group.add(add);
    }

    for (const gem of lvl.gems) if (gem.r >= from && gem.r <= to) dyn.push(this.gemObj(group, gem));

    // Pigeons on safe rows (they flutter off when you come close).
    for (let r = from; r <= to; r++) {
      const row = lvl.rows[r];
      if (!row || !isSafeRow(row.kind) || !rng.chance(0.35)) continue;
      const n = rng.int(1, 3);
      for (let i = 0; i < n; i++) dyn.push(pigeon(group, rng.range(-half - 4, half + 4), rowZ(r) + rng.range(-0.3, 0.3), rng));
    }

    this.root.add(group);
    const chunk: Chunk = { group, dynamics: dyn, fromRow: from, toRow: to };
    this.chunks.push(chunk);
    return chunk;
  }

  private blocker(p: M.Pair, tile: Tile, x: number, z: number): void {
    switch (tile.style) {
      case 'barrier': M.barrier(p, x, z); break;
      case 'planter': M.planter(p, x, z, this.theme.trees[0]); break;
      case 'fence': M.fence(p, x, z); break;
      case 'crate': M.crate(p, x, z); break;
      default: M.cone(p, x, z);
    }
  }

  /** Lamps, trees, benches and the like on safe rows outside the play area. */
  private sideProps(p: M.Pair, rng: Rng, r: number, kind: string, night: boolean): void {
    const half = this.level.width / 2;
    const z = rowZ(r);
    for (const s of [-1, 1]) {
      let x = half + rng.range(0.9, 1.6);
      let lampEvery = 0;
      while (x < H - 1) {
        const roll = rng.next();
        const px = s * x;
        const pz = z + rng.range(-0.2, 0.2);
        if (lampEvery <= 0) {
          M.lampPost(p, px, z + 0.25, night, s > 0 ? Math.PI / 2 : -Math.PI / 2);
          lampEvery = 5;
        } else if (kind === 'median') {
          if (roll < 0.45) M.tree(p, px, pz, rng.range(0.8, 1.1), rng.pick(this.theme.trees));
          else if (roll < 0.65) M.bush(p, px, pz, rng.pick(this.theme.trees));
          else if (roll < 0.8) M.planter(p, px, z, rng.pick(this.theme.trees));
          else if (roll < 0.9) this.kiosk(p, px, z, rng);
        } else {
          if (roll < 0.3) M.tree(p, px, pz, rng.range(0.85, 1.15), rng.pick(this.theme.trees));
          else if (roll < 0.42) M.bench(p, px, z - 0.15, 0);
          else if (roll < 0.52) M.hydrant(p, px, pz);
          else if (roll < 0.6) M.mailbox(p, px, pz);
          else if (roll < 0.7) M.parkedBike(p, px, pz, rng.pick(this.theme.accents));
          else if (roll < 0.78) M.trashCan(p, px, pz);
          else if (roll < 0.86) this.busStop(p, px, z, rng);
        }
        lampEvery--;
        x += rng.range(1.3, 2.6);
      }
    }
  }

  private kiosk(p: M.Pair, x: number, z: number, rng: Rng): void {
    const acc = rng.pick(this.theme.accents);
    p.lit.box(0.8, 0.7, 0.7, x, 0, z, '#EDE6DB');
    p.lit.box(0.95, 0.08, 0.85, x, 0.72, z, acc);
    (this.level.night ? p.glow : p.lit).box(0.6, 0.18, 0.04, x, 0.45, z + 0.36, this.level.night ? '#FFD98A' : '#9CC9E8');
  }

  private busStop(p: M.Pair, x: number, z: number, rng: Rng): void {
    p.lit.box(1.2, 0.05, 0.5, x, 0.95, z, '#3D4A5C');
    p.lit.box(0.05, 0.95, 0.05, x - 0.55, 0, z + 0.2, '#3D4A5C');
    p.lit.box(0.05, 0.95, 0.05, x + 0.55, 0, z + 0.2, '#3D4A5C');
    p.lit.box(1.1, 0.7, 0.03, x, 0.2, z + 0.22, '#A9C9E2');
    p.lit.box(0.9, 0.06, 0.2, x, 0.3, z + 0.1, '#A1662F');
    (this.level.night ? p.glow : p.lit).box(0.4, 0.55, 0.04, x - 0.3, 0.25, z + 0.2, rng.pick(this.theme.accents));
  }

  private buildingRow(p: M.Pair, rng: Rng, zFront: number, side: 1 | -1, tall: boolean): void {
    // side -1: row below the start (fronts face -z). side 1: beyond the goal (fronts face +z).
    const th = this.theme;
    const styles: M.BuildingStyle[] = tall
      ? ['skyscraper', 'apartment', 'shop', 'cafe', 'apartment', 'skyscraper', 'fire', 'school']
      : ['shop', 'cafe', 'house', 'apartment', 'fire', 'school', 'shop', 'house'];
    let x = -H + rng.range(0, 1);
    let i = rng.int(0, styles.length - 1);
    while (x < H - 1) {
      const style = styles[i++ % styles.length];
      const w = style === 'school' || style === 'fire' ? rng.range(3, 4) : rng.range(1.8, 3.2);
      const d = rng.range(2.4, 3.6);
      let h = rng.range(1.9, 3.2);
      if (side === 1) {
        if (style === 'skyscraper') h = rng.range(7, 13);
        else if (style === 'apartment') h = rng.range(3.5, tall ? 7 : 5);
        else if (style === 'school' || style === 'fire') h = rng.range(2.2, 3);
      } else if (style === 'apartment' || style === 'skyscraper') h = rng.range(2.4, 3.4);
      const cz = side === 1 ? zFront - d / 2 : zFront + d / 2;
      if (side === 1) this.rooftops.push({ x0: x, x1: x + w, h, zFront, style });
      M.building(p, {
        x: x + w / 2, z: cz, w, d, h, style, color: rng.pick(th.buildings), faceDir: side === 1 ? 1 : -1,
        night: this.level.night, accent: rng.pick(th.accents), rand: () => rng.next(),
      });
      if (side === 1 && rng.chance(0.35) && h > 2.5) {
        this.dynWaver(x + w / 2 + rng.range(-w / 4, w / 4), 1.3 + 0.9 * rng.int(0, Math.min(2, Math.floor(h / 0.9) - 2)), zFront + 0.03);
      }
      if (side === 1 && rng.chance(0.4)) M.tree(p, x + w + 0.3, zFront + 0.6, rng.range(0.8, 1.2), rng.pick(th.trees));
      x += w + rng.range(0.25, 0.8);
    }
  }

  private pendingWavers: { x: number; y: number; z: number }[] = [];
  private dynWaver(x: number, y: number, z: number): void {
    this.pendingWavers.push({ x, y, z });
  }

  /** Call once after the first chunk is built: adds people waving from windows. */
  addWavers(chunk: Chunk): void {
    for (const w of this.pendingWavers) chunk.dynamics.push(waver(chunk.group, w.x, w.y, w.z));
    this.pendingWavers = [];
  }

  // --- animated tile objects -------------------------------------------------

  private keyObj(parent: THREE.Group, x: number, z: number): Dyn {
    const p = M.pair();
    p.lit.cyl(0.12, 0.12, 0.05, 0, 0, 0, '#F4C430', 10);
    p.lit.box(0.06, 0.05, 0.4, 0, 0, 0.26, '#F4C430');
    p.lit.box(0.06, 0.05, 0.1, 0.06, 0, 0.36, '#F4C430');
    p.lit.box(0.06, 0.05, 0.08, 0.06, 0, 0.24, '#F4C430');
    const g = M.pairToGroup(p);
    g.children.forEach((c) => c.rotateX(Math.PI / 2));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 20), new THREE.MeshBasicMaterial({ color: '#FFE066', transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.02, z);
    parent.add(ring);
    g.position.set(x, 0.55, z);
    parent.add(g);
    return {
      update: (ctx) => {
        g.visible = !ctx.hasKey;
        ring.visible = !ctx.hasKey;
        g.rotation.y = ctx.clock * 2;
        g.position.y = 0.55 + Math.sin(ctx.clock * 3) * 0.08;
        ring.scale.setScalar(1 + Math.sin(ctx.clock * 4) * 0.08);
      },
    };
  }

  private buttonObj(parent: THREE.Group, x: number, z: number): Dyn {
    const p = M.pair();
    p.lit.cyl(0.36, 0.4, 0.06, 0, 0, 0, '#3D4A5C', 12);
    p.lit.cyl(0.06, 0.06, 0.55, 0.3, 0, 0.3, '#3D4A5C', 6);
    p.lit.box(0.2, 0.28, 0.08, 0.3, 0.55, 0.3, '#2B2F3A');
    const base = M.pairToGroup(p);
    base.position.set(x, 0, z);
    parent.add(base);
    const capMat = new THREE.MeshLambertMaterial({ color: '#D55E00', emissive: '#551800' });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.1, 16), capMat);
    cap.position.set(x, 0.1, z);
    cap.castShadow = true;
    parent.add(cap);
    const lampMat = new THREE.MeshBasicMaterial({ color: '#FF3B30' });
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.02), lampMat);
    lamp.position.set(x + 0.3, 0.73, z + 0.35);
    parent.add(lamp);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 24, 1, 0, Math.PI * 2), new THREE.MeshBasicMaterial({ color: '#56B4E9', side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.03, z);
    parent.add(ring);
    return {
      update: (ctx) => {
        const go = ctx.colorblind ? '#56B4E9' : '#2ECC71';
        const stop = ctx.colorblind ? '#E69F00' : '#FF3B30';
        cap.position.y = ctx.btnRed ? 0.06 : 0.1 + Math.max(0, Math.sin(ctx.clock * 5)) * 0.03;
        capMat.color.set(ctx.btnRed ? go : '#D55E00');
        lampMat.color.set(ctx.btnRed ? go : stop);
        ring.visible = ctx.btnRed;
        ring.scale.setScalar(Math.max(0.05, 1 - ctx.btnProgress));
      },
    };
  }

  private gateObj(parent: THREE.Group, x: number, z: number): Dyn {
    const doors: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(x + s * 0.48, 0, z);
      const p = M.pair();
      for (let i = 0; i < 4; i++) p.lit.box(0.04, 0.8, 0.04, -s * (0.06 + i * 0.12), 0, 0, '#D4AF37');
      p.lit.box(0.48, 0.05, 0.05, -s * 0.24, 0.72, 0, '#D4AF37');
      p.lit.box(0.48, 0.05, 0.05, -s * 0.24, 0.3, 0, '#D4AF37');
      pivot.add(M.pairToGroup(p));
      parent.add(pivot);
      doors.push(pivot);
    }
    const lockP = M.pair();
    lockP.lit.box(0.16, 0.16, 0.08, 0, 0.42, 0.04, '#F4C430');
    lockP.lit.box(0.03, 0.08, 0.03, -0.05, 0.56, 0.04, '#999');
    lockP.lit.box(0.03, 0.08, 0.03, 0.05, 0.56, 0.04, '#999');
    const lock = M.pairToGroup(lockP);
    lock.position.set(x, 0, z);
    parent.add(lock);
    let open = 0;
    return {
      update: (ctx) => {
        const target = ctx.hasKey ? 1 : 0;
        open += (target - open) * Math.min(1, ctx.dt * 4);
        doors[0].rotation.y = open * 1.6;
        doors[1].rotation.y = -open * 1.6;
        lock.visible = open < 0.5;
      },
    };
  }

  /** Floating heart or diamond. Faded if you collected it on an earlier run. */
  private gemObj(parent: THREE.Group, gem: GemDef): Dyn {
    const heart = gem.kind === 'heart';
    const mat = new THREE.MeshLambertMaterial({
      color: heart ? '#FF4F79' : '#5EE6FF', emissive: heart ? '#8A1030' : '#0E6C8C', flatShading: true, transparent: true,
    });
    const mesh = new THREE.Mesh(heart ? heartGeometry() : new THREE.OctahedronGeometry(0.33, 0), mat);
    if (!heart) mesh.scale.set(1, 1.45, 1);
    mesh.castShadow = true;
    const x = colX(this.level, gem.c);
    const gy = groundY(this.level, gem.r);
    const z = rowZ(gem.r);
    mesh.position.set(x, gy + 0.55, z);
    parent.add(mesh);
    const ringMat = new THREE.MeshBasicMaterial({ color: heart ? '#FF8FAB' : '#9DF3FF', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.36, 20), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, gy + 0.02, z);
    parent.add(ring);
    let gone = 0;
    const seed = gem.id * 1.7 + gem.r;
    return {
      update: (ctx) => {
        const state = ctx.gemState(gem.id);
        if (state === 'gone') {
          // Quick shrink, then stay hidden.
          gone = Math.min(1, gone + ctx.dt * 5);
          mesh.scale.setScalar((1 - gone) * 1.4);
          if (!heart) mesh.scale.y *= 1.45;
          mesh.position.y = gy + 0.55 + gone * 0.8;
          mesh.visible = gone < 1;
          ring.visible = false;
          return;
        }
        mat.opacity = state === 'faded' ? 0.35 : 1;
        ringMat.opacity = state === 'faded' ? 0.15 : 0.45 + Math.sin(ctx.clock * 4 + seed) * 0.15;
        mesh.rotation.y = ctx.clock * (heart ? 1.6 : 2.4) + seed;
        mesh.position.y = gy + 0.55 + Math.sin(ctx.clock * 3 + seed) * 0.1;
      },
    };
  }

  private manhole(parent: THREE.Group, tile: Tile, x: number, gy: number, z: number): Dyn {
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 12), new THREE.MeshLambertMaterial({ color: '#5A5A5A', flatShading: true }));
    lid.position.set(x, gy + 0.03, z);
    lid.castShadow = true;
    parent.add(lid);
    const warn = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.46, 20), new THREE.MeshBasicMaterial({ color: '#FFB000', side: THREE.DoubleSide, transparent: true }));
    warn.rotation.x = -Math.PI / 2;
    warn.position.set(x, gy + 0.025, z);
    parent.add(warn);
    const puffs: THREE.Mesh[] = [];
    const puffMat = new THREE.MeshLambertMaterial({ color: '#F2F2F2', transparent: true, opacity: 0.85, flatShading: true });
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), puffMat);
      m.position.set(x, gy, z);
      parent.add(m);
      puffs.push(m);
    }
    const h = tile.hazard!;
    return {
      update: (ctx) => {
        const on = hazardActive(h, ctx.clock);
        const u = mod(ctx.clock + h.phase, h.period);
        const toOn = h.period - u;
        const warning = !on && toOn < 0.7;
        lid.position.y = gy + 0.03 + (on ? 0.25 + Math.sin(ctx.clock * 30) * 0.03 : warning ? Math.abs(Math.sin(ctx.clock * 40)) * 0.04 : 0);
        lid.rotation.z = on ? 0.3 : 0;
        warn.visible = on || warning;
        (warn.material as THREE.MeshBasicMaterial).opacity = on ? 0.9 : 0.5;
        puffs.forEach((m, i) => {
          m.visible = on || warning;
          const k = mod(ctx.clock * 1.6 + i / puffs.length, 1);
          const height = on ? 0.2 + k * 1.4 : 0.05 + k * 0.25;
          m.position.set(x + Math.sin(i * 2.1 + ctx.clock) * 0.1, gy + height, z + Math.cos(i * 1.7) * 0.08);
          m.scale.setScalar((on ? 0.6 + k * 1.2 : 0.3 + k * 0.3) * (1 - k * 0.3));
        });
      },
    };
  }

  update(ctx: ViewCtx): void {
    for (const ch of this.chunks) for (const d of ch.dynamics) d.update(ctx);
  }

  /** Endless mode: drop chunks that are far behind the player. */
  dropBelow(row: number): void {
    this.chunks = this.chunks.filter((ch) => {
      if (ch.toRow >= row) return true;
      this.root.remove(ch.group);
      disposeGroup(ch.group);
      return false;
    });
  }

  dispose(): void {
    for (const ch of this.chunks) disposeGroup(ch.group);
    this.chunks = [];
    this.root.clear();
  }
}

function meshOf(b: GeoBuilder, mat: THREE.Material, shadows: boolean): THREE.Mesh | null {
  const g = b.build();
  if (!g) return null;
  const m = new THREE.Mesh(g, mat);
  m.castShadow = shadows;
  m.receiveShadow = shadows;
  return m;
}

let heartGeo: THREE.BufferGeometry | null = null;
function heartGeometry(): THREE.BufferGeometry {
  if (heartGeo) return heartGeo.clone();
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.9, 0.1, -0.5, 0.75, 0, 0.35);
  s.bezierCurveTo(0.5, 0.75, 0.9, 0.1, 0, -0.5);
  heartGeo = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 6 });
  heartGeo.center();
  heartGeo.scale(0.5, 0.5, 0.5);
  return heartGeo.clone();
}

export function disposeGroup(g: THREE.Object3D): void {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.geometry.dispose();
      const mat = m.material as THREE.Material;
      if (!Object.values(MATERIALS).includes(mat as never)) mat.dispose();
    }
  });
}

// --- small animated city life ------------------------------------------------

function pigeon(parent: THREE.Group, x: number, z: number, rng: Rng): Dyn {
  const p = M.pair();
  p.lit.box(0.16, 0.12, 0.24, 0, 0.05, 0, '#8C93A8');
  p.lit.box(0.1, 0.1, 0.1, 0, 0.14, -0.13, '#6E7690');
  p.lit.box(0.04, 0.03, 0.05, 0, 0.14, -0.2, '#F39C12');
  p.lit.box(0.12, 0.03, 0.1, 0, 0.08, 0.15, '#6E7690');
  const g = M.pairToGroup(p, false);
  g.position.set(x, 0, z);
  g.rotation.y = rng.range(0, Math.PI * 2);
  parent.add(g);
  let flying = false;
  let vy = 0;
  let vx = 0;
  const seed = rng.range(0, 10);
  return {
    update: (ctx) => {
      if (!g.visible) return;
      if (!flying) {
        const d = Math.hypot(ctx.playerX - g.position.x, ctx.playerZ - g.position.z);
        if (d < 1.6) {
          flying = true;
          vy = 2.5;
          vx = Math.sign(g.position.x - ctx.playerX || 1) * 2;
        }
        const peck = Math.max(0, Math.sin(ctx.clock * 4 + seed));
        g.rotation.x = peck * 0.4;
        g.position.y = 0;
      } else {
        g.position.y += vy * ctx.dt;
        g.position.x += vx * ctx.dt;
        vy += 1.5 * ctx.dt;
        g.rotation.z = Math.sin(ctx.clock * 30) * 0.3;
        if (g.position.y > 8) g.visible = false;
      }
    },
  };
}

function waver(parent: THREE.Group, x: number, y: number, z: number): Dyn {
  const p = M.pair();
  p.lit.box(0.16, 0.16, 0.12, 0, 0.16, 0, '#F2C29B');
  p.lit.box(0.24, 0.16, 0.1, 0, 0, 0, '#56B4E9');
  const body = M.pairToGroup(p, false);
  body.position.set(x, y, z);
  parent.add(body);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.05), new THREE.MeshLambertMaterial({ color: '#F2C29B' }));
  arm.geometry.translate(0, 0.1, 0);
  arm.position.set(x + 0.14, y + 0.08, z + 0.02);
  parent.add(arm);
  const seed = Math.random() * 10;
  return {
    update: (ctx) => {
      arm.rotation.z = -0.4 + Math.sin(ctx.clock * 8 + seed) * 0.5;
    },
  };
}
