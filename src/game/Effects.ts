// Particles and small visual effects. Everything is pooled in instanced
// meshes so effects cost a few draw calls regardless of particle count.

import * as THREE from 'three';

type Layer = 'lit' | 'glow' | 'heart';

interface Particle {
  layer: Layer;
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  max: number;
  size: THREE.Vector3;
  rot: THREE.Euler;
  vr: THREE.Vector3;
  grav: number;
  drag: number;
  color: THREE.Color;
  shrink: boolean;
}

const CAP = 700;
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();

function heartGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.9, 0.1, -0.5, 0.75, 0, 0.35);
  s.bezierCurveTo(0.5, 0.75, 0.9, 0.1, 0, -0.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: false });
  g.center();
  return g;
}

const CONFETTI = ['#E4572E', '#F0B400', '#2E86AB', '#7DCE82', '#CC79A7', '#56B4E9', '#FFFFFF'];
const RAINBOW = ['#FF595E', '#FF924C', '#FFCA3A', '#8AC926', '#1982C4', '#6A4C93'];

export class Effects {
  root = new THREE.Group();
  private meshes: Record<Layer, THREE.InstancedMesh>;
  private parts: Particle[] = [];
  private dizzy: THREE.Group;
  private dizzyOn = false;
  private shieldBubble: THREE.Mesh;
  private feet: THREE.Group[] = [];
  private footMats: THREE.MeshBasicMaterial[] = [];
  private time = 0;
  reducedMotion = false;
  private rainbowIdx = 0;

