// Loads levels: campaign levels by number, the Daily Challenge by date, and
// endless runs. Generated levels are cached for the session.

import { EndlessGenerator, generateCampaignLevel, generateDailyLevel } from '../sim/LevelGenerator';
import { hashString } from '../sim/rng';
import type { Level } from '../sim/types';

export class LevelLoader {
  private cache = new Map<string, Level>();

  campaign(n: number): Level {
    const key = `L${n}`;
    let lvl = this.cache.get(key);
    if (!lvl) {
      lvl = generateCampaignLevel(n).level;
      this.cache.set(key, lvl);
    }
    return lvl;
  }

  daily(date: string): Level {
    const key = `daily-${date}`;
    let lvl = this.cache.get(key);
    if (!lvl) {
      lvl = generateDailyLevel(date).level;
      this.cache.set(key, lvl);
    }
    return lvl;
  }

  endless(): EndlessGenerator {
    return new EndlessGenerator(hashString(`endless-${Date.now()}`));
  }
}
