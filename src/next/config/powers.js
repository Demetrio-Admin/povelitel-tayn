/**
 * src/next/config/powers.js — пять сил героини и Взгляд (дизайн объединённой игры, разделы 7 и 8).
 *
 * Одна сила — один уровень на мир и бой. Каждый уровень сильнее (заклинание в бою: +6% за уровень),
 * каждые 5 уровней — новый приём сразу в бою и в мире. Уровень силы не выше уровня героини,
 * поднимается в Книге за рунную пыль и монеты. Силу один раз даёт сюжет и навсегда.
 *
 * Без Phaser и DOM: файл читают и хранилище (game/systems/powers.js), и мир, и Node-тесты.
 */

/** Порядок сил везде: в Книге, в доке мира и в бою. */
export const POWER_ORDER = ['fire', 'telekinesis', 'ice', 'whirlwind', 'astral'];

/** Общие правила роста. */
export const POWER_RULES = {
  techniqueEvery: 5,          // новый приём на уровнях 5, 10, 15, 20
  spellPerLevelPct: 0.06,     // заклинание в бою сильнее на 6% за каждый уровень силы после первого
};

/** Цена подъёма силы с уровня level на level + 1. */
export function powerUpgradeCost(level) {
  const l = Math.max(1, Math.floor(level));
  return { rune_dust: 2 + 2 * l, coins: 60 * l };
}

/**
 * Силы. spell — заклинание в бою (config/balance.config.json → spells, для Телекинеза — SPELL_TELEKINESIS ниже),
 * world — id дара в мире основной игры (Астрал там исторически 'seal'). Приём: level, name, combat, world (если есть),
 * spell — что меняет в заклинании (поля движка боя: target, splashMult, extraTargets, stunSec, burnSec, freezeSec,
 * teamShieldPct, knockbackToBackline, stripShields, ignoreDefPct, applyTag, defReduce, sparkOnReaction).
 */
export const POWERS = {
  fire: {
    name: 'Огонь', spell: 'spell_fire', world: 'fire', icon: 'icon_fire', color: 0xff8a3d, css: '#ffa25a',
    source: 'Пролог: Барсук вмёрз в терновник',
    techniques: [
      { level: 1, name: 'Огненный удар', combat: 'Удар огнём по одному кошмару.', world: 'Сжигает терновник и сухие кусты.' },
      { level: 5, gift: 'ignition', name: 'Поджог', combat: 'Кошмар горит ещё 4 секунды.', world: 'После победы над Терновницей открывает короткий путь через корни.', spell: { burnSec: 4 } },
      { level: 10, name: 'Огненный шар', combat: 'Огонь бьёт всю группу, соседей — вполсилы.', world: 'Растапливает ледяные глыбы.', spell: { target: 'all', splashMult: 0.5 } },
      { level: 15, name: 'Неугасимое пламя', combat: 'Горение держится 7 секунд.', spell: { burnSec: 7 } },
      { level: 20, name: 'Жар сердца', combat: 'Реакция с Огнём возвращает искру.', spell: { sparkOnReaction: 1 } },
    ],
  },
  telekinesis: {
    name: 'Телекинез', spell: 'spell_telekinesis', world: 'telekinesis', icon: 'icon_telekinesis', color: 0x6fd6c8, css: '#7fe3d4',
    source: 'Поляна 2: Смоляной Медведь сторожит украденную силу',
    techniques: [
      { level: 1, name: 'Бросок камня', combat: 'Камень сбивает кошмара с ног и срывает замах.', world: 'Сдвигает плиты, лёгкие и средние камни.' },
      { level: 5, name: 'Двойной бросок', combat: 'Камни летят в двоих.', world: 'Поднимает тяжёлые глыбы.', spell: { extraTargets: 1 } },
      { level: 10, name: 'Отброс', combat: 'Отбрасывает кошмара в задний ряд.', world: 'Переносит брёвна через ручей.', spell: { knockbackToBackline: true } },
      { level: 15, name: 'Каменный град', combat: 'Камни летят в троих.', spell: { extraTargets: 2 } },
      { level: 20, name: 'Обвал', combat: 'Сбитый с ног лежит 2 секунды.', spell: { stunSec: 2 } },
    ],
  },
  ice: {
    name: 'Лёд', spell: 'spell_ice', world: 'ice', icon: 'icon_ice', color: 0x8fd8ff, css: '#9fdcff',
    source: 'Поляна 3: Хозяйка пруда',
    techniques: [
      { level: 1, name: 'Заморозка', combat: 'Замораживает кошмара на 2 секунды и срывает замах.', world: 'Замораживает ручей.' },
      { level: 5, name: 'Морозный взрыв', combat: 'Холод бьёт всех кошмаров, соседей — вполсилы.', world: 'Замораживает реку.', spell: { target: 'all', splashMult: 0.5 } },
      { level: 10, name: 'Ледяной щит', combat: 'Отряд получает ледяной щит.', world: 'Строит ледяной мост через овраг.', spell: { teamShieldPct: 0.12 } },
      { level: 15, name: 'Стужа', combat: 'Заморозка держится 3 секунды.', spell: { freezeSec: 3 } },
      { level: 20, name: 'Вечный лёд', combat: 'Лёд оставляет иней: Огонь или камень по нему — «Треск брони».', spell: { applyTag: { tag: 'frost', sec: 5 } } },
    ],
  },
  whirlwind: {
    name: 'Вихрь', spell: 'spell_whirlwind', world: 'whirlwind', icon: 'icon_whirlwind', color: 0xbfe9d6, css: '#c8f0dc',
    source: 'Поляна 4: Жадный Мельник',
    techniques: [
      { level: 1, name: 'Порыв', combat: 'Бьёт передний ряд и сбивает с ног.', world: 'Сдувает мучную пыль и сухую листву.' },
      { level: 5, name: 'Смерч', combat: 'Бьёт всех кошмаров.', world: 'Разгоняет туман.', spell: { target: 'all' } },
      { level: 10, name: 'Буря', combat: 'Срывает щиты с задетых кошмаров.', world: 'Раскручивает мельничные крылья.', spell: { stripShields: true } },
      { level: 15, name: 'Воздушный кулак', combat: 'Сбитые с ног лежат 1,5 секунды.', spell: { stunSec: 1.5 } },
      { level: 20, name: 'Око бури', combat: 'Защита задетых кошмаров −30% на 4 секунды.', spell: { defReduce: { pct: 0.3, sec: 4 } } },
    ],
  },
  astral: {
    name: 'Астрал', spell: 'spell_astral', world: 'seal', icon: 'icon_seal', color: 0xb9a2ff, css: '#c4b0ff',
    source: 'Башня снов, этаж 15',
    techniques: [
      { level: 1, name: 'Удар Астрала', combat: 'Сила сквозь броню: треть защиты не действует.', world: 'Открывает печати и проявляет скрытое.' },
      { level: 5, name: 'Сквозь броню', combat: 'Не действует больше половины защиты.', world: 'Читает лунные письмена.', spell: { ignoreDefPct: 0.6 } },
      { level: 10, name: 'Вспышка', combat: 'Срывает с кошмара щиты и ускорение.', world: 'Открывает лунные двери.', spell: { stripShields: true } },
      { level: 15, name: 'Звёздный дождь', combat: 'Бьёт всех кошмаров, соседей — вполсилы.', spell: { target: 'all', splashMult: 0.5 } },
      { level: 20, name: 'Полная луна', combat: 'Защита кошмара не действует совсем.', spell: { ignoreDefPct: 1 } },
    ],
  },
};

