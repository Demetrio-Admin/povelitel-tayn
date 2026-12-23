// The first house and clearing are a read-only slice of the real map. The mill
// village extends the glade eastwards without changing the hero or camera.
// Keep this independent of the editor and of the main game's online state.
import { ASSET_FILES } from '../config/assets.manifest.js';
import { WALK_SHEET_FILES } from '../config/hero.walk.js';
import { WORLD, ZONES, INTERACTIVES } from '../config/world.layout.js';
import { resolveMap, applyPos } from '../world/mapData.js';
import { buildTerrain, distToRoad, distToWater } from '../world/terrain.js';
import { buildNav } from '../world/nav.js';
import { neighbours } from './village.js';
import { sealSpell } from './firstOrders.js';
import { shrine, foxCache, foxCache2, waterPool } from './springWorld.js';
import { EXPANSION_PORTALS, PORCH_ART } from './expansionWorld.js';
import { wildsLock } from './wilds.js';
import { expansionStatus } from './expansionProgress.js';
import { greenhousePoint, hasExpansionUpgrade } from './expansionEconomy.js';

const map = resolveMap();
const house = ZONES.find(z => z.id === 'A');
const glade = ZONES.find(z => z.id === 'B');
const points = applyPos(INTERACTIVES, map.pos);
const at = id => points.find(p => p.id === id);
const coords = ({ x, y }) => ({ x, y });
export const start = coords(WORLD.playerStart);
export const floor = map.grounds.find(r => r.x === house.x && r.y === house.y);
// The playable entrance opens to the lane on the north side. The painted
// south frontage lies beyond the fenced-off back of the playable clearing.
// Share the threshold between art, hit testing and the doorstep framing.
export const homeEntry = Object.freeze({ x: start.x, sill: floor.y, step: floor.y - 78,
  apron: floor.y - 134, halfDoor: 40, south: 5336 });
// The painted margin is outside the walkable grid. It allows tall phones to
// show the same scale without stretching the image or exposing the edge.
export const bounds = { x: glade.x, y: 2310, w: 3184, h: 3750 };
const lane = (id, w, pts) => ({ id, w, pts, kind: 'dirt', seamless: true });
const creek = map.waters.find(r => r.id === 'creek');
export const terrain = buildTerrain({
  ROADS: [
    ...map.roads.filter(r => ['cross', 'rd001', 'rd002', 'west'].includes(r.id)),
    lane('landing', 86, [[875, 4176], [1000, 4170], [1132, 4164], [1270, 4194], [1380, 4250], [1550, 4342], [1765, 4544]]),
    lane('cart-lane', 81, [[1256, 4553], [1286, 4407], [1246, 4218]]),
    lane('spring-path', 58, [[1246, 4218], [1255, 4146], [1290, 4072], [1322, 4008]]),
    lane('village', 97, [[1560, 4571], [1800, 4539], [2000, 4459], [2220, 4458], [2390, 4483], [2622, 4482], [2810, 4395]]),
    lane('millers-way', 94, [[1980, 4461], [2030, 4320], [2160, 4210], [2296, 3983], [2394, 3854], [2523, 3807], [2690, 3782]]),
    lane('garden', 63, [[1788, 4551], [1770, 4390], [1750, 4208]]),
    lane('square', 70, [[2153, 4210], [2302, 4164], [2428, 4273], [2390, 4482]]),
    lane('mill-race', 73, [[2730, 4450], [2873, 4378], [2846, 4206], [2790, 4010], [2690, 3782], [2630, 3668]]),
    lane('scribe', 56, [[2232, 4104], [2110, 4055], [2070, 3912]]),
    lane('bakery', 58, [[2690, 4472], [2722, 4375], [2729, 4320]]),
    lane('veda-path', 84, [[501, 4565], [379, 4553], [264, 4543], [145, 4538]]),
    lane('forest-path', 78, [[1295, 4221], [1470, 4168], [1491, 4072], [1496, 3988], [1496, 3864]]),
    lane('mill-steps', 76, [[2542, 3804], [2616, 3785], [2612, 3673]]),
    lane('trade-steps', 86, [[2418, 3841],[2354,3779],[2332,3696],[2308,3540]]),
  ],
  WATERS: [
    // A single outline avoids a second shoreline under the boat.
    { ...creek, base: 78, extra: 23, pts: [...creek.pts.slice(0, -3), [750, 3980], [744, 4114], [750, 4240]] },
    { id: 'mill-stream', type: 'river', base: 76, extra: 23, pts: [[2642, 2550], [2852, 3314],
      [2844, 3650], [2896, 3800], [2962, 3992], [3045, 4250], [2974, 4640], [3150, 5060], [3300, 5500]] },
  ],
});

