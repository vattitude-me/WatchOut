// Daily login streak with rising rewards, plus the local best for the Daily
// Challenge (the same seeded level for every player each day).

import { CONFIG } from '../sim/config';
import type { EconomyService } from './EconomyService';
import type { Profile } from './SaveService';

export function dateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export class DailyService {
  constructor(private profile: Profile, private economy: EconomyService) {}

  get today(): string {
    return dateKey();
  }

  private get yesterday(): string {
    return dateKey(new Date(Date.now() - 86400000));
  }

  canClaim(): boolean {
    return this.profile.data.daily.lastClaim !== this.today;
  }

  /** Streak value you would have after claiming today. */
  nextStreak(): number {
    const d = this.profile.data.daily;
    if (d.lastClaim === this.today) return d.streak;
    return d.lastClaim === this.yesterday ? d.streak + 1 : 1;
  }

  /** Streak shown in the calendar (resets visually if a day was missed). */
  currentStreak(): number {
    const d = this.profile.data.daily;
    if (d.lastClaim === this.today || d.lastClaim === this.yesterday) return d.streak;
    return 0;
  }

  rewardFor(streak: number): number {
    const r = CONFIG.economy.dailyRewards;
    return r[(Math.max(1, streak) - 1) % r.length];
  }

  claim(): number {
    if (!this.canClaim()) return 0;
    const streak = this.nextStreak();
    const d = this.profile.data;
    d.daily.streak = streak;
    d.daily.lastClaim = this.today;
    d.stats.bestStreak = Math.max(d.stats.bestStreak, streak);
    const reward = this.rewardFor(streak);
    this.economy.earn(reward);
    return reward;
  }

  bestToday(): number | undefined {
    return this.profile.data.daily.best[this.today];
  }

  /** Records a finish time. Returns true if this is the first clear today. */
  recordFinish(seconds: number): boolean {
    const d = this.profile.data.daily;
    const first = d.best[this.today] === undefined;
    if (first || seconds < d.best[this.today]) d.best[this.today] = Math.round(seconds * 10) / 10;
    if (first) {
      this.profile.data.stats.dailyCleared++;
      this.economy.earn(CONFIG.economy.dailyChallengeBonus);
    }
    this.profile.commit();
    return first;
  }
}
