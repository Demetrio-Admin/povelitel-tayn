/**
 * src/v2/state/systems/familiars.js — этап 2 «Фамильяры и герой» (дизайн v3.3, разделы 10.6 и 12).
 * Уровни героя и фамильяров, опыт за бои, лакомства, вещи рангов, стихии/пути/редкости, связки.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */

import { activeBonds, getRankDef } from '../../../../engine/combatSim.js';

const EMPTY_SLOTS = () => [false, false, false, false, false, false];

/** Опыт, нужный, чтобы перейти с уровня `level` на следующий. */
export function xpToNext(cfg, level) {
  const L = cfg.levels;
  return Math.round(L.xpBase * Math.pow(Math.max(1, level), L.xpExponent));
}

/** Опыт за победу над кошмаром уровня enemyLevel героем уровня heroLevel (правило «слабых врагов» — 10%). */
export function combatXp(cfg, heroLevel, enemyLevel, enemies = 1) {
  const L = cfg.levels;
  const lvl = Math.max(1, enemyLevel || 1);
  let xp = (L.combatXpBase + L.combatXpPerEnemyLevel * lvl) * Math.max(1, enemies);
  if (heroLevel - lvl >= L.weakEnemyLevelGap) xp *= L.weakEnemyXpPct;
  return Math.max(1, Math.round(xp));
}

export function newUnitRecord(id) {
  return { id, unlocked: false, rank: 'white', cauldronSlots: EMPTY_SLOTS(), stars: 1, shards: 0, level: 1, xp: 0 };
}

export class FamiliarSystem {
  familiarMeta(fid) {
    return this.cfg.familiars?.units?.[fid] || null;
  }

  rarityStartStars(fid) {
    const meta = this.familiarMeta(fid);
    return this.cfg.familiars?.rarities?.[meta?.rarity]?.startStars || 1;
  }

  /** Открыть фамильяра: стартовые звёзды по редкости, уровень 1. Возвращает true, если он новый. */
  unlockFamiliar(fid) {
    const u = this.data.units[fid];
    if (!u) return false;
    const isNew = !u.unlocked;
    u.unlocked = true;
    u.stars = Math.max(u.stars || 1, this.rarityStartStars(fid));
    u.level ||= 1;
    u.xp ||= 0;
    return isNew;
  }

  get heroLevel() {
    return this.data.heroLevel || 1;
  }

  /** Добавить опыт герою; уровень без предела. Возвращает число взятых уровней. */
  addHeroXp(amount) {
    let gained = 0;
    this.data.heroXp = (this.data.heroXp || 0) + Math.max(0, Math.round(amount));
    while (this.data.heroXp >= xpToNext(this.cfg, this.heroLevel)) {
      this.data.heroXp -= xpToNext(this.cfg, this.heroLevel);
      this.data.heroLevel = this.heroLevel + 1;
      gained += 1;
    }
    if (gained) this._emit('hero_level', { level: this.heroLevel, gained });
    return gained;
  }

  /** Опыт фамильяру: уровень не выше героя, лишний опыт копится на пороге. */
  addFamiliarXp(fid, amount) {
    const u = this.data.units[fid];
    if (!u || !u.unlocked || fid === 'hero') return 0;
    u.level ||= 1;
    u.xp = (u.xp || 0) + Math.max(0, Math.round(amount));
    let gained = 0;
    while (u.level < this.heroLevel && u.xp >= xpToNext(this.cfg, u.level)) {
      u.xp -= xpToNext(this.cfg, u.level);
      u.level += 1;
      gained += 1;
    }
    if (u.level >= this.heroLevel) u.xp = Math.min(u.xp, xpToNext(this.cfg, u.level) - 1);
    return gained;
  }

  /** Опыт за бой: герой и все фамильяры отряда. */
  grantCombatXp(enemyLevel, enemies = 1, encounterXp = null) {
    const xp = encounterXp ?? combatXp(this.cfg, this.heroLevel, enemyLevel, enemies);
    const heroLevels = this.addHeroXp(xp);
    for (const f of this.squadSpec.familiars) this.addFamiliarXp(f.id, xp);
    return { xp, heroLevels, weak: this.heroLevel - enemyLevel >= this.cfg.levels.weakEnemyLevelGap };
  }

