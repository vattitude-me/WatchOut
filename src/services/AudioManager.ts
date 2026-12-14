// All audio is synthesised with the Web Audio API: an upbeat looping track per
// world and every sound effect. Separate music and SFX volume buses.

import type { MusicDef } from '../sim/config';
import { Rng } from '../sim/rng';

const SCALES: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private noise!: AudioBuffer;
  private musicVol = 0.6;
  private sfxVol = 0.8;
  private timer: number | null = null;
  private song: MusicDef | null = null;
  private melody: (number | null)[] = [];
  private step = 0;
  private nextTime = 0;

  /** Must be called from a user gesture the first time (browser autoplay rules). */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.applyVolumes();
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (this.song) this.startScheduler();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVol = music;
    this.sfxVol = sfx;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    // Squared for a more natural slider feel.
    this.musicBus.gain.value = this.musicVol * this.musicVol * 0.55;
    this.sfxBus.gain.value = this.sfxVol * this.sfxVol;
  }

  // ---------------------------------------------------------------------------
  // Music
  // ---------------------------------------------------------------------------

  playMusic(def: MusicDef | null): void {
    if (def && this.song && def === this.song) return;
    this.song = def;
    this.stopScheduler();
    if (!def) return;
    // A seeded two-bar melody per song, built from chord tones.
    const rng = new Rng(def.root * 977 + def.bpm);
    this.melody = [];
    for (let i = 0; i < 32; i++) {
      const rest = i % 4 === 3 ? 0.6 : i % 2 ? 0.55 : 0.2;
      this.melody.push(rng.chance(rest) ? null : rng.pick([0, 2, 4, 4, 7, 9, 2]));
    }
    this.step = 0;
    if (this.ctx) this.startScheduler();
  }

  private startScheduler(): void {
    if (!this.ctx || !this.song) return;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  private stopScheduler(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    const ctx = this.ctx!;
    const s = this.song!;
    const stepDur = 60 / s.bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.15) {
      const st = this.step % 16;
      const bar = Math.floor(this.step / 16) % s.progression.length;
      const t = this.nextTime + (st % 2 === 1 ? s.swing * stepDur : 0);
      this.playStep(t, st, bar, stepDur, Math.floor(this.step / 16));
      this.nextTime += stepDur;
      this.step++;
    }
  }

  private scaleNote(degree: number, octave = 0): number {
    const s = this.song!;
    const sc = SCALES[s.scale] ?? SCALES.major;
    const o = Math.floor(degree / sc.length);
    return s.root + sc[((degree % sc.length) + sc.length) % sc.length] + 12 * (o + octave);
  }

  private playStep(t: number, st: number, bar: number, dur: number, barCount: number): void {
    const s = this.song!;
    const deg = s.progression[bar];
    const fast = s.bpm >= 124;
    // Drums
    if (st === 0 || st === 8 || (fast && (st === 4 || st === 12)) || (!fast && st === 10)) this.kick(t);
    if (st === 4 || st === 12) this.snare(t);
    if (st % 2 === 0 || (fast && st % 4 === 3)) this.hat(t, st % 4 === 2 ? 0.07 : 0.035);
    // Bass
    const bassSteps = [0, 3, 6, 8, 11, 14];
    if (bassSteps.includes(st)) {
      const n = this.scaleNote(deg, -2) + (st === 6 || st === 14 ? 12 : 0);
      this.tone(t, midiHz(n), dur * 1.6, 'triangle', 0.32, this.musicBus, 900);
    }
    // Chord stabs on the off-beats
    if (st === 2 || st === 6 || st === 10 || st === 14) {
      for (const k of [0, 2, 4]) this.tone(t, midiHz(this.scaleNote(deg + k, 0)), dur * 1.2, 'sawtooth', 0.045, this.musicBus, 1800);
    }
    // Lead: plays every other loop so the music breathes.
    if (barCount % 4 >= 2) {
      const idx = (barCount % 2) * 16 + st;
      const m = this.melody[idx];
      if (m !== null && m !== undefined) this.tone(t, midiHz(this.scaleNote(deg + m, 1)), dur * 1.8, s.lead, 0.07, this.musicBus, 3200);
    }
  }

  // ---------------------------------------------------------------------------
  // Building blocks
  // ---------------------------------------------------------------------------

  private tone(
    t: number, freq: number, dur: number, type: OscillatorType, vol: number, bus: GainNode,
    cutoff = 8000, endFreq?: number,
  ): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noiseHit(t: number, dur: number, vol: number, bus: GainNode, type: BiquadFilterType, freq: number, endFreq?: number, q = 1): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  private kick(t: number): void {
    this.tone(t, 150, 0.22, 'sine', 0.55, this.musicBus, 8000, 45);
  }
  private snare(t: number): void {
    this.noiseHit(t, 0.14, 0.22, this.musicBus, 'highpass', 1500);
    this.tone(t, 220, 0.08, 'triangle', 0.12, this.musicBus);
  }
  private hat(t: number, vol: number): void {
    this.noiseHit(t, 0.04, vol, this.musicBus, 'highpass', 7000);
  }

  private get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }
  private get now(): number {
    return this.ctx!.currentTime;
  }

  // ---------------------------------------------------------------------------
  // Sound effects
  // ---------------------------------------------------------------------------

  hop(): void {
    if (!this.ready) return;
    const f = 520 + Math.random() * 120;
    this.tone(this.now, f, 0.07, 'sine', 0.14, this.sfxBus, 6000, f * 1.6);
    this.noiseHit(this.now, 0.03, 0.05, this.sfxBus, 'bandpass', 2500);
  }

  ding(streak = 0): void {
    if (!this.ready) return;
    const base = 76 + Math.min(streak, 6);
    this.tone(this.now, midiHz(base), 0.35, 'sine', 0.3, this.sfxBus);
    this.tone(this.now + 0.07, midiHz(base + 7), 0.45, 'sine', 0.25, this.sfxBus);
    this.tone(this.now + 0.07, midiHz(base + 19), 0.25, 'triangle', 0.06, this.sfxBus);
  }

  bonk(): void {
    if (!this.ready) return;
    const t = this.now;
    this.tone(t, 320, 0.28, 'square', 0.2, this.sfxBus, 1800, 70);
    this.noiseHit(t, 0.12, 0.35, this.sfxBus, 'lowpass', 900);
    this.tone(t + 0.12, 600, 0.4, 'sine', 0.12, this.sfxBus, 4000, 1200);
  }

  splash(): void {
    if (!this.ready) return;
    this.noiseHit(this.now, 0.6, 0.4, this.sfxBus, 'lowpass', 3000, 300);
    this.tone(this.now, 400, 0.25, 'sine', 0.1, this.sfxBus, 3000, 120);
  }

  horn(): void {
    if (!this.ready) return;
    const t = this.now;
    this.tone(t, 392, 0.32, 'square', 0.07, this.sfxBus, 1600);
    this.tone(t, 494, 0.32, 'square', 0.07, this.sfxBus, 1600);
  }

  whoosh(pan = 0): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.sfxBus);
    const t = this.now;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(2200, t + 0.15);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.45, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    src.connect(f).connect(g).connect(p);
    src.start(t);
    src.stop(t + 0.5);
  }

  jingle(): void {
    if (!this.ready) return;
    const t = this.now;
    [72, 76, 79, 84].forEach((n, i) => this.tone(t + i * 0.1, midiHz(n), 0.3, 'square', 0.12, this.sfxBus, 4000));
    [72, 76, 79, 84].forEach((n) => this.tone(t + 0.45, midiHz(n), 0.8, 'triangle', 0.1, this.sfxBus));
  }

  star(i: number): void {
    if (!this.ready) return;
    this.tone(this.now, midiHz(79 + i * 4), 0.3, 'triangle', 0.2, this.sfxBus);
    this.tone(this.now + 0.05, midiHz(91 + i * 4), 0.2, 'sine', 0.08, this.sfxBus);
  }

  click(): void {
    if (!this.ready) return;
    this.tone(this.now, 900, 0.04, 'triangle', 0.12, this.sfxBus);
  }

  buy(): void {
    if (!this.ready) return;
    this.tone(this.now, midiHz(83), 0.12, 'square', 0.1, this.sfxBus, 5000);
    this.tone(this.now + 0.08, midiHz(88), 0.35, 'square', 0.1, this.sfxBus, 5000);
  }

  error(): void {
    if (!this.ready) return;
    this.tone(this.now, 160, 0.25, 'sawtooth', 0.12, this.sfxBus, 900);
  }

  key(): void {
    if (!this.ready) return;
    [84, 88, 91, 96].forEach((n, i) => this.tone(this.now + i * 0.05, midiHz(n), 0.25, 'sine', 0.14, this.sfxBus));
  }

  gate(): void {
    if (!this.ready) return;
    this.tone(this.now, 180, 0.3, 'square', 0.12, this.sfxBus, 1200, 90);
    this.noiseHit(this.now, 0.1, 0.2, this.sfxBus, 'bandpass', 3000, undefined, 4);
  }

  button(): void {
    if (!this.ready) return;
    this.tone(this.now, 880, 0.1, 'square', 0.1, this.sfxBus, 4000);
    this.tone(this.now + 0.14, 880, 0.1, 'square', 0.1, this.sfxBus, 4000);
  }

  shield(): void {
    if (!this.ready) return;
    this.tone(this.now, 300, 0.4, 'sine', 0.25, this.sfxBus, 6000, 900);
    this.noiseHit(this.now, 0.3, 0.15, this.sfxBus, 'highpass', 3000);
  }

  hint(): void {
    if (!this.ready) return;
    [79, 83, 86].forEach((n, i) => this.tone(this.now + i * 0.06, midiHz(n), 0.4, 'sine', 0.12, this.sfxBus));
  }

  gem(kind: 'heart' | 'diamond'): void {
    if (!this.ready) return;
    const notes = kind === 'diamond' ? [88, 91, 95, 100, 103] : [79, 84, 88];
    notes.forEach((n, i) => this.tone(this.now + i * 0.045, midiHz(n), 0.3, kind === 'diamond' ? 'triangle' : 'sine', 0.16, this.sfxBus));
    if (kind === 'diamond') this.noiseHit(this.now, 0.25, 0.05, this.sfxBus, 'highpass', 8000);
  }

  achievement(): void {
    if (!this.ready) return;
    [72, 79, 84, 88].forEach((n, i) => this.tone(this.now + i * 0.09, midiHz(n), 0.5, 'triangle', 0.14, this.sfxBus));
  }

  slowmo(): void {
    if (!this.ready) return;
    this.tone(this.now, 600, 0.6, 'sine', 0.18, this.sfxBus, 4000, 150);
  }

  moo(): void {
    if (!this.ready) return;
    const t = this.now;
    this.tone(t, 135, 0.35, 'sawtooth', 0.2, this.sfxBus, 650, 185);
    this.tone(t + 0.3, 185, 0.75, 'sawtooth', 0.2, this.sfxBus, 650, 105);
  }

  snort(): void {
    if (!this.ready) return;
    this.noiseHit(this.now, 0.2, 0.3, this.sfxBus, 'bandpass', 1400, 450, 2);
  }

  trainHorn(): void {
    if (!this.ready) return;
    const t = this.now;
    for (const f of [277, 349, 415]) {
      this.tone(t, f, 0.9, 'sawtooth', 0.05, this.sfxBus, 1400);
      this.tone(t + 1.05, f, 0.45, 'sawtooth', 0.05, this.sfxBus, 1400);
    }
  }

  /** Level crossing bell: a few quick dings. */
  bell(): void {
    if (!this.ready) return;
    for (let i = 0; i < 5; i++) {
      const t = this.now + i * 0.32;
      this.tone(t, 1480, 0.28, 'triangle', 0.09, this.sfxBus);
      this.tone(t, 2960, 0.12, 'sine', 0.03, this.sfxBus);
    }
  }

  /** Rooftop "ta-da" at the end of the finish climb. */
  fanfare(): void {
    if (!this.ready) return;
    const t = this.now;
    [67, 72, 76].forEach((n, i) => this.tone(t + i * 0.09, midiHz(n), 0.16, 'square', 0.1, this.sfxBus, 4000));
    [79, 84, 88].forEach((n) => this.tone(t + 0.3, midiHz(n), 0.9, 'triangle', 0.11, this.sfxBus));
  }
}
