// Draws and moves every vehicle. Positions come from the deterministic math in
// sim/traffic.ts, so what you see is exactly what the solver and the collision
// checks use. Also detects near misses (for the WHOOSH) and honks.

import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import {
  bargeLeftLoop, bargeSlide, isLaneRed, laneEff, lightState, vehicleX, weaveState,
} from '../sim/traffic';
import type { ButtonRuntime, LaneDef, Level, VehicleDef, VehicleType } from '../sim/types';
import { GeoBuilder, MATERIALS } from '../render/GeoBuilder';
import { buildBeam, buildVehicle, pair } from '../render/models';
import { colX, ROAD_Y, rowZ } from './coords';

interface VehicleView {
  lane: LaneDef;
  v: VehicleDef;
  obj: THREE.Group;
  blinkL?: THREE.Mesh;
  near: boolean;
}

interface SignalView { lane: LaneDef; dots: THREE.Mesh; mat: THREE.MeshBasicMaterial; heads: THREE.MeshBasicMaterial[] }

/** Railway crossing: lamps that flash while a train is near, one set per railway road. */
interface CrossingView { road: number; lanes: LaneDef[]; row: number; lamps: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial]; warn: boolean }

const isAnimal = (t: VehicleType): boolean => t === 'cow' || t === 'deer';
const lampGeo = new THREE.SphereGeometry(0.085, 10, 8);

const geoCache = new Map<string, { lit: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null }>();
const beamGeoCache = new Map<number, THREE.BufferGeometry>();
const blinkGeo = new THREE.BoxGeometry(0.12, 0.08, 0.06);
const blinkMat = new THREE.MeshBasicMaterial({ color: '#FFB000' });

function vehicleGeo(type: VehicleDef['type'], color: string, len: number, night: boolean) {
  const key = `${type}|${color}|${len}|${night}`;
  let g = geoCache.get(key);
  if (!g) {
    const p = pair();
    buildVehicle(p, type, color, len, night);
    g = { lit: p.lit.build(), glow: p.glow.build() };
    geoCache.set(key, g);
  }
  return g;
}

export interface NearMiss { v: VehicleDef; x: number; z: number }

export class TrafficSystem {
  root = new THREE.Group();
  private views: VehicleView[] = [];
  private signals: SignalView[] = [];
  private crossings: CrossingView[] = [];
  private builtLanes = new Set<number>();
  private hornTimer = 0;
  /** Called when a crossing starts flashing, with the lowest row of that railway. */
  onWarn: (row: number) => void = () => {};

  constructor(public level: Level, private night: boolean) {}

  addLanes(lanes: LaneDef[]): void {
    for (const lane of lanes) {
      if (this.builtLanes.has(lane.id)) continue;
      this.builtLanes.add(lane.id);
      for (const v of lane.vehicles) this.views.push(this.makeView(lane, v));
      if (lane.light || lane.buttonId !== undefined) this.signals.push(this.makeSignal(lane));
      if (lane.vehicles[0]?.type === 'train') {
        const c = this.crossings.find((x) => x.road === lane.road) ?? this.makeCrossing(lane);
        if (!c.lanes.includes(lane)) c.lanes.push(lane);
      }
    }
  }

  private makeCrossing(lane: LaneDef): CrossingView {
    const rows = this.level.lanes.filter((l) => l.road === lane.road && l.kind === 'traffic').map((l) => l.row);
    const lo = Math.min(...rows), hi = Math.max(...rows);
    const half = this.level.width / 2;
    const a = new THREE.MeshBasicMaterial({ color: '#3A1010' });
    const b = new THREE.MeshBasicMaterial({ color: '#3A1010' });
    for (const s of [-1, 1]) {
      for (const z of [rowZ(lo) + 0.65, rowZ(hi) - 0.65]) {
        const facing = z > rowZ(lo) ? 0.1 : -0.1;
        for (const [k, m] of [[-1, a], [1, b]] as const) {
          const lamp = new THREE.Mesh(lampGeo, m);
          lamp.position.set(s * (half + 0.6) + k * 0.2, 1.09, z + facing);
          this.root.add(lamp);
        }
      }
    }
    const c: CrossingView = { road: lane.road, lanes: [], row: lo, lamps: [a, b], warn: false };
    this.crossings.push(c);
    return c;
  }

  /** True while a train is on the visible stretch or due within the warning time. */
  private trainNear(lane: LaneDef, t: number): boolean {
    const v = lane.vehicles[0];
    const x = vehicleX(this.level, lane, v, t);
    const lead = lane.speed * CONFIG.roadThemes.train.warnSeconds;
    const lo = -3 - (lane.dir === 1 ? lead : 0);
    const hi = this.level.width + 2 + (lane.dir === -1 ? lead : 0);
    for (const k of [-1, 0, 1]) {
      const cx = x + k * lane.loop;
      if (cx + v.len / 2 > lo && cx - v.len / 2 < hi) return true;
    }
    return false;
  }