/** Взгляд: всегда есть, бесплатен, не качается — подсвечивает рядом травы, тайники, следы и улики. */
export const SIGHT = {
  name: 'Взгляд', icon: 'icon_sight_sense', radius: 760, durationMs: 6000, cooldownMs: 4000,
  text: 'Всегда с тобой, бесплатно. Подсвечивает рядом травы, тайники, следы и улики.',
};

/** Заклинание Телекинеза в бою (в прототипе его не было). Остальные заклинания — из config/balance.config.json. */
export const SPELL_TELEKINESIS = {
  name: 'Телекинез', sparkCost: 1, skillMult: 1.6, target: 'single', stunSec: 1, interruptsTelegraph: true, unlockAt: 'glade_2',
};

/** Сила по id заклинания или дара мира. */
export const powerOfSpell = (spellId) => POWER_ORDER.find((id) => POWERS[id].spell === spellId) || null;
export const powerOfWorld = (worldId) => POWER_ORDER.find((id) => POWERS[id].world === worldId) || null;

/** Открытые приёмы силы на уровне level (по возрастанию). */
export function techniquesAt(powerId, level, hasIgnition = false) {
  return (POWERS[powerId]?.techniques || []).filter((t) => t.level <= level || (level > 0 && hasIgnition && t.gift === 'ignition'));
}

/** Следующий приём после уровня level или null. */
export function nextTechnique(powerId, level, hasIgnition = false) {
  return (POWERS[powerId]?.techniques || []).find((t) => t.level > level && !(hasIgnition && t.gift === 'ignition')) || null;
}

/** Множитель силы заклинания на уровне level. */
export const spellLevelMult = (level) => 1 + POWER_RULES.spellPerLevelPct * (Math.max(1, Math.floor(level)) - 1);

/**
 * Заклинание силы для боя на уровне level: база + приёмы по порядку + рост урона.
 * baseSpell — запись config spells (или SPELL_TELEKINESIS). Возвращает новый объект; база не меняется.
 */
export function powerSpellDef(powerId, baseSpell, level, hasIgnition = false) {
  const out = { ...baseSpell, power: powerId, powerLevel: Math.max(1, Math.floor(level)) };
  for (const t of techniquesAt(powerId, level, hasIgnition)) if (t.spell) Object.assign(out, t.spell);
  out.skillMult = +(baseSpell.skillMult * spellLevelMult(level)).toFixed(3);
  return out;
}
