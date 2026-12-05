#!/usr/bin/env node
/**
 * tools/v2/build-chapter-map.mjs — одна связная карта главы 1 (дизайн v3.4, разделы 9.0, 9.5, 14.2).
 *
 *   node tools/v2/build-chapter-map.mjs           # записать config/chapter1/map.json
 *   node tools/v2/build-chapter-map.mjs --check   # проверить, что файл совпадает с генератором
 *
 * Карта: двор Хижины внизу, над ним поляны 1–4 (каждая — три участка А, Б, В из zones.json, снизу вверх),
 * деревня Светлый Брод справа от двора. Земля — трава, тропы и вода (рисуются кусками, как в основной игре);
 * все предметы — отдельные спрайты в едином масштабе (config/world-scale.json) со своим основанием.
 * Стыки полян — ручей с мостом и стена инея (открывается, когда проснулась предыдущая поляна);
 * стыки участков одной поляны — гряда камней и полоса ельника. Генератор детерминирован: тот же вход —
 * тот же файл, поэтому тест достижимости проверяет ровно то, что видит игрок.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mulberry32 } from '../../src/world/geometry.js';
import { buildTerrain, distToRoad, distToWater, onWater } from '../../src/world/terrain.js';
import { footprintRect, worldSize } from '../../src/v2/world/scale.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'config/chapter1/map.json');
const zones = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/chapter1/zones.json'), 'utf8'));

const ZW = zones.world.w;
const ZH = zones.world.h;
const YARD_H = 1024;
const VIL_W = 1536;
const VIL_H = 2048;
const PATH_W = 120;
const STREET_W = 200;
const GLADES_TOP = ['glade_4', 'glade_3', 'glade_2', 'glade_1'];

const r1 = (v) => Math.round(v);
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
  return h;
}

// ---------------------------------------------------------------- участки
const regions = [];
let y = 0;
for (const g of GLADES_TOP) {
  for (const zid of [...zones.glades[g]].reverse()) {
    regions.push({ id: zid, kind: 'zone', glade: g, title: zones.zones[zid].title, x: 0, y, w: ZW, h: ZH });
    y += ZH;
  }
}
const yardY = y;
regions.push({ id: 'yard', kind: 'yard', title: 'Двор Хижины', x: 0, y: yardY, w: ZW, h: YARD_H });
const H = yardY + YARD_H;
const vilY = H - VIL_H;
regions.push({ id: 'village', kind: 'village', title: 'Деревня Светлый Брод', x: ZW, y: vilY, w: VIL_W, h: VIL_H });
const W = ZW + VIL_W;
const R = Object.fromEntries(regions.map((r) => [r.id, r]));
const gateY = yardY + 470;

// Где можно ходить: участки без лесной кромки, проход от калитки двора в деревню
const areas = [
  ...regions.filter((r) => r.kind === 'zone').map((r) => ({ x: 120, y: r.y, w: ZW - 240, h: ZH })),
  { x: 90, y: yardY, w: ZW - 180, h: YARD_H - 50 },
  { x: ZW - 260, y: gateY - 120, w: 420, h: 240 },
  { x: ZW + 70, y: vilY + 60, w: VIL_W - 150, h: VIL_H - 110 },
];

// ---------------------------------------------------------------- тропы и вода
const ROADS = [];
const WATERS = [];
// Сквозная тропа: двор → поляна 1 → … → поляна 4. Кусок на участок (свои границы — быстрее рисовать).
for (const reg of regions.filter((r) => r.kind === 'zone')) {
  const pts = zones.zones[reg.id].path.points.map(([px, py]) => [px, reg.y + py]);
  pts.unshift([pts[0][0], pts[0][1] + 140]);
  pts.push([pts[pts.length - 1][0], pts[pts.length - 1][1] - 140]);
  ROADS.push({ id: `path_${reg.id}`, kind: 'dirt', w: PATH_W, pts, seamless: true });
}
ROADS.push({ id: 'path_yard', kind: 'dirt', w: PATH_W, seamless: true, pts: [[768, yardY - 140], [768, yardY + 200], [742, yardY + 420], [640, yardY + 600], [520, yardY + 660], [360, yardY + 640], [330, yardY + 540]] });
ROADS.push({ id: 'path_gate', kind: 'dirt', w: PATH_W, seamless: true, pts: [[742, yardY + 420], [980, yardY + 470], [1240, gateY], [1536, gateY], [ZW + 260, gateY]] });
// Деревня: улица от калитки к площади, площадь, улица на север и к причалу
const V = (lx, ly) => [ZW + lx, vilY + ly];
const gateL = gateY - vilY;
ROADS.push({ id: 'street_main', kind: 'stone', w: STREET_W, seamless: true, pts: [V(-40, gateL), V(300, gateL), V(560, gateL - 120), V(760, 1180)] });
ROADS.push({ id: 'square', kind: 'stone', w: 420, seamless: true, pts: [V(700, 1150), V(830, 1150)] });
ROADS.push({ id: 'street_north', kind: 'stone', w: STREET_W, seamless: true, pts: [V(760, 1150), V(780, 820), V(720, 520), V(760, 260)] });
ROADS.push({ id: 'street_pier', kind: 'dirt', w: 150, seamless: true, pts: [V(760, 1180), V(980, 1400), V(1180, 1560), V(1300, 1600)] });

// Ручей на стыке полян: поперёк карты, мост у тропы
const seams = [];
for (let i = 0; i < GLADES_TOP.length - 1; i++) {
  const upper = GLADES_TOP[i];
  const lowerTop = R[zones.glades[GLADES_TOP[i + 1]][2]];
  const sy = lowerTop.y;
  seams.push({ upper, y: sy });
  WATERS.push({ id: `stream_${upper}`, type: 'river', base: 34, extra: 14, pts: [[-80, sy + 18], [380, sy - 12], [768, sy + 6], [1150, sy - 14], [ZW + 80, sy + 10]] });
}
// Пруд во дворе, пруды Зеркального пруда, река у деревни с причалом Фрола
WATERS.push({ id: 'yard_pond', type: 'pond', cx: 1290, cy: yardY + 860, rx: 165, ry: 78, seed: 7, amp: 0.12 });
WATERS.push({ id: 'river_village', type: 'river', base: 70, extra: 22, pts: [V(1390, -80), V(1420, 500), V(1360, 1100), V(1400, 1700), V(1380, VIL_H + 80)] });
const BRIDGES = [];
for (const s of seams) BRIDGES.push({ id: `bridge_${s.upper}`, x: 768, y: s.y, w: 150, h: 150, dir: 'v' });
BRIDGES.push({ id: 'pier_frol', x: ZW + 1330, y: vilY + 1600, w: 210, h: 110, dir: 'h', pier: true });

// ---------------------------------------------------------------- точки интерактива (их нельзя загораживать)
const points = [];
const P = (x, py, region, id, r = 150) => points.push({ x: r1(x), y: r1(py), region, id, r });
for (const reg of regions.filter((rr) => rr.kind === 'zone')) {
  const z = zones.zones[reg.id];
  const add = (o, id) => o && o.x != null && P(o.x, reg.y + o.y, reg.id, id || o.id);
  [...z.nodes, ...z.hidden, ...z.groups, ...z.chests, ...z.puzzles, ...z.finds, ...(z.clues || [])].forEach((o) => add(o));
  add(z.veteran); add(z.story); add(z.seal); add(z.heart);
  if (z.barrier) { add(z.barrier); add({ ...z.barrier.chest, id: `${z.barrier.id}_chest` }); }
  add({ ...z.heroStart, id: `${reg.id}_start` });
}

// ---------------------------------------------------------------- якоря двора и деревни (абсолютные точки)
const Y = (lx, ly) => ({ x: lx, y: yardY + ly });
const anchors = {
  yard: {
    cottage: Y(330, 470), book: Y(190, 600), cauldron: Y(530, 600), well: Y(990, 560), map: Y(650, 450),
    board: Y(1150, 420), tower: Y(1085, 515), coven: Y(1170, 790), garden: Y(300, 790), herb_1: Y(450, 730),
    herb_2: Y(170, 840), hunt: Y(150, 930), gate: Y(1440, 470), cat: Y(630, 690), badger: Y(420, 660),
    companion: Y(720, 720), exitGlade: Y(880, 110), spawn: Y(600, 760),
  },
  village: {
    bakery: { x: V(420, 1290)[0], y: V(420, 1290)[1] }, oven: { x: V(650, 1330)[0], y: V(650, 1330)[1] },
    tikhon: { x: V(560, 1420)[0], y: V(560, 1420)[1] }, mitya: { x: V(900, 1420)[0], y: V(900, 1420)[1] },
    agafya: { x: V(1040, 1110)[0], y: V(1040, 1110)[1] }, savva: { x: V(520, 900)[0], y: V(520, 900)[1] },
    gordey: { x: V(1040, 660)[0], y: V(1040, 660)[1] }, village_well: { x: V(765, 1110)[0], y: V(765, 1110)[1] },
    pier: { x: V(1205, 1625)[0], y: V(1205, 1625)[1] }, karavai: { x: V(700, 1400)[0], y: V(700, 1400)[1] },
    exitYard: { x: V(120, gateL - 110)[0], y: V(120, gateL - 110)[1] }, spawn: { x: V(160, gateL)[0], y: V(160, gateL)[1] },
  },
};
for (const [reg, list] of Object.entries(anchors)) {
  for (const [id, a] of Object.entries(list)) if (!['spawn', 'cottage', 'bakery'].includes(id)) P(a.x, a.y, reg, id, id === 'tower' || id === 'coven' ? 90 : 130);
}

// Дома деревни: основание (низ стены) и кто живёт; иней на доме — пока дело жителя не раскрыто
const houses = [
  { id: 'house_bakery', key: 'world_house_bakery', ...anchors.village.bakery, owner: 'tikhon', case: 'case_hearth_ember' },
  { id: 'house_agafya', key: 'world_house_agafya', x: V(1160, 980)[0], y: V(1160, 980)[1], owner: 'agafya', case: 'case_invisible_thief' },
  { id: 'house_savva', key: 'world_house_savva', x: V(330, 820)[0], y: V(330, 820)[1], owner: 'savva', case: 'case_lying_miller_hand' },
  { id: 'house_gordey', key: 'world_house_gordey', x: V(1130, 560)[0], y: V(1130, 560)[1], owner: 'gordey', case: 'case_poisoned_well' },
  { id: 'house_frol', key: 'world_house_frol', x: V(1000, 1880)[0], y: V(1000, 1880)[1], owner: 'frol' },
  { id: 'house_tall', key: 'world_house_tall', x: V(380, 430)[0], y: V(380, 430)[1], owner: 'starosta' },
  { id: 'house_hut', key: 'world_house_hut', x: V(300, 1890)[0], y: V(300, 1890)[1], owner: 'matryona' },
];

// Фонари-переходы у Сердец полян (горят после пробуждения поляны) и стены инея
const lanterns = [];
for (const reg of regions.filter((rr) => rr.kind === 'zone')) {
  const z = zones.zones[reg.id];
  const heart = z.story.kind === 'heart' ? z.story : z.heart;
  if (!heart) continue;
  const lx = heart.x + (heart.x < 768 ? 220 : -220);
  lanterns.push({ id: `lantern_${reg.glade}`, glade: reg.glade, zoneId: reg.id, x: r1(lx), y: reg.y + heart.y + 120 });
  P(lx, reg.y + heart.y + 120, reg.id, `lantern_${reg.glade}`, 120);
}
const gates = seams.map((s) => ({
  id: `frost_${s.upper}`, kind: 'frost', glade: s.upper, x: 768, y: s.y - 20, w: 220, h: 96,
  label: 'Стена инея', hint: 'Иней спадёт, когда проснётся поляна внизу.',
}));
gates.push({ id: 'fog_chapter2', kind: 'fog', glade: 'chapter_2', x: 768, y: 150, w: 520, h: 52, label: 'Туман над Ведьминым Градом', hint: 'Дальше — глава 2. Туман пока не пускает.' });

// ---------------------------------------------------------------- декор
const terrain = buildTerrain({ ROADS, WATERS });
const decor = [];
const solids = [];
function overlaps(a, b, m = 0) {
  return a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
}
const bridgeRects = BRIDGES.map((b) => ({ x: b.x - b.w / 2 - 40, y: b.y - b.h / 2 - 40, w: b.w + 80, h: b.h + 80 }));
const gateRects = gates.map((g) => ({ x: g.x - g.w / 2 - 60, y: g.y - g.h - 60, w: g.w + 120, h: g.h + 120 }));
const houseRects = houses.map((hh) => {
  const f = footprintRect(hh.key, hh.x, hh.y);
  return { x: f.x - 30, y: f.y - worldSize(hh.key).visH * 0.7, w: f.w + 60, h: f.h + worldSize(hh.key).visH * 0.7 + 90 };
});

/** Можно ли поставить предмет: не на тропе, не в воде, не у точек интерактива, не на основаниях других. */
function canPlace(key, x, py, { road = 170, point = 1, water = 50, gap = 30, border = false } = {}) {
  const f = footprintRect(key, x, py);
  const pass = !f;
  const rect = f || { x: x - 10, y: py - 8, w: 20, h: 8 };
  if (distToRoad(terrain, x, py, 260) < (pass ? 78 : road)) return false;
  if (onWater(terrain, x, py) || distToWater(terrain, x, py, 200) < (pass ? 20 : water)) return false;
  if (!border) {
    for (const p of points) if (Math.hypot(p.x - x, p.y - py) < (pass ? 55 : p.r * point)) return false;
  }
  for (const b of [...bridgeRects, ...gateRects, ...houseRects]) if (overlaps(rect, b)) return false;
  if (!pass) for (const s of solids) if (overlaps(rect, s, gap)) return false;
  // Крона не прячет то, что нужно найти: точка интерактива позади картинки предмета — нельзя
  const sz = worldSize(key);
  if (!border && sz && sz.visH > 150) {
    const box = { x: x - sz.visW / 2 - 30, y: py - sz.visH - 30, w: sz.visW + 60, h: sz.visH + 10 };
    for (const p of points) if (p.x > box.x && p.x < box.x + box.w && p.y > box.y && p.y < py + 10) return false;
  }
  return true;
}
function put(key, x, py, extra = {}) {
  const item = [key, r1(x), r1(py)];
  if (extra.flip) item.push(1);
  decor.push(item);
  const f = footprintRect(key, x, py);
  if (f) solids.push(f);
}
function tryPut(rnd, keys, x, py, opts) {
  const key = keys[Math.floor(rnd() * keys.length)];
  if (!canPlace(key, x, py, opts)) return false;
  put(key, x, py, { flip: rnd() < 0.5 });
  return true;
}

