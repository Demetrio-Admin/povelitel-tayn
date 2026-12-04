/**
 * src/v2/state/systems/arena.js — Арена (с этапа 9 — Круг ведьм, см. circle.js), рейтинги и стартовый список соперников.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */

import balanceConfig from '../../../../config/balance.config.json' with { type: 'json' };
import { calcSquadPower } from '../../../../engine/combatSim.js';

export function createSeededArenaRoster() {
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

export class ArenaSystem {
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
    // Этап 9: Круг ведьм — знаки, лучшее место, письма Матрёны
    const circle = this._afterCircleBattle ? this._afterCircleBattle(!!result.victory) : null;
    this._emit('arena_battle', { oldRank, newRank, victory: result.victory });
    return { ok: true, oldRank, newRank, circle };
  }

  claimDailyArenaPayout() {
    // Этап 9: выплата 20:00 идёт по таблице Круга ведьм (знаки Круга вместо звёздных жетонов)
    if (this.claimCirclePayout) return this.claimCirclePayout();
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

  dismissArenaNotice() {
    this.data.arena.pendingNotice = null;
    this._emit('arena_notice_dismissed');
  }
}