  constructor() {
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const m = new THREE.InstancedMesh(geo, mat, CAP);
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, new THREE.Color());
      this.root.add(m);
      return m;
    };
    this.meshes = {
      lit: mk(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#FFFFFF' })),
      glow: mk(new THREE.OctahedronGeometry(0.6, 0), new THREE.MeshBasicMaterial({ color: '#FFFFFF' })),
      heart: mk(heartGeometry(), new THREE.MeshLambertMaterial({ color: '#FFFFFF' })),
    };

    this.dizzy = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: '#FFE066' }));
      this.dizzy.add(s);
    }
    this.dizzy.visible = false;
    this.root.add(this.dizzy);

    this.shieldBubble = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.62, 1),
      new THREE.MeshBasicMaterial({ color: '#56B4E9', transparent: true, opacity: 0.28, wireframe: false, depthWrite: false }),
    );
    this.shieldBubble.visible = false;
    this.root.add(this.shieldBubble);

    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: '#7CF5FF', transparent: true, opacity: 0.9, depthWrite: false });
      for (const s of [-1, 1]) {
        const f = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), mat);
        f.scale.set(1, 1.6, 1);
        f.rotation.x = -Math.PI / 2;
        f.position.set(s * 0.1, 0.04, s * 0.08);
        g.add(f);
      }
      g.visible = false;
      this.root.add(g);
      this.feet.push(g);
      this.footMats.push(mat);
    }
  }

  private spawn(o: Omit<Partial<Particle>, 'color' | 'p' | 'v'> & { p: THREE.Vector3; v: THREE.Vector3; color: string | THREE.Color }): void {
    if (this.parts.length >= CAP * 2) return;
    this.parts.push({
      layer: o.layer ?? 'lit',
      p: o.p.clone(),
      v: o.v.clone(),
      life: o.max ?? 1,
      max: o.max ?? 1,
      size: o.size ?? new THREE.Vector3(0.1, 0.1, 0.1),
      rot: o.rot ?? new THREE.Euler(Math.random() * 6, Math.random() * 6, 0),
      vr: o.vr ?? new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, 0),
      grav: o.grav ?? -9,
      drag: o.drag ?? 0.5,
      color: new THREE.Color(o.color),
      shrink: o.shrink ?? true,
    });
  }

  private n(count: number): number {
    return this.reducedMotion ? Math.ceil(count / 3) : count;
  }

  confetti(x: number, y: number, z: number): void {
    for (let i = 0; i < this.n(140); i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 4;
      this.spawn({
        p: new THREE.Vector3(x, y + 0.5, z),
        v: new THREE.Vector3(Math.cos(a) * sp, 5 + Math.random() * 5, Math.sin(a) * sp),
        size: new THREE.Vector3(0.14, 0.02, 0.09), color: CONFETTI[i % CONFETTI.length],
        max: 2.2 + Math.random(), grav: -7, drag: 1.4, shrink: false,
      });
    }
  }

  hearts(x: number, y: number, z: number): void {
    for (let i = 0; i < this.n(40); i++) {
      this.spawn({
        layer: 'heart', p: new THREE.Vector3(x + (Math.random() - 0.5) * 2, y + Math.random(), z + (Math.random() - 0.5) * 2),
        v: new THREE.Vector3((Math.random() - 0.5), 1.5 + Math.random() * 2, (Math.random() - 0.5)),
        size: new THREE.Vector3(0.25, 0.25, 0.25).multiplyScalar(0.7 + Math.random()), color: i % 3 ? '#FF4F79' : '#FF8FAB',
        max: 2.5, grav: 0.4, drag: 0.3, rot: new THREE.Euler(0, 0, 0), vr: new THREE.Vector3(0, 2, 0),
      });
    }
  }

  fireworks(x: number, y: number, z: number): void {
    const bursts = this.reducedMotion ? 2 : 5;
    for (let b = 0; b < bursts; b++) {
      const cx = x + (Math.random() - 0.5) * 8;
      const cy = y + 3 + Math.random() * 3;
      const cz = z - 2 - Math.random() * 3;
      const col = CONFETTI[Math.floor(Math.random() * 6)];
      for (let i = 0; i < this.n(40); i++) {
        const dir = new THREE.Vector3().randomDirection().multiplyScalar(3 + Math.random());
        this.spawn({ layer: 'glow', p: new THREE.Vector3(cx, cy, cz), v: dir, size: new THREE.Vector3(0.12, 0.12, 0.12), color: col, max: 1.2 + Math.random() * 0.5, grav: -2, drag: 1.5 });
      }
    }
  }

  celebrate(kind: string, x: number, y: number, z: number): void {
    if (kind === 'celeb_hearts') this.hearts(x, y, z);
    else if (kind === 'celeb_fireworks') this.fireworks(x, y, z);
    else this.confetti(x, y, z);
  }

  hit(kind: string, x: number, y: number, z: number): void {
    if (kind === 'hit_feathers') {
      for (let i = 0; i < this.n(26); i++) {
        this.spawn({
          p: new THREE.Vector3(x, y + 0.5, z), v: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4),
          size: new THREE.Vector3(0.16, 0.02, 0.06), color: i % 4 ? '#FFFFFF' : '#F2E6D0', max: 2, grav: -1.2, drag: 2.2,
        });
      }
    } else if (kind === 'hit_pixels') {
      for (let i = 0; i < this.n(36); i++) {
        this.spawn({
          layer: 'glow', p: new THREE.Vector3(x, y + 0.4, z), v: new THREE.Vector3((Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6),
          size: new THREE.Vector3(0.1, 0.1, 0.1), color: RAINBOW[i % RAINBOW.length], max: 0.9, grav: -10, drag: 0.6,
          rot: new THREE.Euler(0, 0, 0), vr: new THREE.Vector3(0, 0, 0),
        });
      }
    } else {
      for (let i = 0; i < this.n(14); i++) {
        this.spawn({
          layer: 'glow', p: new THREE.Vector3(x, y + 0.6, z), v: new THREE.Vector3((Math.random() - 0.5) * 5, 2 + Math.random() * 3, (Math.random() - 0.5) * 5),
          size: new THREE.Vector3(0.12, 0.12, 0.12), color: '#FFE066', max: 0.8, grav: -6, drag: 1,
        });
      }
    }
  }

  splash(x: number, z: number): void {
    for (let i = 0; i < this.n(30); i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawn({
        p: new THREE.Vector3(x, -0.2, z), v: new THREE.Vector3(Math.cos(a) * 1.8, 3 + Math.random() * 3, Math.sin(a) * 1.8),
        size: new THREE.Vector3(0.09, 0.09, 0.09), color: i % 2 ? '#BDE7FF' : '#FFFFFF', max: 0.9, grav: -12, drag: 0.4,
      });
    }
  }

  dust(x: number, y: number, z: number): void {
    if (this.reducedMotion) return;
    for (let i = 0; i < 4; i++) {
      this.spawn({
        p: new THREE.Vector3(x + (Math.random() - 0.5) * 0.3, y + 0.03, z + (Math.random() - 0.5) * 0.3),
        v: new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.6, (Math.random() - 0.5) * 0.8),
        size: new THREE.Vector3(0.08, 0.08, 0.08), color: '#E8E2D6', max: 0.4, grav: 0, drag: 2,
      });
    }
  }

  pop(x: number, y: number, z: number, color: string): void {
    for (let i = 0; i < this.n(18); i++) {
      this.spawn({
        layer: 'glow', p: new THREE.Vector3(x, y, z), v: new THREE.Vector3().randomDirection().multiplyScalar(2.5),
        size: new THREE.Vector3(0.08, 0.08, 0.08), color, max: 0.6, grav: 0, drag: 2,
      });
    }
  }

  trail(kind: string, x: number, y: number, z: number): void {
    if (kind === 'trail_sparkle') {
      for (let i = 0; i < 3; i++) {
        this.spawn({
          layer: 'glow', p: new THREE.Vector3(x + (Math.random() - 0.5) * 0.4, y + 0.2 + Math.random() * 0.4, z + (Math.random() - 0.5) * 0.4),
          v: new THREE.Vector3(0, 0.4, 0), size: new THREE.Vector3(0.07, 0.07, 0.07), color: i % 2 ? '#FFFFFF' : '#FFE066', max: 0.7, grav: 0, drag: 1,
        });
      }
    } else if (kind === 'trail_bubbles') {
      for (let i = 0; i < 2; i++) {
        this.spawn({
          layer: 'glow', p: new THREE.Vector3(x + (Math.random() - 0.5) * 0.3, y + 0.3, z + (Math.random() - 0.5) * 0.3),
          v: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.8, 0), size: new THREE.Vector3(0.1, 0.1, 0.1).multiplyScalar(0.6 + Math.random()),
          color: '#BDE7FF', max: 1.2, grav: 0.3, drag: 0.5, vr: new THREE.Vector3(0, 0, 0),
        });
      }
    } else if (kind === 'trail_rainbow') {
      this.rainbowIdx = (this.rainbowIdx + 1) % RAINBOW.length;
      this.spawn({
        p: new THREE.Vector3(x, y + 0.05, z), v: new THREE.Vector3(0, 0, 0), size: new THREE.Vector3(0.5, 0.03, 0.5),
        color: RAINBOW[this.rainbowIdx], max: 1.4, grav: 0, drag: 0, rot: new THREE.Euler(0, 0, 0), vr: new THREE.Vector3(0, 0, 0),
      });
    }
  }

  setDizzy(on: boolean): void {
    this.dizzyOn = on;
    this.dizzy.visible = on;
  }

  setShield(on: boolean): void {
    this.shieldBubble.visible = on;
  }

  /** Arrow hint footprints. `go` marks the step to take right now. */
  setFootprints(items: { x: number; y: number; z: number; ry: number; go: boolean }[]): void {
    this.feet.forEach((f, i) => {
      const it = items[i];
      f.visible = !!it;
      if (!it) return;
      f.position.set(it.x, it.y, it.z);
      f.rotation.y = it.ry;
      f.userData.go = it.go;
      f.userData.i = i;
    });
  }

  update(dt: number, anchor: THREE.Vector3): void {
    this.time += dt;
    if (this.dizzyOn) {
      this.dizzy.position.set(anchor.x, anchor.y + 0.95, anchor.z);
      this.dizzy.children.forEach((s, i) => {
        const a = this.time * 6 + (i / 4) * Math.PI * 2;
        s.position.set(Math.cos(a) * 0.35, Math.sin(this.time * 8 + i) * 0.05, Math.sin(a) * 0.35);
        s.rotation.y = this.time * 5;
      });
    }
    if (this.shieldBubble.visible) {
      this.shieldBubble.position.set(anchor.x, anchor.y + 0.45, anchor.z);
      const s = 1 + Math.sin(this.time * 4) * 0.04;
      this.shieldBubble.scale.setScalar(s);
    }
    this.feet.forEach((f, i) => {
      if (!f.visible) return;
      const go = f.userData.go as boolean;
      const pulse = 0.55 + 0.45 * Math.sin(this.time * 8);
      this.footMats[i].opacity = go ? 0.6 + 0.4 * pulse : 0.35 + 0.1 * (1 - i / 6);
      this.footMats[i].color.set(go ? '#9DFF7A' : '#7CF5FF');
      f.scale.setScalar(go ? 1 + pulse * 0.25 : 1);
    });

    const counts: Record<Layer, number> = { lit: 0, glow: 0, heart: 0 };
    const keep: Particle[] = [];
    for (const pt of this.parts) {
      pt.life -= dt;
      if (pt.life <= 0) continue;
      pt.v.y += pt.grav * dt;
      pt.v.multiplyScalar(Math.max(0, 1 - pt.drag * dt));
      pt.p.addScaledVector(pt.v, dt);
      if (pt.p.y < -0.3 && pt.grav < 0) {
        pt.p.y = -0.3;
        pt.v.set(0, 0, 0);
      }
      pt.rot.x += pt.vr.x * dt;
      pt.rot.y += pt.vr.y * dt;
      pt.rot.z += pt.vr.z * dt;
      const mesh = this.meshes[pt.layer];
      const i = counts[pt.layer];
      if (i >= CAP) continue;
      const k = pt.shrink ? Math.min(1, (pt.life / pt.max) * 1.5) : Math.min(1, pt.life * 2);
      tmpQ.setFromEuler(pt.rot);
      tmpS.copy(pt.size).multiplyScalar(k);
      tmpM.compose(pt.p, tmpQ, tmpS);
      mesh.setMatrixAt(i, tmpM);
      mesh.setColorAt(i, pt.color);
      counts[pt.layer]++;
      keep.push(pt);
    }
    this.parts = keep;
    for (const l of Object.keys(this.meshes) as Layer[]) {
      const m = this.meshes[l];
      m.count = counts[l];
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  clear(): void {
    this.parts = [];
    this.setDizzy(false);
    this.setShield(false);
    this.setFootprints([]);
  }
}