  private makeView(lane: LaneDef, v: VehicleDef): VehicleView {
    const obj = new THREE.Group();
    const g = vehicleGeo(v.type, v.color, v.len, this.night);
    const body = new THREE.Group();
    if (g.lit) {
      const m = new THREE.Mesh(g.lit, MATERIALS.lit);
      m.castShadow = true;
      body.add(m);
    }
    if (g.glow) body.add(new THREE.Mesh(g.glow, MATERIALS.glow));
    if (this.night && v.type !== 'barge' && !isAnimal(v.type)) {
      let bg = beamGeoCache.get(v.len);
      if (!bg) {
        const b = new GeoBuilder();
        buildBeam(b, v.len);
        bg = b.build()!;
        beamGeoCache.set(v.len, bg);
      }
      const beam = new THREE.Mesh(bg, MATERIALS.glowAdd);
      beam.renderOrder = 3;
      body.add(beam);
    }
    if (v.type === 'barge') body.position.x = 0;
    obj.add(body);
    obj.rotation.y = lane.dir === 1 ? 0 : Math.PI;
    const view: VehicleView = { lane, v, obj, near: false };
    if (v.weave) {
      const bl = new THREE.Mesh(blinkGeo, blinkMat);
      bl.position.set(-v.len / 2 + 0.05, 0.3, 0);
      body.add(bl);
      view.blinkL = bl;
    }
    this.root.add(obj);
    return view;
  }

