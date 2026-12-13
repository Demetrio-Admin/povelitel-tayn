/**
 * src/v2/state/systems/combatPrep.js — этап 3 «Бой с решениями» (дизайн v3.3, разделы 10.4 и 11).
 * Уровень кошмаров боя, «Сборы» (враги, свойства, рекомендуемая сила и цвет, совет кота),
 * зелье в дорогу и быстрая победа. Методы подмешиваются в GameStateStore; `this` — хранилище.
 */

import { combatXp } from './familiars.js';
import { BUD_LESSON, CHAPTER_FOES, isFirstGladeFight } from '../../config/chapterCombat.js';
import { chapterBattle } from '../../combat/chapterBattles.js';
import chapter1 from '../../../../config/chapter1/chapter.json' with { type: 'json' };
import contentConfig from '../../../../config/content.config.json' with { type: 'json' };
import { buildGladeWaves, buildRiftWaves, buildTowerWaves, calcTowerTargetPower, simulateCombat } from '../../../../engine/combatSim.js';

/** Режимы, где бой идёт с решениями (карты паузы, «Чары», зелье в дорогу). */
const DECISION_MODES = new Set(['glade', 'tower', 'hunt', 'rift', 'echo', 'leader', 'world']);

export class CombatPrepSystem {
  /** Уровни кошмаров для движка: { enemyLevel, guardLevel } или {} для старых режимов. */
  combatSpecFor(meta) {
    if (meta.enemyLevel != null) return { enemyLevel: meta.enemyLevel, guardLevel: meta.guardLevel ?? null };
    if (meta.mode !== 'glade') return {};
    const g = chapter1.glades.find((x) => x.id === meta.gladeId);
    if (!g) return {};
    if (meta.guardId) return { enemyLevel: g.levels[1], guardLevel: g.guard.level };
    return { enemyLevel: g.levels[0] };
  }

  usesDecisions(meta) {
    return DECISION_MODES.has(meta.mode) && !meta.tutorial;
  }

  /** Уровень на кривой Башни, по которому считается рекомендуемая сила. */
  _curveLevel(meta) {
    const lc = this.cfg.monsters?.levelCurve || {};
    if (meta.enemies) return Math.max(1, (meta.enemyLevel || 1) - (lc.towerFloorOffset || 0));
    if (meta.mode === 'tower') return (meta.floor || 1) + (this.cfg.tower.floorLevelBonus || 0);
    const sp = this.combatSpecFor(meta);
    const lvl = sp.guardLevel || sp.enemyLevel || 1;
    return Math.max(1, lvl - (lc.towerFloorOffset || 0));
  }

  chapterEncounter(meta) {
    if (meta.mode !== 'glade') return null;
    // Повышенная Глубина сна — отдельный режим со своей кривой.
    if (meta.groupId && this.depthLevelBonus(meta.gladeId)) return null;
    return chapterBattle(this.cfg, meta, this.combatSpecFor(meta));
  }

  /** «Сборы»: всё, что игрок видит перед боем. */
  prepInfo(meta) {
    const sp = this.combatSpecFor(meta);
    const encounter = this.chapterEncounter(meta);
    let waves;
    if (encounter) waves = encounter.waves;
    else if (meta.enemies) waves = this.zoneGroupWaves(meta);
    else if (meta.mode === 'tower') waves = buildTowerWaves(this.cfg, meta.floor || 1);
    else if (meta.mode === 'rift') waves = buildRiftWaves(this.cfg, meta.riftLevel || 1, meta.riftTraits || []);
    else waves = buildGladeWaves(this.cfg, meta.gladeId || 'glade_1', { level: sp.enemyLevel ?? null, guardLevel: sp.guardLevel ?? null });
    const rules = contentConfig.combatView.enemyRules || {};
    const T = this.cfg.monsters?.traits || {};
    const tiers = this.cfg.monsters?.tiers || {};
    const enemies = [];
    const seen = new Map();
    for (const [waveIndex, w] of waves.entries()) {
      for (const e of w) {
        const key = `${e.id}:${e.tier}:${e.level}:${encounter?.route ? waveIndex : ''}:${encounter?.firstGlade ? e.traits.join() : ''}`;
        if (seen.has(key)) {
          if (isFirstGladeFight(meta)) seen.get(key).count++;
          continue;
        }
        const enemy = {
          count: 1,
          id: e.id,
          name: e.name,
          level: e.level ?? meta.floor ?? null,
          tier: e.tier || 'common',
          tierName: tiers[e.tier]?.name || 'обычный',
          boss: !!e.isBoss,
          wave: waveIndex + 1,
          rule: encounter?.firstGlade && !meta.guardId && e.traits.includes('healing') ? 'Бутон возвращает здоровье каждые 8 секунд.'
            : encounter ? CHAPTER_FOES[e.id]?.rule || encounter.route?.rule : rules[e.id] || '',
          traits: (e.traits || []).map((t) => ({ id: t, name: T[t]?.name || t, text: T[t]?.text || '', counter: encounter?.firstGlade && t === 'healing' ? 'Нажми на бутон, чтобы сжечь его Огнём' : T[t]?.counter || '' })),
        };
        seen.set(key, enemy);
        enemies.push(enemy);
      }
    }
    const R = this.cfg.monsters?.recommend || { greenAt: 1.2, yellowAt: 0.85, quickWinAt: 1.5 };
    const recommended = encounter?.recommended ?? calcTowerTargetPower(this.cfg, this._curveLevel(meta));
    const loot = isFirstGladeFight(meta) && meta.groupId && this.zoneGroupRewards(meta);
    if (loot) loot.xp = this.firstGladeReward(meta)?.xp ?? combatXp(this.cfg, this.heroLevel, this.combatEnemyLevel(meta), meta.enemies.length);
    const power = this.squadPower;
    const ratio = power / Math.max(1, recommended);
    const color = ratio >= R.greenAt ? 'green' : ratio >= R.yellowAt ? 'yellow' : 'red';
    return {
      waves: waves.length,
      enemies,
      recommended,
      power,
      ratio: +ratio.toFixed(2),
      color,
      quickWin: !meta.guardId && !encounter?.firstGlade && ratio >= R.quickWinAt && this.usesDecisions(meta),
      prize: encounter?.route?.prize,
      loot: loot || null,
      advice: encounter ? this.chapterAdvice(meta, encounter.route) : this.catAdvice(enemies, color),
      travelPotion: this.data.travelPotion || null,
    };
  }

