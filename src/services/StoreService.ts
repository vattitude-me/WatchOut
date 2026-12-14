// Store catalogue, purchases and equipping. Prices and items come from config.

import { CONFIG, type InventoryKey, type StoreItemDef } from '../sim/config';
import type { EconomyService } from './EconomyService';
import type { Profile } from './SaveService';

export type BuyResult = 'ok' | 'owned' | 'locked' | 'poor';

export class StoreService {
  constructor(private profile: Profile, private economy: EconomyService) {}

  items(tab?: StoreItemDef['tab']): StoreItemDef[] {
    return CONFIG.store.items.filter((i) => !tab || i.tab === tab);
  }

  item(id: string): StoreItemDef | undefined {
    return CONFIG.store.items.find((i) => i.id === id);
  }

  isConsumable(i: StoreItemDef): boolean {
    return !!i.grant;
  }

  isOwned(i: StoreItemDef): boolean {
    return !this.isConsumable(i) && (i.price === 0 || this.profile.data.owned.includes(i.id));
  }

  isUnlocked(i: StoreItemDef): boolean {
    return !i.unlockLevel || this.profile.data.unlocked > i.unlockLevel;
  }

  isEquipped(i: StoreItemDef): boolean {
    return !!i.slot && this.profile.data.equipped[i.slot] === i.id;
  }

  buy(id: string): BuyResult {
    const i = this.item(id);
    if (!i) return 'locked';
    if (!this.isUnlocked(i)) return 'locked';
    if (this.isOwned(i)) return 'owned';
    if (!this.economy.spend(i.price)) return 'poor';
    if (i.grant) {
      for (const [k, n] of Object.entries(i.grant) as [InventoryKey, number][]) this.profile.data.inventory[k] += n;
    } else {
      this.profile.data.owned.push(i.id);
      if (i.slot) this.profile.data.equipped[i.slot] = i.id;
    }
    this.profile.commit();
    return 'ok';
  }

  equip(id: string): boolean {
    const i = this.item(id);
    if (!i || !i.slot || !this.isOwned(i)) return false;
    this.profile.data.equipped[i.slot] = i.id;
    this.profile.commit();
    return true;
  }

  cosmeticsOwned(): number {
    return this.profile.data.owned.filter((id) => {
      const i = this.item(id);
      return i && i.slot && i.price > 0;
    }).length;
  }
}
