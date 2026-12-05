// Силы героини в мире (новая версия, этап 3; дизайн объединённой игры, разделы 7 и 8).
// Уровень силы один на мир и бой и живёт в хранилище отряда (src/next/game/systems/powers.js, мост — game/powersBridge.js);
// здесь — только то, что нужно миру: имя, цвет, что сила умеет с какого уровня и цена маны.
// Изучения по таймеру, веток, слотов, амулетов и Грозы больше нет; бой — прототипа (combat/SquadCombatScene.js).
// Внутренние id мира прежние: Астрал — 'seal' (события unlock_seal_1 и т. п.), Вихрь — новый 'whirlwind'.

export const WEIGHT_CLASSES = ['light', 'medium', 'heavy'];

/**
 * levels — с какого уровня силы что открывается в мире (берётся последняя запись не выше уровня).
 * Телекинез: лёгкие и средние камни с 1-го уровня, тяжёлые глыбы — с 5-го (приём «Двойной бросок»).
 * На сюжетных преградах уровень не нужен — их проходит любой уровень (serverRules.worldRules, InteractiveObject.requiredLevel).
 */
export const ABILITIES = {
  telekinesis: { name: 'Телекинез', color: 'telekinesis', power: 'telekinesis', levels: { 1: { maxWeight: 'medium' }, 5: { maxWeight: 'heavy' } } },
  fire: { name: 'Огонь', color: 'fire', power: 'fire', levels: { 1: {} } },
  seal: { name: 'Астрал', color: 'seal', power: 'astral', levels: { 1: {} } },
  ice: { name: 'Лёд', color: 'ice', power: 'ice', levels: { 1: {} } },
  whirlwind: { name: 'Вихрь', color: 'whirlwind', power: 'whirlwind', levels: { 1: {} } },
};

/**
 * Мана за действие в мире (глава 1; дизайн, раздел 8). Сюжетная преграда и обычный сбор руками — бесплатно:
 * это решают правила мира (serverRules.worldRules → mana 0 для преград, чей успех ведёт сюжет).
 */
export const WORLD_MANA_COST = {
  gather: 0,                                   // обычный сбор руками
  magicHerb: 5,                                // волшебная трава
  pull: 5,                                     // Телекинез: притянуть лёгкий предмет
  push: { light: 5, medium: 5, heavy: 15 },    // Телекинез: лёгкий / тяжёлый
  fire: 10,                                    // Огонь на преграде ради тайника
  ice: 10,                                     // Лёд на преграде ради тайника
  whirlwind: 10,                               // Вихрь на преграде ради тайника
  seal: 15,                                    // Астрал (с главы 2; на сюжетных печатях бесплатно)
};

// Анимация магии в мире.
export const EXPLORATION_MAGIC = {
  manaCost: 0,
  telekinesisMoveSec: 0.9,
  telekinesisPullSec: 0.6,
  liftHeight: 26,
};

// Опыта «школы дара» больше нет: сила растёт уровнями за рунную пыль и монеты. Нули оставлены для правил мира первой версии.
export const SCHOOL_XP_PER_USE = {
  exploration: { telekinesis: 0, fire: 0, seal: 0, ice: 0, whirlwind: 0 },
  combat: { telekinesis: 0, fire: 0, seal: 0, ice: 0, whirlwind: 0 },
};