const solidAt = (x, y, w, h) => ({ x: x - w / 2, y: y - h, w, h });
// Bottom centres on the actual boards (which begin at y=4995). Leave
// the doorway and a clear aisle to both sides of the house. Older saves
// can also have the bellows immediately in front of the firewood.
export const workTables = {
  stocktable: { k:'coven_table', x:731, y:5073, w:110, h:56 },
  compact: { k:'coven_table', x:746, y:5084, w:80, h:39 },
  workshop: { k:'society_workbench', x:992, y:5033, w:108, h:74 },
  mortar: { k:'mortar', x:992, y:5033, w:76, h:80 },
};
export const stockDesk = (s, home = s?.free?.expansion?.economy?.upgrades) =>
  home?.stocktable || s?.rubleOwned?.warmHome ? (s.bellows ? workTables.compact : workTables.stocktable) : null;
export const brewDesk = (s, home = s?.free?.expansion?.economy?.upgrades) =>
  home?.workshop ? workTables.workshop : s?.free?.expansion && s.mortar ? workTables.mortar : null;
// The player's house, north-west lock, old beds and village stay put. A short
// spur on the east bank of the creek ends at the spring, not behind the rock.
const original = map.colliders.filter(c => c.id !== 'c2' && c.x < glade.w && c.y + c.h >= glade.y && c.y < floor.y + floor.h);
const hearth = coords(at('house_shelf'));
const cauldron = coords(at('house_cauldron'));
// The cat gets a clear place of his own. Once the clutter has been removed
// and the pot repaired he takes the warmer spot beside it. No collision box.
const catByHearth = { x: 833, y: 5094 };
const catByPot = { x: 1014, y: 5249, left: true };
export const bubble = { x: 37, y: -34, w: 47, h: 33 };
const bellows = { x: 729, y: 5045, w: 95, h: 75, id: 'bellows', name: 'Мехи', k: 'bellows' };
export const salesCart = { x: 1130, y: 4454, wagon: [-115,-21] };
const cart = salesCart;
const veda = coords(at('npc_veda'));
const goran = { x: 997, y: 4826 };
const bird = { x: 1095, y: 4830 };
// Injured pose relative to Goran's feet, above the bright leaves on the eaves.
export const patient = { x: 65, y: -7, w: 60, h: 53 };
const lantern = { x: 883, y: 4164 };
const docks = [
  { id: 'daughter', name: 'Лада', k: 'npc_ilaria', x: 1020, y: 4160, w: 75, h: 111 },
  { id: 'ferryman', name: 'Савва', k: 'savva', x: 985, y: 4310, w: 87, h: 136 },
];
const village = {
  gardener: { x: 1848, y: 4324, w: 88, h: 128, home: { x: 1748, y: 4214, w: 383, h: 280, k: 'iva_hut' } },
  baker: { x: 2638, y: 4410, w: 94, h: 139, home: { x: 2728, y: 4308, w: 307, h: 243, k: 'city_final_cellar_exterior' } },
  scribe: { x: 2173, y: 4033, w: 82, h: 129, home: { x: 2070, y: 3918, w: 338, h: 312, k: 'city_final_lab_exterior' } },
  miller: { x: 2501, y: 3762, w: 96, h: 137, home: { x: 2612, y: 3660, w: 414, h: 357, k: 'mill' } },
};
export const villagers = neighbours.map(({ id, name, k }) => ({ id, name, k, ...village[id] }));
// The axle plugs into the right-hand mill beam; the lower blades dip into
// the same stream polygon that excludes the player. Keep one visual hit.
export const millWheel = { x:2830, y:3579, w:177, h:182 };
export const villageDressing = [
  // Two sides of Agafya's dooryard, not a row across its entrance.
  ['city_walk_fence_wood',1600,4300,133,61,124,36],
  ['city_walk_fence_wood',1893,4310,119,51,106,38],
  ['city_walk_pumpkins',1626,4234,104,75,92,48],
  ['city_walk_herbbed',1942,4235,143,87,129,58],
  ['city_walk_porch_pots',1835,4225,75,74,63,38],
  ['city_walk_flowerbed',1974,3946,117,64,101,50],
  ['city_walk_porch_pots',2175,3939,96,83,60,55],
  ['city_walk_sacks',2487,3682,89,73,71,57],
  ['city_barrel',2716,3673,62,82,58,68],
  ['city_walk_sacks',2810,4330,96,73,90,59],
  // Lamps stay on the shoulders of the shared road and light the turns.
  ...[[1506,4604],[1981,4342],[2132,4499],[2420,4125],[2313,3881],[2582,4515]]
    .map(([x,y])=>['city_walk_lamp',x,y,42,139,28,44]),
];
export const estateSites = Object.freeze({
  'late-shop': { name:'Своя лавка',k:'shop',x:862,y:4450,w:168,h:176,approach:[15,84] },
  'trade-log': { name:'Грибное бревно',k:'mushroom-log',x:588,y:4350,w:156,h:112,approach:[-10,81] },
  'trade-hive': { name:'Опылители',k:'hive',x:617,y:4264,w:78,h:92,approach:[78,74] },
  'trade-still': { name:'Перегонный куб',k:'still',x:1448,y:4708,w:126,h:141,approach:[-8,86] },
  'trade-annex': { name:'Пристройка',k:'annex',x:2610,y:4054,w:186,h:191,approach:[-84,85] },
});
const residents = [...docks, ...villagers].map(p => ({ ...p, resident: true }));
const board = { id: 'board', name: 'Объявления', k: 'board', x: 1397, y: 4478, w: 117, h: 138 };
const well = { id: 'well', name: 'Родник', k: 'well', x: 2275, y: 4363, w: 148, h: 163 };
const rare = { ...coords(map.props.find(p => p.id === 's112')), id: 'rare', name: 'Светящийся гриб', k: 'rare', w: 124, h: 119 };
export const spring = { id: 'spring', x: 1334, y: 3994, w: 264, h: 222, name: 'Замёрзший источник', k: 'ice', spell: 'fire', tier: 2 };
const thawed = { ...spring, name: 'Тёплый источник', k: 'spring', spell: null, tier: 0 };
const frost = { id: 'frost', x: 1472, y: 3987, name: 'Морозник', k: 'frost', w: 103, h: 112 };
export const blockers = {
  log: { id: 'log', x: 746, y: 4786, w: 142, h: 112, k: 'resin_log_01', name: 'Бревно', to: { x: 715, y: 4686 } },
  trail: { id: 'trail', x: at('corrupted_roots').x, y: glade.y + 60, w: 221, h: 177,
    k: 'moss-rock', name: 'Валун', to: { x: 213, y: 4160 } },
};
export const cleanup = [
  { id: 'cobweb', x: 1025, y: 4968, k: 'cobweb', name: 'Паутина', w: 143, h: 142 },
  { id: 'rubbish', x: 1063, y: 5240, k: 'rubbish', name: 'Хлам', w: 98, h: 77 },
  { id: 'broom', x: 820, y: 5254, k: 'broom', name: 'Метла', w: 113, h: 88 },
];
const repair = [
  { id: 'wood1', x: 1040, y: 4760, k: 'city_walk_woodpile', name: 'Дрова', w: 94, h: 64 },
  { id: 'wood2', x: 588, y: 4810, k: 'city_walk_woodpile', name: 'Дрова', w: 94, h: 64 },
  { id: 'stone1', x: 1027, y: 4651, k: 'rock_medium_01', name: 'Камень', w: 90, h: 72 },
  { id: 'stone2', x: 677, y: 4485, k: 'rock_medium_01', name: 'Камень', w: 90, h: 72 },
];
const herb = i => ({ ...coords(at('herb_g' + [3, 1, 2][i])), id: 'herb' + (i + 1), name: 'Лунная трава', k: 'herb', w: 77, h: 84 });
const mushrooms = map.props.filter(p => p.k === 'mushroom_red_01' && p.y > glade.y);
const mushroom = (p, i) => ({ ...coords(p), id: 'mushroom' + (i + 1), name: 'Лесной гриб', k: 'mushroom_red_01', w: 78, h: 65 });
export const resources = [
  ...[0, 1, 2].map(herb),
  ...[blockers.log, mushrooms.find(p => p.x === 400), mushrooms.find(p => p.x === 800),
    {x: 1052, y: 4681}, mushrooms.find(p => p.x === 616)].map(mushroom),
  { ...herb(0), id: 'herb4', x: 1579, y: 4473 }, { ...herb(0), id: 'herb5', x: 2488, y: 3997, approach: [36,85] },
  mushroom({ x: 2329, y: 4602 }, 5),
];
const resin = (id, x, y) => ({ id, x, y, name: 'Смола', k: 'resin-stump', w: 122, h: 155, spell: 'fire' });
const dust = (id, x, y) => ({ id, x, y, name: 'Руническая пыль', k: 'rune-stone', w: 93, h: 130 });
const pocket = [rare, resin('resin1', 296, 3992), resin('resin2', 488, 3676), dust('dust1', 535, 3891), dust('dust2', 245, 3638)];
// Stable inventory/save keys, distinct locations for the free economy. Both
// tier-I materials have two renewable sites OUTSIDE the locked mushroom grove.
const clearings = [
  resin('resin1', 238, 4738), resin('resin2', 1956, 4712),
  { ...dust('dust1', 242, 4412), spell: 'telekinesis', approach: [91, 33] },
  { ...dust('dust2', 1566, 4746), spell: 'telekinesis' },
];

