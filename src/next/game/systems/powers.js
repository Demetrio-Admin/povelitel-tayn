/**
 * src/next/game/systems/powers.js — пять сил героини (этап 3 новой версии; дизайн объединённой игры, раздел 7).
 *
 * data.powers: { fire: 3, ice: 1, … } — уровень силы, 0 или нет ключа — сила ещё не получена. Силу даёт сюжет
 * (unlockPower), уровень поднимается в Книге за рунную пыль и монеты (upgradePower → действие power_upgrade) и не
 * выше уровня героини. Один уровень на мир и бой: мир читает его через мост (game/powersBridge.js), бой — combatCfg().
 * Слотов нет: в бою все открытые силы. Ступени героя прототипа ушли — сила удара героини растёт с лучшей силой.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище.
 */

import { POWERS, POWER_ORDER, nextTechnique, powerSpellDef, powerUpgradeCost } from '../../config/powers.js';

export class PowersSystem {
  /** Уровень силы (0 — ещё не получена). */
  powerLevel(id) {
    const v = Number(this.data.powers?.[id]);
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  }

  /** Приём за стража, не бесплатные уровни Огня. Для старых сохранений достаточно освоенной поляны. */
  get hasIgnition() {
    const world = this.data.worldState;
    return this.powerLevel('fire') > 0 && !!(world.defeatedGuards?.glade_1?.guard_1 || world.masteredGlades?.includes('glade_1'));
  }

  /** Открытые силы по порядку. */
  get openPowers() {
    return POWER_ORDER.filter((id) => this.powerLevel(id) > 0);
  }

  /** Заклинания открытых сил — все идут в бой. */
  get combatSpellIds() {
    return this.openPowers.map((id) => POWERS[id].spell);
  }

  /** Сюжет даёт силу один раз и навсегда (повтор ничего не меняет). */
  unlockPower(id, level = 1) {
    if (!POWERS[id]) return { ok: false, reason: 'unknown' };
    const cur = this.powerLevel(id);
    if (cur >= level) return { ok: false, reason: 'already', level: cur };
    this.data.powers = { ...(this.data.powers || {}), [id]: Math.max(1, Math.floor(level)) };
    this._syncPowerSpells();
    this._emit(cur ? 'power_up' : 'power_unlocked', { power: id, level: this.powerLevel(id) });
    return { ok: true, level: this.powerLevel(id) };
  }

  /** Можно ли поднять силу и почему нет: hero_level (упёрлась в уровень героини), rune_dust, coins, locked. */
  powerUpgradeInfo(id) {
    const level = this.powerLevel(id);
    if (!POWERS[id]) return { ok: false, reason: 'unknown', level: 0 };
    if (!level) return { ok: false, reason: 'locked', level: 0 };
    const cost = powerUpgradeCost(level);
    const dust = this.itemQty('rune_dust');
    const coins = this.data.coins || 0;
    // Если старый запас потрачен или выброшен, Ясна покрывает недостающее
    // только для первого урока. Нельзя забрать сдачу или повторить урок.
    if (id === 'fire' && level === 1 && this.storyFlag('brew_done') && !this.prologueDone) {
      cost.rune_dust = Math.min(dust, cost.rune_dust);
      cost.coins = Math.min(coins, cost.coins);
    }
    const reason = level >= this.heroLevel ? 'hero_level' : dust < cost.rune_dust ? 'rune_dust' : coins < cost.coins ? 'coins' : null;
    return { ok: !reason, reason, level, next: level + 1, cost, have: { rune_dust: dust, coins }, technique: nextTechnique(id, level, this.hasIgnition) };
  }

  /** Поднять силу на уровень (Книга → «Силы»). Возвращает новый уровень и новый приём, если он открылся. */
  upgradePower(id) {
    const info = this.powerUpgradeInfo(id);
    if (!info.ok) return { ok: false, reason: info.reason, cost: info.cost };
    this.data.coins -= info.cost.coins;
    this.addItem('rune_dust', -info.cost.rune_dust);
    this.data.powers = { ...this.data.powers, [id]: info.next };
    this.data.habitChecklist.firstHeroAtk = true;   // шаг «Обустройства Хижины» прототипа: первая прокачка героини
    this._syncPowerSpells();
    const technique = info.technique?.level === info.next ? info.technique : null;
    this._emit('power_up', { power: id, level: info.next, technique: technique?.name || null });
    return { ok: true, level: info.next, technique };
  }

  /** Есть ли сила, которую можно поднять прямо сейчас (точка на закладке «Силы»). */
  get canUpgradeAnyPower() {
    return this.openPowers.some((id) => this.powerUpgradeInfo(id).ok);
  }

  /** Числа боя на этот бой: заклинания открытых сил на их уровнях с приёмами. Остальное — как в config. */
  combatCfg(meta) {
    const spells = { ...this.cfg.spells };
    for (const id of this.openPowers) {
      const sid = POWERS[id].spell;
      if (this.cfg.spells[sid]) spells[sid] = powerSpellDef(id, this.cfg.spells[sid], this.powerLevel(id), this.hasIgnition);
    }
    // Только у Терновницы: жар и иней спутника не должны перехватывать Огонь по спорам.
    const reactions = meta?.mode === 'glade' && meta.guardId === 'guard_1'
      ? [...this.cfg.reactions].sort((a, b) => Number(b.id === 'spore_scorch') - Number(a.id === 'spore_scorch'))
      : this.cfg.reactions;
    return { ...this.cfg, spells, reactions };
  }

  /** Поля прототипа, которые читают бой и сюжет: открытые заклинания, все в бою; удар героини — по лучшей силе. */
  _syncPowerSpells() {
    const spells = this.combatSpellIds;
    this.data.unlockedSpells = [...spells];
    this.data.activeSpells = [...spells];
    this.data.heroAtkStage = Math.max(1, ...this.openPowers.map((id) => this.powerLevel(id)));
  }
}
