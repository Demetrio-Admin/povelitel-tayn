// Новая версия, этап 7 — карта главы 1 «Иней» (край Заречье) в формате мира первой версии.
//
// Лес Мирры как место уходит: на его холсте (и правее, до x 3600) собран край главы 1 прототипа.
// Хижина с двором остаются где были (этап 6). На север от двора — три поляны по три участка (столбцами),
// на восток — деревня Светлый Брод у реки, на юг от деревни вдоль реки — Старая мельница (участки идут на запад).
//
//   x:  0        1200       2400       3600
//   y=0 +----------+----------+----------+
//       | 1в чаща  | 2в берлога| 3в остров|   ← стражи и Сердца полян
//       | 1б поляна| 2б лощина | 3б гладь |
//       | 1а ручей | 2а спуск  | 3а берег |
//  4030 +====корни=+===иней===+===иней===+
//       | двор и Хижина  |  Светлый Брод  |
//  5560 +----------+----------+===иней===+
//       | 4в плотина| 4б двор  | 4а тракт |   ← мельница; участки идут с востока на запад
//  7060 +----------+----------+----------+
//
// Наполнение участков (места сбора, кошмары, сундуки, замки, находки, сюжетные предметы) — из прототипа
// (config/chapter1/zones.json): координаты участка 1536×2304 переносятся в прямоугольник участка здесь
// (protoPoint). ID объектов — те же, что в прототипе: на них ссылается хранилище отряда (worldState.zones).
// Без Phaser и DOM: данные читают сцена мира, редактор карты и тесты проходимости.

import zonesConfig from '../../../config/chapter1/zones.json' with { type: 'json' };
import chapterConfig from '../../../config/chapter1/chapter.json' with { type: 'json' };
import manifest from './prototypeArt.js';
import { mulberry32 } from '../world/geometry.js';
import { EMBER_ROAD, dressEmberTrail } from './emberTrail.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round = (v) => Math.round(v);

/** Прямоугольник локации главы 1 (бывший «Лес Мирры»): x 0–3600, y 0–7060. */
export const CH1_RECT = { x: 0, y: 0, w: 3600, h: 7060 };
/** Двор и Хижина остаются прежними (этап 6): всё старого леса вне этой полосы убирается. */
export const CH1_KEEP = { x: 0, y: 4020, w: 1800, h: 1400 };

export const GLADE_IDS = ['glade_1', 'glade_2', 'glade_3', 'glade_4'];
export const CH1_GLADES = chapterConfig.glades;
export const gladeById = (id) => CH1_GLADES.find((g) => g.id === id) || null;
/** Порядок открытия: поляна открывается, когда пробуждена предыдущая (стена инея тает). */
export const prevGlade = (id) => GLADE_IDS[GLADE_IDS.indexOf(id) - 1] || null;

const COL = { glade_1: [100, 1150], glade_2: [1250, 2350], glade_3: [2450, 3500] };
const ROW = { c: [100, 1400], b: [1400, 2700], a: [2700, 4030] };
const G4_Y = [5560, 6960];
const G4_COL = { a: [2450, 3500], b: [1250, 2350], c: [100, 1150] };

/** Участки: прямоугольник, поляна, направление хода (up — снизу вверх, west — с востока на запад). */
export const CH1_AREAS = (() => {
  const out = {};
  for (const g of ['glade_1', 'glade_2', 'glade_3']) {
    for (const s of ['a', 'b', 'c']) {
      const id = `${g}_${s}`;
      out[id] = { id, glade: g, part: s, x: COL[g][0], y: ROW[s][0], w: COL[g][1] - COL[g][0], h: ROW[s][1] - ROW[s][0], dir: 'up' };
    }
  }
  for (const s of ['a', 'b', 'c']) {
    const id = `glade_4_${s}`;
    out[id] = { id, glade: 'glade_4', part: s, x: G4_COL[s][0], y: G4_Y[0], w: G4_COL[s][1] - G4_COL[s][0], h: G4_Y[1] - G4_Y[0], dir: 'west' };
  }
  for (const a of Object.values(out)) {
    const z = zonesConfig.zones[a.id];
    a.title = z.title;
    a.levels = z.levels;
    a.inner = a.dir === 'up'
      ? { x0: a.x + 80, x1: a.x + a.w - 80, y0: a.y + 125, y1: a.y + a.h - 115 }
      : { x0: a.x + 110, x1: a.x + a.w - 110, y0: a.y + 95, y1: a.y + a.h - 380 };   // внизу — река к плотине
  }
  return out;
})();

