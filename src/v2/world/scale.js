/**
 * src/v2/world/scale.js — единый масштаб мира (дизайн v3.4, раздел 9.5).
 *
 * Единица — рост героя R = 122. У картинки мира в манифесте: heightR (видимая высота в R), scaleClass,
 * footprint (основание: доли видимой ширины, или "pass") и trim (непрозрачная область в долях картинки).
 * Размер на экране считается только отсюда: ни сцена, ни карта не задают размер предмета вручную.
 */

import manifest from '../../../config/assets.manifest.json' with { type: 'json' };
import SCALE from '../../../config/world-scale.json' with { type: 'json' };

export const R = SCALE.R;
export const HERO_BODY = SCALE.heroBody;
export const VETERAN_MUL = SCALE.veteranMul;

const SOFT = new Set(['hero', 'adult', 'child', 'cat', 'smallBeast', 'midBeast', 'elk', 'spirit', 'nightmare', 'guardian', 'boss']);

/** Размер картинки мира: { w, h } на экране, originY — где у картинки низ видимой части, visW/visH — видимая часть. */
export function worldSize(key, mul = 1) {
  const a = manifest.assets[key];
  if (!a || a.heightR == null) return null;
  const t = a.trim || [0, 0, 1, 1];
  const visH = a.heightR * R * mul;
  const h = visH / Math.max(0.05, t[3] - t[1]);
  const w = h * ((a.sourceW || 1) / (a.sourceH || 1));
  return { w, h, originY: t[3], originX: (t[0] + t[2]) / 2, visW: w * (t[2] - t[0]), visH };
}

/** Строка таблицы масштаба: «житель», «дерево взрослое»… */
export function scaleClass(key) {
  return manifest.assets[key]?.scaleClass || null;
}

/** Живое тело (житель, зверь, кошмар): непроходимо, но мягко — обходится, а не упирается углом. */
export function isSoftBody(key) {
  return SOFT.has(scaleClass(key));
}

/**
 * Основание предмета на земле: прямоугольник { x, y, w, h } (x, y — левый верхний угол) или null, если проходимо.
 * Основание стоит у нижнего края видимой части и уходит вверх на свою глубину.
 */
export function footprintRect(key, x, y, mul = 1) {
  const a = manifest.assets[key];
  if (!a || !a.footprint || a.footprint === 'pass') return null;
  const s = worldSize(key, mul);
  if (!s) return null;
  const fw = Math.max(16, a.footprint.w * s.visW);
  const fd = Math.max(10, a.footprint.d * s.visW);
  return { x: x - fw / 2, y: y - fd, w: fw, h: fd };
}
