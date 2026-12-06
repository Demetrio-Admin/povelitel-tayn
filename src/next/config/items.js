/**
 * src/next/config/items.js — вещи и валюты новой версии (этап 5; дизайн объединённой игры, разделы 12 и 13).
 *
 * Одна сумка на мир и отряд: травы, грибы, смола, рунная пыль, зелья, лакомства и добыча занимают по месту за штуку;
 * монеты, сапфиры, песни колодца, знаки, осколки фамильяров, сюжетные вещи и трофеи места не занимают.
 * Добыча — материалы с обычных кошмаров (в сумку, Фрол купит излишки). Трофей — особая вещь с босса за первую победу,
 * на полку дома; каждый трофей расширяет сундук.
 *
 * Здесь только данные и чистые помощники — без Phaser, DOM и хранилищ.
 */
import nextBalance from '../game/config.js';
import { RESOURCES, POTIONS, CRAFT_ITEMS } from './resources.js';
import { STORY_ITEMS } from './storyItems.js';
import { BAG_ITEMS as WORLD_BAG_ITEMS } from './bag.js';

/** Сумка: 100 мест, +10 каждые 5 уровней героини, +50 за 300 сапфиров. Сундук дома: 200 мест, растёт только от трофеев. */
export const BAG_RULES = { base: 100, levelStep: 5, perLevelStep: 10, buyStep: 50, buyPrice: 300, maxBuys: 40 };
export const CHEST_RULES = { base: 200 };

export const bagCapacityFor = (heroLevel, bought = 0) =>
  BAG_RULES.base + BAG_RULES.perLevelStep * Math.floor(Math.max(1, heroLevel) / BAG_RULES.levelStep) + BAG_RULES.buyStep * Math.max(0, bought);
/** Уровень, на котором сумка вырастет в следующий раз. */
export const nextBagLevel = (heroLevel) => (Math.floor(Math.max(1, heroLevel) / BAG_RULES.levelStep) + 1) * BAG_RULES.levelStep;

/**
 * Лес первой версии → травы прототипа: одна и та же вещь в мире и в Котле (до карты главы 1 — этап 7).
 * Рунная пыль и лунный осколок называются одинаково в обеих версиях.
 */
export const WORLD_TO_SQUAD = { moon_herb: 'lunar_herb', forest_mushroom: 'glow_mushroom', tree_resin: 'amber_resin', frost_herb: 'silver_dew' };
export const SQUAD_TO_WORLD = Object.fromEntries(Object.entries(WORLD_TO_SQUAD).map(([w, s]) => [s, w]));
export const squadIdOf = (worldId) => WORLD_TO_SQUAD[worldId] || worldId;
/** Вещи мира, которые лежат в общей сумке (их держит хранилище отряда, мир видит зеркало). */
export const WORLD_SHARED = [...WORLD_BAG_ITEMS];

/** Валюты, которые прототип хранил предметами: жетоны призыва стали песнями колодца, знаки режимов — одними знаками. */
export const CURRENCY_ITEMS = { lunar_token: 'wellSongs', star_token: 'wellSongs', well_song: 'wellSongs', tower_sign: 'signs', circle_sign: 'signs', sign: 'signs' };