export const areaOf = (zoneId) => CH1_AREAS[zoneId] || null;
/** Участок, в который попадает точка (или null). */
export function areaAt(x, y) {
  for (const a of Object.values(CH1_AREAS)) if (x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h) return a;
  return null;
}

const PW = zonesConfig.world.walkBounds;   // 130–1406 × 300–2170 внутри участка прототипа

/** Точка участка прототипа (1536×2304) → точка мира. */
export function protoPoint(zoneId, px, py) {
  const a = CH1_AREAS[zoneId], m = a.inner;
  const fx = clamp((px - PW.minX) / (PW.maxX - PW.minX), -0.08, 1.08);
  const fy = clamp((py - PW.minY) / (PW.maxY - PW.minY), -0.12, 1.12);
  // 'west' — участок прототипа повёрнут на четверть оборота против часовой: низ (вход) — на восток, левый край — к реке на юге
  const p = a.dir === 'up' ? { x: lerp(m.x0, m.x1, fx), y: lerp(m.y0, m.y1, fy) } : { x: lerp(m.x0, m.x1, fy), y: lerp(m.y1, m.y0, fx) };
  return { x: round(clamp(p.x, a.x + 30, a.x + a.w - 30)), y: round(clamp(p.y, a.y + 40, a.y + a.h - 30)) };
}

/** Где тропа входит в участок и выходит из него (на границе соседнего). */
export function areaEnds(zoneId) {
  const a = CH1_AREAS[zoneId], m = a.inner;
  if (a.dir === 'up') { const cx = round((m.x0 + m.x1) / 2); return { entry: { x: cx, y: a.y + a.h }, exit: { x: cx, y: a.y } }; }
  const cy = round((m.y0 + m.y1) / 2);
  return { entry: { x: a.x + a.w, y: cy }, exit: { x: a.x, y: cy } };
}

/** Тропа участка: точки прототипа, концы — ровно на границах участка (тропы соседних участков сходятся). */
export function areaPath(zoneId) {
  const a = CH1_AREAS[zoneId];
  if (a.glade === 'glade_1') {
    return EMBER_ROAD.filter(([, y]) => y >= a.y && y <= a.y + a.h).map(([x, y]) => ({ x, y }));
  }
  return prototypePath(zoneId);
}

function prototypePath(zoneId) {
  const z = zonesConfig.zones[zoneId];
  const pts = z.path.points.map(([x, y]) => protoPoint(zoneId, x, y));
  const { entry, exit } = areaEnds(zoneId);
  return [entry, ...pts.slice(1, -1), exit];
}

// ------------------------------------------------------------------------------------------------ ворота
/**
 * Входы на поляны. Поляна 1 — проём корней у двора (Огонь, объект corrupted_roots первой версии).
 * Поляны 2–4 закрывает стена инея: она тает, когда пробуждена предыдущая поляна.
 */
export const CH1_GATES = {
  glade_1: { x: 400, y: 4120, w: 200, h: 110, kind: 'roots', object: 'corrupted_roots' },
  glade_2: { x: 1800, y: 4140, w: 240, h: 110, kind: 'frost', object: 'frost_glade_2' },
  glade_3: { x: 2975, y: 4140, w: 240, h: 110, kind: 'frost', object: 'frost_glade_3' },
  glade_4: { x: 3260, y: 5560, w: 220, h: 110, kind: 'frost', object: 'frost_glade_4' },
};

/** Двор, деревня и участки — для зон мира (смена зоны, безопасная точка). */
export const CH1_VILLAGE = { x: 1800, y: 4140, w: 1700, h: 1310 };
export const CH1_ARRIVAL = { x: 1104, y: 4520 };   // у указателя «Карта мира» во дворе

/** Точка входа на поляну с карты края: чуть выше ворот, уже на тропе первого участка. */
export function gladeEntry(gladeId) {
  const first = CH1_AREAS[`${gladeId}_a`];
  const path = areaPath(first.id);
  const p = path[1] || path[0];
  const e = areaEnds(first.id).entry;
  return first.dir === 'up' ? { x: round(lerp(e.x, p.x, 0.35)), y: e.y - 150 } : { x: e.x - 150, y: round(lerp(e.y, p.y, 0.35)) };
}

// ------------------------------------------------------------------------------------------------ арт
/** Масштаб мира прототипа (config/world-scale.json): рост героя R = 122, у картинки — heightR и trim (видимая часть). */
const R = 122;
/**
 * Размер картинки прототипа в мире, как в прототипе (src/v2/world/scale.js worldSize): видимая высота heightR × R × mul,
 * поля картинки (trim) — сверх неё. { w, h } — размер картинки, ox/oy — точка опоры (низ видимой части),
 * visW — видимая ширина, foot — основание { w, d } в точках (null — проходимо).
 */
