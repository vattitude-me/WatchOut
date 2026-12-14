// All HTML screens and overlays. Screens are rebuilt from templates when shown;
// frame() refreshes live HUD values every animation frame.

import { CONFIG, worldForLevel, type AchievementDef, type MechanicDef, type StoreItemDef } from '../sim/config';
import type { CompleteInfo, GameManager } from '../game/GameManager';
import { HINT_DESC, HINT_NAMES, type HintKind } from '../services/HintService';
import type { Dir } from '../sim/types';
import { ICONS, MECHANIC_ART } from './icons';
import { StorePreview } from './StorePreview';
import './styles.css';

type ScreenName = 'title' | 'map' | 'hud' | 'pause' | 'complete' | 'store' | 'settings' | 'achievements' | 'daily' | 'endless';
type Back = () => void;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
};

const TAB_LABELS: Record<StoreItemDef['tab'], string> = {
  hints: 'Hints', powerups: 'Power-ups', skins: 'Skins', hats: 'Hats', trails: 'Trails', effects: 'Effects',
};

export class UIManager {
  current: ScreenName = 'title';
  private screen: HTMLElement;
  private modals: HTMLElement;
  private toasts: HTMLElement;
  private floats: HTMLElement;
  private preview: StorePreview | null = null;
  private hud: Record<string, HTMLElement> = {};
  private shownDailyPopup = false;

