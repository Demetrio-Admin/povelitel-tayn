/**
 * src/v2/state/systems/combatOutcome.js — единая фиксация результата боя.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */


import chapter1 from '../../../../config/chapter1/chapter.json' with { type: 'json' };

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

  // Единая фиксация результата боя (PvE / Поляны 1–4 / Башня / Арена / Пробник Мифического)
  applyCombatOutcome(meta, result) {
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
      if (result?.triggerRevengeOffer) this.activateTriggerOffer('revenge');
      this._emit('combat_defeat', { meta, result });
      return null;
    }

    let rewards = {};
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
        this.unlockFamiliar(glade.unlocksFamiliar);
        this.activateTriggerOffer('boost');
      }
      if (glade?.squadFamiliarCap && glade.squadFamiliarCap > this.data.squadFamiliarCap) {
        this.data.squadFamiliarCap = glade.squadFamiliarCap;
        if (glade.unlocksFamiliar && !this.data.squadSlots.includes(glade.unlocksFamiliar)) {
          this.data.squadSlots.push(glade.unlocksFamiliar);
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

    // Опыт за победу (этап 2): по уровню кошмаров, слабые враги дают 10%
    if (meta.mode !== 'mythic_trial') {
      const xp = this.grantCombatXp(this.combatEnemyLevel(meta), result?.enemiesDefeated || result?.totalWaves || 1);
      rewards = { ...rewards, xp: xp.xp };
    }

    this._emit('combat_victory', { meta, result, rewards });
    return rewards;
  }
}
