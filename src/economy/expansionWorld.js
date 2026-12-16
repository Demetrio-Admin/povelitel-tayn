// The first five scenes retain the 720×1280 visual space the painted scenery
// is built around. Scene positions point to the centre of the touch target;
// overworld entrances use the same feet anchors as the existing map.
import { buildNav } from '../world/nav.js';
import { LATE_LAYOUT, LATE_RESOURCES, lateNav, lateTargets, LATE_ART, inRoadHouse } from './lateWorld.js';
import { FOREST_CLEARING, FOREST_YARD_FLOOR, forestClearingOpen, forestTargets, forestSolidPolygons, inForestHouse } from './forestWorld.js';
import { SWAMP_EXTENSION, SWAMP_DRY_FLOORS, SWAMP_NICHE_FLOOR, swampBoards, swampBoardsOpen, swampTargets,
  swampSolidPolygons, swampOutpostOpen, inSwampHouse } from './swampWorld.js';

const assets = 'assets/economy/expansion/';
export const SCENE_WIDTH = 720;
export const SCENE_HEIGHT = 1280;
// The wall seal is examined at the door; the opened chest is set down on
// the same floor as the mage, clear of the book, bowls and all approaches.
export const CHAMBER_CACHE = Object.freeze({x:465,y:621,w:102,h:87,footW:96,footH:41});
export const SCENE_ART = Object.freeze(Object.fromEntries(
  ['garden', 'mill', 'chamber', 'forest', 'swamp'].map(id => [id, assets + id + '.webp'])
));
export const COMPANION_ART = Object.freeze({ kryazh:LATE_ART.kryazh, trill:LATE_ART.trel, ...Object.fromEntries(
  ['veresk', 'owl', 'salamander', 'griffin', 'dragon'].map(id => [id, assets + id + '.webp'])
) });
export const HOME_ART = Object.freeze([0, 1, 2].map(n => assets + 'house-' + n + '.webp'));
export const PORCH_ART = Object.freeze({normal: assets + 'porch-normal.webp', premium: assets + 'porch-premium.webp'});
export const EXPANSION_PROPS = Object.freeze(Object.fromEntries(
  ['mirror', 'mirror-edge', 'sluice-closed', 'sluice-open', 'moonflower-wilt', 'moonflower-bloom']
    .map(id => [id, assets + id + '.webp'])
));
export const EXTRA_ACTOR_ART = Object.freeze({ 'npc-marfa': 'assets/chapter2/resident_woman.webp',
  'npc-herbalist': 'assets/chapter3/iva_old.webp' });
export const EXPANSION_ASSETS = [...Object.values(SCENE_ART), ...Object.values(COMPANION_ART), ...HOME_ART, ...Object.values(PORCH_ART),
  ...Object.values(EXTRA_ACTOR_ART), ...Object.values(EXPANSION_PROPS)];

const point = (x, y) => ({ x, y });
const control = (id, x, y, label, approach, opts = {}) => ({ id, x, y, label, approach, w: 97, h: 96, ...opts });
// x,y is the actual threshold under the hero's feet. The sign is above it,
// and the return landing is deliberately more than one step outside the gate.
const portal = (id, name, sign, x, y, landing, signOffset = [0, -155]) =>
  ({ id, name, sign, signOffset, x, y, w: 146, h: 110, approach: [0, 0], portal: true, landing });
export const EXPANSION_PORTALS = Object.freeze({
  garden: portal('veda-garden', 'Зачарованный сад Веды', 'Сад Веды', 208, 4540, point(345, 4550), [-102, -107]),
  mill: portal('mill', 'Затихшая мельница', 'Мельница', 2612, 3700, point(2616, 3820)),
  road: portal('trade-road', 'Торговый тракт', 'На тракт', 2332, 3696, point(2396, 3824), [-16, -106]),
  forest: portal('forest-gate', 'Лес, который забыл весну', 'Старый лес', 1496, 3908, point(1496, 4052), [24, -155]),
});

const c = control, p = point;
const exit = (x, y, label = 'В деревню', destination = 'village') =>
  c('scene-exit', x, y, label, [0, 44], { w: 204, h: 112, kind: 'exit', destination });
const passage = (to, label, x, y, offset, landing) => c('passage-' + to, x, y, label, offset,
  { kind: 'passage', w: 164, h: 122, destination: to, landing });