export function protoView(key, mul = 1) {
  const a = manifest.assets[key];
  if (!a || a.heightR == null) return null;
  const t = a.trim || [0, 0, 1, 1];
  const visH = a.heightR * R * mul;
  const h = visH / Math.max(0.05, t[3] - t[1]);
  const w = h * ((a.sourceW || 1) / (a.sourceH || 1));
  const visW = w * (t[2] - t[0]);
  const fp = a.footprint && a.footprint !== 'pass' ? { w: Math.max(16, a.footprint.w * visW), d: Math.max(10, a.footprint.d * visW) } : null;
  return { w: round(w), h: round(h), ox: (t[0] + t[2]) / 2, oy: t[3], visW: round(visW), visH: round(visH), foot: fp && { w: round(fp.w), d: round(fp.d) } };
}
/** Размер картинки прототипа: [ширина, высота] (без картинки в манифесте — 96×96). */
export function protoSize(key, k = 1) {
  const v = protoView(key, k);
  return v ? [v.w, v.h] : [96, 96];
}

// ------------------------------------------------------------------------------------------------ наполнение
/** Все «точки содержимого» участка (объекты и враги) — по ним раскладываются рощицы, пруды и декор. */
function contentPoints(zoneId) {
  const z = zonesConfig.zones[zoneId];
  const pts = [];
  const add = (o, r = 60) => pts.push({ ...protoPoint(zoneId, o.x, o.y), r });
  for (const n of [...z.nodes, ...z.hidden]) add(n, 50);
  for (const g of [...z.groups, z.veteran].filter(Boolean)) add(g, 120);
  for (const c of z.chests) add(c, 70);
  for (const p of z.puzzles) add(p, 80);
  for (const f of z.finds) add(f, 50);
  if (z.story && z.story.kind !== 'none') add(z.story, z.story.kind === 'guard' ? 170 : 110);
  if (z.heart) add(z.heart, 150);
  if (z.barrier) { add(z.barrier, 90); add(z.barrier.chest, 70); }
  for (const c of z.clues || []) add(c, 60);
  return pts;
}

const pathSamples = (pts, step = 40) => {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(d / step));
    for (let j = 0; j <= n; j++) out.push({ x: lerp(a.x, b.x, j / n), y: lerp(a.y, b.y, j / n) });
  }
  return out;
};

/** Темы полян: деревья-заполнители, мелочь вдоль троп, особые предметы. */
const THEME = {
  glade_1: { trees: ['tree_autumn_01', 'tree_autumn_02', 'birch_01', 'tree_dark_02', 'tree_autumn_01'], scatter: ['flower_white_01', 'flower_purple_01', 'bush_01', 'flower_white_01', 'mushroom_red_01', 'rock_small_01', 'bush_02'], lights: 'lantern_02' },
  glade_2: { trees: ['tree_dark_01', 'tree_dark_02', 'tree_dark_01', 'tree_autumn_02', 'dead_tree_01'], scatter: ['mushroom_red_01', 'mushroom_blue_01', 'mushrooms_brown_01', 'bush_02', 'resin_log_01', 'rock_small_01', 'mushrooms_brown_01'], lights: 'lantern_01' },
  glade_3: { trees: ['birch_01', 'tree_dark_02', 'birch_01', 'tree_autumn_02', 'tree_dark_01'], scatter: ['flower_white_01', 'reeds_01', 'rock_small_01', 'bush_01', 'flower_purple_01', 'water_patch_01', 'rock_medium_01'], lights: 'lantern_01' },
  glade_4: { trees: ['tree_dark_01', 'dead_tree_01', 'tree_autumn_01', 'tree_dark_02', 'birch_01'], scatter: ['rock_small_01', 'barrel_01', 'crate_01', 'dry_bush_01', 'flower_white_01', 'rock_medium_01', 'bush_01'], lights: 'lantern_02' },
};
const SOLID_SCATTER = new Set(['bush_01', 'bush_02', 'rock_small_01', 'rock_medium_01', 'mushroom_red_01', 'mushroom_blue_01', 'barrel_01', 'crate_01', 'resin_log_01', 'dry_bush_01']);
const SCATTER_SOLID = { rock_medium_01: { w: 70, h: 24 }, barrel_01: { w: 44, h: 18 }, crate_01: { w: 60, h: 20 }, resin_log_01: { w: 66, h: 18 }, dry_bush_01: { w: 56, h: 18 }, mushrooms_brown_01: null, water_patch_01: null };

