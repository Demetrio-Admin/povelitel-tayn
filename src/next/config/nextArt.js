// Новая версия: картинки прототипа (config/assets.manifest.json), которые рисует интерфейс основной игры (Phaser):
// значки меню и HUD новых разделов. Грузятся вместе с основным пакетом (PreloadScene).
import manifest from './prototypeArt.js';

export const NEXT_HUD_ART = ['ui_tab_familiars', 'ui_tab_story', 'ui_tab_hero', 'ui_tab_herbal', 'ui_tab_bestiary', 'ui_tab_tasks', 'ui_tab_cases',
  'ui_tab_dreams', 'ui_icon_squad', 'ui_icon_cauldron', 'ui_icon_grimoire', 'ui_icon_tower', 'ui_book_page', 'icon_sight_sense', 'vfx_sight_wave',
  // этап 4: голос игры — кот Варфоломей (уведомление «Новая цель», подсказки)
  'portrait_cat_keeper', 'portrait_cat_keeper_proud',
  // этап 6: Дом-хаб — кот на печи и его настроения, Лунный колодец под инеем и без, Книга на пюпитре, трофеи на полке
  'portrait_cat_keeper_laugh', 'portrait_cat_keeper_grumpy', 'portrait_cat_keeper_sleepy', 'npc_cat_keeper',
  'prop_baker_hearth_lit', 'prop_moon_well', 'prop_moon_well_frost', 'prop_book_lectern', 'icon_elem_moon',
  'icon_trophy_thorn', 'icon_trophy_moth_dust', 'icon_path_hunter', 'icon_path_enchanter',
  // этап 8: пролог — Книга и котёл под инеем, кот встревожен (чужая печать)
  'prop_book_lectern_frost', 'prop_cauldron_frost', 'portrait_cat_keeper_alarm', 'portrait_cat_keeper_scared', 'portrait_agafya', 'portrait_savva', 'portrait_gordey'];

/**
 * Свои картинки новой версии, которых нет в манифесте основной игры (значок Вихря уже в нём — config/assets.manifest.js).
 * Этап 6: стол с картой края — из Ковена города первой версии; в Хижине он нужен до того, как загрузится город.
 */
export const NEXT_OWN_ART = { hub_map_table: 'assets/city-final/coven_map_table-v1.webp' };

/** [ключ, путь] для загрузки; ключи без картинки в манифесте пропускаются. */
export const nextHudArtFiles = () => [
  ...NEXT_HUD_ART.filter((k) => manifest.assets[k]?.path).map((k) => [k, manifest.assets[k].path]),
  ...Object.entries(NEXT_OWN_ART),
];