  constructor(private root: HTMLElement, private game: GameManager) {
    root.innerHTML = `<div class="float-layer"></div><div class="screen-layer"></div><div class="modal-layer"></div><div class="toast-layer"></div>`;
    this.screen = root.querySelector('.screen-layer')!;
    this.floats = root.querySelector('.float-layer')!;
    this.modals = root.querySelector('.modal-layer')!;
    this.toasts = root.querySelector('.toast-layer')!;
    // Global click sound for buttons.
    root.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) {
        this.game.audio.unlock();
        this.game.audio.click();
      }
    });
    game.profile.onChange(() => this.refreshPoints());
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  private set(name: ScreenName, html: string): HTMLElement {
    this.preview?.stop();
    // Re-rendering the same screen (store tabs, settings chips) keeps keyboard focus in place.
    const prev = document.activeElement as HTMLElement | null;
    const restore = name === this.current && prev && this.screen.contains(prev) ? focusSelector(prev) : null;
    this.current = name;
    this.screen.innerHTML = html;
    this.hud = {};
    const el = this.screen.firstElementChild as HTMLElement;
    if (name !== 'hud') this.autoFocus(el, restore);
    return el;
  }

  private on(el: ParentNode, act: string, fn: (b: HTMLElement) => void): void {
    el.querySelectorAll<HTMLElement>(`[data-act="${act}"]`).forEach((b) =>
      b.addEventListener('click', () => {
        fn(b);
        // In play, a focused HUD button would steal Enter/Space, so let go of focus.
        if (this.current === 'hud') b.blur();
      }),
    );
  }

  // ---------------------------------------------------------------------------
  // Keyboard navigation for every menu: arrows move, Enter/Space press, Esc goes back.
  // ---------------------------------------------------------------------------

  private focusables(container: ParentNode): HTMLElement[] {
    return [...container.querySelectorAll<HTMLElement>('button, input[type="range"], label.toggle')].filter(
      (el) => el.offsetParent !== null && !el.closest('.hidden, .dpad') && !(el as HTMLButtonElement).disabled,
    );
  }

  private autoFocus(container: HTMLElement, restore: string | null = null): void {
    const pick =
      (restore && container.querySelector<HTMLElement>(restore)) ||
      container.querySelector<HTMLElement>('[data-default]') ||
      container.querySelector<HTMLElement>('.btn.primary:not(.hidden)') ||
      this.focusables(container)[0];
    pick?.focus({ preventScroll: false });
  }

  private onKey(e: KeyboardEvent): void {
    const modal = this.modals.lastElementChild as HTMLElement | null;
    if (!modal && (this.current === 'hud' || this.game.input.enabled)) return;
    const container = modal ?? this.screen;
    const active = document.activeElement as HTMLElement | null;
    const dirs: Record<string, 'up' | 'down' | 'left' | 'right'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
    const dir = dirs[e.code];
    if (dir) {
      // Sliders keep left/right for changing their value.
      if (active instanceof HTMLInputElement && active.type === 'range' && (dir === 'left' || dir === 'right')) return;
      e.preventDefault();
      this.moveFocus(container, dir);
      return;
    }
    if (e.code === 'Escape') {
      if (!modal && this.current === 'pause') return; // GameManager resumes
      const back = container.querySelector<HTMLElement>('[data-esc], [data-act="back"], [data-act="close"], [data-act="no"]');
      if (back) {
        e.preventDefault();
        back.click();
      }
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') {
      if (active?.matches('label.toggle')) {
        e.preventDefault();
        active.querySelector('input')?.click();
        return;
      }
      // Nothing focused yet: Enter presses the main button.
      if (!active || !container.contains(active)) {
        e.preventDefault();
        const main = container.querySelector<HTMLElement>('[data-default], .btn.primary:not(.hidden)');
        if (main) main.click();
        else this.autoFocus(container);
      }
    }
  }

  private moveFocus(container: HTMLElement, dir: 'up' | 'down' | 'left' | 'right'): void {
    const items = this.focusables(container);
    const cur = document.activeElement as HTMLElement | null;
    if (!cur || !items.includes(cur)) {
      this.autoFocus(container);
      return;
    }
    const a = cur.getBoundingClientRect();
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const el of items) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const dx = b.left + b.width / 2 - ax;
      const dy = b.top + b.height / 2 - ay;
      const primary = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
      const secondary = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
      if (primary <= 4) continue;
      const score = primary + secondary * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (best) {
      best.focus();
      this.game.audio.click();
    }
  }

  private pointsPill(): string {
    return `<div class="pill points" title="Points">${ICONS.coin}<span data-points>${this.game.economy.points}</span></div>`;
  }

  private refreshPoints(): void {
    const p = this.game.economy.points;
    this.root.querySelectorAll('[data-points]').forEach((e) => (e.textContent = String(p)));
  }

  bumpPoints(): void {
    this.root.querySelectorAll('.pill.points').forEach((e) => {
      e.classList.remove('bump');
      void (e as HTMLElement).offsetWidth;
      e.classList.add('bump');
    });
  }

  // ---------------------------------------------------------------------------
  // Title
  // ---------------------------------------------------------------------------

  showTitle(): void {
    const g = this.game;
    const d = g.profile.data;
    const cont = Math.min(d.unlocked, CONFIG.levelCount);
    const el = this.set('title', `
      <div class="screen title">
        <div class="topbar"><div></div>${this.pointsPill()}</div>
        <div class="logo" aria-label="Watch out">
          <div class="logo-sign"><svg viewBox="0 0 100 90"><path d="M50 6 95 84H5Z" fill="#F0B400" stroke="#1B2A4A" stroke-width="7" stroke-linejoin="round"/><rect x="45" y="32" width="10" height="28" rx="5" fill="#1B2A4A"/><circle cx="50" cy="70" r="6" fill="#1B2A4A"/></svg></div>
          <h1><span>WATCH</span><span>OUT!</span></h1>
        </div>
        <div class="menu">
          <button class="btn big primary" data-act="play">${ICONS.play}<span>${d.levels.L1 ? `Level ${cont}` : 'Play'}</span><kbd>Enter</kbd></button>
          <div class="row">
            <button class="btn" data-act="map">${ICONS.map}<span>Levels</span></button>
            <button class="btn" data-act="daily">${ICONS.calendar}<span>Daily</span>${g.daily.canClaim() ? '<i class="dot"></i>' : ''}</button>
            <button class="btn ${g.endlessUnlocked ? '' : 'locked'}" data-act="endless">${g.endlessUnlocked ? ICONS.infinity : ICONS.lock}<span>Endless</span></button>
          </div>
          <div class="row">
            <button class="btn icon-label" data-act="store">${ICONS.cart}<span>Store</span></button>
            <button class="btn icon-label" data-act="ach">${ICONS.trophy}<span>Awards</span></button>
            <button class="btn icon-label" data-act="settings">${ICONS.gear}<span>Settings</span></button>
          </div>
        </div>
      </div>`);
    this.on(el, 'play', () => g.playLevel(cont));
    this.on(el, 'map', () => g.toMap());
    this.on(el, 'daily', () => this.showDaily(() => this.showTitle()));
    this.on(el, 'endless', () => {
      if (g.endlessUnlocked) g.playEndless();
      else this.toast(`Endless mode unlocks after you clear level ${CONFIG.endless.unlockLevel}.`);
    });
    this.on(el, 'store', () => this.showStore('hints', () => this.showTitle()));
    this.on(el, 'ach', () => this.showAchievements(() => this.showTitle()));
    this.on(el, 'settings', () => this.showSettings(() => this.showTitle()));
    if (!this.shownDailyPopup && g.daily.canClaim() && d.levels.L1) {
      this.shownDailyPopup = true;
      window.setTimeout(() => this.showDaily(() => this.showTitle()), 400);
    }
  }

  // ---------------------------------------------------------------------------
  // World map
  // ---------------------------------------------------------------------------

  showMap(): void {
    const g = this.game;
    const d = g.profile.data;
    let html = `<div class="screen map">
      <div class="topbar"><button class="btn icon" data-act="back" aria-label="Back">${ICONS.back}</button><h2>Levels</h2>${this.pointsPill()}</div>
      <div class="map-scroll">
        <div class="map-extras">
          <button class="card extra daily" data-act="daily">${ICONS.calendar}<div><b>Daily Challenge</b><small>${g.daily.bestToday() !== undefined ? `Best today ${fmtTime(g.daily.bestToday()!)}` : 'New level every day'}</small></div></button>
          <button class="card extra endless ${g.endlessUnlocked ? '' : 'locked'}" data-act="endless">${g.endlessUnlocked ? ICONS.infinity : ICONS.lock}<div><b>Endless</b><small>${g.endlessUnlocked ? `Best ${d.stats.endlessBest}` : `Clear level ${CONFIG.endless.unlockLevel}`}</small></div></button>
        </div>`;
    for (const w of CONFIG.worlds) {
      let stars = 0;
      for (let n = w.levels[0]; n <= w.levels[1]; n++) stars += d.levels[`L${n}`]?.stars ?? 0;
      const total = (w.levels[1] - w.levels[0] + 1) * 3;
      const locked = d.unlocked < w.levels[0];
      html += `<section class="world w${w.id} ${locked ? 'locked' : ''}">
        <header><span class="wnum">World ${w.id}</span><h3>${esc(w.name)}</h3><span class="wstars">${ICONS.star}${stars}/${total}</span></header>
        <div class="nodes">`;
      for (let n = w.levels[0]; n <= w.levels[1]; n++) {
        const rec = d.levels[`L${n}`];
        const isLocked = n > d.unlocked;
        const isCurrent = n === d.unlocked && !rec;
        html += `<button class="node ${isLocked ? 'locked' : rec ? 'done' : ''} ${isCurrent ? 'current' : ''}" data-act="level" data-n="${n}" ${isLocked ? 'aria-disabled="true"' : ''}>
          <span class="num">${isLocked ? ICONS.lock : n}</span>
          <span class="stars">${[1, 2, 3].map((i) => `<i class="${rec && rec.stars >= i ? 'on' : ''}">${ICONS.star}</i>`).join('')}</span>
        </button>`;
      }
      html += `</div></section>`;
    }
    html += `</div></div>`;
    const el = this.set('map', html);
    this.on(el, 'back', () => g.toTitle());
    this.on(el, 'daily', () => this.showDaily(() => this.showMap()));
    this.on(el, 'endless', () => (g.endlessUnlocked ? g.playEndless() : this.toast(`Endless mode unlocks after you clear level ${CONFIG.endless.unlockLevel}.`)));
    this.on(el, 'level', (b) => {
      const n = Number(b.dataset.n);
      if (n <= d.unlocked) g.playLevel(n);
      else this.toast('Clear the level before this one to unlock it.');
    });
    const cur = el.querySelector('.node.current') ?? [...el.querySelectorAll('.node.done')].pop();
    (cur as HTMLElement | null)?.focus();
    cur?.scrollIntoView({ block: 'center' });
  }

  // ---------------------------------------------------------------------------
  // HUD
  // ---------------------------------------------------------------------------

  showHUD(tutorial: boolean): void {
    const g = this.game;
    const s = g.session!;
    const lvl = s.level;
    const mode = g.mode!;
    const world = mode.kind === 'endless' ? null : worldForLevel(lvl.number);
    const label = mode.kind === 'campaign' ? `Level ${lvl.number}` : mode.kind === 'daily' ? 'Daily Challenge' : 'Endless';
    const sub = mode.kind === 'endless' ? 'Score' : world ? world.name : '';
    const roads = mode.kind === 'endless' ? '' : Array.from({ length: lvl.roadCount }, (_, i) => `<i data-road="${i}"></i>`).join('');
    const touch = matchMedia('(pointer: coarse)').matches;
    const twist = lvl.featured !== 'cars' && mode.kind !== 'endless' ? CONFIG.roadThemes.intro[lvl.featured] : null;
    const el = this.set('hud', `
      <div class="screen hud ${this.dpadVisible() ? 'dpad-on' : ''}">
        <div class="hud-top">
          <button class="btn icon small" data-act="pause" aria-label="Pause">${ICONS.pause}<kbd>P</kbd></button>
          <div class="hud-level"><small>${esc(sub)}</small><b>${label}</b>${mode.kind === 'endless' ? '<div class="endless-score" data-score>0</div>' : `<div class="roads">${roads}</div>`}</div>
          <div class="hud-right">
            ${this.pointsPill()}
            <div class="pill timer" data-timer>0:00</div>
            ${lvl.gems.length && mode.kind !== 'endless' ? `<div class="pill gems" title="Hearts and diamonds">${ICONS.diamond}<span data-gems>0/${lvl.gems.length}</span></div>` : ''}
          </div>
        </div>
        <div class="hud-status">
          ${lvl.hasKey ? `<div class="status key" data-key title="Key">${ICONS.key}</div>` : ''}
          <div class="status shield hidden" data-shield>${ICONS.shield}</div>
          <div class="status slowmo hidden" data-slowmo>${ICONS.slowmo}</div>
        </div>
        <div class="hud-mid">
          <button class="btn icon small" data-act="restart" aria-label="Restart">${ICONS.restart}<kbd>R</kbd></button>
          <button class="btn small primary next-btn hidden" data-act="next" data-next>${ICONS.next}<span>Next</span><kbd>N</kbd></button>
        </div>
        <div class="hud-actions">
          <button class="btn round pu ${g.powerupUnlocked('slowmo') ? '' : 'hidden'}" data-act="slowmo" aria-label="Slow-Mo">${ICONS.slowmo}<span class="badge" data-inv="slowmo"></span><kbd>1</kbd></button>
          <button class="btn round pu ${g.powerupUnlocked('shield') ? '' : 'hidden'}" data-act="shield" aria-label="Shield">${ICONS.shield}<span class="badge" data-inv="shield"></span><kbd>2</kbd></button>
          <button class="btn round hint" data-act="hint" data-hint aria-label="Hint">${ICONS.bulb}<kbd>H</kbd></button>
        </div>
        <div class="dpad ${this.dpadVisible() ? '' : 'hidden'}">
          <button data-dir="up" aria-label="Up">${ICONS.arrowUp}</button>
          <button data-dir="left" aria-label="Left">${ICONS.arrowLeft}</button>
          <button data-dir="right" aria-label="Right">${ICONS.arrowRight}</button>
          <button data-dir="down" aria-label="Down">${ICONS.arrowDown}</button>
        </div>
        ${twist && !tutorial ? `<div class="twist" aria-live="polite"><b>${esc(twist.title)}</b><span>${esc(twist.tip)}</span></div>` : ''}
        ${tutorial ? `<div class="tutorial ${touch ? 'touch' : 'keys'}">${touch ? `<div class="swipe-hand">${ICONS.hand}</div>` : `<div class="keys-art"><span class="k up">${ICONS.arrowUp}</span><span class="k">${ICONS.arrowLeft}</span><span class="k">${ICONS.arrowDown}</span><span class="k">${ICONS.arrowRight}</span></div>`}</div>` : ''}
      </div>`);
    this.on(el, 'pause', () => g.pause());
    this.on(el, 'restart', () => g.restart());
    this.on(el, 'next', () => g.next());
    this.on(el, 'hint', () => this.openHints());
    this.on(el, 'slowmo', () => g.usePowerup('slowmo'));
    this.on(el, 'shield', () => g.usePowerup('shield'));
    el.querySelectorAll<HTMLElement>('.dpad button').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        g.input.press(b.dataset.dir as Dir);
      });
    });
    for (const key of ['timer', 'score', 'key', 'shield', 'slowmo', 'hint', 'next', 'gems']) {
      const e = el.querySelector<HTMLElement>(`[data-${key}]`);
      if (e) this.hud[key] = e;
    }
  }

  hideTutorial(): void {
    this.root.querySelector('.tutorial')?.classList.add('gone');
  }

  private dpadVisible(): boolean {
    const m = this.game.profile.data.settings.dpad;
    return m === 'on';
  }

  applyDpad(): void {
    this.root.querySelector('.dpad')?.classList.toggle('hidden', !this.dpadVisible());
    this.root.querySelector('.screen.hud')?.classList.toggle('dpad-on', this.dpadVisible());
  }

  frame(_dt: number): void {
    if (this.current !== 'hud') return;
    const g = this.game;
    const s = g.session;
    if (!s) return;
    const h = this.hud;
    if (h.timer) h.timer.textContent = fmtTime(s.elapsed);
    if (h.score) h.score.textContent = String(s.crossings);
    if (h.gems) h.gems.textContent = `${s.gotGems.size}/${s.level.gems.length}`;
    h.key?.classList.toggle('on', s.hasKey);
    h.shield?.classList.toggle('hidden', !s.shield);
    h.slowmo?.classList.toggle('hidden', s.slowmo <= 0);
    h.hint?.classList.toggle('pulse', s.hits >= CONFIG.hints.pulseAfterFails && !s.arrowActive && !s.ghostActive);
    h.next?.classList.toggle('hidden', g.nextLevel === null);
    this.root.querySelectorAll<HTMLElement>('[data-road]').forEach((e) => e.classList.toggle('on', Number(e.dataset.road) < s.maxZone));
    const inv = g.profile.data.inventory;
    this.root.querySelectorAll<HTMLElement>('[data-inv]').forEach((e) => {
      const n = inv[e.dataset.inv as 'shield' | 'slowmo'];
      e.textContent = String(n);
      e.parentElement!.classList.toggle('empty', n <= 0);
    });
  }

  // ---------------------------------------------------------------------------
  // Pause, complete, endless
  // ---------------------------------------------------------------------------

  showPause(): void {
    const g = this.game;
    const el = this.set('pause', `
      <div class="screen overlay">
        <div class="card panel">
          <h2>Paused</h2>
          <button class="btn big primary" data-act="resume">${ICONS.play}<span>Resume</span><kbd>Esc</kbd></button>
          <button class="btn" data-act="restart">${ICONS.restart}<span>Restart</span><kbd>R</kbd></button>
          <div class="row">
            <button class="btn" data-act="store">${ICONS.cart}<span>Store</span></button>
            <button class="btn" data-act="settings">${ICONS.gear}<span>Settings</span></button>
          </div>
          <div class="row">
            <button class="btn" data-act="map">${ICONS.map}<span>Levels</span></button>
            <button class="btn" data-act="title"><span>Title</span></button>
          </div>
        </div>
      </div>`);
    this.on(el, 'resume', () => g.resume());
    this.on(el, 'restart', () => g.restart());
    this.on(el, 'map', () => g.toMap());
    this.on(el, 'title', () => g.toTitle());
    this.on(el, 'settings', () => this.showSettings(() => this.showPause()));
    this.on(el, 'store', () => this.showStore('hints', () => this.showPause()));
  }

  showComplete(info: CompleteInfo): void {
    const g = this.game;
    const r = info.result;
    const daily = info.mode.kind === 'daily';
    const title = daily ? 'Daily Challenge clear!' : r.stars === 3 ? 'Perfect!' : r.stars === 2 ? 'Great run!' : 'Level clear!';
    const el = this.set('complete', `
      <div class="screen overlay">
        <div class="card panel complete">
          <h2>${title}</h2>
          ${daily ? '' : `<div class="big-stars">${[1, 2, 3].map((i) => `<i class="${r.stars >= i ? 'on' : ''}" style="animation-delay:${0.25 + i * 0.25}s">${ICONS.star}</i>`).join('')}</div>`}
          <div class="stats">
            <div><small>Time</small><b>${fmtTime(r.time)}</b>${daily ? '' : `<em>Target ${fmtTime(r.level.parTime)}</em>`}</div>
            <div><small>Hits</small><b>${r.hits}</b></div>
            <div><small>Points</small><b class="earned">+${info.pointsEarned}</b>${info.starBonus ? `<em>${daily ? 'Daily bonus' : 'Star bonus'} +${info.starBonus}</em>` : ''}</div>
            ${r.gemTotal ? `<div><small>Gems</small><b class="gem-count">${ICONS.diamond}${r.gems}/${r.gemTotal}</b></div>` : ''}
          </div>
          ${info.bestTime !== undefined ? `<p class="best">Best time ${fmtTime(info.bestTime)}</p>` : ''}
          ${info.hasNext ? `<button class="btn big primary" data-act="next">${ICONS.next}<span>Next Level</span><kbd>Enter</kbd></button>` : ''}
          <div class="row">
            <button class="btn" data-act="replay">${ICONS.restart}<span>Replay</span><kbd>R</kbd></button>
            <button class="btn" data-act="map" data-esc>${ICONS.map}<span>Levels</span><kbd>Esc</kbd></button>
          </div>
        </div>
      </div>`);
    if (!daily) {
      for (let i = 1; i <= r.stars; i++) window.setTimeout(() => g.audio.star(i), 250 + i * 250);
    }
    this.on(el, 'next', () => g.next());
    this.on(el, 'replay', () => g.restart());
    this.on(el, 'map', () => g.toMap());
  }

  showEndlessOver(score: number, best: number, isBest: boolean, points: number): void {
    const g = this.game;
    const el = this.set('endless', `
      <div class="screen overlay">
        <div class="card panel complete">
          <h2>${isBest ? 'New best!' : 'Run over'}</h2>
          <div class="endless-big">${score}</div>
          <p class="sub">roads crossed in a row</p>
          <div class="stats">
            <div><small>Best</small><b>${best}</b></div>
            <div><small>Points</small><b class="earned">+${points}</b></div>
          </div>
          <button class="btn big primary" data-act="retry">${ICONS.restart}<span>Go again</span><kbd>Enter</kbd></button>
          <div class="row">
            <button class="btn" data-act="map" data-esc>${ICONS.map}<span>Levels</span><kbd>Esc</kbd></button>
            <button class="btn" data-act="title"><span>Title</span></button>
          </div>
        </div>
      </div>`);
    this.on(el, 'retry', () => g.playEndless());
    this.on(el, 'map', () => g.toMap());
    this.on(el, 'title', () => g.toTitle());
  }

  // ---------------------------------------------------------------------------
  // Hints
  // ---------------------------------------------------------------------------

  openHints(): void {
    const g = this.game;
    const s = g.session;
    if (!s || s.complete || s.over || this.modals.querySelector('.hint-menu')) return;
    const wasPaused = g.paused;
    g.paused = true;
    g.input.enabled = false;
    const icon: Record<HintKind, string> = { peek: ICONS.eye, arrow: ICONS.feet, ghost: ICONS.ghost };
    const kinds: HintKind[] = ['peek', 'arrow', 'ghost'];
    const m = this.modal(`
      <div class="card panel hint-menu">
        <button class="btn icon close" data-act="close" aria-label="Close">${ICONS.close}</button>
        <h2>Need a hint?</h2>
        <p class="sub">${ICONS.coin} You have <b data-points>${g.economy.points}</b> points</p>
        ${kinds.map((k) => {
          const q = g.hints.quote(k);
          return `<button class="hint-opt ${q.affordable ? '' : 'poor'}" data-act="pick" data-kind="${k}">
            <span class="hi">${icon[k]}</span>
            <span class="ht"><b>${HINT_NAMES[k]}</b><small>${HINT_DESC[k]}</small></span>
            <span class="hp">${q.usePack ? `<em>${q.owned} owned</em>` : `${ICONS.coin}${q.cost}`}</span>
          </button>`;
        }).join('')}
      </div>`);
    (m.querySelector<HTMLElement>('.hint-opt:not(.poor)') ?? m.querySelector<HTMLElement>('.hint-opt'))?.focus();
    const close = () => {
      m.remove();
      if (!wasPaused && g.playing) {
        g.paused = false;
        g.input.enabled = !g.session?.complete;
      }
    };
    this.on(m, 'close', close);
    this.on(m, 'pick', async (b) => {
      const kind = b.dataset.kind as HintKind;
      const q = g.hints.quote(kind);
      if (!q.affordable) {
        g.audio.error();
        this.toast(`${HINT_NAMES[kind]} costs ${q.cost} points. Cross more roads or visit the store.`);
        return;
      }
      m.classList.add('hidden');
      const ok = await this.confirm(
        `Use ${HINT_NAMES[kind]}?`,
        q.usePack ? `This uses 1 of your ${q.owned} ${HINT_NAMES[kind]} hints.` : `This costs ${q.cost} points. You have ${g.economy.points}.`,
        q.usePack ? 'Use it' : `Spend ${q.cost}`,
      );
      close();
      if (ok) g.useHint(kind);
    });
  }

  // ---------------------------------------------------------------------------
  // Store
  // ---------------------------------------------------------------------------

  showStore(tab: StoreItemDef['tab'], back: Back, previewId?: string): void {
    const g = this.game;
    const st = g.store;
    const tabs = Object.keys(TAB_LABELS) as StoreItemDef['tab'][];
    const cosmetic = !['hints', 'powerups'].includes(tab);
    const inv = g.profile.data.inventory;
    const items = st.items(tab);
    const el = this.set('store', `
      <div class="screen store">
        <div class="topbar"><button class="btn icon" data-act="back" aria-label="Back">${ICONS.back}</button><h2>Store</h2>${this.pointsPill()}</div>
        <div class="tabs" role="tablist">${tabs.map((t) => `<button class="tab ${t === tab ? 'on' : ''}" data-act="tab" data-tab="${t}" role="tab">${TAB_LABELS[t]}</button>`).join('')}</div>
        <div class="store-body ${cosmetic ? 'with-preview' : ''}">
          ${cosmetic ? `<div class="preview"><canvas></canvas><small>Tap an item to preview it</small></div>` : `<div class="inv-row">
            ${(['peek', 'arrow', 'ghost', 'shield', 'slowmo'] as const).map((k) => `<span class="inv">${{ peek: ICONS.eye, arrow: ICONS.feet, ghost: ICONS.ghost, shield: ICONS.shield, slowmo: ICONS.slowmo }[k]}<b>${inv[k]}</b></span>`).join('')}
          </div>`}
          <div class="items">
            ${items.map((i) => this.itemCard(i)).join('')}
          </div>
        </div>
      </div>`);
    this.on(el, 'back', back);
    this.on(el, 'tab', (b) => this.showStore(b.dataset.tab as StoreItemDef['tab'], back));
    this.on(el, 'preview', (b) => this.showStore(tab, back, b.dataset.id));
    this.on(el, 'buy', async (b) => {
      const it = st.item(b.dataset.id!)!;
      if (!st.isUnlocked(it)) {
        this.toast(`Unlocks after level ${it.unlockLevel}.`);
        return;
      }
      if (!g.economy.canAfford(it.price)) {
        g.audio.error();
        this.toast(`You need ${it.price - g.economy.points} more points.`);
        return;
      }
      const ok = await this.confirm(`Buy ${it.name}?`, `This costs ${it.price} points. You have ${g.economy.points}.`, `Buy for ${it.price}`);
      if (!ok) return;
      const res = st.buy(it.id);
      if (res === 'ok') {
        g.audio.buy();
        this.toast(`${it.name} is yours.`);
        g.refreshLook();
        g.checkAchievements();
      } else if (res === 'poor') {
        g.audio.error();
        this.toast('Not enough points.');
      }
      this.showStore(tab, back, cosmetic ? it.id : undefined);
    });
    this.on(el, 'equip', (b) => {
      st.equip(b.dataset.id!);
      g.refreshLook();
      this.showStore(tab, back, b.dataset.id);
    });

    if (cosmetic) {
      const canvas = el.querySelector('canvas')!;
      if (!this.preview) this.preview = new StorePreview(canvas);
      else {
        canvas.replaceWith(this.preview.canvas);
      }
      const e = { ...g.profile.data.equipped };
      const pi = previewId ? st.item(previewId) : undefined;
      if (pi?.slot) e[pi.slot] = pi.id;
      const fx = pi?.slot === 'trail' || pi?.slot === 'hitFx' || pi?.slot === 'celebFx' ? pi.id : tab === 'trails' ? e.trail : '';
      this.preview.setLook(e.skin, e.hat, fx === 'trail_none' ? '' : fx);
      this.preview.start();
      if (previewId) el.querySelector(`[data-card="${previewId}"]`)?.classList.add('previewing');
    }
  }

  private itemCard(i: StoreItemDef): string {
    const st = this.game.store;
    const owned = st.isOwned(i);
    const equipped = st.isEquipped(i);
    const unlocked = st.isUnlocked(i);
    const icon = itemIcon(i);
    let action: string;
    if (!unlocked) action = `<button class="btn small locked" data-act="buy" data-id="${i.id}">${ICONS.lock}<span>Level ${i.unlockLevel}</span></button>`;
    else if (equipped) action = `<span class="owned-tag on">${ICONS.check}Equipped</span>`;
    else if (owned) action = `<button class="btn small" data-act="equip" data-id="${i.id}">Equip</button>`;
    else action = `<button class="btn small primary" data-act="buy" data-id="${i.id}">${ICONS.coin}<span>${i.price}</span></button>`;
    const previewable = !!i.slot;
    return `<div class="card item ${owned ? 'owned' : ''} ${unlocked ? '' : 'is-locked'}" data-card="${i.id}">
      <${previewable ? `button class="item-face" data-act="preview" data-id="${i.id}"` : 'div class="item-face"'}>${icon}</${previewable ? 'button' : 'div'}>
      <b>${esc(i.name)}</b>
      ${i.desc ? `<small>${esc(i.desc)}</small>` : ''}
      ${owned && !equipped ? '<span class="owned-tag">Owned</span>' : ''}
      ${action}
    </div>`;
  }

  // ---------------------------------------------------------------------------
  // Settings, achievements, daily
  // ---------------------------------------------------------------------------

  showSettings(back: Back): void {
    const g = this.game;
    const s = g.profile.data.settings;
    const el = this.set('settings', `
      <div class="screen page">
        <div class="topbar"><button class="btn icon" data-act="back" aria-label="Back">${ICONS.back}</button><h2>Settings</h2><div></div></div>
        <div class="card panel settings">
          <label class="slider">${ICONS.music}<span>Music</span><input type="range" min="0" max="1" step="0.05" value="${s.music}" data-set="music"></label>
          <label class="slider">${ICONS.bulb}<span>Sound effects</span><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-set="sfx"></label>
          <label class="toggle" tabindex="0"><span>Colorblind-friendly colors</span><input type="checkbox" ${s.colorblind ? 'checked' : ''} data-set="colorblind"><i></i></label>
          <label class="toggle" tabindex="0"><span>Reduced motion</span><input type="checkbox" ${s.reducedMotion ? 'checked' : ''} data-set="reducedMotion"><i></i></label>
          <div class="choice"><span>On-screen arrows</span>${(['off', 'on'] as const).map((v) => `<button class="chip ${s.dpad === v ? 'on' : ''}" data-act="dpad" data-v="${v}">${v === 'on' ? 'On' : 'Off'}</button>`).join('')}</div>
          <div class="choice"><span>Graphics</span>${(['high', 'low'] as const).map((v) => `<button class="chip ${s.quality === v ? 'on' : ''}" data-act="quality" data-v="${v}">${v === 'high' ? 'High' : 'Fast'}</button>`).join('')}</div>
          <p class="fine">Swipe in any direction to move, or tap to step forward. On a keyboard use the arrow keys or WASD. P or Esc pauses, R restarts, H opens hints. In menus, arrow keys pick a button, Enter presses it and Esc goes back.</p>
          <p class="fine fps" data-fps></p>
          <button class="btn danger" data-act="reset">Reset all progress</button>
        </div>
      </div>`);
    const save = () => {
      g.profile.commit();
      g.applySettings();
    };
    el.querySelectorAll<HTMLInputElement>('input[data-set]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const k = inp.dataset.set as 'music' | 'sfx' | 'colorblind' | 'reducedMotion';
        if (inp.type === 'range') (s as unknown as Record<string, number>)[k] = Number(inp.value);
        else (s as unknown as Record<string, boolean>)[k] = inp.checked;
        save();
        if (k === 'sfx') g.audio.ding();
      });
    });
    this.on(el, 'dpad', (b) => {
      s.dpad = b.dataset.v as 'on' | 'off';
      save();
      this.showSettings(back);
    });
    this.on(el, 'quality', (b) => {
      s.quality = b.dataset.v as 'high' | 'low';
      save();
      this.showSettings(back);
    });
    this.on(el, 'back', back);
    this.on(el, 'reset', async () => {
      const ok = await this.confirm('Reset everything?', 'This deletes your points, stars, purchases and achievements. It cannot be undone.', 'Reset');
      if (ok) g.resetProgress();
    });
    const fps = el.querySelector<HTMLElement>('[data-fps]')!;
    const tick = () => {
      if (!fps.isConnected) return;
      fps.textContent = `${Math.round(g.currentFps)} fps`;
      window.setTimeout(tick, 500);
    };
    tick();
  }

  showAchievements(back: Back): void {
    const g = this.game;
    const a = g.achievements;
    const el = this.set('achievements', `
      <div class="screen page">
        <div class="topbar"><button class="btn icon" data-act="back" aria-label="Back">${ICONS.back}</button><h2>Awards</h2><div class="pill">${ICONS.trophy}${g.profile.data.achievements.length}/${CONFIG.achievements.length}</div></div>
        <div class="ach-list">
          ${CONFIG.achievements.map((d) => {
            const done = a.isDone(d);
            const p = a.progress(d);
            return `<div class="card ach ${done ? 'done' : ''}">
              <span class="ai">${done ? ICONS.trophy : ICONS.lock}</span>
              <span class="at"><b>${esc(d.name)}</b><small>${esc(d.desc)}</small>
              ${done ? '' : `<span class="bar"><i style="width:${Math.round(p * 100)}%"></i></span>`}</span>
            </div>`;
          }).join('')}
        </div>
      </div>`);
    this.on(el, 'back', back);
  }

  showDaily(back: Back): void {
    const g = this.game;
    const ds = g.daily;
    const canClaim = ds.canClaim();
    const streak = ds.currentStreak();
    const next = ds.nextStreak();
    const rewards = CONFIG.economy.dailyRewards;
    const cycleStart = Math.floor((Math.max(1, canClaim ? next : streak) - 1) / rewards.length) * rewards.length;
    const el = this.set('daily', `
      <div class="screen page">
        <div class="topbar"><button class="btn icon" data-act="back" aria-label="Back">${ICONS.back}</button><h2>Daily</h2>${this.pointsPill()}</div>
        <div class="card panel daily">
          <h3>Login streak: ${streak} day${streak === 1 ? '' : 's'}</h3>
          <div class="calendar">
            ${rewards.map((r, i) => {
              const day = cycleStart + i + 1;
              const claimed = day <= streak && !(canClaim && day === next);
              const today = canClaim && day === next;
              return `<div class="day ${claimed ? 'claimed' : ''} ${today ? 'today' : ''}"><small>Day ${day}</small>${ICONS.coin}<b>+${r}</b>${claimed ? `<span class="tick">${ICONS.check}</span>` : ''}</div>`;
            }).join('')}
          </div>
          ${canClaim ? `<button class="btn big primary" data-act="claim">${ICONS.coin}<span>Claim +${ds.rewardFor(next)}</span></button>` : `<p class="sub">Come back tomorrow for day ${streak + 1}.</p>`}
        </div>
        <div class="card panel daily-challenge">
          <h3>${ICONS.calendar} Daily Challenge</h3>
          <p class="sub">The same level for everyone today. First clear gives +${CONFIG.economy.dailyChallengeBonus} points.</p>
          <p class="best">${ds.bestToday() !== undefined ? `Your best today: ${fmtTime(ds.bestToday()!)}` : 'Not cleared yet today'}</p>
          <button class="btn big" data-act="play">${ICONS.play}<span>Play today's level</span></button>
        </div>
      </div>`);
    this.on(el, 'back', back);
    this.on(el, 'claim', () => {
      const r = g.claimDaily();
      if (r) this.toast(`+${r} points. See you tomorrow.`);
      this.showDaily(back);
    });
    this.on(el, 'play', () => g.playDaily());
  }

  // ---------------------------------------------------------------------------
  // Modals, toasts, floating text
  // ---------------------------------------------------------------------------

  private modal(html: string): HTMLElement {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = html;
    this.modals.appendChild(m);
    return m;
  }

  confirm(title: string, body: string, yes: string): Promise<boolean> {
    return new Promise((resolve) => {
      const m = this.modal(`
        <div class="card panel confirm" role="dialog" aria-modal="true">
          <h2>${esc(title)}</h2>
          <p>${esc(body)}</p>
          <div class="row">
            <button class="btn" data-act="no">Cancel<kbd>Esc</kbd></button>
            <button class="btn primary" data-act="yes">${esc(yes)}<kbd>Enter</kbd></button>
          </div>
        </div>`);
      const done = (v: boolean) => {
        m.remove();
        resolve(v);
      };
      this.on(m, 'yes', () => done(true));
      this.on(m, 'no', () => done(false));
      (m.querySelector('[data-act="yes"]') as HTMLElement).focus();
    });
  }

  showMechanic(def: MechanicDef, onDone: () => void): void {
    const m = this.modal(`
      <div class="card panel mechanic">
        <span class="new-tag">New</span>
        <div class="art">${MECHANIC_ART[def.id] ?? ''}</div>
        <h2>${esc(def.name)}</h2>
        <p>${esc(def.desc)}</p>
        <button class="btn big primary" data-act="ok" data-esc>Got it<kbd>Enter</kbd></button>
      </div>`);
    const ok = m.querySelector<HTMLElement>('[data-act="ok"]')!;
    ok.focus();
    const done = () => {
      window.removeEventListener('keydown', key);
      m.remove();
      onDone();
    };
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        done();
      }
    };
    window.addEventListener('keydown', key);
    ok.addEventListener('click', done);
  }

  toast(text: string): void {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    this.toasts.appendChild(t);
    window.setTimeout(() => t.classList.add('out'), 2600);
    window.setTimeout(() => t.remove(), 3100);
  }

  achievementToast(a: AchievementDef): void {
    const t = document.createElement('div');
    t.className = 'toast ach-toast';
    t.innerHTML = `${ICONS.trophy}<span><small>Award unlocked</small><b>${esc(a.name)}</b></span>`;
    this.toasts.appendChild(t);
    window.setTimeout(() => t.classList.add('out'), 3200);
    window.setTimeout(() => t.remove(), 3700);
  }

  float(text: string, at: { x: number; y: number }, cls: string): void {
    const f = document.createElement('div');
    f.className = `float ${cls}`;
    f.textContent = text;
    f.style.left = `${at.x}px`;
    f.style.top = `${at.y}px`;
    this.floats.appendChild(f);
    window.setTimeout(() => f.remove(), 1100);
  }
}

