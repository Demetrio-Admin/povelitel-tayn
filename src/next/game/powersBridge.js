/**
 * src/next/game/powersBridge.js — один уровень героини и одни силы на мир и бой (этап 3 новой версии).
 *
 * Хранилище отряда (game/GameState.js) — источник уровня героини и уровней сил. Мир основной игры
 * (state/GameState.js, его правила — cloud/playerModel.js) читает их из своих полей, поэтому мост переносит:
 *   отряд → мир: heroLevel (от него запас маны: 100 + 5 за уровень), `${дар}Level` и unlockedAbilities;
 *   мир → отряд: опыт, который мир ещё начисляет за события и находки, и силы, которые открывает сюжет мира
 *                (до карты главы 1 — квесты прежнего леса).
 * Новый уровень героини наполняет ману сразу (дизайн, раздел 8).
 * Перенос идёт при каждом сохранении мира (все его операции заканчиваются save()) и при каждом изменении отряда.
 */
import { POWERS, POWER_ORDER, powerOfWorld } from '../config/powers.js';
import { manaMaxFor } from '../config/balance.hero.js';

/** Отряд → мир: уровень героини и силы. Возвращает true, если что-то изменилось. */
export function pushPowersToWorld(game, world) {
  const d = world.data;
  let changed = false;
  const level = game.heroLevel;
  if (d.heroLevel !== level) { d.heroLevel = level; changed = true; }
  d.unlockedAbilities = Array.isArray(d.unlockedAbilities) ? d.unlockedAbilities : [];
  for (const id of POWER_ORDER) {
    const lvl = game.powerLevel(id);
    if (!lvl) continue;
    const wid = POWERS[id].world;
    if (!d.unlockedAbilities.includes(wid)) { d.unlockedAbilities.push(wid); changed = true; }
    if (d[`${wid}Level`] !== lvl) { d[`${wid}Level`] = lvl; changed = true; }
  }
  return changed;
}

/** Мир → отряд: силы, открытые сюжетом мира, и опыт мира сверх уже перенесённого (lastXp). Возвращает новый lastXp. */
export function pullWorldIntoGame(game, world, lastXp) {
  const d = world.data;
  for (const wid of d.unlockedAbilities || []) {
    const p = powerOfWorld(wid);
    if (p && (d[`${wid}Level`] || 0) > 0 && !game.powerLevel(p)) game.unlockPower(p);
  }
  const xp = Number(d.heroXP) || 0;
  if (xp > lastXp) game.addHeroXp(xp - lastXp);
  return xp;
}

/**
 * Связывает отряд и мир. bus — шина мира (обновить HUD), onLevelUp(level) — показать новый уровень.
 * Возвращает функцию отвязки.
 */
export function bindPowers(game, world, { onChange = null } = {}) {
  let lastXp = Number(world.data.heroXP) || 0;
  let lastLevel = game.heroLevel;
  let syncing = false;
  const sync = () => {
    if (syncing) return;
    syncing = true;
    try {
      lastXp = pullWorldIntoGame(game, world, lastXp);
      pushPowersToWorld(game, world);
      if (game.heroLevel > lastLevel) world.data.mana = manaMaxFor(game.heroLevel);   // новый уровень — мана полная
      lastLevel = game.heroLevel;
    } finally {
      syncing = false;
    }
  };
  const origSave = world.save.bind(world);
  world.save = (...args) => { sync(); return origSave(...args); };
  const off = game.subscribe(() => {
    const before = world.data.heroLevel;
    sync();
    if (before !== world.data.heroLevel || onChange) onChange?.();
  });
  sync();
  return () => { off(); world.save = origSave; };
}