/** Пруды участков (место ищется там, где нет троп и содержимого). */
const PONDS = { glade_1_a: { rx: 120, ry: 70 }, glade_3_a: { rx: 150, ry: 80 }, glade_3_b: { rx: 210, ry: 110 }, glade_3_c: { rx: 140, ry: 85 }, glade_2_b: { rx: 90, ry: 55 } };

function rectHitsPoints(r, pts, pad) {
  return pts.some((p) => p.x > r.x - (p.r ?? pad) && p.x < r.x + r.w + (p.r ?? pad) && p.y > r.y - (p.r ?? pad) && p.y < r.y + r.h + (p.r ?? pad));
}
const rectsTouch = (a, b, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;

/** Рощицы внутри участка: тропа петляет между ними, к содержимому всегда есть подход. */
function areaClumps(a, content, path, rnd) {
  const out = [];
  const m = a.inner;
  const avoid = [...content.map((p) => ({ ...p, r: p.r + 70 })), ...pathSamples(path).map((p) => ({ ...p, r: 150 }))];
  for (let i = 0; i < 160 && out.length < 6; i++) {
    const w = 150 + rnd() * 170, h = 100 + rnd() * 110;
    const r = { x: round(lerp(m.x0 - 40, m.x1 + 40 - w, rnd())), y: round(lerp(m.y0 - 40, m.y1 + 40 - h, rnd())), w: round(w), h: round(h) };
    if (rectHitsPoints(r, avoid, 0)) continue;
    if (out.some((o) => rectsTouch(o, r, 90))) continue;
    out.push(r);
  }
  return out;
}

function areaPond(a, content, path, clumps) {
  const spec = PONDS[a.id];
  if (!spec) return null;
  const m = a.inner;
  const pts = [...content, ...pathSamples(path).map((p) => ({ ...p, r: 70 }))];
  let best = null;
  for (let gy = 0; gy <= 12; gy++) {
    for (let gx = 0; gx <= 10; gx++) {
      const cx = lerp(m.x0 + spec.rx * 0.6, m.x1 - spec.rx * 0.6, gx / 10), cy = lerp(m.y0 + spec.ry, m.y1 - spec.ry, gy / 12);
      const clear = Math.min(...pts.map((p) => Math.hypot((p.x - cx) / (spec.rx + 40), (p.y - cy) / (spec.ry + 40)) - (p.r || 50) / (spec.rx + 40)));
      if (clumps.some((c) => rectsTouch(c, { x: cx - spec.rx, y: cy - spec.ry, w: spec.rx * 2, h: spec.ry * 2 }, 40))) continue;
      if (clear > 1 && (!best || clear > best.clear)) best = { cx: round(cx), cy: round(cy), clear };
    }
  }
  return best ? { ...spec, cx: best.cx, cy: best.cy } : null;
}

const hashSeed = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };

/** Лес-заполнитель внутри блока деревьев (коллизию даёт сам блок). */
function fillTrees(c, keys, rnd, idp, out) {
  const stepX = 92, stepY = 74;
  for (let y = c.y + 52; y <= c.y + c.h + 6; y += stepY) {
    for (let x = c.x + Math.min(42, c.w / 2); x < c.x + c.w - 14; x += stepX) {
      const p = { id: `${idp}${out.length}`, k: keys[Math.floor(rnd() * keys.length)], x: round(x + (rnd() - 0.5) * 26), y: round(y + (rnd() - 0.5) * 14), fill: 1 };
      if (rnd() < 0.5) p.f = 1;
      const s = 0.86 + rnd() * 0.28; if (Math.abs(s - 1) > 0.02) p.s = Math.round(s * 100) / 100;
      out.push(p);
    }
  }
}

