/**
 * src/v2/state/GameState.js — полное реактивное состояние клиента «Колдовство v2.0» (Спринты 2–5).
 *
 * Все числа, формулы, рецепты, Алтари, Арена, SKU, VIP 1–12 и урожаи берутся строго из config/balance.config.json.
 * Контракт 1-в-1 зеркалирует серверную схему supabase/v2/schema.sql.
 */

import balanceConfig from '../../../config/balance.config.json' with { type: 'json' };
import contentConfig from '../../../config/content.config.json' with { type: 'json' };
import {
  calcHeroAtk,
  calcSquadPower,
  calcUnitStats,
  getRankDef,
} from '../../../engine/combatSim.js';

const SAVE_KEY = 'koldovstvo_v2_save_v1';
const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary'];

function mskDateInfo(nowMs = Date.now()) {
  const mskMs = nowMs + balanceConfig.serverUtcOffsetHours * 3600_000;
  const d = new Date(mskMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hour = d.getUTCHours();
  const min = d.getUTCMinutes();
  const sec = d.getUTCSeconds();
  const dateStr = `${y}-${m}-${day}`;
  const cycle = `${dateStr}:${hour >= 20 ? '20' : hour >= 8 ? '08' : 'prev20'}`;
  // Минуты до 20:00 МСК (часа расчёта Арены)
  const curSecOfDay = hour * 3600 + min * 60 + sec;
  const payoutSecOfDay = balanceConfig.arenaAndShop.payoutHourServer * 3600;
  const secToPayout = curSecOfDay < payoutSecOfDay
    ? payoutSecOfDay - curSecOfDay
    : (86400 - curSecOfDay) + payoutSecOfDay;
  // ISO неделя для лимита 3/неделю
  const weekNum = Math.ceil((((d - new Date(Date.UTC(y, 0, 1))) / 86400000) + 1) / 7);
  return { dateStr, cycle, weekKey: `${y}-W${weekNum}`, secToPayout, hour, min };
}

function createSeededArenaRoster() {
  const names = [
    'Архимаг Ворон', 'Леди Заря', 'Ведун Клен', 'Травница Мира', 'Пепельный Страж',
    'Лунная Ирис', 'Мастер Жернов', 'Иней Севера', 'Совиный Зов', 'Огонь Очага',
    'Кот-Чародей', 'Грибной Знахарь', 'Смоляной Маг', 'Зеркальная Тень', 'Хранитель Рощи',
  ];
  const ranks = ['gold', 'purple', 'purple', 'blue', 'blue', 'blue', 'green', 'green', 'green', 'green', 'white', 'white', 'white', 'white', 'white'];
  const stars = [6, 5, 4, 4, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1];
  const stages = [30, 26, 23, 20, 18, 16, 13, 11, 9, 7, 5, 4, 3, 2, 1];
  const floors = [25, 23, 21, 18, 16, 15, 12, 10, 9, 7, 5, 4, 3, 2, 1];
  const summons = [420, 240, 160, 95, 65, 48, 35, 26, 20, 14, 10, 7, 5, 3, 1];

  return names.map((nickname, idx) => {
    const r = ranks[idx];
    const st = stars[idx];
    const famIds = idx < 5
      ? ['fam_badger', 'fam_ash_wolf', 'fam_owl']
      : idx < 10
        ? ['fam_badger', 'fam_fox', 'fam_owl']
        : idx < 13
          ? ['fam_badger', 'fam_hedgehog']
          : ['fam_badger'];
    const defenseSquad = {
      hero: { rank: r, atkStage: stages[idx] },
      spells: idx < 10 ? ['spell_fire', 'spell_ice'] : ['spell_fire'],
      familiars: famIds.map((id) => ({ id, rank: r, stars: st })),
      amulets: idx < 6 ? [{ id: 'amu_ember', rarity: idx === 0 ? 'legendary' : 'epic', level: Math.max(4, 18 - idx * 2) }] : [],
      potions: {},
    };
    return {
      id: `bot_arena_${idx + 1}`,
      nickname,
      rankPos: idx + 1,
      archmageLevel: Math.max(0, 12 - idx),
      maxTowerFloor: floors[idx],
      weekSummons: summons[idx],
      power: calcSquadPower(balanceConfig, defenseSquad),
      defenseSquad,
    };
  });
}

function createInitialState(guestUser = null) {
  const msk = mskDateInfo();
  return {
    version: balanceConfig.version,
    userId: guestUser?.id || 'guest_local',
    nickname: guestUser?.nickname || 'Ученик Хижины',
    isGuest: guestUser?.isGuest !== false,
    heroGender: 'witch',
    coins: 0,
    sapphires: 180,
    starDust: 0,
    moonEnergy: balanceConfig.worldAndEnergy.maxMoonEnergy,
    energyUpdatedAt: Date.now(),
    heroAtkStage: 1,
    activeSpells: ['spell_fire'],
    unlockedSpells: ['spell_fire'],
    squadSlots: [],
    squadFamiliarCap: 1,
    combatPotions: ['pot_smoke'],
    archmageXp: 0,
    archmageLevel: 0,
    maxTowerFloor: 0,
    onboardingStep: 0,
    heroChosen: false,
    hutSetupCelebrated: false,
    combatTips: {},
    habitChecklist: {
      firstSummon: false,
      firstCauldron: false,
      firstHeroAtk: false,
    },
    mythicTrialDone: false,
    mythicGiftClaimed: false,
    units: {
      hero: { id: 'hero', unlocked: true, rank: 'white', cauldronSlots: [false, false, false, false, false, false], stars: null, shards: 0 },
      fam_badger: { id: 'fam_badger', unlocked: false, rank: 'white', cauldronSlots: [false, false, false, false, false, false], stars: 1, shards: 0 },
      fam_fox: { id: 'fam_fox', unlocked: false, rank: 'white', cauldronSlots: [false, false, false, false, false, false], stars: 1, shards: 0 },
      fam_owl: { id: 'fam_owl', unlocked: false, rank: 'white', cauldronSlots: [false, false, false, false, false, false], stars: 1, shards: 0 },
      fam_raven: { id: 'fam_raven', unlocked: false, rank: 'white', cauldronSlots: [false, false, false, false, false, false], stars: 1, shards: 0 },
      fam_hedgehog: { id: 'fam_hedgehog', unlocked: false, rank: 'white', cauldronSlots: [false, false, false, false, false, false], stars: 1, shards: 0 },
      fam_ash_wolf: { id: 'fam_ash_wolf', unlocked: false, rank: 'white', cauldronSlots: [false, false, false, false, false, false], stars: 1, shards: 0 },
      fam_mirror_lynx: { id: 'fam_mirror_lynx', unlocked: false, rank: 'white', cauldronSlots: [false, false, false, false, false, false], stars: 1, shards: 0 },
    },
    inventory: {
      lunar_herb: 0,
      rune_dust: 0,
      glow_mushroom: 0,
      amber_resin: 0,
      silver_dew: 0,
      lunar_shard: 0,
      mill_pollen: 0,
      night_bloom: 0,
      lunar_token: 1,
      star_token: 0,
      pot_smoke: 1,
    },
    // 6 амулетов билда: [{ id, rarity, level, equipped }]
    amulets: [],
    // Очередь варки боевых зелий с таймерами (1–3 слота по Подписке и VIP 5)
    cauldronQueue: [],
    worldState: {
      currentLocation: 'hub',
      gladesUnlocked: ['glade_1'],
      masteredGlades: [],
      lastHarvestCycle: {}, // { glade_1: "2026-12-02:08" }
      harvestedNodes: {},
      defeatedGuards: {},
      openedSecrets: {},
      alienSealsFound: [],
      chapterChoice: null, // 'exile' | 'pact' | null
    },
    altars: {
      lunarPulls: 0,
      lunarPity: 0,
      starPulls: 0,
      starPity: 0,
      starBannerIdx: 0, // 0 = fam_ash_wolf (Неделя 1), 1 = fam_mirror_lynx (Неделя 2)
      totalWeekSummons: 0,
      lastFreeLunarAt: 0,
    },
    arena: {
      rankPos: 16,
      ratingPoints: 1000,
      attacksUsedToday: 0,
      extraBuysToday: 0,
      resetDate: msk.dateStr,
      lastPayoutDate: null,
      pendingNotice: null, // { by, oldRank, newRank, minLeft }
      battleLog: [],
      roster: createSeededArenaRoster(),
    },
    shop: {
      orders: {},
      weeklyCaps: {},
      firstGemBought: {},
      activeOffers: {}, // { revenge|boost|pity: { expiresAt, cooldownUntil } }
      subExpiresAt: 0,
      subLastClaimDate: null,
      moonPassActive: false,
      vipDailyClaimedDate: null,
      vipWeeklyMythicWeek: null,
      bossRaidsToday: 0,
      bossResetsToday: 0,
      energyRefillsToday: 0,
      dailyDate: msk.dateStr,
      traderBoughtToday: {},
    },
    casesCompleted: [],
    grimoireClaimed: [],
  };
}

export class GameStateStore {
  constructor() {
    this.cfg = balanceConfig;
    this.listeners = new Set();
    this.data = createInitialState();
  }

  init(guestUser, { reset = false } = {}) {
    const base = createInitialState(guestUser);
    if (!reset) {
      try {
        const raw = globalThis.localStorage?.getItem(SAVE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.version) {
            this.data = {
              ...base,
              ...parsed,
              units: { ...base.units, ...(parsed.units || {}) },
              inventory: { ...base.inventory, ...(parsed.inventory || {}) },
              worldState: { ...base.worldState, ...(parsed.worldState || {}) },
              altars: { ...base.altars, ...(parsed.altars || {}) },
              arena: { ...base.arena, ...(parsed.arena || {}) },
              shop: { ...base.shop, ...(parsed.shop || {}) },
            };
            this.data.userId = guestUser?.id || this.data.userId;
            if (guestUser?.nickname && !guestUser.isGuest) {
              this.data.nickname = guestUser.nickname;
              this.data.isGuest = false;
            }
            this.tickClock();
            this._emit();
            return this.data;
          }
        }
      } catch {
        // fallback к новому состоянию
      }
    }
    this.data = base;
    this.save();
    this._emit();
    return this.data;
  }

  reset(guestUser) {
    try {
      globalThis.localStorage?.removeItem(SAVE_KEY);
    } catch { /* noop */ }
    return this.init(guestUser, { reset: true });
  }

  save() {
    try {
      globalThis.localStorage?.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch { /* noop */ }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit(eventName = 'change', payload = null) {
    this.save();
    for (const fn of this.listeners) fn(this.data, eventName, payload);
  }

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

  // --- Профиль и первые 60 секунд ---

  setHeroGender(gender) {
    if (gender !== 'witch' && gender !== 'warlock') return;
    this.data.heroGender = gender;
    this._emit('hero_gender', gender);
  }

  setNickname(nick) {
    const clean = String(nick || '').trim().slice(0, 20);
    if (!clean) return false;
    this.data.nickname = clean;
    this.data.isGuest = false;
    this._emit('nickname', clean);
    return true;
  }

  /** Выбор героя одним касанием при первом входе в Хижину (эффект владения). */
  chooseHero(gender) {
    this.data.heroChosen = true;
    this.setHeroGender(gender);
  }

  /**
   * «Обустройство Хижины»: 2 из 5 шагов уже засчитаны за крыльцо (эффект форы),
   * оставшиеся 3 — привычный цикл Алтарь → Котёл → Сила магии.
   */
  get hutSetup() {
    const d = this.data;
    const done = {
      rescue_badger: !!d.units.fam_badger?.unlocked,
      porch_seal: (d.worldState.alienSealsFound || []).includes('seal_porch_01'),
      first_summon: !!d.habitChecklist.firstSummon,
      first_cauldron: !!d.habitChecklist.firstCauldron,
      first_hero_atk: !!d.habitChecklist.firstHeroAtk,
    };
    const steps = contentConfig.hutSetup.steps.map((st) => ({ ...st, done: !!done[st.id] }));
    const doneCount = steps.filter((st) => st.done).length;
    return {
      steps,
      doneCount,
      total: steps.length,
      current: steps.find((st) => !st.done) || null,
      complete: doneCount === steps.length,
    };
  }

  /** Разовые подсказки боя: показываются один раз за всю игру. */
  markCombatTip(id) {
    if (!this.data.combatTips) this.data.combatTips = {};
    if (this.data.combatTips[id]) return false;
    this.data.combatTips[id] = true;
    this.save();
    return true;
  }

  markHutSetupCelebrated() {
    if (this.data.hutSetupCelebrated) return false;
    this.data.hutSetupCelebrated = true;
    this._emit('hut_setup_done');
    return true;
  }

  completeRescueBadger() {
    if (this.data.onboardingStep >= 1) return false;
    this.data.units.fam_badger.unlocked = true;
    if (!this.data.squadSlots.includes('fam_badger')) {
      this.data.squadSlots.push('fam_badger');
    }
    this.data.onboardingStep = 1;
    this._emit('onboarding', { step: 1 });
    return true;
  }

  completeTutorialCombat() {
    const loot = this.cfg.worldAndEnergy.tutorialStarterLoot;
    if (this.data.onboardingStep < 2) {
      this.data.coins += loot.coins || 0;
      for (const [k, v] of Object.entries(loot)) {
        if (k !== 'coins') this.addItem(k, v);
      }
      this.data.onboardingStep = 2;
    }
    this._emit('onboarding', { step: 2, loot });
    return loot;
  }

  completeInspectAlienSeal() {
    if (this.data.onboardingStep < 3) {
      this.data.onboardingStep = 3;
      if (!this.data.worldState.alienSealsFound.includes('seal_porch_01')) {
        this.data.worldState.alienSealsFound.push('seal_porch_01');
      }
      this._emit('onboarding', { step: 3 });
      return true;
    }
    return false;
  }

  enterHubInterior() {
    if (this.data.onboardingStep < 4) this.data.onboardingStep = 4;
    this.data.worldState.currentLocation = 'hub';
    this._emit('location', 'hub');
  }

  setLocation(locId) {
    this.data.worldState.currentLocation = locId;
    this._emit('location', locId);
  }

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
    const table = def.rarity === 'mythic' ? this.cfg.stars.mythicShards : this.cfg.stars.baseShards;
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
      u.unlocked = true;
      u.stars = 1;
      if (this.data.squadSlots.length < this.data.squadFamiliarCap && !this.data.squadSlots.includes(unitId)) {
        this.data.squadSlots.push(unitId);
      }
      this.activateTriggerOffer('boost');
      this._emit('star_promote', { unitId, unlocked: true, stars: 1 });
      return { ok: true, unlocked: true, stars: 1 };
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

  // --- Спринт 3: Лунный и Звёздный Алтари (×1 / ×10, гаранты 10 / 50, лавка Звёздной пыли) ---

  summonAltar(altarType = 'lunar', count = 1) {
    if (!['lunar', 'star'].includes(altarType) || ![1, 10].includes(count)) {
      return { ok: false, reason: 'invalid_args' };
    }
    const isLunar = altarType === 'lunar';
    const cfgAltar = isLunar ? this.cfg.altars.lunar : this.cfg.altars.star;
    const tokenKey = isLunar ? 'lunar_token' : 'star_token';
    const hasFreeDaily = isLunar && count === 1 && (Date.now() - (this.data.altars.lastFreeLunarAt || 0) >= cfgAltar.freeCooldownHours * 3600_000) && this.data.altars.lunarPulls > 0;
    const hasTokens = this.itemQty(tokenKey) >= count;
    const gemPrice = count === 10 ? cfgAltar.tenSapphires : cfgAltar.singleSapphires;

    if (!hasFreeDaily && !hasTokens && this.data.sapphires < gemPrice) {
      return { ok: false, reason: 'sapphires' };
    }
    if (hasFreeDaily) this.data.altars.lastFreeLunarAt = Date.now();
    else if (hasTokens) this.addItem(tokenKey, -count);
    else this.data.sapphires -= gemPrice;

    const baseIds = ['fam_badger', 'fam_fox', 'fam_owl', 'fam_raven', 'fam_hedgehog'];
    const amuIds = Object.keys(this.cfg.amulets.catalog);
    const bannerUnit = this.cfg.altars.star.rotation[this.data.altars.starBannerIdx % this.cfg.altars.star.rotation.length];
    const drops = [];
    let totalDust = 0;

    for (let i = 0; i < count; i++) {
      this.data.altars.totalWeekSummons += 1;

      if (isLunar) {
        this.data.altars.lunarPulls += 1;
        this.data.altars.lunarPity += 1;

        if (this.data.altars.lunarPulls === 1) {
          const fid = cfgAltar.firstSummonUnit;
          this.data.units[fid].unlocked = true;
          this.data.units[fid].stars = Math.max(1, this.data.units[fid].stars || 1);
          this.data.habitChecklist.firstSummon = true;
          this.data.altars.lunarPity = 0;
          this.activateTriggerOffer('boost');
          drops.push({ kind: 'familiar', unitId: fid, shards: 20, isNew: true });
        } else if (this.data.altars.lunarPity >= cfgAltar.pityInterval) {
          this.data.altars.lunarPity = 0;
          const fid = baseIds[this.data.altars.lunarPulls % baseIds.length];
          const wasUnlocked = this.data.units[fid].unlocked;
          if (!wasUnlocked) {
            this.data.units[fid].unlocked = true;
            this.data.units[fid].stars = 1;
            this.activateTriggerOffer('boost');
          } else {
            totalDust += this.addFamiliarShards(fid, 20).dustGained;
          }
          drops.push({ kind: 'familiar', unitId: fid, shards: 20, isNew: !wasUnlocked });
        } else {
          const r = Math.random() * 100;
          if (r < 6) {
            const fid = baseIds[Math.floor(Math.random() * baseIds.length)];
            const wasUnlocked = this.data.units[fid].unlocked;
            if (!wasUnlocked) { this.data.units[fid].unlocked = true; this.data.units[fid].stars = 1; this.activateTriggerOffer('boost'); }
            else totalDust += this.addFamiliarShards(fid, 20).dustGained;
            drops.push({ kind: 'familiar', unitId: fid, shards: 20, isNew: !wasUnlocked });
          } else if (r < 40) {
            const fid = baseIds[Math.floor(Math.random() * baseIds.length)];
            totalDust += this.addFamiliarShards(fid, 5).dustGained;
            drops.push({ kind: 'shards', unitId: fid, shards: 5 });
          } else if (r < 55) {
            const aid = amuIds[Math.floor(Math.random() * amuIds.length)];
            const rarity = Math.random() < 0.35 ? 'rare' : 'common';
            this.grantAmulet(aid, rarity);
            drops.push({ kind: 'amulet', amuletId: aid, rarity });
          } else if (r < 85) {
            this.addItem('rune_dust', 5);
            drops.push({ kind: 'resource', itemId: 'rune_dust', qty: 5 });
          } else {
            this.addItem('pot_smoke', 1);
            drops.push({ kind: 'potion', itemId: 'pot_smoke', qty: 1 });
          }
        }
      } else {
        // Звёздный Алтарь (Мифический: 1.5% база, +5%/бросок с 36-го, 100% на 50-м)
        this.data.altars.starPulls += 1;
        this.data.altars.starPity += 1;
        const p = this.data.altars.starPity;
        const mythicRate = p >= cfgAltar.hardPity
          ? 1.0
          : p >= cfgAltar.softPityStart
            ? Math.min(1.0, cfgAltar.baseMythicRate + (p - (cfgAltar.softPityStart - 1)) * cfgAltar.softPityStep)
            : cfgAltar.baseMythicRate;

        if (Math.random() < mythicRate) {
          this.data.altars.starPity = 0;
          const wasUnlocked = this.data.units[bannerUnit].unlocked;
          if (!wasUnlocked) {
            this.data.units[bannerUnit].unlocked = true;
            this.data.units[bannerUnit].stars = 1;
            this.activateTriggerOffer('boost');
          } else {
            totalDust += this.addFamiliarShards(bannerUnit, 50).dustGained;
          }
          drops.push({ kind: 'mythic_full', unitId: bannerUnit, shards: 50, isNew: !wasUnlocked });
        } else {
          const r = Math.random() * 98.5;
          if (r < 18) {
            const sh = 5 + Math.floor(Math.random() * 6);
            totalDust += this.addFamiliarShards(bannerUnit, sh).dustGained;
            drops.push({ kind: 'mythic_shards', unitId: bannerUnit, shards: sh });
          } else if (r < 53) {
            const fid = baseIds[Math.floor(Math.random() * baseIds.length)];
            const sh = 10 + Math.floor(Math.random() * 6);
            totalDust += this.addFamiliarShards(fid, sh).dustGained;
            drops.push({ kind: 'shards', unitId: fid, shards: sh });
          } else if (r < 68.5) {
            const aid = amuIds[Math.floor(Math.random() * amuIds.length)];
            const rarity = Math.random() < 0.35 ? 'epic' : 'rare';
            this.grantAmulet(aid, rarity);
            drops.push({ kind: 'amulet', amuletId: aid, rarity });
          } else if (r < 88.5) {
            this.addItem('mill_pollen', 8);
            drops.push({ kind: 'resource', itemId: 'mill_pollen', qty: 8 });
          } else {
            this.addItem('pot_second_breath', 1);
            drops.push({ kind: 'potion', itemId: 'pot_second_breath', qty: 1 });
          }
        }
      }
    }

    if (!isLunar) {
      const left = cfgAltar.hardPity - this.data.altars.starPity;
      if (left > 0 && left <= 5) this.activateTriggerOffer('pity');
    }

    this._emit('summon', { altarType, count, drops, totalDust });
    return { ok: true, drops, drop: drops[0], totalDust };
  }

  // Сохраняем совместимость с Спринтом 2
  summonLunar() {
    return this.summonAltar('lunar', 1);
  }

  buyStarDustItem(key, mythicChoice = 'fam_ash_wolf') {
    const offer = this.cfg.stars.starDustShop[key];
    if (!offer) return { ok: false, reason: 'unknown' };
    if (this.data.starDust < offer.price) return { ok: false, reason: 'star_dust' };
    this.data.starDust -= offer.price;
    const amuIds = Object.keys(this.cfg.amulets.catalog);
    if (key === 'pot_second_breath') this.addItem('pot_second_breath', offer.qty);
    else if (key === 'amulet_epic_box') this.grantAmulet(amuIds[Math.floor(Math.random() * amuIds.length)], 'epic');
    else if (key === 'amulet_legendary_box') this.grantAmulet(amuIds[Math.floor(Math.random() * amuIds.length)], 'legendary');
    else if (key === 'mythic_shards_10') this.addFamiliarShards(mythicChoice, offer.qty);
    this._emit('star_dust_buy', { key });
    return { ok: true };
  }

  // --- Отряд, заклинания, боевой пояс ---

  toggleSquadFamiliar(unitId) {
    const u = this.data.units[unitId];
    if (!u || !u.unlocked || unitId === 'hero') return false;
    const idx = this.data.squadSlots.indexOf(unitId);
    if (idx >= 0) {
      this.data.squadSlots.splice(idx, 1);
    } else {
      if (this.data.squadSlots.length >= this.data.squadFamiliarCap) this.data.squadSlots.shift();
      this.data.squadSlots.push(unitId);
    }
    this._emit('squad_change');
    return true;
  }

  toggleActiveSpell(spellId) {
    if (!this.data.unlockedSpells.includes(spellId)) return false;
    const idx = this.data.activeSpells.indexOf(spellId);
    if (idx >= 0) {
      if (this.data.activeSpells.length <= 1) return false;
      this.data.activeSpells.splice(idx, 1);
    } else {
      if (this.data.activeSpells.length >= 2) this.data.activeSpells.shift();
      this.data.activeSpells.push(spellId);
    }
    this._emit('spells_change');
    return true;
  }

  toggleCombatPotion(potionId) {
    if (this.cfg.potions[potionId]?.type !== 'combat') return false;
    const idx = this.data.combatPotions.indexOf(potionId);
    if (idx >= 0) {
      this.data.combatPotions.splice(idx, 1);
    } else {
      if (this.data.combatPotions.length >= 2) this.data.combatPotions.shift();
      this.data.combatPotions.push(potionId);
    }
    this._emit('potions_belt_change');
    return true;
  }

  // --- Спринт 4: Арена, 4 рейтинга Гонки, Магазин 100k+, VIP 1–12, Триггеры, Пробный Мифический ---

  get arenaAttacksRemaining() {
    this.tickClock();
    const total = this.cfg.arenaAndShop.dailyFreeAttacks + (this.data.arena.extraBuysToday || 0);
    return Math.max(0, total - (this.data.arena.attacksUsedToday || 0));
  }

  getArenaOpponents() {
    const myRank = this.data.arena.rankPos;
    const roster = this.data.arena.roster;
    const higher = roster.filter((r) => r.rankPos < myRank).sort((a, b) => b.rankPos - a.rankPos);
    const pick = [];
    if (higher.length >= 3) {
      pick.push(higher[0], higher[Math.min(2, higher.length - 1)], higher[Math.min(5, higher.length - 1)]);
    } else {
      pick.push(...higher, ...roster.slice(0, 3 - higher.length));
    }
    return [...new Map(pick.map((r) => [r.id, r])).values()].slice(0, 3);
  }

  buyArenaAttempt() {
    this.tickClock();
    const maxBuys = this.vipInfo.extraArenaBuys || 0;
    const bought = this.data.arena.extraBuysToday || 0;
    if (bought >= maxBuys) return { ok: false, reason: 'vip_limit', maxBuys };
    const price = this.cfg.arenaAndShop.extraAttackSapphires[bought] || 400;
    if (this.data.sapphires < price) return { ok: false, reason: 'sapphires', price };
    this.data.sapphires -= price;
    this.data.arena.extraBuysToday += 1;
    this._emit('arena_buy');
    return { ok: true, price };
  }

  resolveArenaBattle(defender, result) {
    this.tickClock();
    if (this.arenaAttacksRemaining <= 0) return { ok: false, reason: 'no_attempts' };
    const oldRank = this.data.arena.rankPos;
    let newRank = oldRank;
    this.data.arena.attacksUsedToday += 1;

    if (result.victory) {
      if (defender && defender.rankPos < oldRank) {
        newRank = defender.rankPos;
        const bot = this.data.arena.roster.find((r) => r.id === defender.id);
        if (bot) bot.rankPos = oldRank;
        this.data.arena.rankPos = newRank;
      }
      this.data.arena.ratingPoints += 25;
      this.data.coins += 120;
    } else {
      this.data.arena.ratingPoints = Math.max(800, this.data.arena.ratingPoints - 8);
      if (result.triggerRevengeOffer) this.activateTriggerOffer('revenge');
    }

    this.data.arena.battleLog.unshift({
      at: Date.now(),
      opponent: defender?.nickname || 'Соперник',
      victory: !!result.victory,
      oldRank,
      newRank,
    });
    this.data.arena.battleLog = this.data.arena.battleLog.slice(0, 12);
    this._emit('arena_battle', { oldRank, newRank, victory: result.victory });
    return { ok: true, oldRank, newRank };
  }

  claimDailyArenaPayout() {
    const msk = this.mskInfo;
    if (this.data.arena.lastPayoutDate === msk.dateStr) return { ok: false, reason: 'already_claimed' };
    const rank = this.data.arena.rankPos;
    const tier = this.cfg.arenaAndShop.arenaDailyPayouts.find((t) => rank <= t.maxRank)
      || this.cfg.arenaAndShop.arenaDailyPayouts[this.cfg.arenaAndShop.arenaDailyPayouts.length - 1];
    this.data.arena.lastPayoutDate = msk.dateStr;
    this.data.sapphires += tier.sapphires || 0;
    this.data.coins += tier.coins || 0;
    if (tier.mythicShards) this.addFamiliarShards('fam_ash_wolf', tier.mythicShards);
    if (tier.baseShards) this.addFamiliarShards('fam_badger', tier.baseShards);
    if (tier.starTokens) this.addItem('star_token', tier.starTokens);
    if (tier.lunarTokens) this.addItem('lunar_token', tier.lunarTokens);
    this._emit('arena_payout', { rank, tier });
    return { ok: true, rank, tier };
  }

  getLeaderboard(kind = 'arena') {
    const me = {
      id: this.data.userId,
      nickname: `${this.data.nickname} (Вы)`,
      isMe: true,
      rankPos: this.data.arena.rankPos,
      archmageLevel: this.data.archmageLevel,
      maxTowerFloor: this.data.maxTowerFloor,
      power: this.squadPower,
      weekSummons: this.data.altars.totalWeekSummons,
    };
    const all = [...this.data.arena.roster, me];
    if (kind === 'arena') {
      return all.sort((a, b) => a.rankPos - b.rankPos);
    }
    if (kind === 'tower') {
      return all.sort((a, b) => b.maxTowerFloor - a.maxTowerFloor || b.power - a.power)
        .map((r, i) => ({ ...r, displayRank: i + 1 }));
    }
    if (kind === 'power') {
      return all.sort((a, b) => b.power - a.power)
        .map((r, i) => ({ ...r, displayRank: i + 1 }));
    }
    return all.sort((a, b) => b.weekSummons - a.weekSummons || b.power - a.power)
      .map((r, i) => ({ ...r, displayRank: i + 1 }));
  }

  // Триггер-офферы (таймер 2 ч, КД 24 ч)
  activateTriggerOffer(key, nowMs = Date.now()) {
    const existing = this.data.shop.activeOffers[key];
    if (existing && existing.cooldownUntil > nowMs) return false;
    this.data.shop.activeOffers[key] = {
      key,
      activatedAt: nowMs,
      expiresAt: nowMs + this.cfg.arenaAndShop.triggerOfferDurationSec * 1000,
      cooldownUntil: nowMs + this.cfg.arenaAndShop.triggerOfferCooldownSec * 1000,
      purchased: false,
    };
    this._emit('trigger_offer', { key });
    return true;
  }

  getActiveTriggerOffers(nowMs = Date.now()) {
    return Object.values(this.data.shop.activeOffers)
      .filter((o) => !o.purchased && o.expiresAt > nowMs);
  }

  // Покупки магазина SKU (идемпотентность, лимит 3/нед, ×2 первый пакет, VIP 1–12)
  purchaseSku(skuId, { orderId } = {}) {
    const sku = this.cfg.arenaAndShop.skus.find((s) => s.sku === skuId);
    if (!sku) return { ok: false, reason: 'unknown_sku' };
    const oid = orderId || `ord_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
    if (this.data.shop.orders[oid]) return { ok: true, idempotent: true, orderId: oid };

    const msk = this.mskInfo;
    if (sku.limit === 'once' && Object.values(this.data.shop.orders).some((o) => o.sku === skuId)) {
      return { ok: false, reason: 'once_limit' };
    }
    if (sku.limit === 'weekly_3') {
      const capKey = `${msk.weekKey}:${skuId}`;
      const cur = this.data.shop.weeklyCaps[capKey] || 0;
      if (cur >= this.cfg.arenaAndShop.weeklyChestLimit) return { ok: false, reason: 'weekly_limit' };
      this.data.shop.weeklyCaps[capKey] = cur + 1;
    }

    let gems = sku.sapphires || sku.sapphiresInstant || sku.sapphiresTotal || 0;
    if (sku.firstPurchaseDouble && !this.data.shop.firstGemBought[skuId]) {
      gems *= 2;
      this.data.shop.firstGemBought[skuId] = true;
    }
    this.data.sapphires += gems;
    if (sku.lunarTokens) this.addItem('lunar_token', sku.lunarTokens);
    if (sku.starTokens) this.addItem('star_token', sku.starTokens);
    if (sku.potions) {
      for (const [pid, qty] of Object.entries(sku.potions)) this.addItem(pid, qty);
    }
    if (sku.amuletRarity) {
      const rarity = sku.amuletRarity.includes('legendary') ? 'legendary' : sku.amuletRarity.includes('epic') ? 'epic' : 'rare';
      const amuIds = Object.keys(this.cfg.amulets.catalog);
      this.grantAmulet(amuIds[Math.floor(Math.random() * amuIds.length)], rarity);
    }
    if (sku.rareShards) this.addFamiliarShards('fam_owl', sku.rareShards);
    if (sku.baseShards) this.addFamiliarShards('fam_badger', sku.baseShards);
    if (sku.mythicShards) {
      const bannerUnit = this.cfg.altars.star.rotation[this.data.altars.starBannerIdx % this.cfg.altars.star.rotation.length];
      this.addFamiliarShards(bannerUnit, sku.mythicShards);
    }
    if (sku.cauldronChest) {
      this.data.coins += sku.cauldronChest.includes('gold') ? 25000 : sku.cauldronChest.includes('purple') ? 8000 : 2500;
      for (const r of ['lunar_herb', 'rune_dust', 'glow_mushroom', 'amber_resin', 'silver_dew', 'lunar_shard', 'mill_pollen']) {
        this.addItem(r, sku.cauldronChest.includes('gold') ? 50 : 18);
      }
    }
    if (skuId === 'sku_sub_cottage') {
      this.data.shop.subExpiresAt = Math.max(Date.now(), this.data.shop.subExpiresAt || 0) + 30 * 86400_000;
    }
    if (skuId === 'sku_moon_pass') this.data.shop.moonPassActive = true;
    if (skuId === 'sku_trig_revenge' && this.data.shop.activeOffers.revenge) this.data.shop.activeOffers.revenge.purchased = true;
    if (skuId === 'sku_trig_boost' && this.data.shop.activeOffers.boost) this.data.shop.activeOffers.boost.purchased = true;
    if (skuId === 'sku_trig_pity' && this.data.shop.activeOffers.pity) this.data.shop.activeOffers.pity.purchased = true;

    // Статус Архимага (1 ₽ = 1 очко, несгораемый)
    this.data.archmageXp += sku.priceRub;
    let newVip = 0;
    for (let i = 0; i < this.cfg.arenaAndShop.archmageThresholds.length; i++) {
      if (this.data.archmageXp >= this.cfg.arenaAndShop.archmageThresholds[i]) newVip = i + 1;
    }
    this.data.archmageLevel = newVip;
    this.data.shop.orders[oid] = { sku: skuId, priceRub: sku.priceRub, at: Date.now() };
    this._emit('purchase', { orderId: oid, skuId, gems, archmageLevel: newVip });
    return { ok: true, orderId: oid, gems, archmageLevel: newVip };
  }

  claimVipDailyChest() {
    if (!this.vipInfo.dailyChest) return { ok: false, reason: 'vip_too_low' };
    const today = this.mskInfo.dateStr;
    if (this.data.shop.vipDailyClaimedDate === today) return { ok: false, reason: 'already_claimed' };
    this.data.shop.vipDailyClaimedDate = today;
    this.data.coins += 400;
    this.addItem('rune_dust', 5);
    this.addItem('lunar_token', 1);
    this._emit('vip_daily_claim');
    return { ok: true, coins: 400, rune_dust: 5, lunar_token: 1 };
  }

  claimSubscriptionDaily() {
    if (!this.subscriptionActive) return { ok: false, reason: 'no_sub' };
    const today = this.mskInfo.dateStr;
    if (this.data.shop.subLastClaimDate === today) return { ok: false, reason: 'already_claimed' };
    this.data.shop.subLastClaimDate = today;
    this.data.sapphires += 100;
    this._emit('sub_daily_claim', { sapphires: 100 });
    return { ok: true, sapphires: 100 };
  }

  claimVipWeeklyMythicChest() {
    if (this.data.archmageLevel < 9) return { ok: false, reason: 'vip_too_low' };
    const wk = this.mskInfo.weekKey;
    if (this.data.shop.vipWeeklyMythicWeek === wk) return { ok: false, reason: 'already_claimed' };
    const shards = this.vipInfo.weeklyMythicChestShards || 30;
    this.data.shop.vipWeeklyMythicWeek = wk;
    this.addFamiliarShards('fam_ash_wolf', shards);
    this._emit('vip_weekly_claim', { shards });
    return { ok: true, shards };
  }

  dismissArenaNotice() {
    this.data.arena.pendingNotice = null;
    this._emit('arena_notice_dismissed');
  }

  claimMythicTrialReward() {
    if (this.data.mythicGiftClaimed) return { ok: false, reason: 'already_claimed' };
    this.data.mythicTrialDone = true;
    this.data.mythicGiftClaimed = true;
    const gift = this.cfg.altars.star.starterGiftShards;
    this.addFamiliarShards('fam_ash_wolf', gift);
    this._emit('mythic_trial_reward', { shards: gift });
    return { ok: true, shards: gift };
  }

  // --- Спринт 5: Поляны 1–4, 12-часовой урожай + 1-тап сбор, Рейды, Дела, Торговец, Развилка Мельницы ---

  unlockGlade(gladeId) {
    if (!this.data.worldState.gladesUnlocked.includes(gladeId)) {
      this.data.worldState.gladesUnlocked.push(gladeId);
    }
  }

  unlockSpell(spellId) {
    if (!this.data.unlockedSpells.includes(spellId)) {
      this.data.unlockedSpells.push(spellId);
      if (this.data.activeSpells.length < 2) this.data.activeSpells.push(spellId);
    }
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
    this.data.worldState.openedSecrets[gladeId] = true;
    const rew = g.secret.rewards || {};
    if (rew.sapphires) this.data.sapphires += rew.sapphires;
    if (rew.coins) this.data.coins += rew.coins;
    if (rew.rune_dust) this.addItem('rune_dust', rew.rune_dust);
    if (rew.amulet) this.grantAmulet(rew.amulet, 'common');
    this._emit('glade_secret', { gladeId, rewards: rew });
    return { ok: true, rewards: rew };
  }

  chooseMillOutcome(choice) {
    if (choice !== 'exile' && choice !== 'pact') return { ok: false, reason: 'invalid' };
    if (this.data.worldState.chapterChoice) return { ok: false, reason: 'already_chosen' };
    this.data.worldState.chapterChoice = choice;
    if (!this.data.worldState.masteredGlades.includes('glade_4')) {
      this.data.worldState.masteredGlades.push('glade_4');
    }
    if (choice === 'exile') {
      const ex = this.cfg.worldAndEnergy.glades[3].moralChoice.exile;
      this.data.coins += ex.coins;
      this.data.sapphires += ex.sapphires;
      this.grantAmulet(ex.amulet.id, ex.amulet.rarity);
    }
    this._emit('mill_choice', { choice });
    return { ok: true, choice };
  }

  // Дела Доски поручений и 4 детективных зелья
  completeCase(caseId) {
    if (this.data.casesCompleted.includes(caseId)) return { ok: false, reason: 'completed' };
    const c = contentConfig.noticeBoardCases.find((x) => x.id === caseId);
    if (!c) return { ok: false, reason: 'unknown' };
    if (c.requiresSpell && !this.data.unlockedSpells.includes(c.requiresSpell)) {
      return { ok: false, reason: `spell:${c.requiresSpell}` };
    }
    if (c.requiresPotion && this.itemQty(c.requiresPotion) < 1) {
      return { ok: false, reason: `potion:${c.requiresPotion}` };
    }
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
      { id: 'tr_dust', label: 'Мешок Рунической пыли ×6', itemId: 'rune_dust', qty: 6, coins: Math.round(240 * disc) },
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

  // Единая фиксация результата боя (PvE / Поляны 1–4 / Башня / Арена / Пробник Мифического)
  applyCombatOutcome(meta, result) {
    if (result?.actionsLog) {
      for (const act of result.actionsLog) {
        if (act.type === 'potion') this.addItem(act.id, -1);
      }
    }
    if (meta.mode === 'arena') {
      return this.resolveArenaBattle(meta.defender, result);
    }
    if (!result?.victory) {
      if (result?.triggerRevengeOffer) this.activateTriggerOffer('revenge');
      this._emit('combat_defeat', { meta, result });
      return null;
    }

    let rewards = {};
    if (meta.mode === 'tutorial') {
      rewards = this.completeTutorialCombat();
    } else if (meta.mode === 'mythic_trial') {
      const r = this.claimMythicTrialReward();
      rewards = r.ok ? { fam_ash_wolf_shards: r.shards } : {};
    } else if (meta.mode === 'glade') {
      const gladeIdx = this.cfg.worldAndEnergy.glades.findIndex((g) => g.id === meta.gladeId);
      const glade = this.cfg.worldAndEnergy.glades[gladeIdx];
      rewards = { ...(glade?.raid || { coins: 60, lunar_herb: 3, rune_dust: 2 }) };
      if (meta.guardId) {
        const gMap = (this.data.worldState.defeatedGuards[meta.gladeId] ||= {});
        gMap[meta.guardId] = true;
      }
      if (!this.data.worldState.masteredGlades.includes(meta.gladeId)) {
        this.data.worldState.masteredGlades.push(meta.gladeId);
      }
      // Открываем следующую поляну, нового фамильяра, слот отряда и новую стихию!
      if (glade?.unlocksFamiliar && !this.data.units[glade.unlocksFamiliar].unlocked) {
        this.data.units[glade.unlocksFamiliar].unlocked = true;
        this.data.units[glade.unlocksFamiliar].stars = 1;
        this.activateTriggerOffer('boost');
      }
      if (glade?.squadFamiliarCap && glade.squadFamiliarCap > this.data.squadFamiliarCap) {
        this.data.squadFamiliarCap = glade.squadFamiliarCap;
        if (glade.unlocksFamiliar && !this.data.squadSlots.includes(glade.unlocksFamiliar)) {
          this.data.squadSlots.push(glade.unlocksFamiliar);
        }
      }
      if (glade?.unlocksSpell) this.unlockSpell(glade.unlocksSpell);
      if (gladeIdx >= 0 && gladeIdx + 1 < this.cfg.worldAndEnergy.glades.length) {
        this.unlockGlade(this.cfg.worldAndEnergy.glades[gladeIdx + 1].id);
      }
      for (const [k, v] of Object.entries(rewards)) {
        if (k === 'coins') this.data.coins += v;
        else this.addItem(k, v);
      }
    } else if (meta.mode === 'tower') {
      const floor = meta.floor || 1;
      if (floor > this.data.maxTowerFloor) {
        this.data.maxTowerFloor = floor;
        const base = this.cfg.tower.floorRewardBase;
        rewards = {
          coins: Math.round(base.coins * (1 + (floor - 1) * 0.15)),
          rune_dust: base.rune_dust + Math.floor(floor / 5),
          sapphires: base.sapphires,
        };
        const ms = this.cfg.tower.milestoneRewards[String(floor)];
        if (ms) {
          if (ms.sapphires) rewards.sapphires += ms.sapphires;
          if (ms.lunarTokens) rewards.lunar_token = (rewards.lunar_token || 0) + ms.lunarTokens;
          if (ms.starTokens) rewards.star_token = (rewards.star_token || 0) + ms.starTokens;
          if (ms.unlocksSpell) this.unlockSpell(ms.unlocksSpell);
          if (ms.amulet) this.grantAmulet(ms.amulet.id, ms.amulet.rarity);
        }
        for (const [k, v] of Object.entries(rewards)) {
          if (k === 'coins') this.data.coins += v;
          else if (k === 'sapphires') this.data.sapphires += v;
          else this.addItem(k, v);
        }
      }
    }

    this._emit('combat_victory', { meta, result, rewards });
    return rewards;
  }
}

export const gameState = new GameStateStore();
