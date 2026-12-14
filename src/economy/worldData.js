// The first house and clearing are a read-only slice of the real map: the same
// 520×420 interior, 1,800×780 glade, exit, paths, river, hero and A* grid.
// Keep this independent of the editor and of the main game's online state.
import { ASSET_FILES } from '../config/assets.manifest.js';
import { WALK_SHEET_FILES } from '../config/hero.walk.js';
import { WORLD, ZONES, INTERACTIVES } from '../config/world.layout.js';
import { resolveMap, applyPos } from '../world/mapData.js';
import { buildTerrain, distToRoad, distToWater } from '../world/terrain.js';
import { buildNav } from '../world/nav.js';

const map = resolveMap();
const house = ZONES.find(z => z.id === 'A');
const glade = ZONES.find(z => z.id === 'B');
const points = applyPos(INTERACTIVES, map.pos);
const at = id => points.find(p => p.id === id);
const coords = ({ x, y }) => ({ x, y });
export const start = coords(WORLD.playerStart);
export const floor = map.grounds.find(r => r.x === house.x && r.y === house.y);
// The painted margin is outside the walkable grid. It allows tall phones to
// show the same scale without stretching the image or exposing the edge.
export const bounds = { x: glade.x, y: 2510, w: glade.w, h: 3550 };
export const terrain = buildTerrain({
  ROADS: map.roads.filter(r => ['cross', 'main', 'rd001', 'rd002', 'west'].includes(r.id)),
  WATERS: map.waters.filter(r => r.id === 'creek'),
});

const solidAt = (x, y, w, h) => ({ x: x - w / 2, y: y - h, w, h });
const original = map.colliders.filter(c => c.x < glade.w && c.y + c.h >= glade.y && c.y < floor.y + floor.h);
const hearth = coords(at('house_shelf'));
const cauldron = coords(at('house_cauldron'));
// The cat gets a clear place of his own. Once the clutter has been removed
// and the pot repaired he takes the warmer spot beside it. No collision box.
const catByHearth = { x: 833, y: 5094 };
const catByPot = { x: 1055, y: 5249, left: true };
export const bubble = { x: 37, y: -34, w: 47, h: 33 };
const bellows = { x: 729, y: 5045, w: 95, h: 75, id: 'bellows', name: 'Мехи', k: 'bellows' };
const cart = { x: 1130, y: 4478 };
const veda = coords(at('npc_veda'));
const goran = { x: 997, y: 4826 };
const bird = { x: 1095, y: 4830 };
// Injured pose relative to Goran's feet, above the bright leaves on the eaves.
export const patient = { x: 65, y: -7, w: 60, h: 53 };
const lantern = { x: 883, y: 4164 };
const rare = coords(map.props.find(p => p.id === 's112'));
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
  ...[blockers.log, ...[400, 800, 1008, 616].map(x => mushrooms.find(p => p.x === x))].map(mushroom),
];
const pocket = [
  { ...rare, id: 'rare', name: 'Светящийся гриб', k: 'rare', w: 124, h: 119 },
  ...[[296, 3992], [488, 3676]].map(([x, y], i) => ({
    id: 'resin' + (i + 1), x, y, name: 'Смола', k: 'resin-stump', w: 122, h: 155, spell: 'fire',
  })),
  ...[[535, 3891], [245, 3638]].map(([x, y], i) => ({
    id: 'dust' + (i + 1), x, y, name: 'Руническая пыль', k: 'rune-stone', w: 93, h: 130,
  })),
];

