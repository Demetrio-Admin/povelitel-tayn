// Fixed 720×1280 visual space and the real control points the painted scenery
// is built around. Scene positions point to the centre of the touch target;
// overworld entrances use the same feet anchors as the existing map.
import { buildNav } from '../world/nav.js';

const assets = 'assets/economy/expansion/';
export const SCENE_WIDTH = 720;
export const SCENE_HEIGHT = 1280;
export const SCENE_ART = Object.freeze(Object.fromEntries(
  ['garden', 'mill', 'chamber', 'forest', 'swamp'].map(id => [id, assets + id + '.webp'])
));
export const COMPANION_ART = Object.freeze(Object.fromEntries(
  ['veresk', 'owl', 'salamander', 'griffin', 'dragon'].map(id => [id, assets + id + '.webp'])
));
export const HOME_ART = Object.freeze([0, 1, 2].map(n => assets + 'house-' + n + '.webp'));
export const EXPANSION_PROPS = Object.freeze(Object.fromEntries(
  ['mirror', 'mirror-edge', 'sluice-closed', 'sluice-open', 'moonflower-wilt', 'moonflower-bloom']
    .map(id => [id, assets + id + '.webp'])
));
export const EXTRA_ACTOR_ART = Object.freeze({ 'npc-marfa': 'assets/chapter2/resident_woman.webp',
  'npc-herbalist': 'assets/chapter3/iva_old.webp' });
export const EXPANSION_ASSETS = [...Object.values(SCENE_ART), ...Object.values(COMPANION_ART), ...HOME_ART,
  ...Object.values(EXTRA_ACTOR_ART), ...Object.values(EXPANSION_PROPS)];

const rect = (x, y, w, h) => ({ x, y, w, h });
const point = (x, y) => ({ x, y });
const control = (id, x, y, label, approach, opts = {}) => ({ id, x, y, label, approach, w: 97, h: 96, ...opts });
const portal = (id, name, x, y, approach, w = 115, h = 104) => ({ id, name, x, y, w, h, approach, portal: true });
export const EXPANSION_PORTALS = Object.freeze({
  garden: portal('veda-garden', 'Зачарованный сад Веды', 513, 4393, [27, 55]),
  mill: portal('mill', 'Затихшая мельница', 2732, 3740, [-77, 47]),
  chamber: portal('chamber', 'Тайная комната мельника', 2564, 3692, [13, 84], 117, 65),
  forest: portal('forest-gate', 'Лес, который забыл весну', 1234, 3863, [-43, 90], 152, 165),
  swamp: portal('swamp-gate', 'Болота шепчущих огней', 2746, 4820, [-33, -40], 142, 138),
});

