/**
 * Светлячковая опушка. Координаты в том же Заречье: ID и содержимое тайников
 * не меняются. Тропа, след на ней, физика и маленькая карта используют одни точки.
 */
import { catmullRom } from '../world/geometry.js';

export const EMBER_ROAD = [
  [400, 4140], [402, 4030], [440, 3940], [536, 3770], [520, 3620],
  [493, 3440], [523, 3260], [598, 3010], [625, 2700],
  [646, 2490], [753, 2300], [786, 2050], [740, 1800], [657, 1595], [625, 1400],
  [553, 1180], [590, 912], [564, 665],
];
export const EMBER_STREAM = [
  [984, 3009], [987, 3080], [918, 3145], [895, 3260], [841, 3360],
  [867, 3470], [992, 3540], [1035, 3640], [1155, 3700],
];

const FORKS = {
  nest: [[506, 3558], [588, 3532], [709, 3426]],
  cache: [[493, 3440], [416, 3380], [337, 3240], [233, 3114]],
  stone: [[592, 3030], [688, 2998], [778, 2875]],
  oak: [[646, 2490], [551, 2376], [442, 2284], [433, 2204]],
  spring: [[662, 1605], [560, 1563], [427, 1575], [337, 1550]],
  thorns: [[566, 733], [649, 772], [771, 721]],
};

// Свободная середина главной тропы. Противники охраняют находки на обочине,
// но не перекрывают подход к следам, кокону, фонарю или старому дубу.
const SPOTS = {
  seal_glade_1: [520, 3620], g1a_cocoon: [710, 3420],
  g1a_lock: [336, 3245], g1a_cache: [232, 3110],
  g1a_stone: [800, 2930], g1a_chest_2: [931, 2850], g1a_chest_1: [1068, 3728],
  g1a_group_1: [278, 3530], g1a_group_2: [804, 3820], g1a_group_3: [748, 3140], g1a_veteran: [372, 2886],
  g1a_herb_1: [655, 3830], g1a_herb_2: [721, 3642], g1a_herb_3: [937, 3638],
  g1a_herb_4: [188, 3356], g1a_herb_5: [391, 3094], g1a_herb_6: [616, 3225],
  g1a_herb_7: [1054, 2958], g1a_herb_8: [526, 2836], g1a_herb_9: [201, 2856],
  g1a_hidden_1: [394, 3600], g1a_hidden_2: [1064, 3285], g1a_find_1: [1017, 3440], g1a_find_2: [688, 2820],

  g1b_heart: [433, 2200], lantern_glade_1: [637, 2335], g1_oak_pass: [309, 2380],
  g1b_bramble: [913, 2055], g1b_chest_2: [1050, 1964], g1b_chest_1: [348, 2525],
  hot_spring_1: [349, 1568], hot_spring_1_chest: [208, 1547],
  g1b_group_1: [839, 2485], g1b_group_2: [201, 2535],
  g1b_group_3: [995, 2232], g1b_group_4: [921, 1862], g1b_veteran: [861, 1558],
  g1b_herb_1: [492, 2593], g1b_herb_2: [451, 2429], g1b_herb_3: [1032, 2452],
  g1b_herb_4: [863, 2255], g1b_herb_5: [176, 2306], g1b_herb_6: [1066, 1786],
  g1b_herb_7: [498, 1640], g1b_herb_8: [1039, 1550], g1b_herb_9: [607, 1720],
  g1b_find_1: [708, 2568], g1b_find_2: [1012, 1662], g1b_hidden_1: [180, 2144], g1b_hidden_2: [731, 1517],

  guard_1: [564, 665], clue_thorns_soot: [590, 912], g1_ember_pass: [788, 705],
  g1c_sign: [265, 758], g1c_chest_2: [190, 632], g1c_chest_1: [332, 1000],
  g1c_stream: [387, 343], g1c_find_2: [272, 242], g1c_lock: [871, 379], g1c_cache: [994, 271],
  g1c_group_1: [321, 1207], g1c_group_2: [798, 1065],
  g1c_group_3: [266, 503], g1c_group_4: [1008, 659], g1c_veteran: [656, 278],
  g1c_herb_1: [739, 1296], g1c_herb_2: [452, 1267], g1c_herb_3: [703, 1146],
  g1c_herb_4: [201, 924], g1c_herb_5: [396, 857], g1c_herb_6: [930, 886],
  g1c_herb_7: [1080, 444], g1c_herb_8: [453, 196], g1c_herb_9: [757, 455],
  g1c_find_1: [1035, 980], g1c_hidden_1: [179, 1082], g1c_hidden_2: [441, 556],
};

