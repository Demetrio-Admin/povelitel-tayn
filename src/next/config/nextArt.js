// Новая версия: картинки прототипа (config/assets.manifest.json), которые рисует интерфейс основной игры (Phaser):
// значки меню и HUD новых разделов. Грузятся вместе с основным пакетом (PreloadScene).
import manifest from '../../../config/assets.manifest.json' with { type: 'json' };

export const NEXT_HUD_ART = ['ui_tab_familiars', 'ui_tab_story', 'ui_tab_hero', 'ui_tab_herbal', 'ui_tab_bestiary', 'ui_tab_tasks', 'ui_tab_cases',
  'ui_tab_dreams', 'ui_icon_squad', 'ui_icon_cauldron', 'ui_icon_grimoire', 'ui_icon_tower', 'ui_book_page', 'icon_sight_sense', 'vfx_sight_wave',
  // этап 4: голос игры — кот Варфоломей (уведомление «Новая цель», подсказки)
  'portrait_cat_keeper', 'portrait_cat_keeper_proud'];

/** Свои картинки новой версии, которых нет в манифесте основной игры (значок Вихря уже в нём — config/assets.manifest.js). */
export const NEXT_OWN_ART = {};

/** [ключ, путь] для загрузки; ключи без картинки в манифесте пропускаются. */
export const nextHudArtFiles = () => [
  ...NEXT_HUD_ART.filter((k) => manifest.assets[k]?.path).map((k) => [k, manifest.assets[k].path]),
  ...Object.entries(NEXT_OWN_ART),
];