const south = { x: 1795, y: 4840, w: 1390, h: 500 };
// The hidden clearing is south of the village, on the same map. It doesn't
// open a back door into the house or bypass either tier-II obstacle.
const cove = [
  { ...south, w: 280 }, { ...south, x: 2780, w: 405 },
  { ...south, x: 2075, w: 705, y: 5294, h: 46 },
  solidAt(shrine.x, shrine.y + 71, 508, 371),
  // Trunks framing the cove. Keep the two paths on the west bank open.
  solidAt(2004, 4910, 132, 228), solidAt(2880, 5010, 126, 337),
  solidAt(2315, 4730, 103, 133), solidAt(2498, 4683, 83, 87),
  solidAt(2632, 4737, 126, 126), solidAt(2770, 4732, 91, 114),
];
const obstacles = [
  { x: 0, y: 3310, w: 3150, h: 181 },
  { x: 0, y: 3310, w: 1950, h: 226 },
  { x: 1680, y: 3460, w: 201, h: 480 },
  { x: 1875, y: 3470, w: 510, h: 145 },
  { x: 2837, y: 3360, w: 350, h: 450 },
  { x: 3020, y: 3760, w: 175, h: 1140 },
  south,
  ...villagers.map(({ home: p }) => solidAt(p.x, p.y, p.w * .91, p.h * .87)),
  ...residents.map(p => solidAt(p.x, p.y, 37, 29)),
  solidAt(board.x, board.y, 82, 28), solidAt(well.x, well.y, 121, 71),
  solidAt(2520,4316,99,73), solidAt(millWheel.x,3667,112,123),
  ...villageDressing.map(([,x,y,,,w,h])=>solidAt(x,y,w,h)),
  // Preserve the north-west opening through the original 200px forest gap.
  { x: 130, y: 3500, w: 64, h: 470 }, { x: 620, y: 3500, w: 1080, h: 343 },
  { x: 146, y: 3960, w: 95, h: 90 }, { x: 620, y: 3840, w: 520, h: 150 },
  { x: 590, y: 3950, w: 550, h: 140 },
  solidAt(spring.x, spring.y - 17, 214, 141),
  solidAt(hearth.x, hearth.y, 111, 58), solidAt(cauldron.x, cauldron.y, 78, 42),
  solidAt(cart.x, cart.y, 151, 68), solidAt(goran.x, goran.y, 40, 35),
  solidAt(cart.x+cart.wagon[0],cart.y+cart.wagon[1],70,44),
  ...[-1,1].map(side=>solidAt(homeEntry.x+side*58,homeEntry.sill-8,20,62)),
  // Full footprint of the painted bed including its pillow, the bookcase,
  // and the back of the cauldron. A 74px threshold remains at x=900.
  solidAt(730, 5229, 117, 131), solidAt(987, 4970, 80, 72),
  solidAt(1075, 5132, 98, 79), solidAt(810, 4856, 37, 46),
  solidAt(veda.x, veda.y, 38, 35), solidAt(lantern.x, lantern.y, 26, 22),
];
const grid = { x: glade.x, y: 3340, width: bounds.w, height: floor.y + floor.h - 3340 };
const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const bedRect = p => solidAt(p.x, p.y, 114, 55);
export const plots = [1050, 1185, 1320].map((x, i) => ({ x, y: 4714, id: 'plot' + (i + 1) }))
  .filter(p => ![...original, ...obstacles].some(c => intersects(bedRect(p), c))
    && distToRoad(terrain, p.x, p.y - 26) > 60 && distToWater(terrain, p.x, p.y - 26) > 60);