export function placeOnGlade(o) {
  const spot = SPOTS[o.id];
  if (!spot) return o;
  return { ...o, x: spot[0], y: spot[1],
    ...(o.kind === 'zone_group' ? { wander: Math.min(o.wander, 27) } : {}),
    ...(o.kind === 'zone_clue' ? { radius: 166 } : {}), // остановиться перед уликой, не прямо на ней
    ...(o.kind === 'zone_heart' ? { pickRadius: 136, focusWidth: 196 } : {}),
  };
}

export const PASS_LANDING = {
  oak: { id: 'oak', x: 485, y: 2320, text: 'У старого дуба', label: 'К дубу' },
  bakery: { id: 'bakery', x: 2163, y: 4630, text: 'У печи Тихона', label: 'К пекарне' },
};

// Точки визитов не ставим поверх улик, в воду или на ветви дуба.
export const EVENT_SPOTS = {
  glade_1_a: [[628, 3692], [402, 3005], [733, 3590], [455, 3158]],
  glade_1_b: [[553, 2460], [753, 2390], [840, 1684], [793, 2190]],
  glade_1_c: [[415, 1092], [702, 937], [681, 1238], [486, 740]],
};

// Старые координаты ежедневника иногда приходятся прямо на фонарь,
// стража или крону дуба. Сам сон и сохранённая награда остаются прежними.
export const DREAM_SPOTS = {
  glade_1_a: [[330, 3715], [730, 3275], [330, 3395]],
  glade_1_b: [[490, 1775], [890, 2375], [650, 1895]],
  glade_1_c: [[454, 955], [814, 1195], [814, 895]],
};

/**
 * После генерации, чтобы не сдвинуть ни одного ID из старых сохранений
 * и редактора: имена деревьев за границей опушки зависят от порядка декора.
 */
export function dressEmberTrail(map) {
  const { roads, waters } = map;
  const lane = { kind: 'dirt', seamless: true, verge: true, tileScale: .245 };
  Object.assign(roads.find(r => r.id === 'ch1_r_glade_1'), lane, { w: 122, pts: EMBER_ROAD });
  for (const [k, pts] of Object.entries(FORKS))
    roads.push({ ...lane, id: 'ch1_r_ember_' + k, w: k === 'oak' ? 77 : 56, pts });
  const creek = waters.findIndex(w => w.id === 'ch1_w_glade_1_a');
  waters[creek] = { id: 'ch1_w_glade_1_a', type: 'river', base: 32, extra: 21, pts: EMBER_STREAM };
  const path = [EMBER_ROAD, ...Object.values(FORKS), EMBER_STREAM].flatMap(pts => catmullRom(pts));
  const held = Object.values(SPOTS);
  map.props = map.props.filter(p => {
    if (!p.id.includes('_glade_1_') || p.fill) return true;
    if (p.id.startsWith('ch1_reed_') || p.id.startsWith('ch1_light_')) return false;
    if (p.k === 'rock_small_01' || p.k === 'mushroom_red_01') return false;
    if (held.some(([x, y]) => Math.hypot(p.x - x, p.y - y + 22) < 86)) return false;
    return !path.some(([x, y]) => Math.hypot(p.x - x, p.y - y) < 95);
  });
  const add = (k, points, extra = {}) => points.forEach(([x, y, s = 1], i) =>
    map.props.push({ id: 'ch1_ember_' + k + '_' + i, k, x, y, s, solid: null, ...extra }));
  add('reeds_01', [[1035, 3170, .8], [934, 3289, .92], [899, 3379, .7], [815, 3500, .75], [975, 3504], [1088, 3630, .8]]);
  add('flower_white_01', [[815, 3582], [665, 3504, .71], [723, 3249], [253, 3298, .8], [834, 3008],
    [393, 2271], [573, 2216], [513, 2555, .82], [824, 2004], [281, 1633], [413, 1235], [710, 862]]);
  add('lantern_02', [[595, 3956], [700, 3006], [677, 1218]], { light: 144 });
  add('frost_patch_01', [[344, 3385], [775, 3770], [732, 3082], [395, 2190], [943, 1920], [319, 1174], [418, 655], [775, 596]],
    { l: 'floor', alpha: .46, until: 'ch1_glade_1_awake' });
  return map;
}
