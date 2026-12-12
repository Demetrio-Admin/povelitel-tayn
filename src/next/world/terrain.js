// Построение дорог и воды из данных world.terrain.js: полигоны, коллизии воды, запросы «где я».
import { catmullRom, ribbon, blob, valueNoise, polygonBounds, pointInPolygon, distToPolygon, polygonToRects } from './geometry.js';

export const WATER_CELL = 16;

/** n — номер шума: у базовых фигур это их место в world.terrain.js, у новых из редактора — свой, сохранённый в правках. */
export function buildRoad(r, index = 0) {
  index = r.n ?? index;
  const borderless = r.borderless === true;
  const urban = r.urban === true;
  const seamless = r.seamless === true || borderless;
  const nL = valueNoise(100 + index * 7), nR = valueNoise(300 + index * 11), nW = valueNoise(500 + index * 13);
  const center = catmullRom(r.pts, 10);
  const hw = r.w / 2;
  // Уложенный вручную сельский камень слегка гуляет по кромке, но не пережимает улицу.
  const wear = r.verge ? .42 : 1;
  const edge = (noise) => (s) => hw * (1 + wear * (.28 * (noise(s / 95) - .5) + .12 * (nW(s / 260) - .5)));
  const left = edge(nL), right = edge(nR);
  const poly = ribbon(center, urban ? () => hw : left, urban ? () => hw : right, { step: 10, taper: urban ? 0 : r.w * 0.55, roundCaps: seamless });
  return { id: r.id, kind: r.kind, seamless, borderless, urban, n: index, poly, bounds: polygonBounds(poly),
    ...(r.verge?{verge:true}:{}),...(r.texture?{texture:r.texture}:{}),...(r.tileScale?{tileScale:r.tileScale}:{}) };
}

/** Только контур (без прямоугольников коллизии) — для быстрого показа в редакторе. */
export function buildWater(w, index = 0, { rects: rects_ = true } = {}) {
  index = w.n ?? index;
  let poly;
  if (w.type === 'canal') {
    // v0.37.0: town canal — constant width, straight stone banks; gaps are bridges (walkable, water drawn under the deck).
    poly = ribbon(catmullRom(w.pts, 10), () => w.half, () => w.half, { step: 10, taper: 0 });
    const rects = rects_ ? cutGaps(polygonToRects(poly, WATER_CELL), w.gaps || []) : [];
    return { id: w.id, type: w.type, urban: true, n: index, poly, bounds: polygonBounds(poly), rects };
  }
  if (w.type === 'river') {
    const nL = valueNoise(900 + index * 5), nR = valueNoise(950 + index * 5);
    const center = catmullRom(w.pts, 10);
    // base — гарантированная половина ширины, extra — «дыхание» берегов наружу
    poly = ribbon(center, (s) => w.base + w.extra * nL(s / 85), (s) => w.base + w.extra * nR(s / 85), { step: 10, taper: 70 });
  } else {
    poly = blob(w.cx, w.cy, w.rx, w.ry, { seed: w.seed, amp: w.amp, rotate: w.rotate || 0 });
  }
  const rects = rects_ ? polygonToRects(poly, WATER_CELL) : [];
  return { id: w.id, type: w.type, n: index, poly, bounds: polygonBounds(poly), rects };
}

/** Removes walkable x-ranges [x0, x1] (bridges) from water collision strips. */
function cutGaps(rects, gaps) {
  let out = rects;
  for (const [g0, g1] of gaps) {
    out = out.flatMap(r => {
      if (r.x >= g1 || r.x + r.w <= g0) return [r];
      const parts = [];
      if (r.x < g0) parts.push({ ...r, w: g0 - r.x });
      if (r.x + r.w > g1) parts.push({ ...r, x: g1, w: r.x + r.w - g1 });
      return parts;
    });
  }
  return out;
}

export function buildTerrain({ ROADS, WATERS }) {
  const roads = ROADS.map((r, i) => buildRoad(r, i));
  const waters = WATERS.map((w, i) => buildWater(w, i));
  return { roads, waters, waterRects: waters.flatMap(w => w.rects) };
}

const near = (b, x, y, m) => x >= b.x - m && x <= b.x1 + m && y >= b.y - m && y <= b.y1 + m;

/** Расстояние до ближайшей дороги (0 — на дороге). */
export function distToRoad(terrain, x, y, maxD = 200) {
  let best = Infinity;
  for (const r of terrain.roads) if (near(r.bounds, x, y, maxD)) best = Math.min(best, distToPolygon(x, y, r.poly));
  return best;
}

export function distToWater(terrain, x, y, maxD = 200) {
  let best = Infinity;
  for (const w of terrain.waters) if (near(w.bounds, x, y, maxD)) best = Math.min(best, distToPolygon(x, y, w.poly));
  return best;
}

export function onWater(terrain, x, y) {
  return terrain.waters.some(w => near(w.bounds, x, y, 0) && pointInPolygon(x, y, w.poly));
}