export const validBed = p => plots.find(q => q.x === p?.x && q.y === p?.y);

// A single, fixed site to the east of the three player-positioned beds.
// The plot marker is a small sign; construction and the finished building
// occupy exactly the same footprint and leave the lane and dust stone clear.
export function greenhouseNode(s, built = hasExpansionUpgrade(s, 'greenhouse'), glass = hasExpansionUpgrade(s, 'gemglass')) {
  const q = s.free?.expansion?.economy;
  const finish = q?.upgrades?.greenhouse;
  const building = !built && Number.isSafeInteger(finish) && finish > s.now;
  return { ...greenhousePoint, id: 'greenhouse', approach: [0,76],
    name: built ? 'Теплица' : building ? 'Строим теплицу' : 'Место для теплицы',
    w: built || building ? 240 : 164, h: built ? 194 : building ? 166 : 103,
    built, building, finish, k: glass ? 'gemglass' : 'greenhouse', trays: hasExpansionUpgrade(s, 'glassseedbed'),
    crop: built ? q?.plots?.greenhouse?.crop : null };
}

// Просвет в опушке слева от Спящего родника: дорога в дальнюю чащу.
export const wildGate = { id: 'wilds', kind: 'wilds', name: 'Дальняя чаща', sign: 'Дальняя чаща', signOffset: [-6, -152], x: 1166, y: 3904,
  w: 146, h: 110, approach: [0, 0], portal: true };