const area = (title, spawn, exit, controls) => ({
  title, spawn, exit, controls: Object.fromEntries([...controls, exit].map(v => [v.id, v])),
});
// The glowing knots follow the actual meanders of the root on the plate.
const rootPath = [p(252, 853), p(340, 785), p(387, 721), p(317, 649), p(404, 540), p(325, 464)];
export const SCENE_LAYOUT = Object.freeze({
  ...LATE_LAYOUT,
  garden: area('Зачарованный сад Веды', p(365, 945), exit(360, 1076), [
    c('mirror-west', 170, 447, 'Западное зеркало', [65, 123], { kind: 'mirror', choice: 'turn' }),
    c('mirror-east', 523, 576, 'Восточное зеркало', [-80, 110], { kind: 'mirror', choice: 'turn' }),
  ]),
  mill: area('Затихшая мельница', p(265, 960), exit(279, 1076), [
    // The mage moves the controls by telekinesis from the bank. Every stop
    // remains on the dirt path, even when both channels are still dry.
    c('stone-west', 356, 548, 'Верхний камень', [-233, 81], { kind: 'drag', drop: p(188, 602), choice: 'bank', reach: 282 }),
    c('stone-east', 437, 883, 'Нижний камень', [-190, 62], { kind: 'drag', drop: p(358, 934), choice: 'bank', reach: 238 }),
    c('gate-west', 418, 613, 'Верхний шлюз', [-235, 75], { kind: 'lever', choice: 'turn', reach: 286 }),
    c('gate-center', 311, 687, 'Боковой отвод', [-150, 73], { kind: 'lever', choice: 'turn', reach: 206 }),
    c('gate-east', 404, 800, 'Нижний шлюз', [-209, 58], { kind: 'lever', choice: 'turn', reach: 263 }),
    passage('chamber', 'В комнату', 144, 351, [0, 64], p(75, 535)),
  ]),
  chamber: area('Тайная комната мельника', p(356, 971), exit(355, 1076, 'На мельницу', 'mill'), [
    c('astral-niche', 352, 411, 'Тайник в стене', [0, 157], { kind: 'hold', choice: 'astral' }),
    c('mural', 155, 282, 'Старая фреска', [-34, 249], { choice: 'inspect', w: 165, h: 139, reach: 280 }),
    c('ember-roots', 167, 778, 'Чаша Корня', [71, 133], { kind: 'hold', choice: 'fire' }),
    c('ember-moon', 361, 733, 'Чаша Луны', [75, 112], { kind: 'hold', choice: 'fire' }),
    c('ember-tide', 555, 777, 'Чаша Воды', [-60, 137], { kind: 'hold', choice: 'fire' }),
    c('record', 578, 394, 'Запись о Печати', [-66, 167], { choice: 'inspect', reach: 215 }),
  ]),
  forest: area('Лес, который забыл весну', p(355, 930), exit(375, 1076), [
    c('root-trace', rootPath[0].x, rootPath[0].y, 'Живые корни', [68, 96], { kind: 'trace', trace: rootPath, choice: 'inspect' }),
    c('fawn', 174, 655, 'Вереск', [113, 101], { kind: 'hold', choice: 'life' }),
    c('tree-stones', 199, 512, 'Завал у дерева', [67, 94], { kind: 'drag', drop: p(100, 510), choice: 'telekinesis' }),
    c('tree-bramble', 575, 464, 'Сухие путы', [-85, 100], { kind: 'hold', choice: 'fire' }),
    c('tree-roots', 414, 590, 'Придавленные корни', [20, 109], { choice: 'veresk' }),
    c('tree-heart', 324, 388, 'Сердце дуба', [-39, 170], { kind: 'hold', choice: 'life', reach: 207 }),
    c('swamp-trace', 572, 355, 'След под аркой', [-28, 87], { choice: 'inspect' }),
    // The sign replaces the shimmer below the arch. Its previous position
    // high in the branches was underneath the quest banner on 360px phones.
    passage('swamp', 'На болота', 576, 358, [-8, 24], p(529, 477)),
  ]),
  swamp: area('Болота шепчущих огней', p(300, 970), exit(354, 1076, 'В лес', 'forest'), [
    c('swamp-water', 176, 846, 'Вода у косы', [49, 88], { choice: 'kapel', w: 148 }),
    c('swamp-roots', 344, 593, 'Корни над водой', [-113, 68], { choice: 'veresk', w: 136 }),
    c('reflect-leaf', 264, 518, 'Отражение листа', [25, 101], { choice: 'inspect' }),
    c('reflect-eye', 386, 490, 'Отражение глаза', [-32, 103], { choice: 'inspect' }),
    c('reflect-moon', 506, 512, 'Отражение луны', [-63, 67], { choice: 'inspect' }),
    c('owl', 540, 397, 'Лунная сова', [-24, 152], { choice: 'rescue' }),
    c('astral-echo', 388, 429, 'Отблеск Печати', [17, 146], { kind: 'hold', choice: 'astral' }),
    c('herbalist', 165, 954, 'Болотная травница', [99, 58], { choice: 'talk' }),
  ]),
});
const resource = (id, x, y, label, approach) => c(id, x, y, label, approach, { kind: 'resource', w: 77, h: 89 });
export const SCENE_RESOURCES = Object.freeze({
  garden: [resource('seedLunarflower', 468, 395, 'Лунноцвет', [-37, 118])],
  forest: [resource('forestroot', 149, 782, 'Живой корешок', [119, 49]), resource('pollen', 508, 890, 'Серебряная пыльца', [-126, 62]),
    resource('treesap', 219, 353, 'Живица', [-116, 74])],
  swamp: [resource('marshreed',274,760,'Болотный камыш',[-70,25]), resource('mistflower',606,497,'Туманница',[-91,56]),
    resource('astraldust',217,292,'Астральная пыль',[-43,68])],
  ...LATE_RESOURCES,
});

