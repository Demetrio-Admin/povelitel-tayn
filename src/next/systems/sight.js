/**
 * src/next/systems/sight.js — «Взгляд» (этап 3 новой версии; дизайн объединённой игры, раздел 7): что он видит в мире
 * и как героиня об этом скажет. Без Phaser — проверяется Node-тестом; подсветку рисует ExplorationScene.castSight.
 */

/** Что «Взгляд» видит в объекте мира: трава, тайник, след (улика) или преграда для силы; null — ничего. */
export function sightKind(o) {
  if (!o || o.removed || !o.sprite?.active || !o.sprite.visible || o.isDone?.()) return null;
  if (o.isAvailable && !o.isAvailable() && !o.ability) return null;
  if ('sightKind' in o) return o.sightKind || null;   // этап 7: предметы края сами говорят, что они (objects/ZoneObjects.js)
  const k = o.cfg?.kind;
  if (k === 'gather') return 'herb';
  if (k === 'chest' || k === 'pickup' || k === 'stash' || k === 'dust_stash') return 'cache';
  if (k === 'inspect') return 'clue';
  if (o.ability) return 'magic';
  return null;
}

const plural = (n, one, few, many) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
};

/** Строка героини после «Взгляда»: что рядом, с падежами. kinds — { herb, cache, clue, magic } (сколько чего). */
export function sightLine(kinds = {}) {
  const parts = [];
  if (kinds.herb) parts.push(kinds.herb === 1 ? 'трава' : `${kinds.herb} ${plural(kinds.herb, 'трава', 'травы', 'трав')}`);
  if (kinds.cache) parts.push(kinds.cache === 1 ? 'тайник' : `${kinds.cache} ${plural(kinds.cache, 'тайник', 'тайника', 'тайников')}`);
  if (kinds.clue) parts.push(kinds.clue === 1 ? 'след' : `${kinds.clue} ${plural(kinds.clue, 'след', 'следа', 'следов')}`);
  if (kinds.magic) parts.push(kinds.magic === 1 ? 'преграда для силы' : `${kinds.magic} ${plural(kinds.magic, 'преграда', 'преграды', 'преград')} для силы`);
  if (!parts.length) return 'Взгляд: рядом ничего не прячется. Пройди дальше и взгляни снова.';
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} и ${parts[parts.length - 1]}`;
  return `Взгляд: рядом ${list}.`;
}
