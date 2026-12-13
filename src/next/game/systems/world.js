/**
 * src/v2/state/systems/world.js — поляны, урожай, рейды, тайники, дела, торговец и печати.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */

import { STORY, STORY_CASES } from './story.js';
import contentConfig from '../../../../config/content.config.json' with { type: 'json' };

export class WorldSystem {
  // --- Спринт 5: Поляны 1–4, 12-часовой урожай + 1-тап сбор, Рейды, Дела, Торговец, Развилка Мельницы ---

  unlockGlade(gladeId) {
    if (!this.data.worldState.gladesUnlocked.includes(gladeId)) {
      this.data.worldState.gladesUnlocked.push(gladeId);
    }
  }

  /** Новая версия (этап 3): заклинание даёт силу героини (game/systems/powers.js); слотов нет — в бою все открытые. */
  unlockSpell(spellId) {
    const power = { spell_fire: 'fire', spell_telekinesis: 'telekinesis', spell_ice: 'ice', spell_whirlwind: 'whirlwind', spell_astral: 'astral' }[spellId];
    if (power) this.unlockPower(power);
  }

  harvestWorldNode(gladeId, nodeId, reward) {
    const map = (this.data.worldState.harvestedNodes[gladeId] ||= {});
    if (map[nodeId]) return false;
    map[nodeId] = true;
    for (const [k, v] of Object.entries(reward)) {
      if (k === 'coins') this.data.coins += v;
      else if (k === 'sapphires') this.data.sapphires += v;
      else this.addItem(k, v);
    }
    this._emit('harvest_node', { gladeId, nodeId, reward });
    return true;
  }

  isGladeHarvestReady(gladeId) {
    if (!this.data.worldState.masteredGlades.includes(gladeId)) return false;
    return this.data.worldState.lastHarvestCycle[gladeId] !== this.mskInfo.cycle;
  }

  collectGladeHarvest(gladeId) {
    if (!this.data.worldState.masteredGlades.includes(gladeId)) return { ok: false, reason: 'not_mastered' };
    const cycle = this.mskInfo.cycle;
    if (this.data.worldState.lastHarvestCycle[gladeId] === cycle) {
      return { ok: false, reason: 'already_harvested', cycle };
    }
    const g = this.cfg.worldAndEnergy.glades.find((x) => x.id === gladeId);
    if (!g) return { ok: false, reason: 'unknown_glade' };

    this.data.worldState.lastHarvestCycle[gladeId] = cycle;
    const gained = {};
    for (const [k, v] of Object.entries(g.harvest)) {
      if (k === 'pactBonus') continue;
      if (k === 'coins') this.data.coins += v;
      else this.addItem(k, v);
      gained[k] = v;
    }
    if (gladeId === 'glade_4' && this.data.worldState.chapterChoice === 'pact' && g.harvest.pactBonus) {
      for (const [k, v] of Object.entries(g.harvest.pactBonus)) {
        this.addItem(k, v);
        gained[k] = (gained[k] || 0) + v;
      }
    }
    this._emit('harvest_glade', { gladeId, gained, cycle });
    return { ok: true, gained, cycle };
  }

  collectAllMasteredGlades() {
    if (!this.vipInfo.collectAllGlades) return { ok: false, reason: 'requires_vip_1' };
    const results = [];
    for (const gid of this.data.worldState.masteredGlades) {
      const r = this.collectGladeHarvest(gid);
      if (r.ok) results.push({ gladeId: gid, gained: r.gained });
    }
    return { ok: results.length > 0, collected: results };
  }