// This upper bound is only for range checks in tools. In game the hero has
// to stand on the correct side of the object, not just within a large circle.
export const sceneRange = 310;
export const sceneDistance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const sceneApproach = p => ({ x: p.x + p.approach[0], y: p.y + p.approach[1] });
export const sceneTitle = id => SCENE_LAYOUT[id]?.title;
export const isThreshold = p => p?.kind === 'exit' || p?.kind === 'passage';
export function sceneWithinReach(hero, p) {
  if (!p) return false;
  const at = sceneApproach(p);
  // A road is wider than a door. The whole bottom edge can be crossed by
  // joystick, even when approaching a little to the side of the fingerpost.
  if (p.kind === 'exit' && !p.trail && hero.y >= at.y - 15 && Math.abs(hero.x - at.x) <= 116) return true;
  return sceneDistance(hero, p) <= (p.reach || 178) && sceneDistance(hero, at) <= (isThreshold(p) ? 38 : 108);
}

// Positive ground contours traced in plate pixels. A painted scene isn't
// walkable until we explicitly describe its floor. Coordinates are BEFORE
// the foot inset, shared by every input method. No colour picking/readback.
const floors = {
  garden: [
    [[268,1190],[184,1066],[130,966],[89,822],[187,735],[257,680],[224,629],[102,570],[57,516],
      [25,465],[32,409],[104,375],[155,316],[221,273],[328,215],[415,215],[530,264],[632,285],
      [686,353],[686,447],[656,483],[700,547],[706,626],[668,669],[559,713],[477,783],[505,845],
      [605,883],[618,967],[459,1069],[430,1190]],
  ],
  mill: [
    [[202,1190],[187,1092],[139,1011],[120,909],[121,848],[83,799],[80,704],[23,589],[18,514],
      [46,460],[91,420],[107,383],[180,383],[189,417],[153,449],[126,487],[122,539],[151,576],
      [205,615],[241,660],[213,751],[219,801],[277,866],[353,905],[409,968],[379,1053],[407,1190]],
  ],
  chamber: [
    [[260,1200],[252,1090],[106,1074],[60,1024],[53,902],[69,657],[81,491],[446,491],[499,516],
      [632,538],[654,568],[670,918],[635,1037],[580,1073],[465,1091],[450,1200]],
  ],
  forest: [
    [[310,1190],[275,1092],[238,960],[228,883],[226,822],[244,766],[170,716],[132,660],
      [200,607],[228,564],[145,469],[62,424],[23,375],[24,296],[83,261],[166,219],[205,271],
      [110,319],[88,359],[137,398],[218,431],[265,464],[326,476],[403,504],[463,477],[513,427],
      [529,373],[551,306],[544,233],[649,219],[650,339],[621,416],[551,499],[502,577],[460,684],
      [442,817],[420,941],[445,1021],[502,1095],[520,1190]],
  ],
  swamp: [
    [[240,1190],[287,1120],[267,1076],[196,1010],[135,957],[113,890],[108,838],[166,763],
      [179,698],[148,650],[84,605],[21,546],[32,465],[132,398],[127,362],[92,314],[144,274],
      [211,232],[289,215],[333,233],[266,273],[234,304],[191,329],[216,369],[209,409],[125,477],
      [99,511],[128,568],[188,586],[263,607],[268,636],[319,683],[319,728],[265,779],[214,836],
      [247,889],[351,957],[352,1003],[460,1080],[440,1144],[391,1190]],
  ],
};
// All dynamic bridges use these very same coordinates in paint and navigation.
export const ROOT_BRIDGE = [[207,624],[283,617],[343,598],[398,573],[452,580],[513,551],[550,523]];
export const FORD = [[177,881],[158,863],[169,840],[190,813],[199,794]];
const exclusions = {
  garden: [
    // Mirror plinths, raised bed and two banks of wildflowers.
    [[111,457],[153,439],[216,456],[226,515],[109,522]],
    [[461,590],[512,568],[582,589],[587,651],[458,652]],
    [[267,388],[288,329],[348,302],[498,294],[552,318],[586,366],[579,423],[522,465],[384,473],[299,448]],
    [[331,627],[417,601],[426,639],[361,664]],
    [[315,729],[393,675],[416,724],[363,774],[310,760]],
  ],
  mill: [
    // Reserved landing pockets mean a newly placed stone can never trap us.
    [[153,573],[226,573],[227,628],[159,623]],
    [[309,898],[412,907],[412,953],[318,958]],
  ],
  chamber: [
    [[103,805],[163,779],[225,804],[230,870],[109,878]],
    [[299,750],[363,725],[418,749],[424,812],[304,821]],
    [[494,798],[547,776],[617,803],[618,866],[495,877]],
  ],
  swamp: [[[104,968],[190,956],[203,1017],[137,1028]]],
};

