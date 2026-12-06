/**
 * src/next/config/greenhouse.js — Оранжерея Ясны (новая версия, этап 10; дизайн, раздел 6.1). В прототипе её не было.
 *
 * Стеклянные колпаки за Хижиной: в каждом — одно редкое растение надолго. Растение даёт постоянную прибавку к силе
 * отряда (по стихии фамильяров) и каждый день редкие травы для высоких рангов. Уровни 1–30: травы, рунная пыль и
 * время; ускорение — сапфиры. Мест сначала 2, ещё 4 дают сюжет (Поляны 3 и 4) и Покровительство (этап 15).
 * Открывается после Поляны 2 или по «Лучшей победе» 15 — что раньше; первое семя приносит Агафья.
 * Только данные и чистые функции.
 */

export const GREENHOUSE_UNLOCK = { glade: 'glade_2', bestVictory: 15 };
export const GREENHOUSE_MAX_LEVEL = 30;
/** Места: 2 сразу, по одному за пробуждённые Поляны 3 и 4 (сюжет), ещё 2 — Покровительство (этап 15). */
export const GREENHOUSE_SLOTS = { base: 2, glades: ['glade_3', 'glade_4'], max: 6 };
/** Первое семя — от Агафьи: Каменный мох с её крыши (Барсук — земля, прибавка видна сразу). */
export const FIRST_SEED = 'stone_moss';
/** Ускорение роста: сапфиров за каждый начатый час. */
export const SPEEDUP_PER_HOUR = 5;

/**
 * Растения. bonus — прибавка за уровень (доля): elements — к каким фамильярам (по стихии), hero — к героине;
 * hpPct, atkPct, defPct — что растёт. yield — редкая трава, которую растение даёт каждый день. seedFrom — откуда семя.
 */
export const PLANTS = {
  fire_bloom: {
    name: 'Огнецвет', icon: 'icon_res_night_bloom', tint: 0xff8a4a, yield: 'night_bloom',
    bonus: { elements: ['fire'], atkPct: 0.01 }, text: 'Урон фамильяров Огня',
    seedFrom: 'Разломы (рекорд каждые 5 уровней), Лавка знаков',
  },
  stone_moss: {
    name: 'Каменный мох', icon: 'icon_res_mandrake', tint: 0x9fc47a, yield: 'amber_resin',
    bonus: { elements: ['earth'], hpPct: 0.01, defPct: 0.01 }, text: 'Защита и здоровье фамильяров Земли',
    seedFrom: 'Вехи Башни (каждый 10-й этаж), Лавка знаков',
  },
  frost_lily: {
    name: 'Инейная лилия', icon: 'icon_res_silver_dew', tint: 0x9fd8ff, yield: 'silver_dew',
    bonus: { elements: ['ice'], atkPct: 0.01 }, text: 'Урон фамильяров Льда',
    seedFrom: 'Круг ведьм (глава 2), Лавка знаков',
  },
  moon_fern: {
    name: 'Лунный папоротник', icon: 'icon_res_lunar_herb', tint: 0xc9b6ff, yield: 'lunar_shard',
    bonus: { elements: ['moon'], hpPct: 0.006, atkPct: 0.006 }, text: 'Сила и здоровье фамильяров Луны',
    seedFrom: 'События и Старое кладбище (позже)',
  },
  weeping_grass: {
    name: 'Плакун-трава', icon: 'icon_res_mill_pollen', tint: 0x8fe39a, yield: 'mill_pollen',
    bonus: { elements: ['nature'], atkPct: 0.01 }, text: 'Сила фамильяров Природы',
    seedFrom: 'Вожаки глубины сна IV–V',
  },
  living_root: {
    name: 'Живокорень', icon: 'icon_res_amber_resin', tint: 0xe8b04a, yield: 'mandrake_root',
    bonus: { elements: ['earth', 'nature', 'fire', 'ice', 'moon'], hero: true, hpPct: 0.005 }, text: 'Здоровье всего отряда',
    seedFrom: 'Большие наборы и Покровительство (позже)',
  },
};
export const PLANT_IDS = Object.keys(PLANTS);
export const seedItem = (plantId) => `seed_${plantId}`;
export const plantOfSeed = (itemId) => (/^seed_/.test(String(itemId)) && PLANTS[itemId.slice(5)] ? itemId.slice(5) : null);

