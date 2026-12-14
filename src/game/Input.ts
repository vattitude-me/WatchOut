// Keyboard, swipe and on-screen button input. Every source ends up calling
// onMove(dir) or onAction(name), so the game never cares where input came from.

import type { Dir } from '../sim/types';

export type Action = 'pause' | 'restart' | 'hint' | 'slowmo' | 'shield' | 'next';

const KEYS: Record<string, Dir> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
const ACTIONS: Record<string, Action> = {
  Escape: 'pause', KeyP: 'pause', KeyR: 'restart', KeyH: 'hint', Digit1: 'slowmo', Digit2: 'shield', KeyN: 'next',
};

export class Input {
  onMove: (d: Dir) => void = () => {};
  onAction: (a: Action) => void = () => {};
  onAny: () => void = () => {};
  enabled = false;
  private start: { x: number; y: number; t: number } | null = null;

  constructor(surface: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      this.onAny();
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const d = KEYS[e.code];
      if (d) {
        e.preventDefault();
        if (!e.repeat && this.enabled) this.onMove(d);
        return;
      }
      const a = ACTIONS[e.code];
      if (a && !e.repeat) this.onAction(a);
    });

    surface.addEventListener('pointerdown', (e) => {
      this.onAny();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.start = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    surface.addEventListener('pointerup', (e) => {
      if (!this.start || !this.enabled) return;
      const dx = e.clientX - this.start.x;
      const dy = e.clientY - this.start.y;
      const dist = Math.hypot(dx, dy);
      this.start = null;
      if (dist < 18) {
        // A tap moves forward: the most common move needs the least effort.
        if (e.pointerType !== 'mouse') this.onMove('up');
        return;
      }
      if (Math.abs(dx) > Math.abs(dy)) this.onMove(dx > 0 ? 'right' : 'left');
      else this.onMove(dy > 0 ? 'down' : 'up');
    });
    surface.addEventListener('pointercancel', () => (this.start = null));
  }

  /** Called by on-screen buttons. */
  press(d: Dir): void {
    this.onAny();
    if (this.enabled) this.onMove(d);
  }
}
