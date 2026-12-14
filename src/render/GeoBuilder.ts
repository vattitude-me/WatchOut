// Merges many small primitives into one vertex-coloured geometry. The whole
// static city is a handful of draw calls this way, which keeps mobile at a
// playable frame rate.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylCache = new Map<string, THREE.CylinderGeometry>();
const sphCache = new Map<string, THREE.SphereGeometry>();
const tmpColor = new THREE.Color();
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();

export class GeoBuilder {
  private parts: THREE.BufferGeometry[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  get size(): number {
    return this.parts.length;
  }

  /** Applies a translation and Y rotation to everything added inside fn. */
  group(x: number, y: number, z: number, ry: number, fn: () => void, scale = 1): void {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(scale, scale, scale),
    );
    this.stack.push(this.top.clone().multiply(m));
    fn();
    this.stack.pop();
  }

  private get top(): THREE.Matrix4 {
    return this.stack[this.stack.length - 1];
  }

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, local: THREE.Matrix4): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(tmpM.multiplyMatrices(this.top, local));
    if (g.attributes.uv) g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    tmpColor.set(color);
    for (let i = 0; i < n; i++) {
      col[i * 3] = tmpColor.r;
      col[i * 3 + 1] = tmpColor.g;
      col[i * 3 + 2] = tmpColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
  }

  private mat(x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
    tmpE.set(rx, ry, rz);
    tmpQ.setFromEuler(tmpE);
    return new THREE.Matrix4().compose(tmpP.set(x, y, z), tmpQ, tmpS.set(sx, sy, sz));
  }

  /** Box with its base at y. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, ry = 0): void {
    this.add(boxGeo, color, this.mat(x, y + h / 2, z, w, h, d, 0, ry));
  }

  /** Box centred at (x, y, z) with a full rotation. */
  boxR(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, rx: number, ry: number, rz: number): void {
    this.add(boxGeo, color, this.mat(x, y, z, w, h, d, rx, ry, rz));
  }

  /** Vertical cylinder with its base at y. Different radii make a tapered one. */
  cyl(rTop: number, rBot: number, h: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, seg = 8): void {
    if (rTop !== rBot) return this.cone(rTop, rBot, h, x, y, z, color, seg);
    this.add(cyl(seg), color, this.mat(x, y + h / 2, z, rTop, h, rTop));
  }

  /** Cylinder lying along an axis: 'x' or 'z'. Centred at (x, y, z). */
  cylAxis(r: number, len: number, x: number, y: number, z: number, axis: 'x' | 'z', color: THREE.ColorRepresentation, seg = 10): void {
    const rx = axis === 'z' ? Math.PI / 2 : 0;
    const rz = axis === 'x' ? Math.PI / 2 : 0;
    this.add(cyl(seg), color, this.mat(x, y, z, r, len, r, rx, 0, rz));
  }

  /** Tapered cylinder or cone, base at y. */
  cone(rTop: number, rBot: number, h: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, seg = 8): void {
    const ratio = Math.round((rTop / rBot) * 20) / 20;
    const key = `c${ratio}-${seg}`;
    let g = cylCache.get(key);
    if (!g) {
      g = new THREE.CylinderGeometry(ratio, 1, 1, seg);
      cylCache.set(key, g);
    }
    this.add(g, color, this.mat(x, y + h / 2, z, rBot, h, rBot));
  }

  sphere(r: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, ws = 8, hs = 6, sy = 1): void {
    const key = `${ws}-${hs}`;
    let g = sphCache.get(key);
    if (!g) {
      g = new THREE.SphereGeometry(1, ws, hs);
      sphCache.set(key, g);
    }
    this.add(g, color, this.mat(x, y, z, r, r * sy, r));
  }

  /** Low-poly blob for foliage. */
  ico(r: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, sy = 1): void {
    this.add(icoGeo, color, this.mat(x, y, z, r, r * sy, r));
  }

  /** Flat horizontal rectangle at height y. */
  plane(w: number, d: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, ry = 0): void {
    this.add(planeGeo, color, this.mat(x, y, z, w, 1, d, 0, ry, 0));
  }

  /** Flat triangle pointing toward -z (an arrow head), size s. */
  tri(s: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, ry = 0): void {
    this.add(triGeo, color, this.mat(x, y, z, s, 1, s, 0, ry, 0));
  }

  build(): THREE.BufferGeometry | null {
    if (!this.parts.length) return null;
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    merged.computeBoundingSphere();
    return merged;
  }
}

function cyl(seg: number): THREE.CylinderGeometry {
  const key = `u${seg}`;
  let g = cylCache.get(key);
  if (!g) {
    g = new THREE.CylinderGeometry(1, 1, 1, seg);
    cylCache.set(key, g);
  }
  return g;
}

const icoGeo = new THREE.IcosahedronGeometry(1, 0);
const planeGeo = (() => {
  const g = new THREE.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  return g;
})();
const triGeo = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  return g;
})();

// Shared materials. Lambert + flat shading gives the faceted low-poly look cheaply.
export const MATERIALS = {
  lit: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  glowAdd: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }),
};

export function meshFrom(b: GeoBuilder, mat: THREE.Material, shadows = true): THREE.Mesh | null {
  const g = b.build();
  if (!g) return null;
  const m = new THREE.Mesh(g, mat);
  m.castShadow = shadows;
  m.receiveShadow = shadows;
  return m;
}
