/**
 * src/v2/state/systems/squadStats.js — вычисляемые статы, отряд и инвентарь.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */

import { calcHeroAtk, calcSquadPower, calcUnitStats } from '../../../../engine/combatSim.js';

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
      hero: {
        rank: d.units.hero.rank,
        atkStage: d.heroAtkStage,
        level: d.heroLevel || 1,
        cauldronSlots: d.units.hero.cauldronSlots,
      },
      spells: d.activeSpells.slice(0, 2),
      familiars: d.squadSlots
        .filter((id) => d.units[id]?.unlocked)
        .slice(0, d.squadFamiliarCap)
        .map((id) => ({
          id,
          rank: d.units[id].rank,
          stars: d.units[id].stars || 1,
          level: Math.min(d.units[id].level || 1, d.heroLevel || 1),
          cauldronSlots: d.units[id].cauldronSlots,
        })),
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

  get nextHeroAtkCost() {
    const n = this.data.heroAtkStage;
    const coins = Math.round(this.cfg.heroProgression.baseCoinCost * Math.pow(this.cfg.heroProgression.coinCostGrowth, n - 1));
    const dustEvery = this.cfg.heroProgression.dustEveryStages;
    const dust = n % dustEvery === 0
      ? this.cfg.heroProgression.dustBaseAmount + (Math.floor(n / dustEvery) - 1) * this.cfg.heroProgression.dustStepIncrement
      : 0;
    return { coins, rune_dust: dust };
  }

  unitStats(unitId) {
    const u = this.data.units[unitId];
    return calcUnitStats(this.cfg, {
      id: unitId,
      rank: u.rank,
      stars: u.stars || 1,
      atkStage: unitId === 'hero' ? this.data.heroAtkStage : undefined,
      cauldronSlots: u.cauldronSlots,
    });
  }

  itemQty(id) {
    return this.data.inventory[id] || 0;
  }

  addItem(id, qty = 1) {
    if (!qty) return;
    this.data.inventory[id] = Math.max(0, (this.data.inventory[id] || 0) + qty);
  }
}
