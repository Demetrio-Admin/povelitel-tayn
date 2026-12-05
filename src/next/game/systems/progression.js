/**
 * src/v2/state/systems/progression.js — Котёл, ступени героя, звёзды, амулеты и варка зелий.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */

import { getRankDef } from '../../../../engine/combatSim.js';

const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary'];

export class ProgressionSystem {
  // --- Спринт 3: Котёл Возвышения, Базовая атака, Звёзды 1★–6★, 6 Амулетов, Очередь зелий ---

  canBrewCauldronSlot(unitId, slotIdx) {
    const u = this.data.units[unitId];
    if (!u || !u.unlocked) return { ok: false, reason: 'locked' };
    const rankDef = getRankDef(this.cfg, u.rank);
    const slot = rankDef.slots[slotIdx];
    if (!slot) return { ok: false, reason: 'max_rank' };
    if (u.cauldronSlots[slotIdx]) return { ok: false, reason: 'already_brewed' };
    if (this.data.coins < slot.coins) return { ok: false, reason: 'coins' };
    for (const [itemId, need] of Object.entries(slot.items)) {
      if (this.itemQty(itemId) < need) return { ok: false, reason: `item:${itemId}` };
    }
    return { ok: true, slot };
  }

  brewCauldronSlot(unitId, slotIdx) {
    const check = this.canBrewCauldronSlot(unitId, slotIdx);
    if (!check.ok) return check;
    this.data.coins -= check.slot.coins;
    for (const [itemId, need] of Object.entries(check.slot.items)) this.addItem(itemId, -need);
    this.data.units[unitId].cauldronSlots[slotIdx] = true;
    this.data.habitChecklist.firstCauldron = true;
    this._emit('cauldron_slot', { unitId, slotIdx });
    return { ok: true };
  }

  ascendUnit(unitId) {
    const u = this.data.units[unitId];
    if (!u || !u.unlocked) return { ok: false, reason: 'locked' };
    const rankDef = getRankDef(this.cfg, u.rank);
    if (!rankDef.nextRank || !rankDef.slots.length) return { ok: false, reason: 'max_rank' };
    if (!u.cauldronSlots.every(Boolean)) return { ok: false, reason: 'slots_incomplete' };
    u.rank = rankDef.nextRank;
    u.cauldronSlots = [false, false, false, false, false, false];
    this._emit('cauldron_ascend', { unitId, rank: u.rank });
    return { ok: true, rank: u.rank };
  }

  upgradeHeroAtk() {
    if (this.data.heroAtkStage >= this.cfg.heroProgression.maxStage) return { ok: false, reason: 'max_stage' };
    const cost = this.nextHeroAtkCost;
    if (this.data.coins < cost.coins) return { ok: false, reason: 'coins' };
    if (cost.rune_dust > 0 && this.itemQty('rune_dust') < cost.rune_dust) return { ok: false, reason: 'rune_dust' };
    this.data.coins -= cost.coins;
    if (cost.rune_dust > 0) this.addItem('rune_dust', -cost.rune_dust);
    this.data.heroAtkStage += 1;
    this.data.habitChecklist.firstHeroAtk = true;
    this._emit('hero_atk', { stage: this.data.heroAtkStage });
    return { ok: true, stage: this.data.heroAtkStage };
  }

  // Звёзды 1★–6★ и автоконвертация лишних осколков в Звёздную пыль
  addFamiliarShards(unitId, amount) {
    const u = this.data.units[unitId];
    const def = this.cfg.units[unitId];
    if (!u || !def || unitId === 'hero' || amount <= 0) return { dustGained: 0 };
    if (u.unlocked && u.stars >= 6) {
      const rate = def.rarity === 'mythic' ? this.cfg.stars.starDustConversion.mythic : this.cfg.stars.starDustConversion.base;
      const dustGained = amount * rate;
      this.data.starDust += dustGained;
      return { dustGained };
    }
    u.shards += amount;
    return { dustGained: 0 };
  }

  nextStarShardsCost(unitId) {
    const u = this.data.units[unitId];
    const def = this.cfg.units[unitId];
    if (!u || !def || unitId === 'hero') return null;
    const rarity = this.cfg.familiars?.units?.[unitId]?.rarity;
    const tableKey = this.cfg.familiars?.rarities?.[rarity]?.shardTable || (def.rarity === 'mythic' ? 'mythicShards' : 'baseShards');
    const table = this.cfg.stars[tableKey];
    if (!u.unlocked) return table[0];
    if (u.stars >= 6) return null;
    return table[u.stars];
  }

  promoteFamiliarStar(unitId) {
    const u = this.data.units[unitId];
    const need = this.nextStarShardsCost(unitId);
    if (!u || need == null) return { ok: false, reason: 'max_or_invalid' };
    if (u.shards < need) return { ok: false, reason: 'shards', need, have: u.shards };

    u.shards -= need;
    if (!u.unlocked) {
      this.unlockFamiliar(unitId);
      if (this.data.squadSlots.length < this.data.squadFamiliarCap && !this.data.squadSlots.includes(unitId)) {
        this.data.squadSlots.push(unitId);
      }
      this.activateTriggerOffer('boost');
      this._emit('star_promote', { unitId, unlocked: true, stars: u.stars });
      return { ok: true, unlocked: true, stars: u.stars };
    }

    u.stars += 1;
    // Лишние осколки на 6★ сразу конвертируем в Звёздную пыль
    let dustGained = 0;
    if (u.stars >= 6 && u.shards > 0) {
      const excess = u.shards;
      u.shards = 0;
      dustGained = this.addFamiliarShards(unitId, excess).dustGained;
    }
    this._emit('star_promote', { unitId, stars: u.stars, dustGained });
    return { ok: true, stars: u.stars, dustGained };
  }