// Fill scan lines on a coarse grid once at transition, not once per frame.
// Adjacent polygons are joined before eroding by the 34×22 footprint. This
// makes thin channels, the low steps and both forks of the tree path safe.
function polygon(g, pts, ink) {
  const { cell, cols, rows, blocked, x } = g;
  for (let j = 0; j < rows; j++) {
    const y = j * cell, cuts = [];
    for (let k = 0; k < pts.length; k++) {
      const [x0, y0] = pts[k], [x1, y1] = pts[(k+1)%pts.length];
      if ((y0 > y) !== (y1 > y)) cuts.push(x0 + (y-y0)*(x1-x0)/(y1-y0));
    }
    cuts.sort((a,b) => a-b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const start=Math.max(0,Math.ceil((cuts[i]-x)/cell)), end=Math.min(cols,Math.floor((cuts[i+1]-x)/cell)+1);
      if(start < end)blocked.fill(ink, j*cols + start, j*cols + end);
    }
  }
}
function bridge(g, line, radius) {
  for (let k = 1; k < line.length; k++) {
    const [x0,y0] = line[k-1], [x1,y1] = line[k], dx = x1-x0, dy = y1-y0;
    for (let j = Math.max(0,Math.floor((Math.min(y0,y1)-radius-g.y)/g.cell)); j <= Math.min(g.rows-1,Math.ceil((Math.max(y0,y1)+radius-g.y)/g.cell)); j++) {
      for (let i = Math.max(0,Math.floor((Math.min(x0,x1)-radius-g.x)/g.cell)); i <= Math.min(g.cols-1,Math.ceil((Math.max(x0,x1)+radius-g.x)/g.cell)); i++) {
        const x=i*g.cell+g.x-x0, y=j*g.cell+g.y-y0;
        const u=Math.max(0,Math.min(1,(dx*x+dy*y)/(dx*dx+dy*dy)));
        if ((x-u*dx)**2 + (y-u*dy)**2 <= radius**2) g.blocked[j*g.cols+i]=0;
      }
    }
  }
}