const THEME = {
  glade_1: { trees: ['prop_tree_autumn_1', 'prop_tree_autumn_2', 'decor_birch', 'prop_tree_autumn_1'], edge: ['prop_tree_autumn_2', 'prop_tree_dark_1', 'prop_tree_autumn_1'],
    bushes: ['decor_bush_1', 'decor_bush_2'], rocks: ['decor_rock_small', 'decor_rock_medium'], flowers: ['decor_flower_purple', 'decor_flower_white', 'decor_mush_brown'] },
  glade_2: { trees: ['prop_tree_dark_1', 'prop_tree_dark_2', 'prop_tree_dark_1', 'world_tree_dead'], edge: ['prop_tree_dark_1', 'prop_tree_dark_2'],
    bushes: ['decor_bush_1', 'world_bush_dry', 'world_log'], rocks: ['decor_rock_medium', 'world_boulder_big', 'decor_rock_small'], flowers: ['decor_mush_red', 'decor_mush_brown', 'decor_mush_red'] },
  glade_3: { trees: ['world_tree_willow', 'world_tree_willow_2', 'decor_birch', 'prop_tree_autumn_2'], edge: ['world_tree_willow', 'prop_tree_dark_1', 'decor_birch'],
    bushes: ['decor_bush_1', 'decor_bush_2'], rocks: ['decor_rock_small', 'decor_rock_medium'], flowers: ['decor_reeds', 'decor_flower_white', 'decor_reeds'] },
  glade_4: { trees: ['prop_tree_autumn_2', 'world_tree_dead', 'prop_tree_dark_2', 'prop_tree_autumn_1'], edge: ['prop_tree_dark_1', 'prop_tree_autumn_2', 'world_tree_dead'],
    bushes: ['world_bush_dry', 'decor_bush_2', 'world_log'], rocks: ['decor_rock_medium', 'decor_rock_small'], flowers: ['decor_flower_purple', 'decor_mush_brown'] },
};