  chapterAdvice(meta, route) {
    const slots = this.data.squadSlots;
    if (slots.length < this.data.squadFamiliarCap && this.cfg.familiars.order.some((id) => this.data.units[id]?.unlocked && !slots.includes(id))) {
      return 'В отряде есть свободное место. Коснись портрета внизу, чтобы взять спутника.';
    }
    if (!route) {
      if (meta.gladeId === 'glade_1' && (meta.groupId === BUD_LESSON || meta.tier === 'veteran')) {
        return 'Сбереги одну искру. Нажми на зелёный бутон, чтобы сжечь его Огнём и прервать лечение.';
      }
      if (meta.enemies.includes('enemy_golem')) return 'Оставь одну искру. Когда голем замахнётся, ударь Телекинезом.';
      if (meta.enemies.includes('enemy_wisp')) return 'Коснись огонька, чтобы выбрать его целью. Не дай ему поднять щит.';
      if (slots.includes('fam_snow_ermine')) return 'Видишь иней на враге? Ударь Огнём, чтобы расколоть броню.';
      if (slots.includes('fam_ember_salamander')) return 'Дождись метки жара и ударь Огнём. Вспышка заденет всех.';
      if (slots.includes('fam_badger')) return 'Барсук повалит врага. Ударь Огнём по метке, как у крыльца.';
      return 'Коснись врага, чтобы выбрать цель для заклинания.';
    }
    if (meta.gladeId === 'glade_2' && slots.includes('fam_snow_ermine')) {
      return 'Когда Горностай оставит иней, ударь Огнём. Треснет панцирь Медведя.';
    }
    return route.advice;
  }

  /** Совет кота перед боем: одна строка по самому важному врагу. */
  catAdvice(enemies, color) {
    const C = contentConfig.catLines?.prep || {};
    if (color === 'red') return C.red || 'Рано. Подрасти и приходи.';
    const withTrait = enemies.find((e) => e.traits.length);
    if (withTrait) return (C.trait || 'У {name} — {trait}. {counter}.').replace('{name}', withTrait.name).replace('{trait}', withTrait.traits[0].name.toLowerCase()).replace('{counter}', withTrait.traits[0].counter);
    const ruled = enemies.find((e) => e.rule);
    if (ruled) return ruled.rule;
    return C.default || 'Обычные кошмары. Не зевай.';
  }

  /** Зелье в дорогу: одно, срабатывает само (11.2). null — без зелья. */
  setTravelPotion(potionId) {
    if (potionId && (this.cfg.potions[potionId]?.type !== 'combat' || this.bagQty(potionId) < 1)) return { ok: false, reason: 'no_potion' };
    this.data.travelPotion = potionId || null;
    this._emit('travel_potion', { potionId });
    return { ok: true };
  }

  /** Спецификация движка для боя игрока. */
  engineSpecFor(meta, extra = {}) {
    const squad = this.squadSpec;
    const encounter = this.chapterEncounter(meta);
    // этап 5: в бой идёт только то, что в сумке (сундук стоит дома)
    const travel = this.data.travelPotion && this.bagQty(this.data.travelPotion) > 0 ? this.data.travelPotion : null;
    return {
      mode: meta.mode,
      gladeId: meta.gladeId,
      floor: meta.floor,
      ...this.combatSpecFor(meta),
      ...(encounter?.firstGlade ? { firstGlade: true } : {}),
      ...(encounter ? { waves: encounter.waves } : meta.enemies ? { waves: this.zoneGroupWaves(meta) } : {}),
      ...(meta.mode === 'rift' ? { riftLevel: meta.riftLevel || 1, riftTraits: meta.riftTraits || [] } : {}),
      decisions: this.usesDecisions(meta),
      playerSquad: { ...squad, travelPotion: travel, potions: travel ? { [travel]: this.bagQty(travel) } : squad.potions },
      ...extra,
    };
  }

  /** Быстрая победа: отряд в полтора раза сильнее рекомендуемого — сразу итог и добыча. */
  quickWin(meta) {
    const info = this.prepInfo(meta);
    if (!info.quickWin) return { ok: false, reason: 'too_weak' };
    const spec = this.engineSpecFor(meta, { seed: (Date.now() & 0x7fffffff) || 7, controlMode: 'auto' });
    const result = simulateCombat(this.combatCfg(), spec);   // этап 3: силы на своих уровнях
    const rewards = this.applyCombatOutcome(meta, result);
    return { ok: true, result, rewards, spec };
  }
}