const c = control, p = point;
const exit = c('scene-exit', 360, 1108, 'К выходу', [0, 60], { w: 225, h: 98, kind: 'exit' });
const area = (title, spawn, controls, solids = []) => ({
  title, spawn, exit, controls: Object.fromEntries([...controls, exit].map(v => [v.id, v])), solids
});
const rootPath = [p(258, 855), p(324, 654), p(410, 542), p(333, 436)];
export const SCENE_LAYOUT = Object.freeze({
  garden: area('Зачарованный сад Веды', p(365, 1019), [
    c('mirror-west', 170, 447, 'Западное зеркало', [51, 122], { kind: 'mirror', choice: 'turn' }),
    c('mirror-east', 523, 576, 'Восточное зеркало', [-66, 115], { kind: 'mirror', choice: 'turn' }),
  ], [rect(268, 307, 235, 158), rect(0, 238, 120, 330), rect(606, 275, 114, 281)]),
  mill: area('Затихшая мельница', p(292, 1037), [
    c('stone-west', 356, 548, 'Камень западного желоба', [-114, 83], { kind: 'drag', drop: p(174, 613), choice: 'bank' }),
    c('stone-east', 437, 883, 'Камень восточного желоба', [-129, 83], { kind: 'drag', drop: p(308, 927), choice: 'bank' }),
    c('gate-west', 418, 613, 'Западный шлюз', [-143, 59], { kind: 'lever', choice: 'turn' }),
    c('gate-center', 430, 702, 'Средний шлюз', [-143, 50], { kind: 'lever', choice: 'turn' }),
    c('gate-east', 404, 800, 'Восточный шлюз', [-126, 54], { kind: 'lever', choice: 'turn' }),
  ], [rect(197, 250, 365, 245), rect(634, 420, 106, 633)]),
  chamber: area('Тайная комната мельника', p(358, 1017), [
    c('mural', 160, 328, 'Старая фреска', [71, 133], { choice: 'inspect', w: 145, h: 113 }),
    c('ember-roots', 167, 778, 'Чаша Корня', [47, 102], { kind: 'hold', choice: 'fire' }),
    c('ember-moon', 361, 733, 'Чаша Луны', [10, 98], { kind: 'hold', choice: 'fire' }),
    c('ember-tide', 555, 777, 'Чаша Воды', [-50, 93], { kind: 'hold', choice: 'fire' }),
    c('record', 578, 394, 'Запись о Печати', [-66, 112], { choice: 'inspect' }),
  ], [rect(87, 206, 548, 157), rect(0, 331, 84, 661), rect(631, 347, 89, 641)]),
  forest: area('Лес, который забыл весну', p(360, 1002), [
    c('root-trace', rootPath[0].x, rootPath[0].y, 'Живые корни', [47, 91], { kind: 'trace', trace: rootPath, choice: 'inspect' }),
    c('fawn', 173, 648, 'Вереск', [45, 98], { kind: 'hold', choice: 'life' }),
    c('tree-stones', 199, 512, 'Завал у дерева', [19, 110], { kind: 'drag', drop: p(111, 508), choice: 'telekinesis' }),
    c('tree-bramble', 592, 498, 'Сухие путы', [-52, 108], { kind: 'hold', choice: 'fire' }),
    c('tree-roots', 414, 590, 'Придавленные корни', [-65, 99], { choice: 'veresk' }),
    c('tree-heart', 325, 424, 'Сердце дуба', [16, 120], { kind: 'hold', choice: 'life' }),
    c('swamp-trace', 566, 337, 'След под аркой', [-30, 134], { choice: 'inspect' }),
  ], [rect(259, 260, 183, 148), rect(0, 232, 95, 486), rect(650, 276, 70, 635)]),
  swamp: area('Болота шепчущих огней', p(360, 1037), [
    c('swamp-water', 361, 846, 'Вода у косы', [-30, 123], { choice: 'kapel', w: 154 }),
    c('swamp-roots', 402, 605, 'Корни над водой', [-100, 103], { choice: 'veresk', w: 136 }),
    c('reflect-leaf', 267, 505, 'Отражение листа', [-55, 118], { choice: 'inspect' }),
    c('reflect-eye', 386, 487, 'Отражение глаза', [-65, 115], { choice: 'inspect' }),
    c('reflect-moon', 514, 517, 'Отражение луны', [-57, 91], { choice: 'inspect' }),
    c('owl', 540, 397, 'Лунная сова', [-71, 105], { choice: 'rescue' }),
    c('astral-echo', 385, 367, 'Отблеск Печати', [-56, 89], { kind: 'hold', choice: 'astral' }),
    c('herbalist', 168, 965, 'Болотная травница', [82, 45], { choice: 'talk' }),
  ], [rect(0, 224, 67, 760), rect(635, 225, 85, 787)]),
});
const resource = (id, x, y, label, approach) => c(id, x, y, label, approach, { kind: 'resource', w: 77, h: 89 });
export const SCENE_RESOURCES = Object.freeze({
  garden: [resource('seedLunarflower', 468, 395, 'Лунноцвет', [7, 119])],
  forest: [resource('forestroot', 149, 782, 'Живой корешок', [59, 54]), resource('pollen', 546, 889, 'Серебряная пыльца', [-70, 71]),
    resource('treesap', 320, 570, 'Живица', [-59, 75])],
  swamp: [resource('marshreed', 124, 835, 'Болотный камыш', [76, 80]), resource('mistflower', 541, 689, 'Туманница', [-69, 76]),
    resource('astraldust', 494, 393, 'Астральная пыль', [-107, 58])],
});

export const sceneRange = 178;
export const sceneDistance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const sceneApproach = p => ({ x: p.x + p.approach[0], y: p.y + p.approach[1] });
export const sceneTitle = id => SCENE_LAYOUT[id]?.title;