/** A selector that finds the same control again after a screen is re-rendered. */
function focusSelector(el: HTMLElement): string | null {
  const act = el.dataset.act;
  if (!act) return null;
  let sel = `[data-act="${act}"]`;
  for (const k of ['n', 'tab', 'id', 'v', 'kind', 'set'] as const) {
    const v = el.dataset[k];
    if (v !== undefined) sel += `[data-${k}="${v}"]`;
  }
  return sel;
}

function itemIcon(i: StoreItemDef): string {
  const swatch = (bg: string, inner = '') => `<span class="swatch" style="background:${bg}">${inner}</span>`;
  switch (i.id) {
    case 'pack_peek': return swatch('#56B4E9', ICONS.eye);
    case 'pack_arrow': return swatch('#7DCE82', ICONS.feet);
    case 'pack_ghost': return swatch('#CC79A7', ICONS.ghost);
    case 'pu_shield': return swatch('#0072B2', ICONS.shield);
    case 'pu_slowmo': return swatch('#E69F00', ICONS.slowmo);
    case 'skin_kid': return swatch('linear-gradient(#5B3A29 0 22%, #F2C29B 22% 55%, #E69F00 55%)');
    case 'skin_robot': return swatch('linear-gradient(#C9D3DD 0 50%, #AAB7C4 50%)', '<i style="background:#00E5FF"></i>');
    case 'skin_chicken': return swatch('linear-gradient(#E63946 0 14%, #FFFFFF 14%)', '<i style="background:#F7B32B"></i>');
    case 'skin_astronaut': return swatch('radial-gradient(circle at 50% 40%, #2B6CB0 0 28%, #FAFAFA 29%)');
    case 'hat_none': case 'trail_none': return swatch('#E9EEF3', ICONS.close);
    case 'hat_cap': return swatch('linear-gradient(#E9EEF3 0 40%, #0072B2 40% 75%, #E9EEF3 75%)');
    case 'hat_party': return swatch('conic-gradient(from 160deg at 50% 0%, #CC79A7 0 40deg, transparent 40deg)');
    case 'hat_cone': return swatch('conic-gradient(from 160deg at 50% 0%, #FF7A1A 0 40deg, transparent 40deg)');
    case 'hat_crown': return swatch('linear-gradient(#E9EEF3 0 45%, #F4C430 45% 80%, #E9EEF3 80%)');
    case 'trail_sparkle': return swatch('radial-gradient(#FFE066 0 20%, #1B2A4A 22%)');
    case 'trail_bubbles': return swatch('radial-gradient(circle at 35% 40%, #BDE7FF 0 18%, transparent 20%), radial-gradient(circle at 65% 65%, #BDE7FF 0 14%, #2E86AB 16%)');
    case 'trail_rainbow': return swatch('linear-gradient(90deg,#FF595E,#FFCA3A,#8AC926,#1982C4,#6A4C93)');
    case 'hit_stars': return swatch('#1B2A4A', `<span style="color:#FFE066">${ICONS.star}</span>`);
    case 'hit_feathers': return swatch('#E9EEF3', `<span style="color:#9AA5B1">${ICONS.feet}</span>`);
    case 'hit_pixels': return swatch('conic-gradient(#FF595E 0 25%,#FFCA3A 0 50%,#8AC926 0 75%,#1982C4 0)');
    case 'celeb_confetti': return swatch('conic-gradient(#E4572E 0 20%,#F0B400 0 40%,#2E86AB 0 60%,#7DCE82 0 80%,#CC79A7 0)');
    case 'celeb_hearts': return swatch('#FFD6E0', '<i style="background:#FF4F79;border-radius:50% 50% 0 50%;transform:rotate(45deg)"></i>');
    case 'celeb_fireworks': return swatch('radial-gradient(#FFE066 0 12%, #FF2E88 14% 30%, #0B1026 32%)');
    default: return swatch('#E9EEF3');
  }
}