export function navigation(bed, state = {}) {
  const { logMoved, trailOpen, free } = state;
  const log = logMoved ? blockers.log.to : blockers.log;
  const rock = trailOpen ? blockers.trail.to : blockers.trail;
  // Neither station has a walkable strip behind it: the western one
  // backs onto the stove, the eastern one onto the wall beside the door.
  const desks = [stockDesk(state),brewDesk(state)].filter(Boolean)
    .map(p => solidAt(p.x, p.y, p.w, p.y - 4992));
  // Seal the one-cell slit behind the pot when its west exit is occupied.
  // The remaining aisle is within the 14-cell recovery radius on both sides.
  if (brewDesk(state)) desks.push(solidAt(cauldron.x, 5056, 98, 8));
  if (hasExpansionUpgrade(state,'runeburner')) desks.push(solidAt(cauldron.x-55,cauldron.y-2,45,33));
  return buildNav({
    ...grid,
    solids: [
      ...original, ...(free?.adventure ? [...obstacles.filter(p => p !== south), ...cove] : obstacles),
      ...terrain.waterRects, ...desks,
      ...tradeSites(state).map(p=>solidAt(p.x,p.y,p.w*.85,p.h*.49)),
      ...(free ? [
        solidAt(748, 4539, 87, 67), solidAt(242, 4412, 69, 84), solidAt(1566, 4746, 71, 88),
        solidAt(238, 4738, 84, 81), solidAt(1956, 4712, 89, 84),
      ] : []),
      ...(free?.expansion ? [solidAt(1507,4322,43,43)] : []),
      ...(free?.expansion?.lens?.owned ? [solidAt(1113,5226,81,61)] : []),
      solidAt(log.x, log.y, 108, 48), solidAt(rock.x, rock.y, 210, 105),
      ...(bed ? [bedRect(bed)] : []),
      ...Object.values(free?.expansion?.economy?.plots || {}).filter(validBed).map(bedRect),
      ...(free?.expansion?.economy?.plots?.runeBed?[bedRect(free.expansion.economy.plots.runeBed)]:[]),
      ...(free?.expansion?.economy?.plots?.greenhouse
        ? [solidAt(greenhousePoint.x, greenhousePoint.y, 210, 146)] : []),
    ],
  });
}

// Aim for clear ground next to an object, not its centre. All committed actions
// (including remotely marked targets) still require arrival within reach.
export function approach(p) {
  const offsets = {
    hearth: [99, 44], cauldron: [-99, 28], cat: p.left ? [-90, 0] : [91, 39], bellows: [107, 10],
    goran: [-88, 10], cart: [111, 49],
    veda: [66, 47], bird: [78, 16], herb2: [-76, 36], herb3: [22, 86], mushroom1: [-83, 27],
    // A step inside the trail mouth keeps the ordinary mushrooms by the
    // landing out of hand reach as the passage opens to the luminous one.
    mushroom4: [-89, 10], mushroom5: [-80, 48], log: [-97, 50], trail: p.to ? [73, 47] : [-87, -4],
    cobweb: [-50, 78], rubbish: [-100, 8], broom: [95, -3],
    wood1: [-91, 28], wood2: [-80, 8], stone1: [-88, 22], stone2: [86, 32],
    lantern: [84, 36], resin1: [89, 39], resin2: [-94, 40], dust1: [-89, 28],
    dust2: [80, 36], rare: [104, 51], bed: [0, 92], 'bed-site': [0, 92], spring: [-54, 89], frost: [7, 100],
    gardener: [-91, 48], baker: [85, 32], scribe: [90, 38], miller: [87, 30],
    daughter: [88, 42], ferryman: [92, 40], board: [80, 67], well: [-98, 36],
    herb4: [-87, 47], herb5: [88, 28], mushroom6: [-97, 23],
  };
  const [dx, dy] = p.plot ? [0, 100] : p.approach || offsets[p.id] || [80, 27];
  return { x: p.x + dx, y: p.y + dy };
}

