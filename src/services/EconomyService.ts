// Points. The only place points change. Amounts are whole numbers, spending
// checks the balance first, and every change is saved at once, so the balance
// can never go negative or be counted twice.

import type { Profile } from './SaveService';

export class EconomyService {
  constructor(private profile: Profile) {}

  get points(): number {
    return this.profile.data.points;
  }

  canAfford(cost: number): boolean {
    return Number.isInteger(cost) && cost >= 0 && this.points >= cost;
  }

  earn(amount: number): number {
    if (!Number.isInteger(amount) || amount <= 0) return 0;
    this.profile.data.points += amount;
    this.profile.data.totalEarned += amount;
    this.profile.commit();
    return amount;
  }

  /** Returns false and changes nothing if the balance is too low. */
  spend(cost: number): boolean {
    if (!this.canAfford(cost)) return false;
    this.profile.data.points -= cost;
    this.profile.commit();
    return true;
  }
}