for (const reg of regions.filter((rr) => rr.kind === 'zone')) {
  const th = THEME[reg.glade];
  const rnd = mulberry32(hash(reg.id));
  // Лесная кромка слева и справа: плотный ряд деревьев (за край не пройти)
  for (const side of [0, 1]) {
    for (let py = reg.y + 60 + rnd() * 80; py < reg.y + reg.h; py += 120 + rnd() * 70) {
      const x = side ? ZW - 40 - rnd() * 70 : 40 + rnd() * 70;
      tryPut(rnd, th.edge, x, py, { border: true, gap: -60, water: 10 });
    }
  }
  // Деревья, кусты, камни и цветы внутри участка
  const tries = [[th.trees, 44, { gap: 80 }], [th.rocks, 24, { gap: 40 }], [th.bushes, 44, { gap: 30 }], [th.flowers, 70, {}]];
  for (const [keys, n, opts] of tries) {
    let placed = 0;
    for (let t = 0; t < n * 12 && placed < n; t++) {
      const x = 170 + rnd() * (ZW - 340);
      const py = reg.y + 40 + rnd() * (reg.h - 80);
      if (tryPut(rnd, keys, x, py, opts)) placed += 1;
    }
  }
}
// Стыки участков одной поляны: гряда камней (А|Б) и полоса ельника (Б|В), с проходом у тропы
for (const g of GLADES_TOP) {
  const [a, b, c] = zones.glades[g].map((id) => R[id]);
  const rnd = mulberry32(hash(`${g}_seams`));
  for (const [seamY, keys] of [[a.y, ['decor_rock_medium', 'world_boulder_big', 'decor_rock_small', 'decor_rock_medium']], [b.y, ['prop_tree_dark_1', 'prop_tree_dark_2']]]) {
    for (let x = 150; x < ZW - 120; x += 95 + rnd() * 50) {
      if (distToRoad(terrain, x, seamY, 300) < 200) continue;
      tryPut(rnd, keys, x, seamY + (rnd() - 0.5) * 50, { point: 0.8, gap: -20 });
    }
  }
  void c;
}
// Двор: опушка вокруг, поленница и тыквы у дома, камыш у пруда
{
  const rnd = mulberry32(hash('yard'));
  // Низ двора — кусты и плетень, а не деревья: высокая крона закрыла бы двор
  for (let x = 70; x < ZW - 40; x += 90 + rnd() * 50) tryPut(rnd, ['decor_bush_1', 'decor_bush_2', 'world_hedge'], x, yardY + YARD_H - 12 - rnd() * 20, { border: true, gap: -30, road: 60 });
  for (const side of [0, 1]) {
    for (let py = yardY + 120; py < yardY + YARD_H - 80; py += 150 + rnd() * 60) {
      if (side && Math.abs(py - gateY) < 170) continue;
      tryPut(rnd, ['prop_tree_autumn_1', 'prop_tree_dark_1', 'decor_birch'], side ? ZW - 40 - rnd() * 40 : 40 + rnd() * 40, py, { border: true, gap: -60 });
    }
  }
  const a = anchors.yard;
  put('world_woodpile', a.cottage.x + 300, a.cottage.y - 110);
  put('world_pumpkins', a.garden.x + 130, a.garden.y + 10);
  put('world_herbbed', a.garden.x - 140, a.garden.y - 60);
  for (const [dx, dy] of [[-150, -40], [-120, 40], [140, 50], [170, -30]]) put('decor_reeds', 1290 + dx, yardY + 860 + dy);
  put('decor_lantern_1', a.cottage.x + 200, a.cottage.y + 40);
  for (let t = 0; t < 220; t++) {
    const x = 150 + rnd() * (ZW - 300);
    const py = yardY + 120 + rnd() * (YARD_H - 220);
    tryPut(rnd, rnd() < 0.35 ? ['decor_bush_1', 'decor_bush_2', 'decor_rock_small'] : ['decor_flower_purple', 'decor_flower_white', 'decor_mush_brown'], x, py, { gap: 40, road: 130 });
  }
}
// Деревня: заборы, поленницы, телеги, фонари вдоль улицы, сады
{
  const rnd = mulberry32(hash('village'));
  const lamps = [[200, gateL - 130], [520, gateL + 20], [640, 1000], [900, 1260], [690, 700], [860, 420]];
  for (const [lx, ly] of lamps) { const [x, py] = V(lx, ly); if (canPlace('world_lamp', x, py, { road: 120, point: 0.7 })) put('world_lamp', x, py); }
  const props = [['world_woodpile', 640, 1190], ['world_sacks', 260, 1360], ['world_cart', 900, 1640], ['world_barrel', 640, 1210],
    ['world_herbbed', 1170, 1180], ['world_pumpkins', 1250, 1130], ['world_bench', 980, 1240], ['world_woodpile', 160, 900],
    ['world_crate', 1270, 640], ['world_sacks', 1290, 620], ['world_herbbed', 220, 2000], ['world_bench', 560, 1060]];
  for (const [key, lx, ly] of props) { const [x, py] = V(lx, ly); if (canPlace(key, x, py, { road: 110, point: 0.8, gap: 20 })) put(key, x, py); }
  // Плетни вдоль дворов (короткие куски, чтобы не перегородить улицы)
  for (const [lx, ly] of [[120, 1050], [430, 1050], [1080, 1290], [1330, 1290], [150, 640], [1230, 800], [560, 2010], [800, 2010]]) {
    const [x, py] = V(lx, ly);
    if (canPlace('world_fence_wood', x, py, { road: 120, point: 0.9, gap: 10 })) put('world_fence_wood', x, py);
  }
  const trees = ['world_tree_amber', 'world_tree_plum', 'world_tree_sage', 'decor_birch'];
  for (let t = 0, n = 0; t < 500 && n < 26; t++) {
    const x = ZW + 110 + rnd() * (VIL_W - 300);
    const py = vilY + 120 + rnd() * (VIL_H - 200);
    if (tryPut(rnd, trees, x, py, { gap: 60, road: 150 })) n += 1;
  }
  for (let t = 0, n = 0; t < 700 && n < 60; t++) {
    const x = ZW + 110 + rnd() * (VIL_W - 300);
    const py = vilY + 120 + rnd() * (VIL_H - 200);
    if (tryPut(rnd, ['decor_flower_purple', 'decor_flower_white', 'decor_bush_1', 'decor_bush_2', 'decor_reeds'], x, py, { gap: 30, road: 130 })) n += 1;
  }
  // Лес за деревней: верхняя кромка
  for (let x = ZW + 80; x < W; x += 150 + rnd() * 50) tryPut(rnd, ['prop_tree_dark_1', 'prop_tree_autumn_2'], x, vilY + 40 + rnd() * 30, { border: true, gap: -40 });
}

