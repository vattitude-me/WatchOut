// Small 3D turntable that shows the character wearing the selected item.

import * as THREE from 'three';
import { Effects } from '../game/Effects';
import { Avatar } from '../game/PlayerController';

export class StorePreview {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  private avatar = new Avatar();
  private fx = new Effects();
  private raf = 0;
  private last = 0;
  private fxKind = '';
  private fxTimer = 0;

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#8899aa', 1.6));
    const sun = new THREE.DirectionalLight('#ffffff', 1.8);
    sun.position.set(2, 4, 3);
    this.scene.add(sun);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.12, 24), new THREE.MeshLambertMaterial({ color: '#DCD6CC' }));
    pad.position.y = -0.06;
    this.scene.add(pad, this.avatar.root, this.fx.root);
    this.camera.position.set(0, 1.3, 3.1);
    this.camera.lookAt(0, 0.45, 0);
  }

  setLook(skin: string, hat: string, fxKind = ''): void {
    this.avatar.setLook(skin, hat);
    this.fxKind = fxKind;
    this.fxTimer = 0;
  }

  start(): void {
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - (this.last || t)) / 1000);
      this.last = t;
      const w = this.canvas.clientWidth;
      const h = this.canvas.clientHeight;
      if (w && h && (this.canvas.width !== Math.floor(w * this.renderer.getPixelRatio()))) {
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
      }
      this.avatar.model.rotation.y += dt * 0.9;
      this.avatar.bob.position.y = Math.abs(Math.sin(t / 300)) * 0.12;
      this.fxTimer -= dt;
      if (this.fxKind && this.fxTimer <= 0) {
        this.fxTimer = this.fxKind.startsWith('trail') ? 0.18 : 1.8;
        if (this.fxKind.startsWith('trail')) this.fx.trail(this.fxKind, Math.sin(t / 400) * 0.3, 0, Math.cos(t / 400) * 0.3);
        else if (this.fxKind.startsWith('hit')) this.fx.hit(this.fxKind, 0, 0.1, 0);
        else this.fx.celebrate(this.fxKind, 0, 0, 0);
      }
      this.fx.update(dt, this.avatar.root.position);
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
  }
}
