/**
 * src/v2/state/initialState.js — новое сохранение v2 (форма данных, которую читает и мигрирует save.js).
 */

import balanceConfig from '../../../config/balance.config.json' with { type: 'json' };
import { mskDateInfo } from './time.js';
import { SAVE_VERSION } from './save.js';
import { createSeededArenaRoster } from './systems/arena.js';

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