const obstacles = [
  // Preserve the north-west opening through the original 200px forest gap.
  { x: 130, y: 3500, w: 64, h: 470 }, { x: 620, y: 3500, w: 1080, h: 510 },
  { x: 146, y: 3960, w: 95, h: 90 }, { x: 590, y: 3950, w: 1100, h: 140 },
  solidAt(hearth.x, hearth.y, 111, 58), solidAt(cauldron.x, cauldron.y, 78, 42),
  solidAt(cart.x, cart.y, 151, 68), solidAt(goran.x, goran.y, 40, 35),
  solidAt(veda.x, veda.y, 38, 35), solidAt(lantern.x, lantern.y, 26, 22),
];
const grid = { x: glade.x, y: 3540, width: glade.w, height: floor.y + floor.h - 3540 };
const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const bedRect = p => solidAt(p.x, p.y, 114, 55);
export const plots = [1050, 1185, 1320].map((x, i) => ({ x, y: 4714, id: 'plot' + (i + 1) }))
  .filter(p => ![...original, ...obstacles].some(c => intersects(bedRect(p), c))
    && distToRoad(terrain, p.x, p.y - 26) > 60 && distToWater(terrain, p.x, p.y - 26) > 60);
export const validBed = p => plots.find(q => q.x === p?.x && q.y === p?.y);

export function navigation(bed, { logMoved, trailOpen } = {}) {
  const log = logMoved ? blockers.log.to : blockers.log;
  const rock = trailOpen ? blockers.trail.to : blockers.trail;
  return buildNav({
    ...grid,
    solids: [
      ...original, ...obstacles, ...terrain.waterRects,
      solidAt(log.x, log.y, 108, 48), solidAt(rock.x, rock.y, 210, 105),
      ...(bed ? [bedRect(bed)] : []),
    ],
  });
}

// Aim for clear ground next to an object, not its centre. All committed actions
// (including remotely marked targets) still require arrival within reach.
export function approach(p) {
  const offsets = {
    hearth: [99, 44], cauldron: [-99, 28], cat: p.left ? [-90, 0] : [91, 39], bellows: [107, 10],
    goran: [-88, 10], cart: [111, 49],
    veda: [86, 35], bird: [78, 16], herb2: [-76, 36], mushroom1: [-83, 27],
    mushroom4: [-80, 27], mushroom5: [-80, 48], log: [-97, 50], trail: p.to ? [87, 77] : [-87, -4],
    cobweb: [-50, 78], rubbish: [-100, 8], broom: [95, -3],
    wood1: [-91, 28], wood2: [-80, 8], stone1: [-88, 22], stone2: [86, 32],
    lantern: [84, 36], resin1: [89, 39], resin2: [-94, 40], dust1: [-89, 28],
    dust2: [80, 36], rare: [104, 51], bed: [0, 92],
  };
  const [dx, dy] = p.plot ? [0, 100] : offsets[p.id] || [80, 27];
  return { x: p.x + dx, y: p.y + dy };
}