export function sceneNav(scene, e) {
  if (LATE_LAYOUT[scene]) return lateNav(scene, e);
  const expanded=scene==='forest' && forestClearingOpen(e);
  const outpost=scene==='swamp' && swampOutpostOpen(e);
  const x=expanded?FOREST_CLEARING.x:0;
  const g = buildNav({ x,width: SCENE_WIDTH-x+(outpost?SWAMP_EXTENSION.width:0), height: SCENE_HEIGHT, solids: [], cell: 6 });
  const { cols, rows, blocked } = g;
  blocked.fill(1);
  for (const shape of floors[scene]) polygon(g, shape, 0);
  if(expanded){
    polygon(g,FOREST_YARD_FLOOR,0);
    for(const shape of forestSolidPolygons(e))polygon(g,shape,1);
  }
  for (const shape of exclusions[scene] || []) polygon(g, shape, 1);
  if (scene === 'chamber' && e.late?.niche) {
    const {x,y,footW,footH}=CHAMBER_CACHE;
    polygon(g,[[x-footW/2,y-footH],[x+footW/2,y-footH],[x+footW/2,y],[x-footW/2,y]],1);
  }
  if (scene === 'swamp') {
    // The water is across the dirt track, not a fake horizontal boundary.
    // Once restored, only the stones cross it. The willow is a side branch.
    polygon(g, [[60,815],[216,816],[266,841],[258,863],[65,873]], 1);
    if (e.swamp.water) bridge(g, FORD, 37);
    if (e.swamp.water && e.swamp.roots) bridge(g, ROOT_BRIDGE, 38);
    if(outpost){
      for(const {pts,radius} of swampBoards(e))bridge(g,pts,radius);
      for(const shape of SWAMP_DRY_FLOORS)polygon(g,shape,0);
      if(swampBoardsOpen(e))polygon(g,SWAMP_NICHE_FLOOR,0);
      for(const shape of swampSolidPolygons(e))polygon(g,shape,1);
    }
  }
  if (scene === 'forest') {
    if (!e.forest.stones && !e.forest.restored) polygon(g, [[138,476],[233,469],[241,541],[123,561]], 1);
    if (e.forest.stones) {
      const { x, y } = SCENE_LAYOUT.forest.controls['tree-stones'].drop;
      polygon(g,[[x-46,y-17],[x+38,y-17],[x+44,y+19],[x-36,y+22]],1);
    }
    if (!e.forest.bramble && !e.forest.restored) polygon(g, [[497,433],[646,410],[595,500],[547,510]], 1);
    if (!e.forest.restored) polygon(g, [[507,427],[710,423],[710,125],[503,124]], 1);
    if (e.forest.trace && !e.forest.veresk && !e.forest.restored)
      polygon(g, [[121,655],[221,657],[225,706],[131,693]], 1);
  }
  const mask = blocked.slice();
  for (let j = 4; j < rows; j++) for (let i = 3; i < cols - 3; i++) {
    const n = j*cols+i;
    if (mask[n]) continue;
    for (let h = -4; h <= 0; h++) {
      const offset = n + h*cols;
      if (mask[offset-3] || mask[offset-2] || mask[offset-1] || mask[offset] || mask[offset+1] || mask[offset+2] || mask[offset+3]) {
        blocked[n] = 1; break;
      }
    }
  }
  return g;
}

function canSee(scene, n, e, state) {
  const { id } = n;
  if (id === 'astral-niche') return state.magic?.astral >= 2 && !e.late?.niche;
  if (scene === 'mill' && id.startsWith('stone-')) return e.mill.stones[id.slice(6)] === 'channel';
  if (scene === 'forest') {
    if (id === 'tree-bramble') return !e.forest.bramble;
    if (id === 'tree-stones') return !e.forest.stones;
    if (id === 'fawn') return e.forest.trace && !e.forest.veresk;
    if (id === 'swamp-trace') return e.forest.restored && !e.forest.done;
  }
  if (scene === 'swamp') {
    if (id === 'swamp-roots') return e.swamp.water && !e.swamp.roots;
    if (id === 'swamp-water') return !e.swamp.water;
    if (id.startsWith('reflect-')) return e.swamp.water && e.swamp.roots && !e.swamp.reflected;
    if (id === 'owl') return e.swamp.reflected && !e.swamp.owl;
    if (id === 'astral-echo') return e.swamp.owl;
  }
  return true;
}

export function sceneTargets(scene, state, status, hero) {
  const e = state?.free?.expansion;
  if (!e || !SCENE_LAYOUT[scene]) return [];
  const list = LATE_LAYOUT[scene] ? lateTargets(scene,e) : Object.values(SCENE_LAYOUT[scene].controls);
  if(scene==='forest')list.push(...forestTargets(e));
  if(scene==='swamp')list.push(...swampTargets(e));
  const inside = scene==='road' ? inRoadHouse(hero,e) : scene==='forest' ? inForestHouse(hero,e) :
    scene==='swamp' && inSwampHouse(hero,e);
  const controls = list.filter(n => (!hero || !(inside ? n.outside : n.indoor)) && canSee(scene, n, e, state) &&
    (n.kind !== 'passage' || status?.scenes[n.destination]?.available));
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