// ---------------------------------------------------------------------------------------------------- добыча
/** Добыча обычных кошмаров: по штуке с каждого побеждённого (вожак — две). sell — сколько монет даст Фрол за штуку. */
export const LOOT = {
  loot_thorn_knot: { name: 'Терновый узел', icon: 'icon_trait_thorny', sell: 6, from: 'колючие кошмары' },
  loot_stump_heart: { name: 'Сердцевина пня', icon: 'icon_trait_healing', sell: 7, from: 'ходячие пни' },
  loot_spore_pod: { name: 'Споровая коробочка', icon: 'icon_trait_explosive', sell: 8, from: 'споровики' },
  loot_wisp_smoke: { name: 'Клок блуждающего дыма', icon: 'icon_trait_invisible', sell: 8, from: 'блуждающие огоньки' },
  loot_moth_wing: { name: 'Крыло сонного мотылька', icon: 'icon_trait_sleepy', sell: 10, from: 'сонные мотыльки' },
  loot_flour_feather: { name: 'Пёрышко мучного призрака', icon: 'icon_trait_swift', sell: 9, from: 'мучные призраки' },
  loot_golem_rune: { name: 'Руна голема', icon: 'icon_elem_earth', sell: 12, from: 'големы' },
  loot_mirror_eye: { name: 'Зеркальный глаз', icon: 'icon_trait_enraged', sell: 12, from: 'зеркальники' },
};
/** Какая добыча с какого кошмара (шаблоны врагов прототипа). Стражи и вожаки роняют добычу своей свиты. */
export const LOOT_BY_ENEMY = {
  enemy_briar: 'loot_thorn_knot', enemy_stump: 'loot_stump_heart', enemy_sporeling: 'loot_spore_pod', enemy_wisp: 'loot_wisp_smoke',
  enemy_dream_moth: 'loot_moth_wing', enemy_flour_ghost: 'loot_flour_feather', enemy_golem: 'loot_golem_rune', enemy_mirrorling: 'loot_mirror_eye',
};