/** Цена следующего уровня: рунная пыль, монеты, редкая трава растения; время роста в часах. */
export function plantUpgradeCost(plantId, level) {
  const p = PLANTS[plantId];
  return {
    rune_dust: 2 + level,
    coins: 120 * level,
    [p.yield]: Math.max(1, Math.ceil(level / 3)),
  };
}
export const plantGrowHours = (level) => Math.min(24, 1 + level);
/** Сколько редкой травы растение даёт за день. */
export const plantDailyYield = (level) => 1 + Math.floor(level / 6);
/** Прибавка растения на уровне: { hpPct, atkPct, defPct } (доли). */
export function plantBonus(plantId, level) {
  const b = PLANTS[plantId]?.bonus || {};
  const out = {};
  for (const k of ['hpPct', 'atkPct', 'defPct']) if (b[k]) out[k] = +(b[k] * level).toFixed(4);
  return out;
}

/** Строки: Агафья с первым семенем, кот после первой посадки. */
export const GREENHOUSE_LINES = {
  agafya: 'На лугу за двором у Ясны — стеклянные колпаки, её оранжерея. Вот семечко — мох с моей крыши. Ясна велела беречь до твоего прихода.',
  agafyaRelay: 'Агафья передала семечко — мох с её крыши. Говорит, на лугу за двором стоят колпаки Ясны — оранжерея. Иней с них сошёл.',
  planted: 'Мох в стекле. Барсук уже чешет спину — чует. Расти ему долго, зато сила останется навсегда.',
};

/** Семена в Лавке знаков Башни — с открытием Оранжереи (знаки — одни на все режимы, дизайн, раздел 12). */
export const SEED_OFFERS = [
  { id: 'ts_seed_moss', itemId: 'seed_stone_moss', qty: 1, price: 40, limit: 1 },
  { id: 'ts_seed_fire', itemId: 'seed_fire_bloom', qty: 1, price: 40, limit: 1 },
  { id: 'ts_seed_lily', itemId: 'seed_frost_lily', qty: 1, price: 60, limit: 1, minFloor: 20 },
];

/** Семена из режимов роста: вехи Башни (каждый 10-й этаж), рекорд Разломов (каждые 5), вожаки глубины IV–V. */
export const SEED_DROPS = {
  towerEvery: 10, towerSeed: 'stone_moss',
  riftEvery: 5, riftSeed: 'fire_bloom',
  leaderDepth: 4, leaderSeed: 'weeping_grass',
};

/** Лишнее семя посаженного растения сразу дорастит его уровень (вместо сапфиров). */
export const SEED_FINISHES_GROWTH = true;

/**
 * Оранжерея во дворе: стеклянные колпаки на лугу за двором, по три в ряд (kind ch1_daily, role greenhouse →
 * objects/DailyObjects.js). Колпаки — арт главы 3: с растением — glass_jar_flower в свете растения, пустой —
 * основание в инее (glass_jar_empty). Первый колпак — сам предмет мира, остальные встают рядом.
 */
export const GREENHOUSE_OBJECT = {
  id: 'yard_greenhouse', kind: 'ch1_daily', role: 'greenhouse', x: 800, y: 4400, texture: 'glass_jar_flower', size: [62, 84], radius: 190,
  collide: { w: 50, h: 14 }, hint: 'Оранжерея Ясны',
};
/** Колпаки по местам: столбец и ряд (задний ряд выше и со сдвигом). */
export const JAR_LAYOUT = { perRow: 3, stepX: 70, rowShiftX: 35, rowStepY: 58 };
export const GREENHOUSE_ART = ['glass_jar_flower', 'glass_jar_empty'];
