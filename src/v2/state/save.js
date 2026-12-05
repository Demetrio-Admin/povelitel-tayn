/**
 * src/v2/state/save.js — версия сохранения v2 и цепочка миграций.
 *
 * Сохранение лежит в localStorage под постоянным ключом SAVE_KEY (ключ не меняем, чтобы старые
 * сохранения читались). Поле `saveVersion` растёт на каждом изменении формы данных; для каждой
 * версии есть шаг миграции MIGRATIONS[n]: (data) => data, который переводит сохранение из n-1 в n.
 * Поля, которые игра перестала использовать, не удаляем: их читает старая логика и сервер.
 */

export const SAVE_KEY = 'koldovstvo_v2_save_v1';
export const SAVE_VERSION = 3;

/** Вложенные объекты, которые дополняются полями нового сохранения (новые ключи получают значения по умолчанию). */
const MERGED_OBJECTS = ['units', 'inventory', 'worldState', 'altars', 'arena', 'shop', 'habitChecklist', 'story'];

export const MIGRATIONS = {
  // 0 → 1: сохранения прототипа до введения версии. Форма данных та же, только появляется saveVersion.
  1: (d) => d,
  // 1 → 2 (этап 2): уровни героя и фамильяров. Старые фамильяры получают уровень 1, новые 9 —
  // записи по умолчанию из base.units (подмешиваются ниже через MERGED_OBJECTS).
  2: (d) => {
    const units = {};
    for (const [id, u] of Object.entries(d.units || {})) units[id] = { level: 1, xp: 0, ...u };
    return { heroLevel: 1, heroXp: 0, ...d, units };
  },
  // 2 → 3 (этап 5): пролог и Поляна 1 переписаны по сюжету, старый прогресс тестовой v2 в новый сюжет
  // не ложится. Решение плана от 04.12: сбрасываем прогресс, оставляем имя и выбор героя, кот говорит
  // одну строку (story.resetNotice). Ключ сохранения и ID предметов прежние.
  3: (d, base) => {
    if (!base) return d;
    const keep = { userId: d.userId, nickname: d.nickname, isGuest: d.isGuest, heroGender: d.heroGender };
    const hadProgress = (d.onboardingStep || 0) > 0;
    return { ...base, ...keep, version: d.version || base.version, story: { ...base.story, resetNotice: hadProgress } };
  },
};

/** Переводит разобранное сохранение любой известной версии в текущую. Возвращает null, если сохранение негодное. */
export function migrateSave(parsed, base) {
  if (!parsed || typeof parsed !== 'object' || !parsed.version) return null;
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