/** Добыча боя с врагами enemies (шаблоны), boss — вожак: его добыча вдвое. Возвращает { id: штук }. */
export function lootFor(enemies = [], { boss = false } = {}) {
  const out = {};
  enemies.forEach((tpl, i) => {
    const id = LOOT_BY_ENEMY[tpl];
    if (!id) return;
    out[id] = (out[id] || 0) + (boss && i > 0 ? 2 : 1);
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------- трофеи
/** Трофей — за первую победу над каждым боссом; на полку дома, места не занимает; chest — сколько мест прибавит сундуку. */
export const TROPHIES = {
  // стражи полян главы 1 (прототип)
  trophy_thorn: { name: 'Шип Терновницы', icon: 'icon_trophy_thorn', chest: 20, from: 'Терновница, страж' },
  trophy_moth_dust: { name: 'Мотыльковая пыльца', icon: 'icon_trophy_moth_dust', chest: 20, from: 'страж мотыльков' },
  // стражи и вожаки мира первой версии (до карты главы 1)
  trophy_amber_claw: { name: 'Янтарный коготь', icon: 'icon_path_hunter', chest: 20, from: 'Страж леса' },
  trophy_pond_tear: { name: 'Слеза Хозяйки пруда', icon: 'icon_cold_heart', chest: 20, from: 'Ледяная стража' },
  trophy_millstone: { name: 'Сердце жернова', icon: 'icon_core', chest: 20, from: 'Мельник Северин' },
  trophy_frost_fang: { name: 'Клык ледяного вожака', icon: 'icon_ice_crystal', chest: 20, from: 'ледяной вожак' },
  trophy_barrow_seal: { name: 'Печать курганного стража', icon: 'icon_path_enchanter', chest: 20, from: 'курганный страж' },
  trophy_glass_scale: { name: 'Стеклянная чешуя', icon: 'icon_frost_shard', chest: 20, from: 'стеклянный страж' },
  trophy_willow_spark: { name: 'Искра Ивы', icon: 'icon_memory_spark', chest: 20, from: 'отражение Ивы' },
};
/** Трофей вожака мира первой версии по виду врага (combat/worldCombat.js ENEMY_GROUPS). */
export const TROPHY_BY_WORLD_ENEMY = {
  forest_guardian: 'trophy_amber_claw', node_guardian: 'trophy_thorn', ice_guardian: 'trophy_pond_tear', severin_boss: 'trophy_millstone',
  frost_alpha: 'trophy_frost_fang', barrow_warden: 'trophy_barrow_seal', glass_guardian: 'trophy_glass_scale', iva_reflection: 'trophy_willow_spark',
};
export const chestCapacityFor = (trophies = []) => CHEST_RULES.base + trophies.reduce((n, id) => n + (TROPHIES[id]?.chest || 0), 0);

// ---------------------------------------------------------------------------------------------------- валюты
/** Шесть валют (дизайн, раздел 13): где взять и на что тратить — для кошелька в Сумке. */
export const CURRENCIES = [
  { id: 'coins', name: 'Монеты', icon: 'icon_cur_coins', from: 'Бои, продажа Фролу, просьбы, дела, сундуки, каравай, задания дня', for: 'Уровни сил (с рунной пылью), вещи ранга, лакомства, покупки у Фрола' },
  { id: 'sapphires', name: 'Сапфиры', icon: 'icon_cur_sapphires', from: 'Тайники, вехи Башни, рекорды Разломов, сундук заданий дня, Круг, сны', for: 'Место в сумке, лишние охоты, ускорение огорода и варок, призыв; дорого — знаки и осколки' },
  { id: 'rune_dust', name: 'Рунная пыль', icon: 'icon_res_rune_dust', from: 'Печати, кошмары, рунные плиты, тайники', for: 'Уровни сил, вещи ранга', bag: true },
  { id: 'wellSongs', name: 'Песни колодца', icon: 'icon_moon_drop', from: 'Задания дня, сны, вехи Башни', for: 'Призыв в Лунном колодце' },
  { id: 'signs', name: 'Знаки', icon: 'icon_path_enchanter', from: 'Башня, Разломы, Круг, вылазки; лишние осколки после 6 звёзд', for: 'Лавка знаков: осколки редких фамильяров, семена' },
  { id: 'shards', name: 'Осколки фамильяров', short: 'Осколки', icon: 'icon_elem_moon', from: 'Охота, Колодец, Лавка, вехи', for: 'Звёзды фамильяров' },
];

// ---------------------------------------------------------------------------------------------------- вещи отряда
/** Вещи прототипа: имя, значок, подсказка. Зелья и лакомства берут имена из чисел боя. */
const SQUAD_ITEMS = {
  lunar_herb: { name: 'Лунная трава', icon: 'icon_res_lunar_herb', hint: 'Растёт на полянах ночным светом. Основа лакомств и зелий.' },
  glow_mushroom: { name: 'Светящийся гриб', icon: 'icon_res_glow_mushroom', hint: 'Светится в тени старого леса. Нужен Котлу для пряников и склянок.' },
  amber_resin: { name: 'Янтарная смола', icon: 'icon_res_amber_resin', hint: 'Густая и тёплая. Идёт в пироги и огненные зелья.' },
  silver_dew: { name: 'Серебряная роса', icon: 'icon_res_silver_dew', hint: 'Холодная роса морозных трав. Для Лунной воды и Флакона Стужи.' },
  rune_dust: { name: 'Рунная пыль', icon: 'icon_res_rune_dust', hint: 'Остаётся от древних рун и печатей. На неё растут силы героини и вещи ранга.' },
  lunar_shard: { name: 'Лунный осколок', icon: 'icon_res_lunar_shard', hint: 'Застывший лунный свет. Нужен для редких лакомств и вещей ранга.' },
  mill_pollen: { name: 'Мельничная пыльца', icon: 'icon_res_mill_pollen', hint: 'Золотая пыльца с мельничного луга. Для сильных зелий.' },
  night_bloom: { name: 'Ночной цвет', icon: 'icon_res_night_bloom', hint: 'Распускается раз в ночь. Для Лунной сметанки.' },
  mandrake_root: { name: 'Корень мандрагоры', icon: 'icon_res_mandrake', hint: 'Редкий корень. Пригодится Котлу.' },
  baker_ember: { name: 'Уголёк пекаря', icon: 'icon_item_baker_ember', hint: 'Тёплый уголёк из печи пекаря — улика первого дела.', story: true },
};

const HERB_IDS = new Set(['lunar_herb', 'glow_mushroom', 'amber_resin', 'silver_dew', 'lunar_shard', 'mill_pollen', 'night_bloom', 'mandrake_root']);
const WORLD_SPACE = new Set(WORLD_BAG_ITEMS);

/**
 * Род вещи: herb (травы и материалы), dust (рунная пыль), potion, treat, loot, trophy, story, currency.
 * Места в сумке занимают herb, dust, potion, treat и loot.
 */
export function itemKind(id) {
  if (!id) return 'story';
  if (CURRENCY_ITEMS[id] || id === 'coins' || id === 'sapphires') return 'currency';
  if (id.endsWith('_shards')) return 'currency';
  if (TROPHIES[id]) return 'trophy';
  if (LOOT[id]) return 'loot';
  if (id === 'rune_dust') return 'dust';
  if (HERB_IDS.has(id)) return 'herb';
  if (nextBalance.potions[id] || POTIONS[id]) return 'potion';
  if (nextBalance.levels.treats[id]) return 'treat';
  if (WORLD_SPACE.has(id)) return 'herb';
  return 'story';
}
const SPACE_KINDS = new Set(['herb', 'dust', 'potion', 'treat', 'loot']);
export const takesSpace = (id) => SPACE_KINDS.has(itemKind(id));

/** Имя, значок и подсказка вещи (для Сумки, Сундука и наград). */
export function itemInfo(id) {
  const kind = itemKind(id);
  if (LOOT[id]) return { id, kind, ...LOOT[id], hint: `Добыча: ${LOOT[id].from}. Фрол купит излишки — по ${LOOT[id].sell} монет за штуку.` };
  if (TROPHIES[id]) return { id, kind, ...TROPHIES[id], hint: `Трофей: ${TROPHIES[id].from}. Стоит на полке дома, места не занимает; сундук — +${TROPHIES[id].chest} мест.` };
  if (SQUAD_ITEMS[id]) return { id, kind, ...SQUAD_ITEMS[id] };
  const pot = nextBalance.potions[id];
  if (pot?.found) {   // зелья леса первой версии в бою отряда (этап 5): срабатывают сами, если взяты в дорогу
    const e = pot.effect || {};
    const hint = e.healTeamPct
      ? `В бою лечит весь отряд на ${Math.round(e.healTeamPct * 100)}% — само, когда кому-то худо. Возьми в дорогу в «Сборах», до ${pot.limitPerBattle} за бой.`
      : 'В бою: в начале волны обдаёт врагов жаром — Огонь жжёт сильнее. Возьми в дорогу в «Сборах».';
    return { id, kind, name: pot.name, icon: POTIONS[id]?.icon || `icon_${id}`, hint };
  }
  const wp = POTIONS[id];
  if (!pot && wp?.effect?.type === 'mana') {
    const e = wp.effect;
    return { id, kind, name: wp.name, icon: wp.icon, hint: `${e.flat ? `+${e.flat}` : `+${Math.round(e.amount * 100)}%`} маны героини. ${wp.outside ? 'Выпей из сумки, когда силам в мире не хватает маны.' : 'Мана возвращается понемногу.'}` };
  }
  if (pot && !POTIONS[id]) {
    return { id, kind, name: pot.name, icon: `icon_${id}`, hint: pot.type === 'detective' ? 'Отвар для дел: помогает допросу и уликам.' : `Зелье для боя отряда: берётся в «Сборах»${pot.limitPerBattle ? `, до ${pot.limitPerBattle} за бой` : ''}.` };
  }
  const treat = nextBalance.levels.treats[id];
  if (treat) return { id, kind, name: treat.name, icon: `icon_item_${id}`, hint: `Лакомство фамильяра: +${treat.xp} опыта. Варится в Котле.` };
  const w = RESOURCES[id] || POTIONS[id] || CRAFT_ITEMS[id] || STORY_ITEMS[id];
  if (w) return { id, kind, name: w.name, icon: w.icon || 'icon_shard', hint: w.hint || w.text || w.purpose || '' };
  return { id, kind, name: id, icon: 'icon_shard', hint: '' };
}

/** Порядок групп в Сумке. */
export const BAG_GROUPS = [
  { kind: 'herb', title: 'Травы и материалы' },
  { kind: 'dust', title: 'Рунная пыль' },
  { kind: 'potion', title: 'Зелья' },
  { kind: 'treat', title: 'Лакомства' },
  { kind: 'loot', title: 'Добыча' },
];
