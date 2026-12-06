/**
 * src/v2/state/systems/squadStats.js — вычисляемые статы, отряд и инвентарь.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */

import { calcHeroAtk, calcSquadPower, calcUnitStats } from '../../../../engine/combatSim.js';
import { CURRENCY_ITEMS, TROPHIES } from '../../config/items.js';
import { plantOfSeed } from '../../config/greenhouse.js';

/** Прибавка Оранжереи в спецификацию бойца (этап 10): поле bonus есть, только когда прибавка не нулевая. */
const withBonus = (spec, bonus) => (bonus ? { ...spec, bonus } : spec);

export class SquadStatsSystem {
  // --- Вычисляемые статы и отряд ---

  get squadSpec() {
    const d = this.data;
    const potions = {};
    for (const pid of d.combatPotions) {
      const q = d.inventory[pid] || 0;
      if (q > 0) potions[pid] = q;
    }
    return {
      hero: withBonus({
        rank: d.units.hero.rank,
        atkStage: d.heroAtkStage,
        level: d.heroLevel || 1,
        cauldronSlots: d.units.hero.cauldronSlots,
      }, this.greenhouseBonusFor('hero')),
      spells: this.combatSpellIds,   // новая версия (этап 3): все открытые силы, слотов нет
      familiars: d.squadSlots
        .filter((id) => d.units[id]?.unlocked)
        .slice(0, d.squadFamiliarCap)
        .map((id) => withBonus({
          id,
          rank: d.units[id].rank,
          stars: d.units[id].stars || 1,
          level: Math.min(d.units[id].level || 1, d.heroLevel || 1),
          cauldronSlots: d.units[id].cauldronSlots,
        }, this.greenhouseBonusFor(id))),
      amulets: d.amulets.filter((a) => a.equipped),
      potions,
    };
  }

  get squadPower() {
    return calcSquadPower(this.cfg, this.squadSpec);
  }

  get heroAtk() {
    return calcHeroAtk(this.cfg, this.data.heroAtkStage);
  }

  unitStats(unitId) {
    const u = this.data.units[unitId];
    return calcUnitStats(this.cfg, withBonus({
      id: unitId,
      rank: u.rank,
      stars: u.stars || 1,
      atkStage: unitId === 'hero' ? this.data.heroAtkStage : undefined,
      cauldronSlots: u.cauldronSlots,
    }, this.greenhouseBonusFor(unitId)));
  }

  /**
   * Сколько вещи есть. Новая версия (этап 5): Котёл берёт из сумки и сундука сразу — запас считается вместе;
   * жетоны и знаки прототипа — валюты (песни колодца, знаки), трофей — есть или нет.
   */
  itemQty(id) {
    const cur = CURRENCY_ITEMS[id];
    if (cur) return this.data[cur] || 0;
    if (TROPHIES[id]) return (this.data.trophies || []).includes(id) ? 1 : 0;
    const plant = plantOfSeed(id);   // этап 10: семена Оранжереи лежат в ней, не в сумке
    if (plant) return this.seedQty(plant);
    return (this.data.inventory[id] || 0) + (this.data.chest?.[id] || 0);
  }

  /** Положить или взять: брать — сначала из сумки, потом из сундука; трофей ложится на полку, валюты — в кошелёк. */
  addItem(id, qty = 1) {
    if (!qty) return;
    const cur = CURRENCY_ITEMS[id];
    if (cur) { this.data[cur] = Math.max(0, (this.data[cur] || 0) + qty); return; }
    if (TROPHIES[id]) { if (qty > 0) this.addTrophy?.(id); return; }
    const plant = plantOfSeed(id);
    if (plant) { const s = this.greenhouse.seeds; s[plant] = Math.max(0, (s[plant] || 0) + qty); return; }
    const inv = this.data.inventory;
    if (qty > 0) { inv[id] = (inv[id] || 0) + qty; return; }
    const fromBag = Math.min(inv[id] || 0, -qty);
    inv[id] = (inv[id] || 0) - fromBag;
    const rest = -qty - fromBag;
    if (rest > 0 && this.data.chest?.[id]) {
      this.data.chest[id] = Math.max(0, this.data.chest[id] - rest);
      if (!this.data.chest[id]) delete this.data.chest[id];
    }
  }
}