// ------------------------------------------------------------------------------------------------ деревня
// У каждого дома есть свободная площадка перед дверью. lane — точка примыкания
// дорожки к улице; длина и угол дорожки зависят от положения фасада.
export const CH1_HOUSES = [
  { id: 'house_bakery', k: 'world_house_bakery', x: 2082, y: 4454, lane: [2100, 4630], owner: 'tikhon', label: 'Пекарня Тихона' },
  { id: 'house_tall', k: 'world_house_tall', x: 2520, y: 4438, lane: [2500, 4686], owner: 'starosta', label: 'Дом старосты' },
  { id: 'house_agafya', k: 'world_house_agafya', x: 2034, y: 5050, lane: [2046, 5205], owner: 'agafya', label: 'Изба Агафьи' },
  { id: 'house_savva', k: 'world_house_savva', x: 2476, y: 5140, lane: [2466, 5280], owner: 'savva', label: 'Дом паромщика Саввы' },
  { id: 'house_gordey', k: 'world_house_gordey', x: 2940, y: 5142, lane: [2950, 5270], owner: 'gordey', label: 'Амбар мельника Гордея' },
  { id: 'house_frol', k: 'world_house_frol', x: 3154, y: 4488, lane: [3090, 4698], owner: 'frol', label: 'Лавка Фрола' },
];
const HOUSE_SCALE = 0.59;
export const CH1_LAZY_ART = ['world_house_bakery', 'world_house_tall', 'world_house_agafya', 'world_house_savva', 'world_house_gordey', 'world_house_frol'];

/** Мельница у плотины (4в) — само Сердце поляны 4 («Мельничное колесо», chapter1.content.js); отдельного дома нет. */

// ------------------------------------------------------------------------------------------------ сборка
let CACHE = null;

/**
 * Данные карты главы 1: стены (деревья), декор, дороги, вода, пол. Детерминированы (одно и то же при каждом запуске).
 * ID — с приставкой ch1_: их не трогают фильтры старого города (x 1800–3600) и правки редактора прежнего леса.
 */
