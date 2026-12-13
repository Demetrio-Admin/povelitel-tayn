/**
 * src/v2/state/systems/combatOutcome.js — единая фиксация результата боя.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */


import chapter1 from '../../../../config/chapter1/chapter.json' with { type: 'json' };
import { lootFor, TROPHY_BY_WORLD_ENEMY, TROPHIES } from '../../config/items.js';
import { BUD_LESSON, CHAPTER_BATTLES, isFirstGladeFight } from '../../config/chapterCombat.js';

export class CombatOutcomeSystem {
  /** Уровень кошмаров боя: поляны — по главе 1 (страж — свой уровень), Башня — по этажу. */
  combatEnemyLevel(meta) {
    if (meta.enemyLevel) return meta.enemyLevel;
    if (meta.mode === 'glade' && this.combatSpecFor) {
      const sp = this.combatSpecFor(meta);
      if (sp.guardLevel || sp.enemyLevel) return sp.guardLevel || sp.enemyLevel;
    }
    if (meta.mode === 'tower') return Math.max(1, Math.round((meta.floor || 1) * 1.4));
    if (meta.mode === 'tutorial') return 1;
    const g = chapter1.glades.find((x) => x.id === meta.gladeId);
    if (!g) return 1;
    return meta.guardId ? g.guard.level : g.levels[0];
  }

  /**
   * Новая версия: награда за врага мира — монеты и рунная пыль по уровню и числу кошмаров, добыча с каждого кошмара
   * (этап 5), вожак — вдвое, «Лучшая победа» и трофей за первую победу (на полку дома, сундук растёт).
   */
  resolveWorldEncounter(meta) {
    const lvl = meta.enemyLevel || 1;
    const n = meta.enemies?.length || 1;
    const rewards = { coins: 20 + 8 * lvl * n, rune_dust: 1 + Math.floor(lvl / 3), ...lootFor(meta.enemies, { boss: meta.boss }) };
    if (meta.boss || meta.tier === 'veteran') {
      rewards.coins *= 2;
      rewards.sapphires = 5;
    }
    if (meta.boss) this.recordVictory?.(lvl, meta.title || 'вожак', meta.enemies?.[0] || null);
    const trophy = meta.boss ? TROPHY_BY_WORLD_ENEMY[meta.enemyType] : null;
    for (const [k, v] of Object.entries(rewards)) {
      if (k === 'coins') this.data.coins += v;
      else if (k === 'sapphires') this.data.sapphires += v;
      else this.addItem(k, v);
    }
    if (trophy && this.addTrophy(trophy)) rewards.trophy = trophy;
    return rewards;
  }