  raidGlade(gladeId, { boss = false } = {}) {
    this.tickClock();
    const g = this.cfg.worldAndEnergy.glades.find((x) => x.id === gladeId);
    if (!g) return { ok: false, reason: 'unknown_glade' };
    if (!this.data.worldState.masteredGlades.includes(gladeId)) return { ok: false, reason: 'not_mastered' };

    const cost = boss ? this.cfg.worldAndEnergy.bossRaidEnergyCost : this.cfg.worldAndEnergy.raidEnergyCost;
    if (this.data.moonEnergy < cost) return { ok: false, reason: 'moon_energy', cost };

    if (boss) {
      const maxBoss = this.cfg.worldAndEnergy.bossDailyRaids + (this.vipInfo.extraBossRaids || 0);
      if (this.data.shop.bossRaidsToday >= maxBoss) return { ok: false, reason: 'boss_daily_limit' };
      this.data.shop.bossRaidsToday += 1;
    }

    this.data.moonEnergy -= cost;
    const lootTable = boss ? g.bossRaid : g.raid;
    const coinMult = 1 + (this.vipInfo.raidCoinBonusPct || 0);
    const dustMult = 1 + (this.vipInfo.raidDustBonusPct || 0);
    const rewards = {};
    for (const [k, v] of Object.entries(lootTable || {})) {
      if (k === 'coins') {
        const c = Math.round(v * coinMult);
        this.data.coins += c;
        rewards.coins = c;
      } else if (k === 'randomShards') {
        const baseIds = ['fam_badger', 'fam_fox', 'fam_owl', 'fam_raven', 'fam_hedgehog'];
        const fid = baseIds[Math.floor(Math.random() * baseIds.length)];
        this.addFamiliarShards(fid, v);
        rewards[fid] = v;
      } else {
        const q = k === 'rune_dust' ? Math.round(v * dustMult) : v;
        this.addItem(k, q);
        rewards[k] = q;
      }
    }
    this._emit('raid', { gladeId, boss, rewards });
    return { ok: true, rewards };
  }

  refillMoonEnergy() {
    this.tickClock();
    const ladder = this.cfg.worldAndEnergy.energyRefillSapphires;
    const idx = Math.min(ladder.length - 1, this.data.shop.energyRefillsToday || 0);
    const price = ladder[idx];
    if (this.data.sapphires < price) return { ok: false, reason: 'sapphires', price };
    this.data.sapphires -= price;
    this.data.shop.energyRefillsToday += 1;
    this.data.moonEnergy += this.cfg.worldAndEnergy.energyRefillAmount;
    this._emit('energy_refill', { price });
    return { ok: true, price };
  }

  resetBossRaids() {
    this.tickClock();
    const ladder = this.cfg.worldAndEnergy.bossRaidResetSapphires;
    const used = this.data.shop.bossResetsToday || 0;
    if (used >= ladder.length) return { ok: false, reason: 'daily_reset_cap' };
    const price = ladder[used];
    if (this.data.sapphires < price) return { ok: false, reason: 'sapphires', price };
    this.data.sapphires -= price;
    this.data.shop.bossResetsToday += 1;
    this.data.shop.bossRaidsToday = 0;
    this._emit('boss_raid_reset', { price });
    return { ok: true, price };
  }

  openGladeSecret(gladeId) {
    const g = this.cfg.worldAndEnergy.glades.find((x) => x.id === gladeId);
    if (!g || !g.secret) return { ok: false, reason: 'no_secret' };
    if (this.data.worldState.openedSecrets[gladeId]) return { ok: false, reason: 'already_opened' };
    if (g.secret.requiresSpell && !this.data.unlockedSpells.includes(g.secret.requiresSpell)) {
      return { ok: false, reason: `spell:${g.secret.requiresSpell}` };
    }
    if (g.secret.requiresItem && this.itemQty(g.secret.requiresItem) < 1) return { ok: false, reason: `item:${g.secret.requiresItem}` };
    this.data.worldState.openedSecrets[gladeId] = true;
    const rew = g.secret.rewards || {};
    for (const [k, v] of Object.entries(rew)) {
      if (k === 'sapphires') this.data.sapphires += v;
      else if (k === 'coins') this.data.coins += v;
      else if (k === 'amulet') this.grantAmulet(v, 'common');
      else this.addItem(k, v);
    }
    this._emit('glade_secret', { gladeId, rewards: rew });
    return { ok: true, rewards: rew };
  }

  chooseMillOutcome(choice) {
    if (choice !== 'exile' && choice !== 'pact') return { ok: false, reason: 'invalid' };
    if (this.data.worldState.chapterChoice) return { ok: false, reason: 'already_chosen' };
    if (!this.data.worldState.masteredGlades.includes('glade_4')) return { ok: false, reason: 'guard' };
    this.data.worldState.chapterChoice = choice;
    if (choice === 'exile') {
      const ex = this.cfg.worldAndEnergy.glades[3].moralChoice.exile;
      this.data.coins += ex.coins;
      this.data.sapphires += ex.sapphires;
      // Этап 8: амулеты убраны (решение 2 плана) — вместо амулета пыль на ранги
      this.addItem('rune_dust', 12);
    }
    this._emit('mill_choice', { choice });
    return { ok: true, choice };
  }

