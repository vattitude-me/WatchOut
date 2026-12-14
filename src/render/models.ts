// Procedural low-poly models. Each builder writes primitives into a lit
// GeoBuilder and, for lights and screens, a glow GeoBuilder (unlit, so it
// reads as emissive at night).

import * as THREE from 'three';
import { GeoBuilder, MATERIALS } from './GeoBuilder';
import type { VehicleType } from '../sim/types';

export interface Pair { lit: GeoBuilder; glow: GeoBuilder; add?: GeoBuilder }
export const pair = (): Pair => ({ lit: new GeoBuilder(), glow: new GeoBuilder() });

export function pairToGroup(p: Pair, shadows = true): THREE.Group {
  const g = new THREE.Group();
  const lit = p.lit.build();
  if (lit) {
    const m = new THREE.Mesh(lit, MATERIALS.lit);
    m.castShadow = shadows;
    m.receiveShadow = false;
    g.add(m);
  }
  const glow = p.glow.build();
  if (glow) g.add(new THREE.Mesh(glow, MATERIALS.glow));
  return g;
}

// ---------------------------------------------------------------------------
// Characters (face -z, feet at y = 0, about 0.8 tall)
// ---------------------------------------------------------------------------

export type SkinId = 'skin_kid' | 'skin_robot' | 'skin_chicken' | 'skin_astronaut';
export type HatId = 'hat_none' | 'hat_cap' | 'hat_party' | 'hat_cone' | 'hat_crown';

const SKIN = '#F2C29B';

/** Returns the height of the top of the head, where hats sit. */
export function buildCharacter(p: Pair, skin: string): number {
  const { lit, glow } = p;
  switch (skin) {
    case 'skin_robot': {
      lit.box(0.13, 0.22, 0.16, -0.1, 0, 0, '#6C7A89');
      lit.box(0.13, 0.22, 0.16, 0.1, 0, 0, '#6C7A89');
      lit.box(0.44, 0.34, 0.32, 0, 0.22, 0, '#AAB7C4');
      lit.box(0.2, 0.14, 0.02, 0, 0.32, -0.17, '#56B4E9');
      lit.box(0.1, 0.3, 0.12, -0.28, 0.22, 0, '#8796A5');
      lit.box(0.1, 0.3, 0.12, 0.28, 0.22, 0, '#8796A5');
      lit.box(0.36, 0.28, 0.3, 0, 0.58, 0, '#C9D3DD');
      glow.box(0.28, 0.08, 0.02, 0, 0.68, -0.16, '#00E5FF');
      lit.cyl(0.015, 0.015, 0.14, 0, 0.86, 0, '#555');
      glow.sphere(0.04, 0, 1.0, 0, '#FF4D4D', 6, 4);
      return 0.86;
    }
    case 'skin_chicken': {
      lit.box(0.05, 0.16, 0.05, -0.09, 0, 0, '#F39C12');
      lit.box(0.05, 0.16, 0.05, 0.09, 0, 0, '#F39C12');
      lit.box(0.42, 0.42, 0.46, 0, 0.14, 0.02, '#FAFAFA');
      lit.box(0.06, 0.24, 0.3, -0.24, 0.24, 0.04, '#EDEDED');
      lit.box(0.06, 0.24, 0.3, 0.24, 0.24, 0.04, '#EDEDED');
      lit.box(0.32, 0.3, 0.3, 0, 0.5, -0.08, '#FFFFFF');
      lit.box(0.12, 0.08, 0.12, 0, 0.58, -0.28, '#F7B32B');
      lit.box(0.08, 0.1, 0.05, 0, 0.48, -0.25, '#E63946');
      lit.box(0.06, 0.12, 0.16, 0, 0.8, -0.08, '#E63946');
      lit.box(0.05, 0.05, 0.02, -0.1, 0.66, -0.235, '#111');
      lit.box(0.05, 0.05, 0.02, 0.1, 0.66, -0.235, '#111');
      lit.box(0.2, 0.14, 0.1, 0, 0.36, 0.28, '#EDEDED');
      return 0.8;
    }
    case 'skin_astronaut': {
      lit.box(0.14, 0.24, 0.17, -0.1, 0, 0, '#E8E8E8');
      lit.box(0.14, 0.24, 0.17, 0.1, 0, 0, '#E8E8E8');
      lit.box(0.44, 0.34, 0.32, 0, 0.22, 0, '#F5F5F5');
      lit.box(0.3, 0.32, 0.14, 0, 0.22, 0.2, '#B0BEC5');
      lit.box(0.14, 0.08, 0.02, -0.08, 0.38, -0.17, '#D55E00');
      lit.box(0.06, 0.06, 0.02, 0.1, 0.38, -0.17, '#0072B2');
      lit.box(0.11, 0.3, 0.13, -0.28, 0.22, 0, '#ECECEC');
      lit.box(0.11, 0.3, 0.13, 0.28, 0.22, 0, '#ECECEC');
      lit.sphere(0.25, 0, 0.74, 0, '#FAFAFA', 10, 8);
      glow.box(0.32, 0.16, 0.06, 0, 0.74, -0.21, '#2B6CB0');
      glow.box(0.08, 0.04, 0.02, -0.07, 0.79, -0.245, '#9AD1FF');
      return 0.98;
    }
    default: {
      // Kid
      lit.box(0.13, 0.22, 0.15, -0.09, 0, 0, '#2B4C7E');
      lit.box(0.13, 0.22, 0.15, 0.09, 0, 0, '#2B4C7E');
      lit.box(0.14, 0.05, 0.19, -0.09, 0, -0.02, '#FFFFFF');
      lit.box(0.14, 0.05, 0.19, 0.09, 0, -0.02, '#FFFFFF');
      lit.box(0.38, 0.3, 0.26, 0, 0.22, 0, '#E69F00');
      lit.box(0.38, 0.05, 0.265, 0, 0.36, 0, '#FFFFFF');
      lit.box(0.09, 0.26, 0.1, -0.24, 0.24, 0, '#E69F00');
      lit.box(0.09, 0.26, 0.1, 0.24, 0.24, 0, '#E69F00');
      lit.box(0.08, 0.06, 0.08, -0.24, 0.19, 0, SKIN);
      lit.box(0.08, 0.06, 0.08, 0.24, 0.19, 0, SKIN);
      lit.box(0.32, 0.3, 0.3, 0, 0.52, 0, SKIN);
      lit.box(0.34, 0.1, 0.32, 0, 0.78, 0.01, '#5B3A29');
      lit.box(0.34, 0.16, 0.08, 0, 0.66, 0.13, '#5B3A29');
      lit.box(0.05, 0.06, 0.02, -0.08, 0.64, -0.155, '#1B1B1B');
      lit.box(0.05, 0.06, 0.02, 0.08, 0.64, -0.155, '#1B1B1B');
      lit.box(0.1, 0.03, 0.02, 0, 0.56, -0.155, '#C0392B');
      return 0.88;
    }
  }
}