// Ярмарка (14.2): прилавки на площади, когда раскрыты все дела главы
const fair = [['world_market_stall', 560, 1000], ['world_market_stall', 980, 1010], ['world_market_stall', 600, 1330]].map(([key, lx, ly]) => {
  const [x, py] = V(lx, ly);
  return [key, x, py];
});

// ---------------------------------------------------------------- спавны и вывод
const spawns = { yard: anchors.yard.spawn, village: anchors.village.spawn };
for (const reg of regions.filter((rr) => rr.kind === 'zone')) {
  const z = zones.zones[reg.id];
  spawns[reg.id] = { x: z.heroStart.x, y: reg.y + z.heroStart.y };
}
for (const l of lanterns) spawns[l.id] = { x: l.x, y: l.y + 90 };

const map = {
  _doc: 'Сгенерировано tools/v2/build-chapter-map.mjs — не править вручную. Одна связная карта главы 1 (дизайн v3.4, 9.0).',
  w: W, h: H, zone: { w: ZW, h: ZH }, regions, areas, roads: ROADS, waters: WATERS, bridges: BRIDGES,
  gates, lanterns, houses, anchors, spawns, fair, decor,
};
const json = `${JSON.stringify(map, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 10) / 10 : v))}\n`;
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== json) {
    console.error('  ✗ config/chapter1/map.json устарел: запустите node tools/v2/build-chapter-map.mjs');
    process.exit(1);
  }
  console.log('  ✓ карта главы 1 совпадает с генератором');
} else {
  fs.writeFileSync(OUT, json);
  console.log(`  ✓ карта ${W}×${H}: участков ${regions.length}, декора ${decor.length}, твёрдых оснований ${solids.length}, ${(json.length / 1024).toFixed(0)} КБ`);
}
