// Renderer, camera and lights. The camera is a tilted top-down view that
// follows the player, fits the play area width on narrow screens, shakes on
// near misses and can zoom out for the Peek hint.

import * as THREE from 'three';
import { CONFIG } from '../sim/config';
import type { Theme } from './coords';

const C = CONFIG.camera;

export class SceneRig {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  private hemi = new THREE.HemisphereLight('#FFFFFF', '#888888', 1);
  private sun = new THREE.DirectionalLight('#FFFFFF', 2);
  private sunDir = new THREE.Vector3(-0.5, 1, 0.4).normalize();
  private target = new THREE.Vector3();
  private focus = new THREE.Vector3();
  private shake = 0;
  private peekT = 0;
  private peekHold = 0;
  private peekBox = { minZ: 0, maxZ: 0 };
  private orbit = 0;
  private fogBase = { near: 26, far: 60 };
  reducedMotion = false;
  /** Slow orbit for the title screen backdrop. */
  attract = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(C.fov, 1, 0.5, 220);
    this.scene.add(this.hemi);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = this.sun.shadow.camera;
    s.left = -20; s.right = 20; s.top = 20; s.bottom = -20; s.near = 1; s.far = 80;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);
    this.setQuality('high');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  setQuality(q: 'high' | 'low'): void {
    const mobile = /Mobi|Android|iPhone|iPad/.test(navigator.userAgent);
    const ratio = q === 'high' ? Math.min(window.devicePixelRatio, mobile ? 2 : 2) : Math.min(window.devicePixelRatio, 1);
    this.renderer.setPixelRatio(ratio);
    this.renderer.shadowMap.enabled = q === 'high';
    this.sun.castShadow = q === 'high';
    this.sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    this.renderer.shadowMap.needsUpdate = true;
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.material) (m.material as THREE.Material).needsUpdate = true;
    });
  }

  applyTheme(t: Theme): void {
    this.scene.background = new THREE.Color(t.sky);
    this.scene.fog = new THREE.Fog(t.fog, t.fogNear, t.fogFar);
    this.fogBase = { near: t.fogNear, far: t.fogFar };
    this.hemi.color.set(t.hemiSky);
    this.hemi.groundColor.set(t.hemiGround);
    this.hemi.intensity = t.hemi;
    this.sun.color.set(t.sun);
    this.sun.intensity = t.sunIntensity;
    this.sunDir.set(...t.sunDir).normalize();
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Snap the camera to a point with no smoothing. */
  snap(x: number, z: number): void {
    this.target.set(x, 0, z);
    this.focus.copy(this.target);
  }

  /** y lifts the view, for the finish climb. */
  follow(x: number, z: number, y = 0): void {
    this.target.set(x, y, z);
  }

  addShake(amount: number): void {
    if (this.reducedMotion) return;
    this.shake = Math.min(0.5, this.shake + amount);
  }

  peek(minZ: number, maxZ: number, seconds: number): void {
    this.peekBox = { minZ, maxZ };
    this.peekHold = seconds;
  }

  cancelPeek(): void {
    this.peekHold = 0;
    this.peekT = 0;
  }

  get peeking(): boolean {
    return this.peekHold > 0 || this.peekT > 0.01;
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-C.followLerp * dt);
    this.focus.lerp(this.target, k);
    if (this.peekHold > 0) this.peekHold -= dt;
    const pk = this.peekHold > 0 ? 1 : 0;
    this.peekT += (pk - this.peekT) * (1 - Math.exp(-4 * dt));

    // Fit the play area to the screen width. Narrow (portrait) screens show
    // fewer columns and follow the player sideways instead of zooming out.
    const aspect = this.camera.aspect;
    const vfov = THREE.MathUtils.degToRad(C.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const fullHalf = CONFIG.grid.width / 2 + 1.2;
    const needHalf = aspect < 1 ? C.portraitHalfWidth : fullHalf;
    const baseDist = Math.hypot(C.height, C.distance);
    const fit = Math.max(1, needHalf / Math.tan(hfov / 2) / baseDist);
    const portrait = aspect < 1 ? C.portraitHeightBoost * (1 - aspect) : 0;

    let height = C.height * fit + portrait;
    let dist = C.distance * fit;
    let lookZ = this.focus.z - C.lookAhead;
    const maxX = Math.max(0, fullHalf - needHalf);
    let x = aspect < 1 ? THREE.MathUtils.clamp(this.focus.x, -maxX, maxX) : this.focus.x * 0.5;

    if (this.peekT > 0.001) {
      const span = this.peekBox.maxZ - this.peekBox.minZ + C.peekPadding * 2;
      const needH = Math.max(span / (2 * Math.tan(vfov / 2)) * 1.05, height);
      const cz = (this.peekBox.minZ + this.peekBox.maxZ) / 2;
      height = THREE.MathUtils.lerp(height, needH * 0.95, this.peekT);
      dist = THREE.MathUtils.lerp(dist, needH * 0.35, this.peekT);
      lookZ = THREE.MathUtils.lerp(lookZ, cz, this.peekT);
      x = THREE.MathUtils.lerp(x, 0, this.peekT);
    }

    if (this.attract) {
      this.orbit += dt * 0.15;
      x += Math.sin(this.orbit) * 3;
    }

    const lift = this.focus.y * 0.9;
    this.camera.position.set(x, height + lift, lookZ + C.lookAhead + dist);
    // Push fog back as the camera moves away so the scene stays clear.
    const extra = Math.hypot(height, dist) - baseDist;
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) {
      fog.near = this.fogBase.near + extra;
      fog.far = this.fogBase.far + extra;
    }
    this.camera.lookAt(x, lift, lookZ);
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 1.6);
    }

    // Keep the shadow camera centred on what we look at.
    const fz = lookZ;
    this.sun.target.position.set(x, 0, fz);
    this.sun.position.set(x + this.sunDir.x * 40, this.sunDir.y * 40, fz + this.sunDir.z * 40);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** Screen position (CSS pixels) of a world point, for floating labels. */
  project(p: THREE.Vector3): { x: number; y: number } {
    const v = p.clone().project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
  }
}