export function buildHat(p: Pair, hat: string, y: number): void {
  const { lit, glow } = p;
  switch (hat) {
    case 'hat_cap':
      lit.box(0.36, 0.1, 0.34, 0, y - 0.02, 0, '#0072B2');
      lit.box(0.3, 0.03, 0.16, 0, y - 0.02, -0.22, '#0072B2');
      lit.box(0.08, 0.04, 0.08, 0, y + 0.08, 0, '#F0E442');
      break;
    case 'hat_party':
      lit.cone(0, 0.15, 0.36, 0, y - 0.02, 0, '#CC79A7', 8);
      lit.cone(0.06, 0.12, 0.08, 0, y + 0.08, 0, '#F0E442', 8);
      glow.sphere(0.05, 0, y + 0.36, 0, '#FFFFFF', 6, 4);
      break;
    case 'hat_cone':
      lit.box(0.34, 0.04, 0.34, 0, y - 0.02, 0, '#E35B00');
      lit.cone(0.03, 0.14, 0.36, 0, y + 0.02, 0, '#FF7A1A', 8);
      lit.cone(0.075, 0.1, 0.07, 0, y + 0.14, 0, '#FFFFFF', 8);
      break;
    case 'hat_crown': {
      lit.cyl(0.17, 0.17, 0.1, 0, y - 0.02, 0, '#F4C430', 8);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        lit.cone(0, 0.05, 0.12, Math.cos(a) * 0.15, y + 0.08, Math.sin(a) * 0.15, '#F4C430', 4);
      }
      glow.sphere(0.035, 0, y + 0.05, -0.17, '#E4572E', 6, 4);
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Vehicles (length along +x, facing +x, wheels on y = 0)
// ---------------------------------------------------------------------------

function wheels(lit: GeoBuilder, len: number, w: number, r = 0.15): void {
  const xs = [len / 2 - 0.32, -len / 2 + 0.32];
  for (const x of xs) for (const z of [w / 2, -w / 2]) lit.cylAxis(r, 0.1, x, r, z, 'z', '#1E1E1E', 8);
}

function lights(p: Pair, len: number, y: number, w: number, front = '#FFF6D5', back = '#FF3B30'): void {
  for (const z of [w / 2 - 0.12, -w / 2 + 0.12]) {
    p.glow.box(0.03, 0.08, 0.12, len / 2 + 0.01, y, z, front);
    p.glow.box(0.03, 0.08, 0.12, -len / 2 - 0.01, y, z, back);
  }
}

const GLASS = '#2F3E55';

export function buildVehicle(p: Pair, type: VehicleType, color: string, len: number, night: boolean): void {
  const { lit, glow } = p;
  const win = night ? '#3A4A66' : GLASS;
  switch (type) {
    case 'bike': {
      lit.cylAxis(0.16, 0.05, 0.3, 0.16, 0, 'z', '#222', 10);
      lit.cylAxis(0.16, 0.05, -0.3, 0.16, 0, 'z', '#222', 10);
      lit.boxR(0.62, 0.05, 0.05, 0, 0.32, 0, color, 0, 0, 0.1);
      lit.box(0.16, 0.3, 0.18, -0.05, 0.34, 0, '#3B3B58');
      lit.box(0.14, 0.14, 0.14, 0.02, 0.64, 0, SKIN);
      lit.box(0.16, 0.06, 0.16, 0.02, 0.76, 0, color);
      glow.box(0.03, 0.05, 0.06, 0.34, 0.34, 0, '#FFF6D5');
      break;
    }
    case 'bus': {
      const w = 0.86;
      lit.box(len, 1.05, w, 0, 0.15, 0, color);
      lit.box(len - 0.02, 0.06, w + 0.01, 0, 0.5, 0, '#F5F5F5');
      const winB = night ? glow : lit;
      const winC = night ? '#FFE9A8' : win;
      for (let x = -len / 2 + 0.35; x < len / 2 - 0.5; x += 0.45) {
        winB.box(0.34, 0.3, w + 0.02, x, 0.68, 0, winC);
      }
      lit.box(0.04, 0.4, w - 0.2, len / 2 + 0.01, 0.6, 0, win);
      glow.box(0.04, 0.12, 0.5, len / 2 + 0.02, 1.08, 0, night ? '#FFB000' : '#F0E442');
      wheels(lit, len, w, 0.17);
      lights(p, len, 0.3, w);
      break;
    }
    case 'truck': {
      const w = 0.84;
      lit.box(len * 0.66, 0.95, w, -len * 0.17, 0.2, 0, color);
      lit.box(len * 0.3, 0.7, w, len * 0.33, 0.18, 0, '#C0392B');
      lit.box(0.04, 0.3, w - 0.16, len / 2 + 0.01, 0.55, 0, win);
      lit.box(len * 0.66 + 0.02, 0.08, w + 0.02, -len * 0.17, 0.2, 0, '#555');
      wheels(lit, len, w, 0.17);
      lights(p, len, 0.32, w);
      break;
    }
    case 'sports': {
      const w = 0.78;
      lit.box(len, 0.26, w, 0, 0.1, 0, color);
      lit.box(len * 0.42, 0.2, w * 0.82, -0.05, 0.36, 0, win);
      lit.box(0.08, 0.14, w, -len / 2 + 0.06, 0.36, 0, '#1B1B1B');
      lit.box(0.2, 0.03, w, -len / 2 + 0.08, 0.5, 0, color);
      lit.box(len * 0.5, 0.02, 0.1, 0.1, 0.37, 0, '#FFFFFF');
      wheels(lit, len, w, 0.13);
      lights(p, len, 0.24, w, '#E0F7FF');
      break;
    }
    case 'cow': {
      const spotted = color.toUpperCase() === '#F4F1EA';
      const leg = shade(color, 0.85);
      for (const lx of [0.3, -0.34]) for (const lz of [0.17, -0.17]) {
        lit.box(0.12, 0.42, 0.12, lx, 0, lz, leg);
        lit.box(0.13, 0.06, 0.13, lx, 0, lz, '#2A2420');
      }
      lit.box(1.0, 0.48, 0.56, -0.05, 0.42, 0, color);
      if (spotted) {
        lit.box(0.32, 0.26, 0.58, -0.28, 0.55, 0, '#1E1E1E');
        lit.box(0.2, 0.2, 0.58, 0.22, 0.62, 0, '#1E1E1E');
        lit.box(0.24, 0.03, 0.3, -0.02, 0.9, 0.08, '#1E1E1E');
      }
      lit.box(0.2, 0.08, 0.2, -0.25, 0.34, 0, '#F2A7B5');
      lit.box(0.04, 0.34, 0.06, -0.57, 0.5, 0, color);
      lit.box(0.07, 0.1, 0.09, -0.57, 0.44, 0, '#2A2420');
      lit.box(0.34, 0.32, 0.36, 0.58, 0.6, 0, color);
      lit.box(0.12, 0.18, 0.32, 0.79, 0.6, 0, '#F2A7B5');
      lit.box(0.03, 0.04, 0.05, 0.86, 0.7, 0.08, '#5A3A3A');
      lit.box(0.03, 0.04, 0.05, 0.86, 0.7, -0.08, '#5A3A3A');
      for (const s of [1, -1]) {
        lit.box(0.06, 0.12, 0.06, 0.55, 0.92, s * 0.15, '#EFE6CF');
        lit.box(0.1, 0.06, 0.12, 0.52, 0.82, s * 0.24, shade(color, 0.9));
      }
      (night ? glow : lit).box(0.03, 0.05, 0.05, 0.76, 0.8, 0.1, night ? '#C8FF9A' : '#111');
      (night ? glow : lit).box(0.03, 0.05, 0.05, 0.76, 0.8, -0.1, night ? '#C8FF9A' : '#111');
      break;
    }
    case 'deer': {
      const leg = shade(color, 0.8);
      for (const lx of [0.26, -0.26]) for (const lz of [0.1, -0.1]) lit.box(0.07, 0.5, 0.07, lx, 0, lz, leg);
      lit.box(0.75, 0.32, 0.32, -0.02, 0.48, 0, color);
      lit.box(0.6, 0.06, 0.28, -0.02, 0.46, 0, '#EAD7B7');
      lit.boxR(0.14, 0.38, 0.14, 0.36, 0.86, 0, color, 0, 0, -0.45);
      lit.box(0.28, 0.18, 0.18, 0.5, 0.98, 0, color);
      lit.box(0.06, 0.07, 0.1, 0.65, 1.0, 0, '#1E1E1E');
      lit.box(0.1, 0.14, 0.04, -0.43, 0.68, 0, '#FFFFFF');
      for (const s of [1, -1]) {
        lit.box(0.06, 0.12, 0.05, 0.42, 1.14, s * 0.11, color);
        if (color.toUpperCase() === '#A0672F') {
          // Antlers on the darker deer.
          lit.box(0.03, 0.28, 0.03, 0.48, 1.14, s * 0.07, '#E8DCC0');
          lit.boxR(0.03, 0.16, 0.03, 0.53, 1.32, s * 0.12, '#E8DCC0', s * -0.7, 0, 0);
          lit.boxR(0.03, 0.14, 0.03, 0.43, 1.3, s * 0.07, '#E8DCC0', 0, 0, 0.7);
        }
        (night ? glow : lit).box(0.03, 0.04, 0.04, 0.6, 1.06, s * 0.08, night ? '#C8FF9A' : '#111');
      }
      break;
    }
    case 'train': {
      const w = 0.88;
      const loco = 2.2;
      const front = len / 2;
      // Undercarriage and wheels along the whole train.
      lit.box(len - 0.1, 0.14, w - 0.2, 0, 0.04, 0, '#2A2A2A');
      for (let x = -len / 2 + 0.4; x < len / 2 - 0.2; x += 0.9) for (const z of [w / 2 - 0.12, -w / 2 + 0.12]) lit.cylAxis(0.13, 0.08, x, 0.14, z, 'z', '#1A1A1A', 8);
      // Locomotive
      lit.box(loco - 0.1, 0.78, w, front - loco / 2, 0.18, 0, color);
      lit.box(0.75, 0.42, w, front - loco + 0.45, 0.96, 0, color);
      lit.box(loco - 0.2, 0.06, w + 0.02, front - loco / 2, 0.62, 0, '#F0E442');
      lit.boxR(0.3, 0.4, w - 0.1, front - 0.02, 0.26, 0, '#333', 0, 0, 0.6);
      (night ? glow : lit).box(0.77, 0.2, w + 0.02, front - loco + 0.45, 1.12, 0, night ? '#FFE9A8' : GLASS);
      lit.box(0.12, 0.14, 0.12, front - 0.5, 0.96, 0, '#444');
      glow.box(0.03, 0.12, 0.18, front + 0.01, 0.66, 0, '#FFF6D5');
      glow.box(0.03, 0.08, 0.1, -len / 2 - 0.01, 0.4, w / 2 - 0.15, '#FF3B30');
      glow.box(0.03, 0.08, 0.1, -len / 2 - 0.01, 0.4, -w / 2 + 0.15, '#FF3B30');
      // Carriages
      const carLen = 2.0;
      for (let x = front - loco - carLen / 2; x > -len / 2; x -= carLen) {
        lit.box(carLen - 0.12, 0.85, w - 0.04, x, 0.18, 0, '#E6E6E6');
        lit.box(carLen - 0.1, 0.06, w - 0.02, x, 1.03, 0, '#BDBDBD');
        lit.box(carLen - 0.12, 0.08, w - 0.02, x, 0.36, 0, color);
        const winB = night ? glow : lit;
        for (let k = -1; k <= 1; k++) winB.box(0.42, 0.26, w, x + k * 0.58, 0.62, 0, night ? '#FFE9A8' : GLASS);
      }
      break;
    }
    case 'barge': {
      const w = 0.92;
      lit.box(len - 0.08, 0.22, w, 0, -0.1, 0, '#8B5A2B');
      for (let x = -len / 2 + 0.2; x < len / 2 - 0.1; x += 0.36) lit.box(0.04, 0.005, w - 0.06, x, 0.12, 0, '#6E4420');
      lit.box(len - 0.08, 0.06, 0.06, 0, 0.12, w / 2 - 0.03, '#5D3A1A');
      lit.box(len - 0.08, 0.06, 0.06, 0, 0.12, -w / 2 + 0.03, '#5D3A1A');
      lit.cyl(0.05, 0.05, 0.16, len / 2 - 0.25, 0.12, 0.3, '#CFCFCF', 6);
      break;
    }
    default: {
      // car and taxi
      const w = 0.8;
      lit.box(len, 0.36, w, 0, 0.12, 0, color);
      lit.box(len * 0.55, 0.28, w * 0.86, -0.08, 0.48, 0, color);
      lit.box(len * 0.55 + 0.02, 0.18, w * 0.88, -0.08, 0.53, 0, win);
      lit.box(0.06, 0.05, w + 0.02, len / 2 - 0.02, 0.18, 0, '#BDBDBD');
      if (type === 'taxi') {
        (night ? glow : lit).box(0.22, 0.1, 0.32, -0.08, 0.76, 0, night ? '#FFE066' : '#FFFFFF');
        for (let i = 0; i < 6; i++) lit.box(0.12, 0.06, w + 0.01, -len / 2 + 0.2 + i * 0.24, 0.34, 0, i % 2 ? '#111' : '#F0B400');
      }
      wheels(lit, len, w);
      lights(p, len, 0.3, w);
    }
  }
}

/** Yellow diamond road sign with a cow or deer silhouette. Faces +z. */
export function animalSign(p: Pair, x: number, z: number, kind: 'cows' | 'deer', ry = 0): void {
  const { lit } = p;
  lit.group(x, 0, z, ry, () => {
    lit.box(0.06, 1.2, 0.06, 0, 0, 0, '#7A828C');
    lit.boxR(0.5, 0.5, 0.04, 0, 1.35, 0.04, '#1B1B1B', 0, 0, Math.PI / 4);
    lit.boxR(0.44, 0.44, 0.05, 0, 1.35, 0.045, '#F0B400', 0, 0, Math.PI / 4);
    const ink = '#1B1B1B';
    if (kind === 'cows') {
      lit.box(0.22, 0.1, 0.02, -0.02, 1.32, 0.08, ink);
      lit.box(0.08, 0.08, 0.02, 0.12, 1.38, 0.08, ink);
      for (const lx of [-0.1, 0.06]) lit.box(0.03, 0.08, 0.02, lx, 1.24, 0.08, ink);
    } else {
      lit.boxR(0.2, 0.07, 0.02, -0.02, 1.33, 0.08, ink, 0, 0, 0.15);
      lit.boxR(0.04, 0.12, 0.02, 0.08, 1.41, 0.08, ink, 0, 0, -0.4);
      lit.box(0.03, 0.12, 0.02, -0.1, 1.2, 0.08, ink);
      lit.boxR(0.03, 0.12, 0.02, 0.06, 1.24, 0.08, ink, 0, 0, -0.5);
      lit.box(0.02, 0.07, 0.02, 0.1, 1.46, 0.08, ink);
      lit.box(0.06, 0.02, 0.02, 0.12, 1.5, 0.08, ink);
    }
  });
}

/** Railway crossing post with a white X sign. The two lamps are added by the traffic system. */
export function crossbuck(p: Pair, x: number, z: number): void {
  const { lit } = p;
  lit.box(0.08, 1.75, 0.08, x, 0, z, '#E8E8E8');
  for (let i = 0; i < 4; i++) lit.box(0.085, 0.14, 0.085, x, 0.2 + i * 0.4, z, '#D7263D');
  for (const a of [Math.PI / 4, -Math.PI / 4]) lit.boxR(0.9, 0.13, 0.03, x, 1.62, z + 0.06, '#FFFFFF', 0, 0, a);
  for (const a of [Math.PI / 4, -Math.PI / 4]) lit.boxR(0.92, 0.04, 0.025, x, 1.62, z + 0.05, '#D7263D', 0, 0, a);
  lit.box(0.6, 0.1, 0.08, x, 1.04, z, '#222831');
}

/** Fire escape ladder, base at y = 0, flat against a wall facing +z. */
export function ladder(b: GeoBuilder, h: number): void {
  for (const s of [-1, 1]) b.box(0.05, h, 0.05, s * 0.2, 0, 0, '#C9CED6');
  for (let y = 0.2; y < h; y += 0.28) b.box(0.4, 0.035, 0.035, 0, y, 0.01, '#AEB5BF');
}

/** Victory flag on a pole, pole base at y = 0. The cloth is a separate mesh so it can wave. */
export function flagPole(b: GeoBuilder): void {
  b.cyl(0.025, 0.025, 1.3, 0, 0, 0, '#E0E0E0', 6);
  b.sphere(0.05, 0, 1.32, 0, '#F0B400', 6, 4);
}
export function flagCloth(b: GeoBuilder): void {
  b.box(0.55, 0.36, 0.02, 0.28, -0.18, 0, '#F0B400');
  b.box(0.55, 0.07, 0.025, 0.28, -0.05, 0, '#1B2A4A');
  b.box(0.08, 0.16, 0.03, 0.28, -0.3, 0, '#1B2A4A');
}

/** Fake headlight beam: additive triangle on the road in front of the vehicle. */
export function buildBeam(b: GeoBuilder, len: number): void {
  for (const z of [-0.25, 0.25]) {
    b.group(len / 2 + 1.1, 0.03, z, Math.PI / 2, () => b.tri(1.4, 0, 0, 0, '#FFE9B0'));
  }
}

// ---------------------------------------------------------------------------
// Street props
// ---------------------------------------------------------------------------

export function lampPost(p: Pair, x: number, z: number, night: boolean, ry = 0): void {
  p.lit.group(x, 0, z, ry, () => {
    p.lit.cyl(0.08, 0.1, 0.12, 0, 0, 0, '#3D4A5C', 6);
    p.lit.cyl(0.04, 0.04, 2.1, 0, 0.1, 0, '#3D4A5C', 6);
    p.lit.box(0.06, 0.05, 0.5, 0, 2.15, -0.22, '#3D4A5C');
  });
  p.glow.group(x, 0, z, ry, () => {
    p.glow.box(0.22, 0.08, 0.2, 0, 2.06, -0.42, night ? '#FFE7A3' : '#FFF8E1');
  });
  if (night && p.add) {
    const add = p.add;
    add.group(x, 0, z, ry, () => add.cyl(1.1, 1.1, 0.01, 0, 0.03, -0.42, '#B08A40', 14));
  }
}

export function tree(p: Pair, x: number, z: number, scale: number, color: string): void {
  p.lit.group(x, 0, z, 0, () => {
    p.lit.cyl(0.07, 0.1, 0.6, 0, 0, 0, '#6D4C41', 6);
    p.lit.ico(0.42, 0, 0.85, 0, color);
    p.lit.ico(0.3, 0.12, 1.15, 0.05, shade(color, 1.12));
  }, scale);
}

export function bench(p: Pair, x: number, z: number, ry: number): void {
  p.lit.group(x, 0, z, ry, () => {
    p.lit.box(0.8, 0.05, 0.28, 0, 0.26, 0, '#A1662F');
    p.lit.box(0.8, 0.22, 0.05, 0, 0.3, 0.13, '#A1662F');
    p.lit.box(0.05, 0.26, 0.26, -0.34, 0, 0, '#333');
    p.lit.box(0.05, 0.26, 0.26, 0.34, 0, 0, '#333');
  });
}

export function hydrant(p: Pair, x: number, z: number): void {
  p.lit.cyl(0.1, 0.12, 0.34, x, 0, z, '#D7263D', 8);
  p.lit.sphere(0.1, x, 0.36, z, '#D7263D', 8, 4);
  p.lit.cylAxis(0.04, 0.32, x, 0.22, z, 'x', '#B51E30', 6);
}

export function mailbox(p: Pair, x: number, z: number): void {
  p.lit.box(0.3, 0.42, 0.3, x, 0.1, z, '#1F5AA6');
  p.lit.box(0.32, 0.08, 0.32, x, 0.5, z, '#174A8B');
  p.lit.box(0.05, 0.1, 0.32, x, 0, z, '#333');
}

export function parkedBike(p: Pair, x: number, z: number, color: string): void {
  p.lit.group(x, 0, z, 0, () => {
    p.lit.cylAxis(0.14, 0.04, 0.26, 0.14, 0, 'z', '#222', 8);
    p.lit.cylAxis(0.14, 0.04, -0.26, 0.14, 0, 'z', '#222', 8);
    p.lit.boxR(0.52, 0.04, 0.04, 0, 0.26, 0, color, 0, 0, 0.12);
    p.lit.box(0.1, 0.03, 0.06, -0.12, 0.36, 0, '#111');
  });
}

export function trashCan(p: Pair, x: number, z: number): void {
  p.lit.cyl(0.14, 0.12, 0.4, x, 0, z, '#4C8C4A', 8);
  p.lit.cyl(0.16, 0.16, 0.04, x, 0.4, z, '#3E7A3C', 8);
}

export function bush(p: Pair, x: number, z: number, color: string): void {
  p.lit.ico(0.3, x, 0.22, z, color, 0.75);
}

export function cone(p: Pair, x: number, z: number): void {
  p.lit.box(0.42, 0.05, 0.42, x, 0, z, '#E35B00');
  p.lit.cone(0.05, 0.17, 0.5, x, 0.05, z, '#FF7A1A', 8);
  p.lit.cone(0.1, 0.13, 0.08, x, 0.25, z, '#FFFFFF', 8);
}

export function barrier(p: Pair, x: number, z: number): void {
  for (const dx of [-0.36, 0.36]) {
    p.lit.box(0.06, 0.5, 0.3, x + dx, 0, z, '#555');
  }
  for (let i = 0; i < 4; i++) p.lit.box(0.2, 0.16, 0.08, x - 0.3 + i * 0.2, 0.32, z, i % 2 ? '#FFFFFF' : '#E35B00');
  p.glow.box(0.08, 0.08, 0.08, x - 0.36, 0.52, z, '#FFB000');
}

export function planter(p: Pair, x: number, z: number, green: string): void {
  p.lit.box(0.86, 0.32, 0.86, x, 0, z, '#A89F91');
  p.lit.box(0.76, 0.04, 0.76, x, 0.32, z, '#5D4037');
  p.lit.ico(0.32, x - 0.15, 0.52, z, green, 0.8);
  p.lit.ico(0.28, x + 0.18, 0.5, z + 0.1, shade(green, 0.9), 0.8);
}

export function crate(p: Pair, x: number, z: number): void {
  p.lit.box(0.78, 0.6, 0.78, x, 0, z, '#C68A4B');
  p.lit.box(0.8, 0.08, 0.8, x, 0.25, z, '#9C6A36');
  p.lit.box(0.6, 0.4, 0.6, x + 0.05, 0.6, z - 0.05, '#D89C5E');
}

export function fence(p: Pair, x: number, z: number): void {
  p.lit.box(0.06, 0.7, 0.06, x - 0.45, 0, z, '#6C7A89');
  p.lit.box(0.06, 0.7, 0.06, x + 0.45, 0, z, '#6C7A89');
  p.lit.box(1.0, 0.05, 0.04, x, 0.6, z, '#8796A5');
  p.lit.box(1.0, 0.05, 0.04, x, 0.3, z, '#8796A5');
  for (let i = -3; i <= 3; i++) p.lit.box(0.025, 0.55, 0.025, x + i * 0.13, 0.08, z, '#A3B1BF');
}

export function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  c.r = Math.min(1, c.r); c.g = Math.min(1, c.g); c.b = Math.min(1, c.b);
  return '#' + c.getHexString();
}

// ---------------------------------------------------------------------------
// Buildings. The front faces +z or -z toward the street (faceDir).
// ---------------------------------------------------------------------------

export type BuildingStyle = 'shop' | 'apartment' | 'cafe' | 'fire' | 'school' | 'skyscraper' | 'house';

export interface BuildingOpts {
  x: number; z: number; w: number; d: number; h: number;
  style: BuildingStyle; color: string; faceDir: 1 | -1; night: boolean; accent: string; rand: () => number;
}

export function building(p: Pair, o: BuildingOpts): void {
  const { lit, glow } = p;
  const ry = o.faceDir === 1 ? 0 : Math.PI;
  const windowColor = () => (o.night ? (o.rand() < 0.65 ? pickWarm(o.rand) : '#26324A') : '#8FB8DE');
  const winTarget = () => (o.night ? glow : lit);

  lit.group(o.x, 0, o.z, ry, () => {
    glow.group(o.x, 0, o.z, ry, () => {
      const { w, d, h } = o;
      // Front of the building is at local +z = d/2.
      lit.box(w, h, d, 0, 0, 0, o.color);
      lit.box(w + 0.1, 0.12, d + 0.1, 0, h, 0, shade(o.color, 0.75));

      const floorH = 0.9;
      const floors = Math.max(1, Math.floor((h - 0.3) / floorH));
      const cols = Math.max(1, Math.floor(w / 0.75));
      const startFloor = o.style === 'shop' || o.style === 'cafe' || o.style === 'fire' ? 1 : 0;

      // Windows on the front face and the two sides.
      for (let f = startFloor; f < floors; f++) {
        const y = 0.35 + f * floorH;
        for (let i = 0; i < cols; i++) {
          const x = -w / 2 + (i + 0.5) * (w / cols);
          const tw = o.style === 'skyscraper' ? 0.5 : 0.36;
          winTarget().box(tw, 0.42, 0.04, x, y, d / 2 + 0.01, windowColor());
          if (o.style === 'apartment' && f > 0 && i % 2 === 0) lit.box(0.5, 0.05, 0.2, x, y - 0.05, d / 2 + 0.1, shade(o.color, 0.7));
        }
        const sideCols = Math.max(1, Math.floor(d / 1.0));
        for (let i = 0; i < sideCols; i++) {
          const z = -d / 2 + (i + 0.5) * (d / sideCols);
          for (const sx of [-1, 1]) winTarget().box(0.04, 0.42, 0.34, sx * (w / 2 + 0.01), y, z, windowColor());
        }
      }

      // Pedestrian waving from a window is added dynamically by Environment.

      switch (o.style) {
        case 'shop':
        case 'cafe': {
          lit.box(w * 0.8, 0.7, 0.04, 0, 0.1, d / 2 + 0.01, o.night ? '#3A4A66' : '#B8D8F0');
          if (o.night) glow.box(w * 0.78, 0.66, 0.03, 0, 0.12, d / 2 + 0.02, '#FFD98A');
          // Striped awning
          const stripes = Math.max(3, Math.floor(w / 0.3));
          for (let i = 0; i < stripes; i++) {
            const x = -w / 2 + (i + 0.5) * (w / stripes);
            lit.boxR(w / stripes, 0.04, 0.5, x, 0.95, d / 2 + 0.22, i % 2 ? '#FFFFFF' : o.accent, -0.35, 0, 0);
          }
          const sign = o.night ? glow : lit;
          sign.box(w * 0.6, 0.22, 0.05, 0, 1.15, d / 2 + 0.03, o.night ? neon(o.rand) : o.accent);
          if (o.style === 'cafe') {
            for (const tx of [-w / 3, w / 3]) {
              lit.cyl(0.18, 0.18, 0.03, tx, 0.38, d / 2 + 0.7, '#FFFFFF', 8);
              lit.cyl(0.02, 0.02, 0.38, tx, 0, d / 2 + 0.7, '#333', 4);
              lit.cone(0, 0.32, 0.18, tx, 0.95, d / 2 + 0.7, o.accent, 8);
              lit.cyl(0.015, 0.015, 0.6, tx, 0.38, d / 2 + 0.7, '#333', 4);
            }
          }
          break;
        }
        case 'fire': {
          for (const gx of [-w / 4, w / 4]) {
            lit.box(w * 0.4, 0.95, 0.04, gx, 0, d / 2 + 0.01, '#E8E8E8');
            for (let k = 0; k < 4; k++) lit.box(w * 0.38, 0.02, 0.05, gx, 0.18 + k * 0.22, d / 2 + 0.02, '#B0B0B0');
          }
          lit.box(0.7, 0.6, 0.7, w / 2 - 0.45, h, -d / 4, shade(o.color, 0.85));
          glow.box(0.5, 0.18, 0.05, 0, 1.1, d / 2 + 0.03, o.night ? '#FF5A4F' : '#FFFFFF');
          break;
        }
        case 'school': {
          lit.box(0.8, 0.95, 0.04, 0, 0, d / 2 + 0.01, '#6D4C41');
          lit.box(1.2, 0.8, 0.6, 0, h, 0, shade(o.color, 0.9));
          lit.cyl(0.25, 0.25, 0.05, 0, h + 0.3, 0.3, '#FFFFFF', 12);
          lit.box(0.03, 0.16, 0.06, 0, h + 0.36, 0.33, '#222');
          lit.cyl(0.025, 0.025, 1.6, w / 2 - 0.2, h, d / 2 - 0.2, '#BDBDBD', 4);
          lit.box(0.4, 0.26, 0.02, w / 2 - 0.0, h + 1.25, d / 2 - 0.2, '#0072B2');
          break;
        }
        case 'skyscraper': {
          lit.box(w * 0.6, 0.8, d * 0.6, 0, h, 0, shade(o.color, 0.85));
          lit.cyl(0.04, 0.04, 1.2, 0, h + 0.8, 0, '#888', 4);
          glow.sphere(0.07, 0, h + 2.0, 0, '#FF3B30', 6, 4);
          break;
        }
        case 'apartment': {
          lit.box(0.6, 0.85, 0.04, 0, 0, d / 2 + 0.01, '#5D4037');
          lit.box(0.9, 0.06, 0.4, 0, 0.9, d / 2 + 0.2, shade(o.color, 0.7));
          lit.box(0.6, 0.5, 0.6, -w / 4, h, -d / 4, '#9E9E9E');
          break;
        }
        case 'house': {
          lit.box(0.4, 0.7, 0.04, 0, 0, d / 2 + 0.01, '#6D4C41');
          lit.boxR(w * 0.75, 0.1, d + 0.2, -w * 0.18, h + 0.3, 0, '#8E3B2F', 0, 0, 0.6);
          lit.boxR(w * 0.75, 0.1, d + 0.2, w * 0.18, h + 0.3, 0, '#8E3B2F', 0, 0, -0.6);
          break;
        }
      }
      if (o.night && o.style !== 'house' && o.rand() < 0.5) {
        glow.box(0.08, Math.min(2.2, h * 0.5), 0.5, w / 2 + 0.06, h * 0.35, d / 2 - 0.3, neon(o.rand));
      }
    });
  });
}

function pickWarm(r: () => number): string {
  const c = ['#FFD98A', '#FFE7B3', '#FFC76B', '#CFE8FF'];
  return c[Math.floor(r() * c.length)];
}

function neon(r: () => number): string {
  const c = ['#FF2E88', '#00E5FF', '#B6FF00', '#FFB000', '#9D4EDD'];
  return c[Math.floor(r() * c.length)];
}
