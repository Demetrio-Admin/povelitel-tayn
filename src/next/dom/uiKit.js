/**
 * src/v2/ui/uiKit.js — общие подписи и помощники HTML-интерфейса v2 (экраны, Книга Ясны, HUD).
 */

import manifest from '../../../config/assets.manifest.json';

/** Картинка ещё не нарисована: в манифесте стоит заглушка из ТЗ или временный дублёр. */
export function isStandIn(key) {
  const a = manifest.assets[key];
  return !a || a.status !== 'ready';
}

export const ITEM_NAMES = {
  xp: 'Опыт',
  coins: 'Монеты',
  sapphires: 'Сапфиры',
  lunar_herb: 'Лунная трава',
  rune_dust: 'Руническая пыль',
  glow_mushroom: 'Светящийся гриб',
  amber_resin: 'Янтарная смола',
  silver_dew: 'Серебряная роса',
  lunar_shard: 'Лунный осколок',
  mill_pollen: 'Мельничная пыльца',
  treat_honey_cake: 'Медовый пряник',
  treat_berry_pie: 'Ягодный пирог',
  treat_moon_cream: 'Лунная сметанка',
  night_bloom: 'Ночной цвет',
  lunar_token: 'Лунный жетон',
  tower_sign: 'Знак Башни',
  circle_sign: 'Знак Круга',
  moonEnergy: 'Энергия',
  star_token: 'Звёздный жетон',
  fam_ash_wolf_shards: 'Осколки Пепельного Волка',
  pot_smoke: 'Дымовая склянка',
  pot_fury_spark: 'Искра Ярости',
  pot_lunar_water: 'Лунная вода',
  pot_frost_vial: 'Флакон Стужи',
  pot_fire_nectar: 'Горючий нектар',
  pot_second_breath: 'Второе Дыхание',
  det_insight: 'Настой Прозрения',
  det_truth: 'Капли Правды',
  det_sleep_mist: 'Сонный туман',
  det_cleanse: 'Очищающий отвар',
  det_warmth: 'Отвар тепла',
  baker_ember: 'Уголёк пекаря',
  trophy_thorn: 'Шип Терновницы',
  mandrake_root: 'Корень мандрагоры',
};

export const RARITY_LABELS = {
  common: 'Обычный',
  rare: 'Редкий',
  epic: 'Эпический',
  legendary: 'Легендарный',
};

export const SPELL_ICONS = {
  spell_fire: 'icon_gift_fire',
  spell_ice: 'icon_gift_ice',
  spell_astral: 'icon_gift_astral',
  spell_whirlwind: 'icon_gift_whirlwind',
};

export const SLOT_LABELS = {
  hp: '+HP',
  atk: '+ATK',
  def: '+DEF',
  crit_spd: '+CRIT/SPD',
  reaction_heal: '+Реакции',
  elixir_all: 'Эликсир всё',
};

export const TRIGGER_SKU_MAP = {
  revenge: { sku: 'sku_trig_revenge', headline: 'До победы не хватило пары ударов!' },
  boost: { sku: 'sku_trig_boost', headline: 'Новый спутник готов к звёздному взлёту!' },
  pity: { sku: 'sku_trig_pity', headline: 'До гарантированного Мифического ≤ 5 бросков!' },
};

export const HERB_LIST = ['lunar_herb', 'glow_mushroom', 'amber_resin', 'silver_dew', 'lunar_shard', 'mill_pollen'];

export function assetUrl(key) {
  const a = manifest.assets[key];
  return a ? `./${a.path}` : '';
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

export function fmtDur(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}ч ${String(m).padStart(2, '0')}м`;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

