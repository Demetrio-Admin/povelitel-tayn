// Дизайн-токены интерфейса: тема «Лунный край» — тёмный бархат, тонкая бронзовая рамка, лунные символы.
// Те же цвета, что у HTML-окон (src/next/dom/v2.css, блок «Лунный край»): окна на холсте и окна HTML выглядят одинаково.
// Размеры — в логических пикселях игры (720×1280). Текстуры UI рисуются в texScale раз крупнее ради чёткости.
export const UI = {
  texScale: 2,
  // Mobile type scale: 720 logical px → 360 CSS px with Scale.FIT.
  // small is the minimum for player-facing supporting text (12 CSS px at 360).
  type: { small: 24, body: 28, bodyLarge: 30, heading: 30, title: 36, combat: 30, badge: 24 },
  icon: { journal: 56, resource: 64, ingredient: 48, potion: 76, combatPotion: 62 },
  touch: { button: 88, potion: 100, potionRadius: 46 },
  pad: 14,                 // запас под тень вокруг панелей (логических px)
  radius: 20,              // скругление панелей (как у HTML-окон: 12 CSS px ≈ 24 логических)
  radiusButton: 14,
  font: "'Philosopher', Georgia, 'Times New Roman', serif",   // Cyrillic; при недоступности — Georgia
  fontUrl: 'https://fonts.googleapis.com/css2?family=Philosopher:wght@400;700&display=swap',
  wood: {                  // бархат панели, сверху вниз (имя осталось от темы «дерево»): --panel в v2.css
    dark: ['#2a1f1c', '#1d1719', '#141117'],
    mid: ['#362720', '#211a1b', '#18151a'],
  },
  plum: ['#5a3046', '#3a2232', '#241822'],   // главная кнопка: сливовый бархат (.v2-mini-btn.accent, активная вкладка)
  gold: { hi: '#ecd09a', mid: '#d3ae70', lo: '#8d683c', dim: '#7a6448' },   // --frame-light / --frame-border
  frame: 2,                // толщина рамки (1 CSS px у HTML-окон)
  hairline: 6,             // отступ тонкой внутренней линии
  text: '#f7ead3',         // текст на кнопках и панелях
  textAccent: '#ffe2a6',   // текст главной кнопки
  barGradient: {           // [светлый верх, тёмный низ]
    hp: ['#e8665a', '#9e2c25'],
    mana: ['#8fd8f2', '#3f8fb3'],
    xp: ['#f6e3a1', '#b58a2e'],
    danger: ['#ff6a5a', '#b3241b'],
  },
  shadow: { offsetX: 0, offsetY: 2, color: '#000000', blur: 4, fill: true },   // тень текста Phaser
  orb: { ability: 128, small: 68, context: 112 },   // диаметры кнопок-«жемчужин»
  dock: { buttonY: 1164, centers: [104, 274, 444, 614], icon: 110 },

  // v0.8.2 — компактный HUD без сплошных плашек. Все размеры в логических px (720×1280).
  hud: {
    top: 172,              // нижняя граница постоянной верхней зоны (дальше — мир)
    portrait: 104, portraitHit: 112, portraitX: 72, portraitY: 72,
    level: 34,             // «Ур. N»
    caption: 24,           // «До 5 ур.: 60 опыта»
    number: 26,            // числа HP/маны
    resNumber: 28,         // монеты и осколки
    statIcon: 32, statH: 40, resIcon: 38,
    xp: { w: 180, h: 18 },
    shade: 0.55,           // мягкое затемнение под верхним HUD (сверху вниз до нуля)
    bottomShade: 0.22,     // лёгкое затемнение для читаемых подписей плавающих кнопок
  },
  side: {                  // правая колонка: Журнал над Меню
    x: 656, orb: 92, icon: 60, hitW: 104, label: 24,
    journalY: 62, menuY: 214, gap: 16,
    badge: 24, badgeR: 20,
  },
  menu: {                  // раскрывающееся меню 3×2
    cols: 3, orb: 96, icon: 70, hit: 100, label: 24, cellW: 160, rowH: 132,
    left: 76, top: 158, header: 64, footer: 32, crest: 20, animMs: 210, dim: 0.18,
  },
  banner: { ms: 4200 },    // временное уведомление о новой цели
};
