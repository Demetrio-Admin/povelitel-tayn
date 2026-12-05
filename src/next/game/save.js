/**
 * src/next/game/save.js — версия сохранения новой версии и цепочка миграций (схема прототипа v2).
 *
 * Сохранение лежит в localStorage под постоянным ключом SAVE_KEY (ключ не меняем, чтобы старые
 * сохранения читались). Поле `saveVersion` растёт на каждом изменении формы данных; для каждой
 * версии есть шаг миграции MIGRATIONS[n]: (data) => data, который переводит сохранение из n-1 в n.
 * Поля, которые игра перестала использовать, не удаляем: их читает старая логика и сервер.
 */

export const SAVE_KEY = 'koldovstvo_next_save_v1';
export const SAVE_VERSION = 2;

/** Вложенные объекты, которые дополняются полями нового сохранения (новые ключи получают значения по умолчанию). */
const MERGED_OBJECTS = ['units', 'inventory', 'worldState', 'altars', 'arena', 'shop', 'habitChecklist', 'story'];

/** Сохранение этапа 0 — данные мира основной игры без отряда (есть completedEvents, нет units). */
const isWorldOnlySave = (d) => !!d && Array.isArray(d.completedEvents) && !d.units;

export const MIGRATIONS = {
  // 0 → 1 (этап 1 новой версии): сохранение этапа 0 было сохранением мира основной игры. Оно становится полем world
  // нового сохранения, а отряд, фамильяры и бой начинаются с нового.
  1: (d, base) => (isWorldOnlySave(d) ? { ...base, world: d } : d),
  // 1 → 2 (этап 3): силы с уровнями. Открытые заклинания становятся силами 1-го уровня, ступень героя — уровнем
  // лучшей силы не выше уровня героини (ступени ушли, их место заняли уровни сил).
  2: (d) => {
    if (d.powers && typeof d.powers === 'object') return d;
    const bySpell = { spell_fire: 'fire', spell_telekinesis: 'telekinesis', spell_ice: 'ice', spell_whirlwind: 'whirlwind', spell_astral: 'astral' };
    const powers = {};
    for (const sid of Array.isArray(d.unlockedSpells) ? d.unlockedSpells : ['spell_fire']) if (bySpell[sid]) powers[bySpell[sid]] = 1;
    if (!Object.keys(powers).length) powers.fire = 1;
    const best = powers.fire ? 'fire' : Object.keys(powers)[0];
    powers[best] = Math.max(1, Math.min(Math.floor(Number(d.heroAtkStage) || 1), Math.floor(Number(d.heroLevel) || 1)));
    return { ...d, powers };
  },
};

/** Переводит разобранное сохранение любой известной версии в текущую. Возвращает null, если сохранение негодное. */
export function migrateSave(parsed, base) {
  if (!parsed || typeof parsed !== 'object' || !parsed.version) return null;
  if (isWorldOnlySave(parsed)) parsed = { saveVersion: 0, version: base?.version, ...MIGRATIONS[1](parsed, base), saveVersion: 0 };
  let d = { ...parsed };
  let v = Number.isInteger(d.saveVersion) ? d.saveVersion : 0;
  if (v > SAVE_VERSION) return null; // сохранение из будущей сборки: не портим, начинаем с нуля в памяти
  while (v < SAVE_VERSION) {
    v += 1;
    d = MIGRATIONS[v](d, base) || d;
  }
  const out = { ...base, ...d };
  for (const key of MERGED_OBJECTS) {
    out[key] = { ...(base[key] || {}), ...(d[key] || {}) };
  }
  out.saveVersion = SAVE_VERSION;
  return out;
}

/** Сохранение записано более новой сборкой игры (его нельзя перезаписывать старой). */
export function isFutureSave(raw) {
  try {
    const d = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Number.isInteger(d?.saveVersion) && d.saveVersion > SAVE_VERSION;
  } catch {
    return false;
  }
}