// Our kiosk uses a separate clearing to the west of the doctor's stall.
// The doctor's counter stays open for older errands. A different plot contains each
// upgrade, including premium alternatives that occupy the same foundation.
export function tradeSites(state) {
  const e=state?.free?.expansion;
  if(!e?.swamp?.owl) return [];
  const t=e.trade || {}, o=t.owned || {};
  const place=(id,extra)=>({id,...estateSites[id],...extra,trade:true});
  const sites=[place('late-shop',{built:!!t.opened,shelf:!!o.shelf,seller:o.clerk?'clerk':o.seller?'seller':null,
    sorting:!!o.sortingtray})];
  if(t.opened){
    if (o.log || o.gemlog) sites.push(place('trade-log',{gem:!!o.gemlog}));
    if (o.still || o.gemstill) sites.push(place('trade-still',{gem:!!o.gemstill,
      herbarium:!!o.herbarium, cellar:!!o.insulatedcellar}));
    if(o.annex) sites.push(place('trade-annex'));
    if(o.pollinators) sites.push(place('trade-hive'));
  }
  return sites;
}

export function entities(state, placing = false, expansion = state.free?.expansion ? expansionStatus(state) : null) {
  const { stage, gathered = [], cleaned = [] } = state;
  const free = stage === 'free';
  const upgrades = state.free?.upgrades;
  const nodes = [
    { ...hearth, id: 'hearth', name: 'Печка', enchanted: hasExpansionUpgrade(state,'enchantedhearth'),
      k: state.hearthLit ? 'hearth-lit' : state.hearthRepaired ? 'hearth-repaired' : 'hearth-broken',
      w: 156, h: 172, spell: state.hearthRepaired && !state.hearthLit ? 'fire' : null },
    { ...cauldron, id: 'cauldron', name: 'Котёл', capacity: hasExpansionUpgrade(state,'capacity'),
      burner: hasExpansionUpgrade(state,'runeburner'),
      k: state.potLevel > 1 || upgrades?.pot ? 'pot-upgrade' : state.potLevel ? 'pot-good' : 'pot-old', w: 109, h: 113 },
    { ...(state.potLevel ? catByPot : catByHearth), id: 'cat', name: state.cat?.talked ? 'Уголёк' : 'Кот', k: 'cat', w: 97, h: 78,
      chat: !state.cat?.talked || (state.hearthLit && !state.cat?.heat) },
    { ...cart, id: 'cart', name: 'Лавка лекаря', k: 'stall', w: 177, h: 166 },
    { ...veda, id: 'veda', name: 'Веда', k: 'npc-veda', w: 84, h: 126 },
    { ...lantern, id: 'lantern', name: 'Фонарь', k: state.lanternLit ? 'light' : 'dark', w: 78, h: 156, spell: stage === 'deliver' && !state.lanternLit ? 'fire' : null },
    board, well, ...residents,
    ...cleanup.filter(p => !cleaned.includes(p.id)),
  ];
  if (state.bellows) nodes.push(bellows);
  // The new opening needs one bundle of wood and no stones for the hearth.
  if (stage === 'repair') nodes.push(...repair.filter(p => !gathered.includes(p.id) && (!state.hook || p.id === 'wood1')));
  // In the new opening Goran waits at the porch with the robin once the hut
  // is done (the opening crop loads only indoor art; wood1 appears then too).
  if (state.potLevel || (state.hook && state.bird === 'injured' && stage === 'repair')) nodes.push({ ...goran, id: 'goran', name: 'Горан', k: 'npc-goran', w: 92, h: 134 });
  if (!state.logMoved) nodes.push({ ...blockers.log, spell: state.potLevel ? 'telekinesis' : null });
  if (free || stage === 'first' || stage === 'heal') {
    const sites = [...resources];
    if (free) {
      // When the eastern site fills, stand in front of its two neighbouring
      // nodes rather than asking the pathfinder to enter the wall.
      sites.push(...(state.free?.expansion?.economy?.plots?.greenhouse ? clearings.map(p =>
        p.id === 'dust2' ? { ...p, approach: [69, 66] } :
        p.id === 'resin2' ? { ...p, approach: [-55, 85] } : p) : clearings));
      if (state.trailOpen) sites.push(rare);
      if (state.springOpen) sites.push(frost);
      nodes.push(state.springOpen ? thawed : spring);
      if (state.free?.adventure) {
        const { fox, sensed, claimed, familiar } = state.free.adventure;
        nodes.push(fox ? { ...shrine, name: 'Живой родник' } : shrine);
        if (sensed && !claimed) nodes.push(foxCache);
        if (fox && familiar?.cache2Sensed) {
          nodes.push(familiar.cache2Claimed ? { ...foxCache2, passive: true } : foxCache2);
        }
        if (fox && familiar?.levels?.water >= 2) {
          const step = familiar.waterStep || 0;
          nodes.push({ ...waterPool, step, name: step === 2 ? 'Кувшинка' : waterPool.name,
            readyAt: state.nodes?.[waterPool.id]?.readyAt ?? 0 });
        }
      }
      if (state.free?.chapter) {
        const { rune } = state.free.chapter;
        nodes.push({ id: 'seal', x: 748, y: 4539, approach: [94, 19], w: 126, h: 89,
          name: rune === 2 ? 'Старая Печать' : 'Камень под золой',
          k: ['moss-rock', 'rock_medium_01', 'rune_sigil_01'][rune], spell: sealSpell(state) });
      }
      if (expansion?.enabled) {
        nodes.push(...tradeSites(state));
        for (const [id, p] of Object.entries(EXPANSION_PORTALS)) {
          if (id==='road' && !state.free.expansion.swamp.owl) continue;
          nodes.push({ ...p, kind: id, locked: !expansion.scenes[id]?.available });
        }
        nodes.push({ ...wildGate, locked: !!wildsLock(state) });
        nodes.push({ id: 'marfa', name: 'Марфа', k: 'npc-marfa', x: 1507, y: 4322, w: 97, h: 137,
          approach: [-60, 54], resident: true });
        if (expansion.lens.owned) nodes.push({ id: 'house-chest', name: 'Домашний сундук',
          k: 'cache-closed', x: 1113, y: 5226, w: 92, h: 82, approach: [-106, -22] });
        if (hasExpansionUpgrade(state, 'land')) nodes.push(greenhouseNode(state));
        for (const [id, p] of Object.entries(state.free.expansion.economy?.plots || {})) {
          if (id==='runeBed') nodes.push({...p,id,name:'Рунная грядка',approach:[-94,-5],k:'bed',w:146,h:98,extraBed:true});
          if (validBed(p)) nodes.push({ ...p, id, name: id === 'bed2' ? 'Грядка II' : 'Грядка III',
            approach: [0, 89], k: 'bed', w: 160, h: 110, extraBed: true });
        }
      }
    }
    for (const p of sites) {
      if (p.id === 'mushroom1' && !state.logMoved) continue;
      nodes.push({ ...p, source: true, readyAt: state.nodes?.[p.id]?.readyAt || 0 });
    }
  } else if (state.potLevel && stage !== 'goran') nodes.push(...resources.filter(p =>
    !gathered.includes(p.id) && (p.id !== 'mushroom1' || state.logMoved)));
  if (stage === 'place' || (free && placing && !state.bed)) {
    nodes.push(...plots.map(p => ({ ...p, w: 119, h: 79, plot: true })));
  } else if (free && !state.bed) {
    // One sign opens the offer; choosing where to build still uses all three
    // plots. An unbuilt garden never contributes a collision box.
    nodes.push({ ...coords(plots[1]), id: 'bed-site', name: 'Место для грядки', w: 176, h: 102 });
  }
  if (state.bed) {
    const position = validBed(state.bed) || plots[1];
    nodes.push({ ...coords(position), id: 'bed', name: 'Грядка', k: 'bed', w: 160, h: 110,
      seedRack: hasExpansionUpgrade(state,'seedrack') });
  }
  // The robin perches by the eaves after rescue. Showing her in free play
  // does not replay the former “bird returned” quest or its one-time gift.
  if (free || stage === 'bird' || state.bird === 'returned') {
    nodes.push({ ...bird, id: 'bird', name: 'Малиновка', k: 'robin', w: 76, h: 55 });
  }
  if (!state.trailOpen) nodes.push({ ...blockers.trail, tier: free ? 2 : 0, spell: stage === 'trail' || free ? 'telekinesis' : null });
  else nodes.push({ id: 'trail', x: 504, y: 4016, name: 'Грибная тропа', k: 'signpost_01', w: 81, h: 109 },
    ...(free ? [] : pocket.filter(p => !gathered.includes(p.id))));
  return nodes;
}

