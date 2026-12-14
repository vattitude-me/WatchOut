// Hints cost points, or use one from a hint pack if you own any.

import { CONFIG } from '../sim/config';
import type { EconomyService } from './EconomyService';
import type { Profile } from './SaveService';

export type HintKind = 'peek' | 'arrow' | 'ghost';
export const HINT_NAMES: Record<HintKind, string> = { peek: 'Peek', arrow: 'Arrow', ghost: 'Ghost Guide' };
export const HINT_DESC: Record<HintKind, string> = {
  peek: 'Zoom out to see the whole level for a few seconds.',
  arrow: 'Glowing footprints show your next safe moves.',
  ghost: 'A ghost walks the whole route from where you stand.',
};

export interface HintQuote { kind: HintKind; usePack: boolean; cost: number; affordable: boolean; owned: number }

export class HintService {
  constructor(private profile: Profile, private economy: EconomyService) {}

  quote(kind: HintKind): HintQuote {
    const owned = this.profile.data.inventory[kind];
    const cost = CONFIG.hints[kind].cost;
    return { kind, usePack: owned > 0, cost, affordable: owned > 0 || this.economy.canAfford(cost), owned };
  }

  /** Pays for a hint. Call only once the hint is known to work. */
  consume(kind: HintKind): boolean {
    const q = this.quote(kind);
    if (q.usePack) {
      this.profile.data.inventory[kind]--;
    } else if (!this.economy.spend(q.cost)) {
      return false;
    }
    this.profile.data.stats.hintsUsed++;
    this.profile.commit();
    return true;
  }
}
