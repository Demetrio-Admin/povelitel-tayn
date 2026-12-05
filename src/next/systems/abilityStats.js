// Что сила умеет в мире на своём уровне (новая версия, этап 3): последняя запись levels не выше уровня.
// Веток и ступеней больше нет — уровень силы один на мир и бой (src/next/game/systems/powers.js).
import { ABILITIES } from '../config/balance.abilities.js';

/** Параметры силы id в мире на уровне level; null — сила не открыта. */
export function statsFor(id, level) {
  if (!level) return null;
  const def = ABILITIES[id];
  if (!def) return null;
  const keys = Object.keys(def.levels).map(Number).filter((l) => l <= level).sort((a, b) => a - b);
  const base = def.levels[keys[keys.length - 1] ?? 1] || {};
  return { ...base, label: `${def.name} ${level}`, level };
}