  // --- Лакомства (варятся в Котле) ---

  canCraftTreat(treatId) {
    const t = this.cfg.levels.treats[treatId];
    if (!t) return { ok: false, reason: 'unknown' };
    if (this.data.coins < t.coins) return { ok: false, reason: 'coins' };
    for (const [id, q] of Object.entries(t.ingredients)) {
      if (this.itemQty(id) < q) return { ok: false, reason: `item:${id}` };
    }
    return { ok: true, treat: t };
  }

  craftTreat(treatId) {
    const c = this.canCraftTreat(treatId);
    if (!c.ok) return c;
    this.data.coins -= c.treat.coins;
    for (const [id, q] of Object.entries(c.treat.ingredients)) this.addItem(id, -q);
    this.addItem(treatId, 1);
    this._emit('treat_craft', { treatId });
    return { ok: true };
  }

  feedTreat(fid, treatId) {
    const u = this.data.units[fid];
    const t = this.cfg.levels.treats[treatId];
    if (!u || !u.unlocked || !t) return { ok: false, reason: 'invalid' };
    if (this.itemQty(treatId) < 1) return { ok: false, reason: 'no_treat' };
    if ((u.level || 1) >= this.heroLevel) return { ok: false, reason: 'hero_level' };
    this.addItem(treatId, -1);
    const gained = this.addFamiliarXp(fid, t.xp);
    this._emit('treat_feed', { fid, treatId, gained });
    return { ok: true, level: u.level, gained };
  }

  // --- Вещи ранга: что лежит в ячейке и где взять недостающее («Идти») ---

  rankSlotInfo(unitId, slotIdx) {
    const u = this.data.units[unitId];
    if (!u) return null;
    const rankDef = getRankDef(this.cfg, u.rank);
    const slot = rankDef.slots[slotIdx];
    if (!slot) return null;
    const item = this.cfg.rankItems?.items?.[slot.item] || null;
    const missing = Object.entries(slot.items || {})
      .filter(([id, q]) => this.itemQty(id) < q)
      .map(([id, q]) => ({ id, need: q, have: this.itemQty(id), go: this.itemSource(id) }));
    return {
      slot, item, itemId: slot.item, done: !!u.cauldronSlots[slotIdx], missing,
      coinsShort: Math.max(0, slot.coins - this.data.coins),
    };
  }

  /** Куда вести игрока за предметом: первая открытая поляна, где он растёт, иначе Котёл/Лавка. */
  itemSource(itemId) {
    const glades = this.cfg.worldAndEnergy.glades;
    const unlocked = this.data.worldState?.gladesUnlocked || [];
    for (const g of glades) {
      const pool = { ...(g.raid || {}), ...(g.harvest || {}) };
      if (pool[itemId] && unlocked.includes(g.id)) return { kind: 'glade', id: g.id };
    }
    for (const g of glades) {
      const pool = { ...(g.raid || {}), ...(g.harvest || {}) };
      if (pool[itemId]) return { kind: 'glade_locked', id: g.id };
    }
    if (this.cfg.levels.treats[itemId]) return { kind: 'cauldron', id: itemId };
    return { kind: 'trader', id: itemId };
  }

  // --- Связки и карточка ---

  get activeBondsList() {
    return activeBonds(this.cfg, this.squadSpec.familiars.map((f) => f.id));
  }

  /** Связки, в которых состоит фамильяр, и сколько участников уже открыто/в отряде. */
  bondsFor(fid) {
    const squad = new Set(this.squadSpec.familiars.map((f) => f.id));
    return (this.cfg.bonds || []).filter((b) => b.members.includes(fid)).map((b) => ({
      ...b,
      active: b.members.every((m) => squad.has(m)),
      owned: b.members.filter((m) => this.data.units[m]?.unlocked).length,
    }));
  }
}