  // Дела Доски поручений и 4 детективных зелья
  completeCase(caseId) {
    if (this.data.casesCompleted.includes(caseId)) return { ok: false, reason: 'completed' };
    const c = contentConfig.noticeBoardCases.find((x) => x.id === caseId);
    if (!c) return { ok: false, reason: 'unknown' };
    // Закрытие из старой Доски и через предмет мира подчиняется одним правилам.
    // Найти улики можно в любом порядке, но Савва не выдаст Ясну до дела Агафьи.
    const index = STORY_CASES.findIndex(x => x.id === caseId);
    if (index > 0 && !this.data.casesCompleted.includes(STORY_CASES[index - 1].id)) return { ok: false, reason: 'order' };
    if (index >= 0 && !this.caseVerdict(caseId)) return { ok: false, reason: 'verdict' };
    if (caseId === STORY.case.id) {
      if (!this.itemQty(STORY.case.ember)) return { ok: false, reason: 'ember' };
      if (!this.storyFlag('ritual_done')) return { ok: false, reason: 'ritual' };
    }
    if (c.requiresSpell && !this.data.unlockedSpells.includes(c.requiresSpell)) {
      return { ok: false, reason: `spell:${c.requiresSpell}` };
    }
    if (c.requiresPotion && this.itemQty(c.requiresPotion) < 1) {
      return { ok: false, reason: `potion:${c.requiresPotion}` };
    }
    if (caseId === STORY.case.id) this.addItem(STORY.case.ember, -1);
    if (c.requiresPotion) this.addItem(c.requiresPotion, -1);
    this.data.casesCompleted.push(caseId);
    for (const [k, v] of Object.entries(c.rewards)) {
      if (k === 'coins') this.data.coins += v;
      else if (k === 'sapphires') this.data.sapphires += v;
      else this.addItem(k, v);
    }
    this._emit('case_completed', { caseId, rewards: c.rewards });
    return { ok: true, rewards: c.rewards };
  }

  // Заезжий торговец (3 ежедневных слота со скидкой VIP 6 -15% + обмен 2->1)
  getTraderOffers() {
    const disc = 1 - (this.vipInfo.traderDiscountPct || 0);
    return [
      { id: 'tr_dust', label: 'Мешок рунной пыли ×6', itemId: 'rune_dust', qty: 6, coins: Math.round(240 * disc) },
      { id: 'tr_token', label: 'Лунный жетон призыва ×1', itemId: 'lunar_token', qty: 1, coins: Math.round(900 * disc) },
      { id: 'tr_frost', label: 'Флакон Стужи ×2', itemId: 'pot_frost_vial', qty: 2, coins: Math.round(320 * disc) },
    ];
  }

  buyTraderOffer(offerId) {
    this.tickClock();
    if (this.data.shop.traderBoughtToday[offerId]) return { ok: false, reason: 'bought_today' };
    const offer = this.getTraderOffers().find((o) => o.id === offerId);
    if (!offer) return { ok: false, reason: 'unknown' };
    if (this.data.coins < offer.coins) return { ok: false, reason: 'coins' };
    this.data.coins -= offer.coins;
    this.addItem(offer.itemId, offer.qty);
    this.data.shop.traderBoughtToday[offerId] = true;
    this._emit('trader_buy', offer);
    return { ok: true, offer };
  }

  exchangeTraderHerb(fromId, toId) {
    const herbs = ['lunar_herb', 'glow_mushroom', 'amber_resin', 'silver_dew', 'lunar_shard', 'mill_pollen'];
    if (!herbs.includes(fromId) || !herbs.includes(toId) || fromId === toId) return { ok: false, reason: 'invalid' };
    const rate = this.cfg.arenaAndShop.trader.exchangeRateSameTier;
    if (this.itemQty(fromId) < rate) return { ok: false, reason: 'not_enough' };
    this.addItem(fromId, -rate);
    this.addItem(toId, 1);
    this._emit('trader_exchange', { fromId, toId });
    return { ok: true };
  }

  recordAlienSeal(sealId) {
    if (this.data.worldState.alienSealsFound.includes(sealId)) return false;
    this.data.worldState.alienSealsFound.push(sealId);
    this.data.sapphires += 15;
    this._emit('seal_found', { sealId });
    return true;
  }
}
