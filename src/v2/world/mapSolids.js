/**
 * src/v2/world/mapSolids.js — неподвижная физика карты главы 1 (дизайн v3.4, 9.5): основания декора
 * и вода без проходов мостов. Без Phaser: то же самое считает тест достижимости карты.
 */

import { buildTerrain } from '../../world/terrain.js';
import { footprintRect } from './scale.js';

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Вырезает из полос воды проходы мостов и причалов. */
export function cutBridges(rects, bridges) {
  let out = rects;
  for (const b of bridges) {
    out = out.flatMap((r) => {
      if (!overlap(r, b)) return [r];
      const parts = [];
      if (r.x < b.x) parts.push({ ...r, w: b.x - r.x });
      if (r.x + r.w > b.x + b.w) parts.push({ ...r, x: b.x + b.w, w: r.x + r.w - (b.x + b.w) });
      const ix = Math.max(r.x, b.x);
      const iw = Math.min(r.x + r.w, b.x + b.w) - ix;
      if (r.y < b.y) parts.push({ x: ix, y: r.y, w: iw, h: b.y - r.y });
      if (r.y + r.h > b.y + b.h) parts.push({ x: ix, y: b.y + b.h, w: iw, h: r.y + r.h - (b.y + b.h) });
      return parts.filter((p) => p.w > 0 && p.h > 0);
    });
  }
  return out;
}

export const bridgeRect = (b) => ({ x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h });

/** Стена инея или туман на тропе: полоса поперёк моста. */
export const gateRect = (g) => ({ x: g.x - g.w / 2, y: g.y - (g.h || 52), w: g.w, h: g.h || 52 });

/** Земля карты и всё неподвижное, что нельзя пройти: { terrain, solids, water }. */
export function mapStaticSolids(map) {
  const terrain = buildTerrain({ ROADS: map.roads, WATERS: map.waters });
  const solids = [];
  for (const d of map.decor) {
    const f = footprintRect(d[0], d[1], d[2]);
    if (f) solids.push(f);
  }
  const water = cutBridges(terrain.waterRects, map.bridges.map(bridgeRect));
  return { terrain, solids: [...solids, ...water], water };
}