export function chapter1MapData() {
  if (CACHE) return CACHE;
  const colliders = [], props = [], roads = [], waters = [], grounds = [];
  let nc = 0;
  const wall = (x, y, w, h, kind = 'trees', more = {}) => { const c = { id: `ch1_c${nc++}`, kind, x: round(x), y: round(y), w: round(w), h: round(h), ...more }; colliders.push(c); return c; };
  const rndWalls = mulberry32(7007);

  // --- внешние границы (запад x 0–100 до 4880 и север x 100–1700 — прежние блоки c0 и c4)
  wall(0, 4880, 100, CH1_RECT.h - 4880);
  wall(1700, 0, 1900, 110);
  wall(3500, 110, 100, CH1_RECT.h - 110);
  wall(100, CH1_RECT.h - 100, 3400, 100);
  // --- межпоялнные стены (столбцы полян 1–3)
  wall(1150, 110, 100, 3920);
  wall(2350, 110, 100, 3920);
  // --- северная стена двора и деревни: проём корней (c16, c17 первой версии) и две стены инея
  const G = CH1_GATES;
  wall(700, 4030, G.glade_2.x - G.glade_2.w / 2 - 700, 110);
  wall(G.glade_2.x + G.glade_2.w / 2, 4030, G.glade_3.x - G.glade_3.w / 2 - (G.glade_2.x + G.glade_2.w / 2), 110);
  wall(G.glade_3.x + G.glade_3.w / 2, 4030, 3500 - (G.glade_3.x + G.glade_3.w / 2), 110);
  // --- двор ↔ деревня: живая изгородь с проходом-калиткой (y 4330–4760)
  wall(1700, 4140, 100, 190);
  wall(1700, 4760, 100, 120);
  // --- южная полоса: под домом лес, под деревней — стена с проёмом к мельнице
  wall(100, 5400, 1700, 160);
  wall(1800, 5450, G.glade_4.x - G.glade_4.w / 2 - 1800, 110);
  wall(G.glade_4.x + G.glade_4.w / 2, 5450, 3500 - (G.glade_4.x + G.glade_4.w / 2), 110);
  // --- граница участков одной поляны: полоса деревьев с проходом у тропы
  for (const g of ['glade_1', 'glade_2', 'glade_3']) {
    const cx = areaEnds(`${g}_a`).entry.x, [x0, x1] = COL[g];
    for (const y of [ROW.b[0], ROW.a[0]]) { wall(x0, y - 45, cx - 170 - x0, 90); wall(cx + 170, y - 45, x1 - cx - 170, 90); }
  }
  const g4cy = areaEnds('glade_4_a').entry.y;
  for (const x of [2400, 1200]) { wall(x - 50, G4_Y[0], 100, g4cy - 170 - G4_Y[0]); wall(x - 50, g4cy + 170, 100, 6640 - g4cy - 170); }

  // --- тропы полян: от ворот через все три участка
  const roadOf = (id, pts, w = 112) => roads.push({ id, kind: 'dirt', w, pts: pts.map((p) => [round(p.x), round(p.y)]) });
  const gladePath = {};
  for (const g of GLADE_IDS) {
    const parts = ['a', 'b', 'c'].map((s) => areaPath(`${g}_${s}`));
    const pts = [parts[0][0]];
    for (const p of parts) pts.push(...p.slice(1));
    gladePath[g] = pts;
    const gate = G[g];
    const head = g === 'glade_4'
      ? [{ x: gate.x, y: 5470 }, { x: gate.x, y: gate.y + 40 }, { x: gate.x + 30, y: 5820 }, { x: 3330, y: g4cy - 40 }]
      : g === 'glade_1' ? [{ x: gate.x, y: gate.y + 20 }, { x: gate.x + 40, y: 3990 }, { x: lerp(gate.x, pts[0].x, 0.7), y: 3900 }] : [{ x: gate.x, y: gate.y + 10 }];
    const body = g === 'glade_4' ? pts.slice(2) : pts.slice(1);
    roadOf(`ch1_r_${g}`, [...head, ...body.filter((p, i) => i > 0 || p.y < (head.at(-1).y - 40) || g === 'glade_4')]);
  }
  // Подъезд от хижины и петля вдоль дворов, а не срез через крыши южного ряда.
  // Основание дороги то же, что у двора (cross / rd001…rd003 в world.edits.js).
  const lane = (id, w, pts) => roads.push({ id: 'ch1_r_' + id, kind: 'stone', w, pts,
    texture: 'city_archive_worn_paving', tileScale: .245, seamless: true, verge: true });
  lane('village', 116, [[1625,4576], [1810,4576], [2100,4630], [2296,4670], [2500,4686],
    [2720,4710], [2910,4688], [3090,4698], [3240,4825], [3280,5085], [3260,5280], [3260,5470]]);
  lane('yard_gate', 82, [[1810,4576], [1854,4450], [1852,4300], [1824,4160], [1800,4118]]);
  lane('village_north', 82, [[2842,4697], [2840,4518], [2874,4360], [2975,4140]]);
  lane('village_square', 86, [[1902,4588], [1844,4732], [1828,4972], [1890,5140], [2046,5205],
    [2250,5230], [2466,5280], [2710,5306], [2950,5270], [3130,5254], [3260,5280]]);
  lane('market', 74, [[2296,4670], [2266,4800], [2240,4970], [2250,5230]]);
  for (const h of CH1_HOUSES) lane(h.id, 66, [[h.x, h.y - 12], [h.x, h.y + 52], h.lane]);

  // --- вода: река у деревни уходит на юг к мельнице и течёт на запад к плотине
  waters.push({ id: 'ch1_w_river', type: 'river', base: 40, extra: 16, pts: [
    [3440, 3990], [3420, 4300], [3436, 4650], [3412, 5000], [3430, 5350], [3416, 5700], [3430, 6050], [3400, 6420], [3280, 6720],
    [3020, 6800], [2700, 6790], [2400, 6815], [2100, 6790], [1800, 6810], [1500, 6795], [1250, 6800], [1000, 6790], [760, 6760],
  ].map(([x, y]) => [x, y]) });
  waters.push({ id: 'ch1_w_millpond', type: 'blob', cx: 470, cy: 6740, rx: 290, ry: 120, seed: 41, amp: 0.12 });

  // --- участки: рощицы, пруды, декор, иней
  const sleepEvent = (g) => `ch1_${g}_awake`;
  for (const a of Object.values(CH1_AREAS)) {
    const rnd = mulberry32(hashSeed(a.id));
    const content = contentPoints(a.id);
    // Сохраняем исходную нумерацию рощ и стен карты. Именные тропы и декор
    // первой поляны заменяют старую россыпь в dressEmberTrail ниже.
    const path = prototypePath(a.id);
    const clumps = areaClumps(a, content, path, rnd);
    const theme = THEME[a.glade];
    for (const c of clumps) fillTrees(wall(c.x, c.y, c.w, c.h, 'trees', { forestUnderlay: true }), theme.trees, rnd, `ch1_t_${a.id}_`, props);
    const pond = areaPond(a, content, path, clumps);
    if (pond) {
      waters.push({ id: `ch1_w_${a.id}`, type: 'blob', cx: pond.cx, cy: pond.cy, rx: pond.rx, ry: pond.ry, seed: hashSeed(a.id) % 97, amp: 0.14 });
      content.push({ x: pond.cx, y: pond.cy, r: Math.max(pond.rx, pond.ry) + 30 });
    }
    const samples = pathSamples(path);
    const blocked = (x, y, pad) => content.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 0.75 + pad)
      || clumps.some((c) => x > c.x - pad && x < c.x + c.w + pad && y > c.y - pad && y < c.y + c.h + 30 + pad)
      || (pond && Math.hypot((x - pond.cx) / (pond.rx + pad), (y - pond.cy) / (pond.ry + pad)) < 1);
    const m = a.inner;
    // мелочь: цветы, кусты, камни, грибы — не на тропе и не вплотную к содержимому
    let placed = 0;
    for (let i = 0; i < 400 && placed < 34; i++) {
      const x = lerp(m.x0 - 40, m.x1 + 40, rnd()), y = lerp(m.y0 - 50, m.y1 + 60, rnd());
      const k = theme.scatter[Math.floor(rnd() * theme.scatter.length)];
      const solid = SOLID_SCATTER.has(k);
      if (blocked(x, y, solid ? 46 : 18)) continue;
      if (samples.some((s) => Math.hypot(s.x - x, s.y - y) < (solid ? 95 : 70))) continue;
      const p = { id: `ch1_s_${a.id}_${placed}`, k, x: round(x), y: round(y) };
      if (Object.hasOwn(SCATTER_SOLID, k)) p.solid = SCATTER_SOLID[k];
      if (rnd() < 0.5) p.f = 1;
      const s = 0.82 + rnd() * 0.3; if (Math.abs(s - 1) > 0.02) p.s = Math.round(s * 100) / 100;
      if (k === 'water_patch_01') p.l = 'floor';
      props.push(p);
      placed++;
    }
    // камыш у пруда
    if (pond) for (let i = 0; i < 7; i++) {
      const t = (i / 7) * Math.PI * 2 + rnd() * 0.5;
      props.push({ id: `ch1_reed_${a.id}_${i}`, k: 'reeds_01', x: round(pond.cx + Math.cos(t) * (pond.rx + 6)), y: round(pond.cy + Math.sin(t) * (pond.ry + 4) + 20) });
    }
    // фонари вдоль тропы (свет)
    for (const f of [0.3, 0.72]) {
      const s = samples[Math.floor(samples.length * f)];
      const side = rnd() < 0.5 ? -1 : 1;
      const x = s.x + side * 92, y = s.y + 10;
      if (blocked(x, y, 30)) continue;
      props.push({ id: `ch1_light_${a.id}_${f}`, k: theme.lights, x: round(x), y: round(y), light: theme.lights === 'lantern_02' ? 150 : 130 });
    }
    // иней спящей поляны: проталины исчезают, когда поляна пробуждена
    for (let i = 0, n = 0; i < 60 && n < 7; i++) {
      const x = lerp(m.x0, m.x1, rnd()), y = lerp(m.y0, m.y1, rnd());
      if (blocked(x, y, 40)) continue;
      props.push({ id: `ch1_frost_${a.id}_${n++}`, k: 'frost_patch_01', x: round(x), y: round(y), l: 'floor', alpha: 0.55, until: sleepEvent(a.glade) });
    }
  }

  // --- леса-заполнители вдоль новых стен (кроме рощиц — у них свои деревья)
  const wallKeys = ['tree_dark_01', 'tree_dark_02', 'tree_autumn_01', 'tree_autumn_02', 'birch_01', 'tree_dark_01'];
  for (const c of colliders.filter((c) => c.kind === 'trees' && !c.forestUnderlay)) fillTrees(c, wallKeys, rndWalls, `ch1_f${c.id}_`, props);

  // На нижнем краю дома — молодые деревья за бортиком пола. Высокие ели старой
  // границы закрывали кровать и сундук. Идентификаторы заполнителя не меняем.
  for (const tree of props) {
    if (!tree.fill || tree.x < 510 || tree.x > 1290 || tree.y < 5400 || tree.y >= 5560) continue;
    tree.s = tree.y < 5500 ? .42 + Math.sin(tree.x) * .1 : .79 + Math.cos(tree.x) * .09;
  }

  // Второй ряд со смещением прячет просвет под брёвнами, не заслоняя пол.
  for (let i = 0; i < 11; i++) props.push({ id: 'ch1_sill_' + i,
    k: i % 3 === 1 ? 'tree_autumn_01' : 'tree_dark_02', x: 544 + 73 * i, y: 5542 + i % 4 * 3,
    fill: 1, s: .85 + Math.sin(i * 5) * .09, f: i % 2 });

  // --- деревня
  for (const h of CH1_HOUSES) {
    const [w, hh] = protoSize(h.k, HOUSE_SCALE);
    props.push({ id: `ch1_${h.id}`, k: h.k, x: h.x, y: h.y, w, h: hh, solid: { w: round(w * .86), h: 82 }, lazy: 1 });
  }
  // Нумерацию первых 28 предметов читают старые карты. Прилавки стоят в один
  // ряд у площади, дрова и мешки — не у ног жителей, а у хозяйственных построек.
  const V = [
    ['market_stall_01', 2716, 4900], ['market_stall_01', 2938, 4910], ['notice_board_01', 2402, 4866], ['city_walk_pumpkins', 2808, 4930],
    ['lantern_02', 1960, 4510, 150], ['lantern_02', 2372, 4530, 150], ['lantern_02', 2958, 4578, 150], ['lantern_01', 3176, 5140, 120], ['lantern_01', 2172, 5076, 120],
    ['city_walk_sacks', 2340, 4860], ['city_walk_woodpile', 2328, 4520], ['crate_01', 3262, 4544], ['barrel_01', 2652, 5190], ['crate_01', 2702, 5210],
    ['signpost_01', 1770, 4416], ['signpost_01', 3350, 5410], ['signpost_01', 2790, 4288], ['wooden_bridge_01', 3416, 5260],
    ['bush_01', 1928, 5070], ['bush_02', 1920, 5140], ['flower_white_01', 2010, 4514], ['flower_purple_01', 2410, 4956], ['flower_white_01', 3150, 5150],
    ['birch_01', 1824, 5320], ['tree_autumn_01', 2260, 5438], ['tree_autumn_02', 2816, 5440], ['birch_01', 3360, 4310], ['tree_autumn_01', 2750, 4320],
  ];
  V.forEach(([k, x, y, light], i) => {
    const p = { id: `ch1_v_${i}`, k, x, y };
    if (light) p.light = light;
    if (k === 'market_stall_01') { p.s = .85; p.solid = { w: 168, h: 40 }; }
    if (k === 'wooden_bridge_01') p.l = 'floor';
    props.push(p);
  });

  // Невысокие посадки обрамляют входы, не сужая подходы. Слева у Агафьи травы,
  // у мельника тележка и мешки, у Саввы дрова. У пекарни оставлено место для печи.
  const gardens = [
    ['flowerbed', 2004, 4485], ['hedge', 2168, 4492], ['porch_pots', 2420, 4470], ['flowerbed', 2612, 4478],
    ['porch_pots', 3054, 4512], ['sacks', 3220, 4504], ['herbbed', 1950, 5104], ['porch_pots', 2120, 5088],
    ['woodpile', 2358, 5178], ['flowerbed', 2570, 5178], ['cart', 3150, 5198], ['sacks', 3048, 5172],
    ['herbbed', 210, 4718], ['flowerbed', 565, 4838], ['porch_pots', 1058, 4820], ['woodpile', 1542, 4836],
    ['hedge', 1688, 4390], ['hedge', 1708, 4794],
  ];
  gardens.forEach(([key, x, y], i) => props.push({ id: 'ch1_yard_' + i, k: 'city_walk_' + key, x, y, s: .84, f: i % 2, solid: null }));
  props.push({ id: 'ch1_gate_lamp_1', k: 'lantern_01', x: 1706, y: 4478, light: 140 },
    { id: 'ch1_gate_lamp_2', k: 'lantern_01', x: 1706, y: 4714, light: 140 });

  CACHE = dressEmberTrail({ colliders, props, roads, waters, grounds, gladePath });
  return CACHE;
}