  // Амулеты билда (6 слотов, уровни 1–20, 4 редкости)
  grantAmulet(amuletId, rarity = 'common') {
    if (!this.cfg.amulets.catalog[amuletId]) return null;
    const existing = this.data.amulets.find((a) => a.id === amuletId);
    if (existing) {
      if (RARITY_ORDER.indexOf(rarity) > RARITY_ORDER.indexOf(existing.rarity)) {
        existing.rarity = rarity; // уровень сохраняется при апгрейде редкости!
      }
      this._emit('amulet_granted', existing);
      return existing;
    }
    const equippedCount = this.data.amulets.filter((a) => a.equipped).length;
    const item = { id: amuletId, rarity, level: 1, equipped: equippedCount < this.cfg.amulets.slots };
    this.data.amulets.push(item);
    this._emit('amulet_granted', item);
    return item;
  }

  amuletUpgradeCost(amuletId) {
    const a = this.data.amulets.find((x) => x.id === amuletId);
    const def = this.cfg.amulets.catalog[amuletId];
    if (!a || !def || a.level >= this.cfg.amulets.maxLevel) return null;
    const L = a.level;
    return {
      coins: Math.round(this.cfg.amulets.upgradeBaseCoins * Math.pow(this.cfg.amulets.upgradeCoinGrowth, L - 1)),
      resource: def.resource,
      resourceQty: Math.ceil(L / 2),
      rune_dust: Math.ceil(L / 3),
    };
  }

  upgradeAmulet(amuletId) {
    const a = this.data.amulets.find((x) => x.id === amuletId);
    const cost = this.amuletUpgradeCost(amuletId);
    if (!a || !cost) return { ok: false, reason: 'max_or_missing' };
    if (this.data.coins < cost.coins) return { ok: false, reason: 'coins' };
    if (this.itemQty(cost.resource) < cost.resourceQty) return { ok: false, reason: `item:${cost.resource}` };
    if (this.itemQty('rune_dust') < cost.rune_dust) return { ok: false, reason: 'item:rune_dust' };

    this.data.coins -= cost.coins;
    this.addItem(cost.resource, -cost.resourceQty);
    this.addItem('rune_dust', -cost.rune_dust);
    a.level += 1;
    this._emit('amulet_upgraded', a);
    return { ok: true, level: a.level };
  }

  toggleEquipAmulet(amuletId) {
    const a = this.data.amulets.find((x) => x.id === amuletId);
    if (!a) return false;
    if (a.equipped) {
      a.equipped = false;
    } else {
      const equippedCount = this.data.amulets.filter((x) => x.equipped).length;
      if (equippedCount >= this.cfg.amulets.slots) return false;
      a.equipped = true;
    }
    this._emit('amulet_equip', a);
    return true;
  }

  // Варка зелий (мгновенная для детективных и VIP 10, очередь 1–3 слота с таймером для боевых)
  brewPotion(potionId, { useAltRecipe = false } = {}) {
    const pot = this.cfg.potions[potionId];
    if (!pot) return { ok: false, reason: 'unknown' };
    const ing = useAltRecipe && pot.altIngredients ? pot.altIngredients : pot.ingredients;
    if (this.data.coins < pot.coins) return { ok: false, reason: 'coins' };
    for (const [k, need] of Object.entries(ing)) {
      if (this.itemQty(k) < need) return { ok: false, reason: `item:${k}` };
    }

    const baseSec = pot.craftSec || 0;
    const isInstant = baseSec === 0 || (pot.type === 'combat' && this.vipInfo.instantCombatBrew);
    if (!isInstant && this.data.cauldronQueue.length >= this.maxCauldronSlots) {
      return { ok: false, reason: 'queue_full', maxSlots: this.maxCauldronSlots };
    }

    this.data.coins -= pot.coins;
    for (const [k, need] of Object.entries(ing)) this.addItem(k, -need);

    if (isInstant) {
      this.addItem(potionId, 1);
      this._emit('potion_brewed', { potionId, instant: true });
      return { ok: true, instant: true };
    }

    const reducedSec = Math.max(5, Math.round(baseSec * (1 - (this.vipInfo.brewTimeReductionPct || 0))));
    const job = {
      id: `brew_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`,
      potionId,
      startedAt: Date.now(),
      completesAt: Date.now() + reducedSec * 1000,
    };
    this.data.cauldronQueue.push(job);
    this._emit('potion_queued', job);
    return { ok: true, queued: true, job, brewSec: reducedSec };
  }

  claimBrewJob(jobId, nowMs = Date.now()) {
    const idx = this.data.cauldronQueue.findIndex((j) => j.id === jobId);
    if (idx < 0) return { ok: false, reason: 'not_found' };
    const job = this.data.cauldronQueue[idx];
    if (job.completesAt > nowMs) return { ok: false, reason: 'not_ready' };
    this.data.cauldronQueue.splice(idx, 1);
    this.addItem(job.potionId, 1);
    this._emit('potion_claimed', job);
    return { ok: true, potionId: job.potionId };
  }
}