// Layout art is projected onto the original world coordinates. Keep the house,
// resource patches and road entrances clear of generated trees and stones.
export const keptClear = [...repair, ...resources, ...pocket, ...plots, ...clearings, spring, frost,
  cart,{x:cart.x+cart.wagon[0],y:cart.y+cart.wagon[1]},veda,goran,bird,lantern,blockers.log.to,
  ...docks,board,well,...Object.values(estateSites),...Object.values(EXPANSION_PORTALS),wildGate];
export const props = map.props.filter(p =>
  p.x < glade.w && p.y >= 3450 && p.y <= 5430 &&
  !(p.x >= 1425 && p.y < 4880) &&
  (p.fill || p.y >= glade.y || ['s100', 's197', 's235', 's328'].includes(p.id)) &&
  !(p.x >= 538 && p.x < 1262 && p.y > 4850) &&
  p.id !== 'd04' && !['mushroom_red_01', 'candle_group_01', 'rock_small_01'].includes(p.k) &&
  !keptClear.some(node => Math.hypot(node.x - p.x, node.y - p.y) < (p.fill ? 117 : 62)),
);
export const interior = { x: 900, y: 5335, w: 620, h: 560 };
const originalKeys = [
  ...props.filter(p => !p.fill && !p.k.startsWith('bush')).map(p => p.k),
  'hero_down', 'hero_side', 'hero_up', 'warlock_down', 'warlock_side', 'warlock_up',
  'candle_group_01', 'city_walk_cart',
  'mushroom_red_01', 'mushroom_blue_01', 'city_walk_woodpile', 'life_leaf',
  'resin_log_01', 'icon_fire', 'icon_telekinesis', 'icon_dust', 'icon_resin', 'icon_coin',
  'rock_medium_01', 'rock_small_01', 'rune_sigil_01', 'reeds_01',
  'npc_ilaria', 'npc_rowena', 'signpost_01', 'city_final_cellar_exterior', 'city_final_lab_exterior', 'iva_hut',
  'city_walk_lamp', 'city_walk_pumpkins', 'city_walk_porch_pots', 'city_walk_sacks',
  'city_walk_flowerbed', 'city_walk_fence_wood', 'city_walk_herbbed', 'city_walk_tree_plum', 'city_barrel',
];
export const art = {
  ...Object.fromEntries([...new Set(originalKeys)].map(k => [k, ASSET_FILES[k].split('?')[0]])),
  ...WALK_SHEET_FILES,
  'porch-normal': PORCH_ART.normal,
  'rune-stone': 'assets/v2/props/node_rune_dust.webp',
  'resin-stump': 'assets/v2/props/node_amber_resin.webp',
  'moss-rock': 'assets/v2/props/prop_boulder_moss.webp',
  'gold-oak': 'assets/v2/props/prop_tree_autumn_1.webp',
  'red-maple': 'assets/v2/props/prop_tree_autumn_2.webp',
  'forest-pine': 'assets/v2/props/prop_tree_dark_1.webp',
  'forest-cedar': 'assets/v2/props/prop_tree_dark_2.webp',
  light: 'assets/v2/world/world_lantern_lit.webp',
  dark: 'assets/v2/world/world_lantern_dark.webp',
  rare: 'assets/v2/props/node_glow_mushroom.webp',
  ice: 'assets/v2/props/prop_frozen_spring.webp',
  spring: 'assets/v2/props/prop_hot_spring.webp',
  frost: 'assets/v2/props/node_lunar_herb_frost.webp',
  board: 'assets/v2/props/prop_notice_board.webp',
  oven: 'assets/v2/props/prop_baker_hearth.webp',
  'oven-lit': 'assets/v2/props/prop_baker_hearth_lit.webp',
  well: 'assets/next/chapter-one/prop_village_well.webp',
  baker: 'assets/v2/npcs/npc_tikhon.webp',
  agafya: 'assets/next/chapter-one/npc_agafya.webp',
  gordey: 'assets/next/chapter-one/npc_gordey.webp',
  savva: 'assets/next/chapter-one/npc_savva.webp',
  ...Object.fromEntries([
    'interior', 'floor', 'cottage', 'hearth-broken', 'hearth-repaired', 'hearth-lit',
    'pot-old', 'pot-good', 'pot-upgrade', 'cobweb', 'rubbish', 'broom',
    'meadow', 'path', 'water', 'pine', 'maple', 'birch', 'bush', 'flora', 'herb', 'bed', 'stall',
    'bedroom-bed', 'shelf', 'mortar', 'dryer', 'bellows',
    'npc-goran', 'npc-veda', 'robin', 'robin-hurt', 'cat', 'cat-play', 'riverside',
  ].map(k => [k, 'assets/economy/world/' + k + '.webp'])),
};
