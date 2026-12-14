// Persistence behind an interface. LocalStorageSaveService is the web build's
// implementation; a backend (for example Supabase) can implement the same
// interface later without touching game code.

import { CONFIG, type InventoryKey } from '../sim/config';

export interface LevelRecord { stars: number; bestTime: number; noHit: boolean; clears: number }

export interface Settings {
  music: number;
  sfx: number;
  colorblind: boolean;
  reducedMotion: boolean;
  /** On-screen arrows. Off by default: swiping is the main touch control. */
  dpad: 'on' | 'off';
  quality: 'high' | 'low';
}

export interface SaveData {
  version: number;
  points: number;
  totalEarned: number;
  unlocked: number;
  levels: Record<string, LevelRecord>;
  starBonusClaimed: Record<string, number>;
  /** Gem ids collected per level id (first pickup pays full value). */
  gems: Record<string, number[]>;
  inventory: Record<InventoryKey, number>;
  owned: string[];
  equipped: { skin: string; hat: string; trail: string; hitFx: string; celebFx: string };
  settings: Settings;
  stats: {
    crossings: number; hits: number; hintsUsed: number; nearMisses: number;
    endlessBest: number; dailyCleared: number; bestStreak: number; levelsCleared: number; gemsCollected: number;
  };
  achievements: string[];
  daily: { lastClaim: string; streak: number; best: Record<string, number> };
  seenMechanics: string[];
  seenTutorial: boolean;
}

export interface SaveService {
  load(): SaveData;
  save(data: SaveData): void;
  reset(): SaveData;
}

export const SAVE_VERSION = 1;

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    points: CONFIG.economy.startingPoints,
    totalEarned: 0,
    unlocked: 1,
    levels: {},
    starBonusClaimed: {},
    gems: {},
    inventory: { peek: 1, arrow: 0, ghost: 0, shield: 0, slowmo: 0 },
    owned: ['skin_kid', 'hat_none', 'trail_none', 'hit_stars', 'celeb_confetti'],
    equipped: { skin: 'skin_kid', hat: 'hat_none', trail: 'trail_none', hitFx: 'hit_stars', celebFx: 'celeb_confetti' },
    settings: { music: 0.6, sfx: 0.8, colorblind: false, reducedMotion: false, dpad: 'off', quality: 'high' },
    stats: { crossings: 0, hits: 0, hintsUsed: 0, nearMisses: 0, endlessBest: 0, dailyCleared: 0, bestStreak: 0, levelsCleared: 0, gemsCollected: 0 },
    achievements: [],
    daily: { lastClaim: '', streak: 0, best: {} },
    seenMechanics: [],
    seenTutorial: false,
  };
}

/** Merges stored data over defaults so new fields get sane values after updates. */
function migrate(raw: Partial<SaveData>): SaveData {
  const d = defaultSave();
  const out: SaveData = {
    ...d,
    ...raw,
    inventory: { ...d.inventory, ...(raw.inventory ?? {}) },
    equipped: { ...d.equipped, ...(raw.equipped ?? {}) },
    settings: { ...d.settings, ...(raw.settings ?? {}) },
    stats: { ...d.stats, ...(raw.stats ?? {}) },
    daily: { ...d.daily, ...(raw.daily ?? {}) },
    version: SAVE_VERSION,
  };
  // Guard against tampering or corruption: points are whole and never negative.
  out.points = Math.max(0, Math.floor(Number(out.points) || 0));
  for (const k of Object.keys(out.inventory) as InventoryKey[]) out.inventory[k] = Math.max(0, Math.floor(out.inventory[k] || 0));
  out.owned = Array.from(new Set([...d.owned, ...(out.owned ?? [])]));
  // Older saves used 'auto' (arrows on touch screens). Swipes are now the default.
  if (out.settings.dpad !== 'on') out.settings.dpad = 'off';
  return out;
}

export class LocalStorageSaveService implements SaveService {
  constructor(private key = 'watch-out-save') {}

  load(): SaveData {
    try {
      const txt = localStorage.getItem(this.key);
      if (!txt) return defaultSave();
      return migrate(JSON.parse(txt));
    } catch {
      return defaultSave();
    }
  }

  save(data: SaveData): void {
    try {
      localStorage.setItem(this.key, JSON.stringify(data));
    } catch {
      // Storage full or blocked (private mode). The game keeps running in memory.
    }
  }

  reset(): SaveData {
    try {
      localStorage.removeItem(this.key);
    } catch {
      /* ignore */
    }
    return defaultSave();
  }
}

/** Holds the live save in memory and writes it through the SaveService. */
export class Profile {
  data: SaveData;
  private listeners = new Set<() => void>();
  constructor(private service: SaveService) {
    this.data = service.load();
  }
  commit(): void {
    this.service.save(this.data);
    for (const l of this.listeners) l();
  }
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  reset(): void {
    this.data = this.service.reset();
    this.commit();
  }
}
