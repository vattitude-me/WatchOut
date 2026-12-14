// Achievements are defined in config by a stat name and a goal. This service
// computes the stats and reports newly earned achievements.

import { CONFIG, type AchievementDef } from '../sim/config';
import type { Profile } from './SaveService';
import type { StoreService } from './StoreService';

export class AchievementService {
  constructor(private profile: Profile, private store: StoreService) {}

  stat(name: string): number {
    const d = this.profile.data;
    switch (name) {
      case 'worldsCleared':
        return CONFIG.worlds.filter((w) => !!d.levels[`L${w.levels[1]}`]).length;
      case 'noHitWorlds':
        return CONFIG.worlds.filter((w) => {
          for (let n = w.levels[0]; n <= w.levels[1]; n++) if (!d.levels[`L${n}`]?.noHit) return false;
          return true;
        }).length;
      case 'noHintWorld2':
        return d.levels[`L${CONFIG.worlds[1].levels[1]}`] && d.stats.hintsUsed === 0 ? 1 : 0;
      case 'stars':
        return Object.entries(d.levels).filter(([k]) => k.startsWith('L')).reduce((s, [, r]) => s + r.stars, 0);
      case 'cosmeticsOwned':
        return this.store.cosmeticsOwned();
      default:
        return (d.stats as Record<string, number>)[name] ?? 0;
    }
  }

  progress(a: AchievementDef): number {
    return Math.min(1, this.stat(a.stat) / a.goal);
  }

  isDone(a: AchievementDef): boolean {
    return this.profile.data.achievements.includes(a.id);
  }

  /** Unlocks anything newly earned and returns it, for toasts. */
  check(): AchievementDef[] {
    const out: AchievementDef[] = [];
    for (const a of CONFIG.achievements) {
      if (this.isDone(a)) continue;
      if (this.stat(a.stat) >= a.goal) {
        this.profile.data.achievements.push(a.id);
        out.push(a);
      }
    }
    if (out.length) this.profile.commit();
    return out;
  }
}
