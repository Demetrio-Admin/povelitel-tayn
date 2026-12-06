/**
 * src/v2/state/systems/clock.js — время, реген Лунной силы, VIP и суточные сбросы по МСК.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */

import { mskDateInfo } from '../time.js';

export class ClockSystem {
  // --- Время, реген Лунной силы, суточные сбросы МСК ---

  get mskInfo() {
    return mskDateInfo();
  }

  get vipInfo() {
    const lvl = this.data.archmageLevel || 0;
    if (lvl <= 0) {
      return {
        level: 0,
        collectAllGlades: false,
        brewTimeReductionPct: 0,
        extraArenaBuys: 0,
        extraEnergyCap: 0,
        extraBossRaids: 0,
        cauldronSlotsBase: 1,
        traderDiscountPct: 0,
        raidCoinBonusPct: 0,
        raidDustBonusPct: 0,
        dailyChest: false,
        weeklyMythicChestShards: 0,
        instantCombatBrew: false,
      };
    }
    return this.cfg.arenaAndShop.archmageLevels[lvl - 1];
  }

  get subscriptionActive() {
    return (this.data.shop.subExpiresAt || 0) > Date.now();
  }

  get maxMoonEnergy() {
    return this.cfg.worldAndEnergy.maxMoonEnergy
      + (this.vipInfo.extraEnergyCap || 0)
      + (this.subscriptionActive ? 20 : 0);
  }

  get maxCauldronSlots() {
    const base = this.vipInfo.cauldronSlotsBase || 1;
    return Math.min(3, base + (this.subscriptionActive ? 1 : 0));
  }

  tickClock(nowMs = Date.now()) {
    const msk = mskDateInfo(nowMs);
    // Реген Лунной силы: 1 ед. / 5 мин
    const maxE = this.maxMoonEnergy;
    const elapsedSec = Math.floor((nowMs - (this.data.energyUpdatedAt || nowMs)) / 1000);
    const stepSec = this.cfg.worldAndEnergy.regenEverySec;
    if (elapsedSec >= stepSec) {
      const gained = Math.floor(elapsedSec / stepSec);
      this.data.energyUpdatedAt += gained * stepSec * 1000;
      if (this.data.moonEnergy < maxE) {
        this.data.moonEnergy = Math.min(maxE, this.data.moonEnergy + gained);
      }
    }
    // Суточный сброс Арены и рейдов по МСК
    if (this.data.arena.resetDate !== msk.dateStr) {
      this.data.arena.resetDate = msk.dateStr;
      this.data.arena.attacksUsedToday = 0;
      this.data.arena.extraBuysToday = 0;
    }
    if (this.data.shop.dailyDate !== msk.dateStr) {
      this.data.shop.dailyDate = msk.dateStr;
      this.data.shop.bossRaidsToday = 0;
      this.data.shop.bossResetsToday = 0;
      this.data.shop.energyRefillsToday = 0;
      this.data.shop.traderBoughtToday = {};
    }
  }
}