  private makeSignal(lane: LaneDef): SignalView {
    // A strip of lights along the lane edge plus a signal head at each end of the play area.
    const W = this.level.width;
    const mat = new THREE.MeshBasicMaterial({ color: '#2ECC71' });
    const b = new GeoBuilder();
    for (let c = 0; c < W; c++) b.box(0.16, 0.03, 0.08, colX(this.level, c), ROAD_Y, rowZ(lane.row) + 0.44, '#FFFFFF');
    // White vertex colours tinted by the material colour.
    mat.vertexColors = true;
    const dots = new THREE.Mesh(b.build()!, mat);
    this.root.add(dots);
    const heads: THREE.MeshBasicMaterial[] = [];
    for (const s of [-1, 1]) {
      const x = s * (W / 2 + 0.9);
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.4, 0.06), new THREE.MeshLambertMaterial({ color: '#3D4A5C' }));
      pole.position.set(x, 0.7 + ROAD_Y, rowZ(lane.row) + 0.42);
      this.root.add(pole);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.5, 0.18), new THREE.MeshLambertMaterial({ color: '#222831' }));
      box.position.set(x, 1.45 + ROAD_Y, rowZ(lane.row) + 0.42);
      this.root.add(box);
      for (let k = 0; k < 2; k++) {
        const m = new THREE.MeshBasicMaterial({ color: '#333' });
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), m);
        lamp.position.set(x, 1.58 - k * 0.24 + ROAD_Y, rowZ(lane.row) + 0.52);
        this.root.add(lamp);
        heads.push(m);
      }
    }
    return { lane, dots, mat, heads };
  }

  /**
   * Positions every vehicle for traffic time t. Returns near misses: vehicles
   * that just passed within a tile of the player in a neighbouring row.
   */
  update(t: number, btn: ButtonRuntime | null, player: { x: number; row: number; alive: boolean }, colorblind: boolean, minRow = -Infinity): NearMiss[] {
    const lvl = this.level;
    const misses: NearMiss[] = [];
    const nearD = CONFIG.traffic.nearMissDistance;
    for (const view of this.views) {
      const { lane, v, obj } = view;
      if (lane.row < minRow - 2) {
        obj.visible = false;
        continue;
      }
      obj.visible = true;
      const eff = laneEff(lane, t, btn);
      if (lane.kind === 'water') {
        const left = bargeLeftLoop(lane, v, eff) - lvl.margin;
        const cx = left + (v.len - 1) / 2 + bargeSlide(lane, eff);
        obj.position.set(colX(lvl, 0) + cx, -0.12 + Math.sin(t * 2 + v.id) * 0.02, rowZ(lane.row));
        continue;
      }
      const x = vehicleX(lvl, lane, v, eff);
      let z = rowZ(lane.row);
      let yaw = lane.dir === 1 ? 0 : Math.PI;
      let rowsHere = [lane.row];
      if (v.weave) {
        const ws = weaveState(v, t);
        z = rowZ(lane.row) + (rowZ(v.weave.rowB) - rowZ(lane.row)) * ws.blend;
        const moving = ws.inA && ws.inB;
        if (moving) yaw += (ws.blend > 0.5 ? -1 : 1) * 0.15 * lane.dir;
        if (view.blinkL) {
          view.blinkL.visible = ws.signal && Math.floor(t * 4) % 2 === 0;
          // Blinker on the side the car is moving toward.
          const towardB = ws.inA && !ws.inB ? 1 : ws.inB && !ws.inA ? -1 : 0;
          const sideZ = (rowZ(v.weave.rowB) < rowZ(lane.row) ? -1 : 1) * towardB * lane.dir;
          view.blinkL.position.z = sideZ * 0.42;
        }
        rowsHere = ws.inA && ws.inB ? [lane.row, v.weave.rowB] : ws.inA ? [lane.row] : [v.weave.rowB];
      }
      obj.position.set(colX(lvl, 0) + x, ROAD_Y, z);
      obj.rotation.y = yaw;
      if (isAnimal(v.type)) {
        // Walk cycle driven by distance travelled, so animals stand still at a red light.
        const body = obj.children[0];
        const amp = isLaneRed(lane, t, btn) ? 0 : 1;
        const ph = x * lane.dir * (v.type === 'deer' ? 2.6 : 4) + v.id;
        if (v.type === 'deer') {
          body.position.y = Math.abs(Math.sin(ph)) * 0.3 * amp;
          body.rotation.z = Math.sin(2 * ph) * 0.12 * amp;
        } else {
          body.position.y = Math.abs(Math.sin(ph)) * 0.03 * amp;
          body.rotation.x = Math.sin(ph) * 0.06 * amp;
        }
      }

      // Near miss: a vehicle passes within reach while you stand in the next row.
      if (player.alive) {
        const adjacent = rowsHere.some((r) => Math.abs(r - player.row) === 1);
        const close = adjacent && Math.abs(x - player.x) < v.len / 2 + nearD && !isLaneRed(lane, t, btn);
        if (close && !view.near) misses.push({ v, x: colX(lvl, 0) + x, z });
        view.near = close;
      }
    }

    for (const c of this.crossings) {
      const warn = c.lanes.some((l) => this.trainNear(l, t));
      if (warn && !c.warn) this.onWarn(c.row);
      c.warn = warn;
      const on = Math.floor(t * 3) % 2 === 0;
      c.lamps[0].color.set(warn && on ? '#FF3B30' : '#3A1010');
      c.lamps[1].color.set(warn && !on ? '#FF3B30' : '#3A1010');
    }

    for (const s of this.signals) {
      let state: 'green' | 'amber' | 'red';
      if (s.lane.light) state = lightState(s.lane, t);
      else state = isLaneRed(s.lane, t, btn) ? 'red' : 'green';
      // The lane strip shows "safe to cross" when cars are stopped.
      const go = colorblind ? '#56B4E9' : '#2ECC71';
      const stop = colorblind ? '#E69F00' : '#FF3B30';
      s.mat.color.set(state === 'red' ? go : state === 'amber' ? '#FFB000' : stop);
      s.heads[0].color.set(state === 'green' ? '#333' : state === 'amber' ? '#FFB000' : stop);
      s.heads[1].color.set(state === 'green' ? go : '#333');
      s.heads[2].color.set(s.heads[0].color);
      s.heads[3].color.set(s.heads[1].color);
    }
    return misses;
  }

  /** The vehicle type heading at the player in their row and close, or null. */
  shouldHonk(t: number, dt: number, btn: ButtonRuntime | null, player: { x: number; row: number }): VehicleType | null {
    this.hornTimer -= dt;
    if (this.hornTimer > 0) return null;
    for (const view of this.views) {
      const { lane, v } = view;
      if (lane.kind !== 'traffic' || isLaneRed(lane, t, btn)) continue;
      const inRow = v.weave ? (weaveState(v, t).inA ? lane.row : v.weave.rowB) === player.row : lane.row === player.row;
      if (!inRow) continue;
      const x = vehicleX(this.level, lane, v, laneEff(lane, t, btn));
      const ahead = (player.x - x) * lane.dir;
      const reach = CONFIG.traffic.hornDistance * (v.type === 'train' ? 3 : 1);
      if (ahead > v.len / 2 && ahead < reach) {
        this.hornTimer = CONFIG.traffic.hornCooldown;
        return v.type;
      }
    }
    return null;
  }

  dispose(): void {
    // Vehicle geometry is cached across levels, so only dispose the rest.
    const keep = new Set<THREE.BufferGeometry>([blinkGeo, lampGeo, ...beamGeoCache.values()]);
    for (const g of geoCache.values()) {
      if (g.lit) keep.add(g.lit);
      if (g.glow) keep.add(g.glow);
    }
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !keep.has(m.geometry)) m.geometry.dispose();
    });
    this.root.clear();
    this.views = [];
    this.signals = [];
    this.crossings = [];
  }
}