export function sceneNav(scene, e) {
  const { solids } = SCENE_LAYOUT[scene];
  const gates = [];
  if (scene === 'swamp') {
    // When the water recedes and roots rise, the route changes physically.
    if (!e.swamp.water) gates.push(rect(0, 840, 720, 24));
    if (!e.swamp.roots) gates.push(rect(0, 609, 720, 23));
  } else if (scene === 'forest' && !e.forest.restored) gates.push(rect(516, 375, 121, 55));
  return buildNav({
    width: SCENE_WIDTH, height: SCENE_HEIGHT, solids: [
      rect(0, 0, SCENE_WIDTH, 295), rect(0, 0, 51, SCENE_HEIGHT),
      rect(669, 0, 55, SCENE_HEIGHT), rect(0, 1205, SCENE_WIDTH, 75), ...solids, ...gates
    ]
  });
}

function canSee(scene, n, e) {
  const { id } = n;
  if (scene === 'mill' && id.startsWith('stone-')) return e.mill.stones[id.slice(6)] === 'channel';
  if (scene === 'forest') {
    if (id === 'fawn') return e.forest.trace && !e.forest.veresk;
    if (id === 'swamp-trace') return e.forest.restored;
  }
  if (scene === 'swamp') {
    if (id.startsWith('reflect-')) return e.swamp.water && e.swamp.roots;
    if (id === 'owl') return e.swamp.reflected && !e.swamp.owl;
    if (id === 'astral-echo') return e.swamp.owl;
  }
  return true;
}

export function sceneTargets(scene, state, status) {
  const e = state?.free?.expansion;
  if (!e || !SCENE_LAYOUT[scene]) return [];
  const controls = Object.values(SCENE_LAYOUT[scene].controls).filter(n => canSee(scene, n, e));
  const sources = status?.scenes?.[scene]?.resources;
  // Resource list comes from the ledger (no map-side payout/ready override).
  for (const n of SCENE_RESOURCES[scene] || []) {
    const source = Array.isArray(sources) ? sources.find(q => q.id === n.id || q.item === n.id) : sources?.[n.id];
    if (source && (source.available || source.ready || source.remainingMs > 0) && !source.locked) {
      controls.push({ ...n, source });
    }
  }
  return controls;
}

export function sceneHit(points, at, zoom) {
  const pad = 22 / zoom;
  let found, min = Infinity;
  for (const p of points) {
    if (Math.abs(at.x - p.x) > Math.max(p.w / 2, pad) || Math.abs(at.y - p.y) > Math.max(p.h / 2, pad)) continue;
    const d = sceneDistance(p, at);
    if (d < min) { found = p; min = d; }
  }
  return found;
}

export const HOLD_MS = 360;
export const gestureKind = p => ['mirror', 'drag', 'hold', 'trace'].includes(p?.kind);
export function createSceneHand(control, at, now) {
  return { control, at, initial: at, started: now, traced: control.kind === 'trace' ? 1 : 0 };
}
export function updateSceneHand(hand, at) {
  const prev = hand.at;
  hand.at = at;
  const knots = hand.control.trace;
  if (!knots || hand.traced >= knots.length) return;
  // Accept a fast finger gliding over a knot even if a pointer move was
  // coalesced. Following the wrong branch won't hit the ordered waypoints.
  const dx = at.x - prev.x, dy = at.y - prev.y, len2 = dx * dx + dy * dy;
  for (; hand.traced < knots.length; hand.traced++) {
    const knot = knots[hand.traced];
    const u = len2 ? Math.min(1, Math.max(0, ((knot.x - prev.x) * dx + (knot.y - prev.y) * dy) / len2)) : 0;
    if (Math.hypot(knot.x - prev.x - dx * u, knot.y - prev.y - dy * u) > 37) break;
  }
}
export function finishSceneHand(hand, at, now) {
  updateSceneHand(hand, at);
  const c = hand.control;
  if (c.kind === 'hold') return now - hand.started >= HOLD_MS && sceneDistance(c, at) < 70 ? c.choice : null;
  if (c.kind === 'trace') return hand.traced === c.trace.length ? c.choice : null;
  if (c.kind === 'drag') return sceneDistance(c.drop, at) <= 68 && sceneDistance(c, at) >= 55 ? c.choice : null;
  if (c.kind === 'mirror') {
    if (sceneDistance(hand.initial, at) < 33) return 'turn';
    const a = Math.atan2(at.y - c.y, at.x - c.x);
    return String((Math.round(a / (Math.PI / 2)) + 4) % 4);
  }
  return c.choice;
}
