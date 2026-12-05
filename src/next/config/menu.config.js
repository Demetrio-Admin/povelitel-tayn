// v0.8.2 — пункты раскрывающегося меню (сетка 3×2, порядок важен).
// stub: true — раздел в разработке: нажатие показывает понятное окно и ничего не меняет в игре.
// Настройки — рабочий раздел (окно из ui/SettingsPanel.js).
export const MENU_ITEMS = [
  { id: 'map', label: 'Карта', icon: 'icon_map' },   // v0.27.0: карта мира (отправиться можно только у выхода из локации)
  { id: 'familiars', label: 'Фамильяры', icon: 'ui_tab_familiars', dom: true },   // новая версия, этап 2: Книга → «Фамильяры» (окно прототипа)
  { id: 'rating', label: 'Рейтинг', icon: 'icon_rating' },   // v0.29.0: рейтинги и «Онлайн»
  { id: 'chat', label: 'Чат', icon: 'icon_chat' },
  { id: 'forum', label: 'Форум', icon: 'icon_forum', stub: true },
  { id: 'settings', label: 'Настройки', icon: 'icon_settings' },
];

export const STUB_TEXT = 'Раздел в разработке.';
