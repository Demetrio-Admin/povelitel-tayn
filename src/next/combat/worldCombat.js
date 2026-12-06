/**
 * src/next/combat/worldCombat.js — бой прототипа в мире основной игры (этап 1 новой версии).
 *
 * Враг в мире (EnemyTrigger) ведёт в бой отрядом: героиня в заднем ряду, фамильяры впереди, «Сборы», карты паузы,
 * «Чары», реакции (engine/combatSim.js). Пока мир — прежний лес основной игры (до этапа 7 «Карта главы 1»),
 * виды врагов первой версии переводятся в кошмаров прототипа таблицей ENEMY_GROUPS.
 *
 * Победа в мире записывается как раньше: враг побеждён (defeatedEnemies), его событие и путь — в состоянии мира,
 * награда — монеты, рунная пыль и опыт отряда (gameState.applyCombatOutcome, режим 'world').
 * Поражение ничего не отнимает: враг ждёт «Сразиться снова» рядом с героиней.
 */

import { ENEMIES } from '../config/balance.enemies.js';
import { EVENT_REWARDS } from '../config/balance.progression.js';
import { recordRepeatWin } from '../state/enemyRep.js';

/**
 * Вид врага первой версии → группа кошмаров прототипа. Первый — передний (может быть матёрым), дальше — свита.
 * boss: вожак (страж) с одним кошмаром рядом, как у стражей полян прототипа.
 */
export const ENEMY_GROUPS = {
  young_scavenger: { enemies: ['enemy_briar'] },
  forest_scavenger: { enemies: ['enemy_briar', 'enemy_stump'] },
  rootling: { enemies: ['enemy_stump', 'enemy_sporeling'] },
  forest_guardian: { enemies: ['guardian_resin_bear', 'enemy_stump'], boss: true },
  node_guardian: { enemies: ['guardian_thornmother', 'enemy_briar'], boss: true },
  frost_critter: { enemies: ['enemy_wisp', 'enemy_wisp'] },
  frost_collector: { enemies: ['enemy_dream_moth', 'enemy_wisp'] },
  frost_collector_elite: { enemies: ['enemy_dream_moth', 'enemy_wisp', 'enemy_wisp'], tier: 'veteran' },
  ice_guardian: { enemies: ['guardian_pond_mistress', 'enemy_wisp'], boss: true },
  volunteer: { enemies: ['enemy_golem', 'enemy_flour_ghost'] },
  experimental_construct: { enemies: ['enemy_golem', 'enemy_golem'], tier: 'veteran' },
  severin_boss: { enemies: ['boss_miller', 'enemy_flour_ghost'], boss: true },
  frost_wolf: { enemies: ['enemy_mirrorling', 'enemy_wisp'] },
  frost_alpha: { enemies: ['guardian_pond_mistress', 'enemy_mirrorling'], boss: true },
  grave_wisp: { enemies: ['enemy_flour_ghost', 'enemy_wisp'] },
  grave_hound: { enemies: ['enemy_stump', 'enemy_flour_ghost'] },
  barrow_warden: { enemies: ['enemy_golem', 'enemy_flour_ghost'], boss: true, tier: 'leader' },
  glass_stoat: { enemies: ['enemy_mirrorling', 'enemy_mirrorling'] },
  echo_wisp: { enemies: ['enemy_wisp', 'enemy_mirrorling'] },
  glass_wolf: { enemies: ['enemy_mirrorling', 'enemy_sporeling'] },
  needle: { enemies: ['enemy_sporeling', 'enemy_briar'] },
  needle_elite: { enemies: ['enemy_sporeling', 'enemy_briar', 'enemy_briar'], tier: 'veteran' },
  glass_guardian: { enemies: ['guardian_resin_bear', 'enemy_mirrorling'], boss: true },
  iva_reflection: { enemies: ['guardian_pond_mistress', 'enemy_mirrorling'], boss: true },
};

const FALLBACK = { enemies: ['enemy_briar', 'enemy_stump'] };

/**
 * Лес первой версии (до этапа 7 «Карта главы 1»): стражи леса освобождают фамильяров, и отряд растёт.
 * spawnId → { familiar, squadCap }. С картой главы 1 фамильяров освобождает сюжет полян (этапы 8 и 11).
 */
export const SPAWN_FAMILIARS = {
  forest_guardian_01: { familiar: 'fam_hedgehog', squadCap: 2, line: 'Страж рассыпался — а из-под корней выбрался колючий клубок.' },
  node_trial: { familiar: 'fam_fox', squadCap: 3, line: 'Хранитель сердца отпустил пленницу: рыжая тень скользнула к твоим ногам.' },
};

/** Победа над стражем леса: новый фамильяр в отряд и место в отряде. Возвращает карточку для показа или null. */
export function grantSpawnFamiliar(game, spawnId) {
  const g = SPAWN_FAMILIARS[spawnId];
  if (!g || game.data.units[g.familiar]?.unlocked) return null;
  game.unlockFamiliar(g.familiar);
  if (g.squadCap > game.data.squadFamiliarCap) game.data.squadFamiliarCap = g.squadCap;
  if (game.data.squadSlots.length < game.data.squadFamiliarCap && !game.data.squadSlots.includes(g.familiar)) game.data.squadSlots.push(g.familiar);
  game._emit('familiar_unlocked', { unitId: g.familiar });
  const def = game.cfg.units[g.familiar];
  const meta = game.cfg.familiars?.units?.[g.familiar];
  return { icon: `${g.familiar}_icon`, line: g.line, name: def?.name || g.familiar, role: meta?.special?.name ? `Теперь с тобой • ${meta.special.name}` : 'Теперь с тобой' };
}

/** Описание боя для SquadCombatScene по врагу мира. */
export function encounterMeta(enemyType, spawnId, { levelBonus = 0 } = {}) {
  const def = ENEMIES[enemyType] || {};
  const group = ENEMY_GROUPS[enemyType] || FALLBACK;
  const level = Math.max(1, (def.level || 1) + levelBonus);
  return {
    mode: 'world',
    gladeId: 'glade_1',
    enemies: [...group.enemies],
    tier: group.boss ? 'leader' : group.tier || 'common',
    enemyLevel: level,
    title: def.name || 'Бой',
    spawnId,
    enemyType,
    boss: !!group.boss,
    returnScene: 'ExplorationScene',
  };
}

/**
 * Победа над врагом мира: то, что раньше записывал сервер по итогу боя (cloud/combatVerify → combatApply).
 * Враг побеждён, его событие и открытый путь — в состоянии мира; повторяемым врагам — отметка возвращения.
 * Возвращает список новых событий мира (для журнала и наведения).
 */
export function applyWorldVictory(state, spawn) {
  const events = [];
  if (!spawn) return events;
  const first = !state.isEnemyDefeated(spawn.id);
  if (first) state.data.defeatedEnemies.push(spawn.id);
  if (spawn.defeatEvent && first && state.markEvent(spawn.defeatEvent)) {
    events.push(spawn.defeatEvent);
    const er = EVENT_REWARDS[spawn.defeatEvent];
    if (er) state.applyReward(er);
  }
  if (spawn.opensPath && !state.data.openedPaths.includes(spawn.opensPath)) state.data.openedPaths.push(spawn.opensPath);
  if (spawn.repeatSec) recordRepeatWin(state, spawn.id);
  state.save();
  return events;
}