  // Единая фиксация результата боя (PvE / Поляны 1–4 / Башня / Арена / Пробник Мифического)
  applyCombatOutcome(meta, result) {
    // Повторная доставка уже принятого результата не дублирует сюжетную награду, опыт и расход зелий.
    const guard = meta.mode === 'glade' && meta.guardId && CHAPTER_BATTLES[meta.gladeId];
    if (guard && (this.data.worldState.defeatedGuards?.[meta.gladeId]?.[meta.guardId] ||
        (meta.guardId === 'guard_1' && this.hasIgnition))) return {};
    if (meta.mode === 'tutorial' && this.data.onboardingStep >= 2) return {};
    const trial = this.firstGladeReward(meta);
    if (trial && meta.groupId && !this.groupReady(meta.zoneId, meta.groupId)) return {};
    if (result?.actionsLog) {
      for (const act of result.actionsLog) {
        if (act.type === 'potion') this.addItem(act.id, -1);
      }
    }
    // Зелье в дорогу срабатывает само (этап 3) и в лог действий не пишется
    for (const [id, n] of Object.entries(result?.stats?.autoPotions || {})) this.addItem(id, -n);
    if (meta.mode === 'arena') {
      return this.resolveArenaBattle(meta.defender, result);
    }
    if (!result?.victory) {
      if (result?.triggerRevengeOffer && !isFirstGladeFight(meta)) this.activateTriggerOffer('revenge');
      this._emit('combat_defeat', { meta, result });
      return null;
    }

    let rewards = {};
    this.data.victories = (this.data.victories || 0) + 1;   // этап 6: колодец у Хижины проступает после первой победы
    // этап 5: что занимало место до боя — награды сверх места пропадают («Сумка полна»)
    const bagBefore = this.bagSnapshot();
    const trophiesBefore = (this.data.trophies || []).length;
    if (meta.mode === 'hunt') {
      // Этап 6: Охота вместо рейдов — энергия и выбранная добыча при победе
      const r = this.resolveHunt(meta.gladeId, meta.huntTarget);
      rewards = r.ok ? r.rewards : {};
    } else if (meta.mode === 'tutorial') {
      rewards = this.completeTutorialCombat();
    } else if (meta.mode === 'mythic_trial') {
      const r = this.claimMythicTrialReward();
      rewards = r.ok ? { fam_ash_wolf_shards: r.shards } : {};
    } else if (meta.mode === 'glade' && meta.zoneId && meta.groupId) {
      // Этап 4: группа кошмаров зоны — добыча и возвращение через 30 минут, поляну не пробуждает
      rewards = this.resolveZoneGroup(meta);
      if (trial && meta.groupId === BUD_LESSON) this.story.flags.budLesson = true;
    } else if (meta.mode === 'glade') {
      const gladeIdx = this.cfg.worldAndEnergy.glades.findIndex((g) => g.id === meta.gladeId);
      const glade = this.cfg.worldAndEnergy.glades[gladeIdx];
      rewards = { ...(glade?.raid || { coins: 60, lunar_herb: 3, rune_dust: 2 }) };
      if (meta.guardId) {
        const gMap = (this.data.worldState.defeatedGuards[meta.gladeId] ||= {});
        // Пыль каждого стража — разовая сюжетная награда. В «до боя» резервируем место
        // под неё, а не под обычную добычу. Как и другие сюжетные вещи, она не пропадёт.
        if (guard) {
          rewards.rune_dust = guard.dust;
          bagBefore.rune_dust = (bagBefore.rune_dust || 0) + guard.dust;
          if (trial) rewards.coins = trial.coins;
        }
        gMap[meta.guardId] = true;
        // Этап 7: страж сюжета идёт в «Лучшую победу»
        const cg = chapter1.glades.find((x) => x.id === meta.gladeId);
        if (cg) this.recordVictory?.(cg.guard.level, `страж: ${glade?.name || meta.gladeId}`, cg.guard.template);
      }
      if (!this.data.worldState.masteredGlades.includes(meta.gladeId)) {
        this.data.worldState.masteredGlades.push(meta.gladeId);
      }
      // Стражи дают силы и место, но не меняют состав. Барсука спасают на крыльце,
      // Спорика — в коконе, а остальных — через free_zone_familiar в мире.
      const rewardFamiliar = guard ? null : glade?.unlocksFamiliar;
      if (rewardFamiliar && !this.data.units[rewardFamiliar].unlocked) {
        this.unlockFamiliar(rewardFamiliar);
        this.activateTriggerOffer('boost');
      }
      if (!trial && glade?.squadFamiliarCap && glade.squadFamiliarCap > this.data.squadFamiliarCap) {
        this.data.squadFamiliarCap = glade.squadFamiliarCap;
        if (rewardFamiliar && !this.data.squadSlots.includes(rewardFamiliar)) {
          this.data.squadSlots.push(rewardFamiliar);
        }
      }
      if (glade?.unlocksSpell) this.unlockSpell(glade.unlocksSpell);
      // Этап 5: Терновница роняет уголёк пекаря (дело №1) и свой шип (трофей на ранг Ежа)
      if (meta.gladeId === 'glade_1' && meta.guardId && !this.data.casesCompleted.includes('case_hearth_ember') && this.itemQty('baker_ember') < 1) {
        rewards.baker_ember = 1;
        rewards.trophy_thorn = 1;
      }
      if (gladeIdx >= 0 && gladeIdx + 1 < this.cfg.worldAndEnergy.glades.length) {
        this.unlockGlade(this.cfg.worldAndEnergy.glades[gladeIdx + 1].id);
      }
      for (const [k, v] of Object.entries(rewards)) {
        if (k === 'coins') this.data.coins += v;
        else this.addItem(k, v);
      }
    } else if (meta.mode === 'world') {
      // Новая версия, этап 1: враг мира основной игры (группа кошмаров по виду врага, см. src/next/combat/worldCombat.js)
      rewards = this.resolveWorldEncounter(meta);
    } else if (meta.mode === 'tower') {
      // Этап 7: 100 этажей, вехи без амулетов, дневник Ткача, «Лучшая победа» за босса
      rewards = this.claimTowerFloor(meta.floor || 1);
    } else if (meta.mode === 'leader') {
      rewards = this.resolveLeader(meta);
    } else if (meta.mode === 'rift') {
      rewards = this.resolveRift(meta);
    }

    // CombatEngine сообщает число волн. Для опыта и заданий дня считаем кошмаров
    // на поляне: разведка, страж и помощник, либо состав встреченной группы.
    if (meta.mode === 'glade') {
      const count = guard ? guard.scouts.length + 2 : meta.enemies?.length;
      if (count) result = { ...result, enemiesDefeated: count };
    }
    // Опыт за победу (этап 2): по уровню кошмаров, слабые враги дают 10%
    if (meta.mode !== 'mythic_trial') {
      const xp = this.grantCombatXp(this.combatEnemyLevel(meta), result?.enemiesDefeated || result?.totalWaves || 1, trial?.xp);
      rewards = { ...rewards, xp: xp.xp };
    }

    // Опыт получают только участники боя, до присоединения спасённого ежа.
    if (trial && meta.guardId === 'guard_1') this.joinRescuedHedgehog?.();

    // этап 5: трофей стража прототипа (шип Терновницы и др.) — на полку, а не строкой награды
    for (const id of Object.keys(rewards)) {
      if (TROPHIES[id]) { delete rewards[id]; if (!rewards.trophy && (this.data.trophies || []).length > trophiesBefore) rewards.trophy = id; }
    }
    // этап 5: сумка полна — лишнее из наград боя пропадает, игра пишет «Сумка полна»
    const lost = this.trimBagOverflow(bagBefore, Object.keys(rewards));
    if (Object.keys(lost).length) {
      for (const [id, q] of Object.entries(lost)) {
        if (rewards[id] > 0) rewards[id] -= q;
        if (!(rewards[id] > 0)) delete rewards[id];
      }
      rewards.lost = lost;
    }

    this._emit('combat_victory', { meta, result, rewards });
    return rewards;
  }
}