export function entities(state) {
  const { stage, gathered = [], cleaned = [] } = state;
  const nodes = [
    { ...hearth, id: 'hearth', name: 'Печка', k: state.hearthLit ? 'hearth-lit' : state.hearthRepaired ? 'hearth-repaired' : 'hearth-broken',
      w: 156, h: 172, spell: state.hearthRepaired && !state.hearthLit ? 'fire' : null },
    { ...cauldron, id: 'cauldron', name: 'Котёл', k: state.potLevel > 1 ? 'pot-upgrade' : state.potLevel ? 'pot-good' : 'pot-old', w: 109, h: 113 },
    { ...(state.potLevel ? catByPot : catByHearth), id: 'cat', name: state.cat?.talked ? 'Уголёк' : 'Кот', k: 'cat', w: 97, h: 78,
      chat: !state.cat?.talked || (state.hearthLit && !state.cat?.heat) },
    { ...cart, id: 'cart', name: 'Тележка', k: 'stall', w: 177, h: 166 },
    { ...veda, id: 'veda', name: 'Веда', k: 'npc-veda', w: 84, h: 126 },
    { ...lantern, id: 'lantern', name: 'Фонарь', k: state.lanternLit ? 'light' : 'dark', w: 78, h: 156, spell: stage === 'deliver' && !state.lanternLit ? 'fire' : null },
    ...cleanup.filter(p => !cleaned.includes(p.id)),
  ];
  if (state.bellows) nodes.push(bellows);
  if (stage === 'repair') nodes.push(...repair.filter(p => !gathered.includes(p.id)));
  if (state.potLevel) nodes.push({ ...goran, id: 'goran', name: 'Горан', k: 'npc-goran', w: 92, h: 134 });
  if (!state.logMoved) nodes.push({ ...blockers.log, spell: state.potLevel ? 'telekinesis' : null });
  if (state.potLevel && stage !== 'goran') nodes.push(...resources.filter(p =>
    !gathered.includes(p.id) && (p.id !== 'mushroom1' || state.logMoved)));
  if (stage === 'place') nodes.push(...plots.map(p => ({ ...p, w: 119, h: 79, plot: true })));
  if (state.bed) {
    const position = validBed(state.bed) || plots[1];
    nodes.push({ ...coords(position), id: 'bed', name: 'Грядка', k: 'bed', w: 160, h: 110 });
  }
  if (stage === 'bird' || state.bird === 'returned') {
    nodes.push({ ...bird, id: 'bird', name: 'Малиновка', k: 'robin', w: 76, h: 55 });
  }
  if (!state.trailOpen) nodes.push({ ...blockers.trail, spell: stage === 'trail' ? 'telekinesis' : null });
  else nodes.push({ id: 'trail', x: 504, y: 4016, name: 'Грибная тропа', k: 'signpost_01', w: 81, h: 109 },
    ...pocket.filter(p => !gathered.includes(p.id)));
  return nodes;
}

// Layout art is projected onto the original world coordinates. Keep the house,
// resource patches and road entrances clear of generated trees and stones.
const reserved = [...repair, ...resources, ...pocket, ...plots, cart, veda, goran, bird, lantern, blockers.log.to];
export const props = map.props.filter(p =>
  p.x < glade.w && p.y >= 3450 && p.y <= 5430 &&
  (p.fill || p.y >= glade.y || ['s100', 's197', 's235', 's328'].includes(p.id)) &&
  !(p.x >= 538 && p.x < 1262 && p.y > 4850) &&
  !['mushroom_red_01', 'candle_group_01', 'rock_small_01'].includes(p.k) &&
  !reserved.some(node => Math.hypot(node.x - p.x, node.y - p.y) < (p.fill ? 109 : 58)),
);
export const interior = { x: 900, y: 5335, w: 620, h: 560 };
const originalKeys = [
  ...props.filter(p => !p.fill && !p.k.startsWith('bush')).map(p => p.k),
  'hero_down', 'hero_side', 'hero_up', 'warlock_down', 'warlock_side', 'warlock_up',
  'candle_group_01', 'city_walk_cart',
  'mushroom_red_01', 'mushroom_blue_01', 'city_walk_woodpile', 'life_leaf',
  'resin_log_01', 'icon_fire', 'icon_telekinesis', 'icon_dust', 'icon_resin',
  'rock_medium_01', 'reeds_01',
  'wooden_bridge_01', 'npc_duelist', 'npc_ilaria', 'signpost_01',
];
export const art = {
  ...Object.fromEntries([...new Set(originalKeys)].map(k => [k, ASSET_FILES[k].split('?')[0]])),
  ...WALK_SHEET_FILES,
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
  ...Object.fromEntries([
    'interior', 'floor', 'cottage', 'hearth-broken', 'hearth-repaired', 'hearth-lit',
    'pot-old', 'pot-good', 'pot-upgrade', 'cobweb', 'rubbish', 'broom',
    'meadow', 'path', 'water', 'pine', 'maple', 'birch', 'bush', 'flora', 'herb', 'bed', 'stall',
    'bedroom-bed', 'shelf', 'mortar', 'dryer', 'bellows',
    'npc-goran', 'npc-veda', 'robin', 'robin-hurt', 'cat', 'cat-play',
  ].map(k => [k, 'assets/economy/world/' + k + '.webp'])),
};
