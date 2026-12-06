/**
 * src/next/game/initialState.js — новое сохранение новой версии (схема прототипа v2; мир основной игры — поле world).
 */

import balanceConfig from './config.js';
import { mskDateInfo } from './time.js';
import { SAVE_VERSION } from './save.js';
import { createSeededArenaRoster } from './systems/arena.js';

import { newUnitRecord } from './systems/familiars.js';

const FAMILIAR_IDS = balanceConfig.familiars.order;

export function createInitialState(guestUser = null) {
  const msk = mskDateInfo();
  return {
    version: balanceConfig.version,
    saveVersion: SAVE_VERSION,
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
    // Новая версия, этап 3: силы героини с уровнями (game/systems/powers.js). Огонь — с начала (пролог — этап 8);
    // activeSpells/unlockedSpells повторяют открытые силы для боя и сюжета прототипа
    powers: { fire: 1 },
    activeSpells: ['spell_fire'],
    unlockedSpells: ['spell_fire'],
    // Новая версия, этап 8: Барсука спасают из терна у крыльца (пролог) — до этого отряд пуст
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
    // Этап 5: сюжет главы (движок сцен) — флаги шагов, улики дела, выбор виновника, увиденные реплики
    story: { flags: {}, clues: [], verdict: null, seenLines: {}, resetNotice: false },
    habitChecklist: {
      firstSummon: false,
      firstCauldron: false,
      firstHeroAtk: false,
    },
    mythicTrialDone: false,
    mythicGiftClaimed: false,
    // Герой: уровень без предела (этап 2). Фамильяры — все 16 из familiars.order, открываются по ходу игры.
    heroLevel: 1,
    heroXp: 0,
    units: {
      hero: { id: 'hero', unlocked: true, rank: 'white', cauldronSlots: [false, false, false, false, false, false], stars: null, shards: 0, level: 1, xp: 0 },
      ...Object.fromEntries(FAMILIAR_IDS.map((id) => [id, newUnitRecord(id)])),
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
      pot_smoke: 1,
    },
    // Новая версия, этап 5: вещи и валюты (game/systems/bag.js). Жетоны призыва стали песнями колодца, знаки режимов
    // и звёздная пыль — одними знаками; сумка растёт от уровня и за сапфиры, сундук дома — от трофеев
    wellSongs: 1,
    signs: 0,
    bag: { bought: 0 },
    chest: {},
    trophies: [],
    bagUnified: true,
    // Новая версия, этап 6: Дом-хаб — что оттаяло (config/hub.js), сколько побед (колодец проступает после первой)
    hub: { revealed: {}, told: {} },
    // Новая версия, этап 9: лестница открытий после Поляны 1 (config/ladder.js) — сказанные строки и первые действия
    ladder: { seen: {}, first: {}, legacy: false },
    // Новая версия, этап 10: Оранжерея Ясны (config/greenhouse.js) — колпаки, семена, сбор дня, подарок Агафьи
    greenhouse: { slots: [], seeds: {}, harvestDate: null, gifted: false },
    victories: 0,
    // 6 амулетов билда: [{ id, rarity, level, equipped }]
    amulets: [],
    // Очередь варки боевых зелий с таймерами (1–3 слота по Подписке и VIP 5)
    cauldronQueue: [],
    worldState: {
      zones: {}, // этап 4: { [zoneId]: { nodes, groups, chests, puzzles, finds, visits } }
      awakenedGlades: [],
      currentZone: null,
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