// ------------------------------------------------------------------------------------------------ старый лес
/** Блоки старого Леса Мирры, которых больше нет (внутренние рощи, руины, восточная граница). */
export const LEGACY_FOREST_COLS = new Set(['c1', 'c2', 'c3', ...Array.from({ length: 20 }, (_, i) => `c${18 + i}`)]);
/** Дороги и вода старого леса. */
export const LEGACY_FOREST_TERRAIN = new Set(['main', 'west', 'circle', 'gate', 'creek', 'pond', 'lake']);
/** Точка старого леса вне двора и Хижины — её больше нет (объекты, враги, декор). */
export const legacyForestPoint = (p) => !!p && p.x >= 0 && p.x < 1800 && p.y < 5900
  && !(p.x >= CH1_KEEP.x && p.y >= CH1_KEEP.y && p.y <= CH1_KEEP.y + CH1_KEEP.h);
/** Декор старого леса: лес под домом (y > 5420) тоже уходит — там теперь мельница. */
export const legacyForestProp = (p) => !!p && !String(p.id).startsWith('ch1_') && (legacyForestPoint(p) || (p.fill && p.x >= 480 && p.x <= 1320 && p.y >= 4880 && p.y < 5420)
    || (p.x < 1800 && p.y > 5420 && p.y < 5960));
