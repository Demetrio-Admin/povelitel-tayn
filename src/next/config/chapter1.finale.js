// Новая версия, этап 11 — поляны 2–4 и финал главы 1 «Иней» (дизайн объединённой игры, разделы 3, 5 и 7).
//
// Шаги и флаги — движок сцен (config/chapter1/story.json, game/systems/story.js). Здесь только то, что видит мир:
//   - дела 2–4 открывают жители Светлого Брода: Агафья (невидимый вор), Савва (сбивчивый свидетель), Гордей (порча
//     в колодце); дело №4 закрывается у деревенского колодца Очищающим отваром;
//   - Телекинез даёт Смоляной Медведь (Поляна 2): камень у гриба-великана открывает путь к Сердцу тропы, а тяжёлая плита
//     на опушке (видна с первой сессии: «Нужен Телекинез: страж Грибной тропы») прячет тайник;
//   - у колеса мельницы после ритуала — письмо Ясны «Не ищи меня»; после дела №4 — бумажная птица со свитком Мирры:
//     глава 1 пройдена, Ведьмин Град ждёт во второй главе.
// Реплики — голос кота Варфоломея (mood — его портрет), формы героя — {ведьма|колдун}. Без Phaser и DOM.

import storyConfig from '../../../config/chapter1/story.json' with { type: 'json' };

const GL = storyConfig.gladeLines || {};

/**
 * Предметы сюжета полян 2–4 в мире (вид ch1_glade, objects/GladeStoryObjects.js).
 * role: stone — камень у Сердца тропы, slab — плита на опушке, letter — письмо Ясны, well — колодец деревни,
 * scroll — бумажная птица Мирры.
 */
export const GLADE_STORY_OBJECTS = [
  { id: 'g2c_stone', kind: 'ch1_glade', role: 'stone', zoneId: 'glade_2_c', glade: 'glade_2', x: 1862, y: 500, texture: 'heavy_boulder_01', size: [150, 108],
    radius: 170, hint: 'Камень у корней гриба-великана' },
  { id: 'g1_slab', kind: 'ch1_glade', role: 'slab', zoneId: 'glade_1_a', glade: 'glade_1', x: 968, y: 3872, texture: 'rune_slab_01', size: [150, 88],
    radius: 160, hint: 'Тяжёлая плита — нужен Телекинез: страж Грибной тропы' },
  { id: 'yasna_letter', kind: 'ch1_glade', role: 'letter', zoneId: 'glade_4_c', glade: 'glade_4', x: 640, y: 6488, texture: 'fx_dot', size: [54, 40],
    radius: 140, hint: 'Письмо у колеса' },
  { id: 'village_well', kind: 'ch1_glade', role: 'well', x: 2735, y: 4615, texture: 'prop_village_well', size: [104, 136],
    collide: { w: 70, h: 26 }, radius: 160, hint: 'Колодец Светлого Брода' },
  { id: 'mirra_scroll', kind: 'ch1_glade', role: 'scroll', x: 2640, y: 4640, texture: 'prop_paper_bird', size: [64, 58],
    radius: 140, hint: 'Бумажная птица из Ведьмина Града' },
];
export const GLADE_STORY_IDS = GLADE_STORY_OBJECTS.map((o) => o.id);

/** Какой житель открывает какое дело (номер дела — в story.json moreCases). */
export const CASE_OPENERS = {
  agafya: {
    caseId: 'case_invisible_thief',
    lines: [GL.glade_2?.enter?.text || 'Сорок лет в лес хожу. Белки так не воруют!',
      'Оставлю корзину на Грибной тропе — к вечеру пустая. Ни следа, ни шороха. Будто сам воздух ест мои грибы.'],
    accept: 'Найду вора',
    wait: 'Ну что, {нашла|нашёл} воришку? Корзины сами себя не наполнят.',
  },
  savva: {
    caseId: 'case_lying_miller_hand',
    lines: [GL.glade_3?.enter?.text || 'Я всю ночь спал. Честное паромное!',
      '…Что? Ты ничего не {спрашивала|спрашивал}? А. Ну, тогда и я ничего не говорил.'],
    accept: 'Разберусь',
    wait: 'Я всю ночь спал. Это я уже говорил? Тогда вдвойне правда.',
    // после Капель правды Савва говорит главное: Ясна на мельнице
    after: 'Ночью. Тихо так. Сказала: «Савва, не спрашивай». Я и не спрашивал. А в окне мельницы потом свет горел…',
  },
  gordey: {
    caseId: 'case_poisoned_well',
    lines: ['Колодец горчит. Говорят — порча. А я говорю — мельница.',
      'Сплю плохо. Снится, будто мелю что-то… золотое. Проснусь — руки в муке.'],
    accept: 'Разберусь',
    wait: 'Колодец всё горчит. Пить нельзя, а жить надо.',
  },
};
/** Житель → дело и обратно. */
export const openerOfCase = (caseId) => Object.keys(CASE_OPENERS).find((who) => CASE_OPENERS[who].caseId === caseId) || null;

/**
 * Строка кота в начале шага (один раз за игру). Шаг g2_open ждёт конца лестницы открытий — до неё кот ведёт по ступеням.
 * pulse — кольцо у предмета.
 */
export const GLADE_STEP_LINES = {
  g2_open: { text: 'Агафья машет у своей избы. Лицо — будто белки съели её любимую шапку. Сходи узнай.', mood: 'proud', pulse: 'ch1_agafya' },
  g2_enter: { text: 'Грибная тропа — к северу от деревни. Иней с неё сошёл, когда проснулась опушка. Ищи брошенную корзину.', mood: 'proud' },
  g2_free: { text: GL.glade_2?.freeHint, mood: 'proud', pulse: 'g2b_amber' },
  g2_guard: { text: 'Берлога Смоляного Медведя. Говорят, он сторожит чужую силу. Отряд готов?', mood: 'alarm', pulse: 'guard_2' },
  g2_lift: { text: 'Смола держала украденную силу. Теперь она твоя — Телекинез. Камень у гриба подними им.', mood: 'proud', pulse: 'g2c_stone' },
  g2_slab: { text: 'Помнишь плиту на опушке? «Нужен Телекинез». Теперь он у тебя. Под ней что-то звякнуло — я слышал.', mood: 'laugh', pulse: 'g1_slab' },
  g2_verdict: { text: 'Три улики есть. Книга → «Дела»: кто ворует из корзин?', mood: 'proud' },
  g2_close: { text: 'Настой прозрения варится в котле. Свари — и неси Агафье: пусть увидит своих воров.', mood: 'proud', pulse: 'ch1_agafya' },
  g3_open: { text: 'Паромщик Савва сегодня не смотрит в глаза. Ой, не к добру. Расспроси его у причала.', mood: 'grumpy', pulse: 'ch1_savva' },
  g3_enter: { text: 'Зеркальный пруд — за деревней, на северо-востоке. Глянь на лодку Саввы у камышей.', mood: 'proud' },
  g3_free: { text: GL.glade_3?.freeHint, mood: 'proud', pulse: 'g3b_reflection' },
  g3_guard: { text: 'Хозяйка пруда. Мокрая, злая и, говорят, сторожит Лёд. Огонь она не любит.', mood: 'alarm', pulse: 'guard_3' },
  g3_ice: { text: GL.glade_3?.iceReturn?.text, mood: 'proud', pulse: 'hot_spring_1' },
  g3_verdict: { text: 'Три улики. Книга → «Дела»: какая фраза Саввы — ложь?', mood: 'proud' },
  g3_close: { text: 'Капли правды — в котле. Свари и неси Савве. Посмотрим, что он «проспал».', mood: 'laugh', pulse: 'ch1_savva' },
  g4_open: { text: 'Гордей у колодца плюётся: вода горчит. Сходи — он с утра злой, но не кусается.', mood: 'grumpy', pulse: 'ch1_gordey' },
  g4_enter: { text: 'Старая мельница — вниз по реке, на юг. Савва сказал: в её окне горел свет. Ясна там?', mood: 'alarm' },
  g4_free: { text: GL.glade_4?.freeHint, mood: 'proud', pulse: 'g4b_cage' },
  g4_guard: { text: 'Жадный Мельник у плотины. Мелет сны в золотую муку. Отряд — в «Сборы», и не жадничай с зельями.', mood: 'alarm', pulse: 'guard_4' },
  g4_letter: { text: 'У колеса что-то белеет… Это почерк Ясны!', mood: 'alarm', pulse: 'yasna_letter' },
  g4_verdict: { text: 'Последнее дело. Книга → «Дела»: кто испортил колодец?', mood: 'proud' },
  g4_close: { text: 'Очищающий отвар — в котле. Свари и вылей в деревенский колодец.', mood: 'proud', pulse: 'village_well' },
  ch1_scroll: { text: 'Бумажная птица! С печатью Ведьмина Града. Ко мне таких не прилетает.', mood: 'laugh', pulse: 'mirra_scroll' },
};

/** Первый раз на участке — строка (Мельница: мука падает как снег). */
export const ZONE_FIRST_LINES = {
  glade_4_a: GL.glade_4?.enter,
};

/** Силы, которые дают стражи: строка кота после окна «Новая сила» (Телекинез — строку говорит шаг g2_lift). */
export const POWER_LINES = {
  whirlwind: { text: 'Вихрь! Облако спор на Грибной тропе теперь сдуешь — за ним уступ с тайником.', mood: 'laugh', pulse: 'spore_ledge_2' },
};

/** Камень и плита: реплики до Телекинеза и после. */
export const SLAB_LINES = {
  stoneLocked: 'Камень прирос к корням гриба. Руками не сдвинуть — тут нужна сила посерьёзнее.',
  stoneGuard: 'Сначала Медведь. Пока он тут хозяйничает, камень не поддастся.',
  stoneLifted: 'Путь к Сердцу свободен. Положи ладонь на гриб.',
  slabLocked: 'Плита с рунами. Тяжёлая — нужен Телекинез. Его сторожит страж Грибной тропы.',
  slabLifted: 'Тайник Ясны! Она прятала тут запас на чёрный день. День, кажется, наступил.',
  heartStone: 'К Сердцу не подойти: камень привалил корни. Подними его Телекинезом.',
};

/** Колодец деревни: что говорит кот на каждом шаге дела №4. */
export const WELL_LINES = {
  bitter: 'Колодец Светлого Брода. Вода горчит. Пить не советую — я пробовал.',
  verdict: 'Сначала реши, кто испортил воду: Книга → «Дела».',
  potion: 'Нужен Очищающий отвар. Котёл в Хижине — у печи.',
  clean: 'Вода сладкая. Даже я бы попил. Если бы пил воду.',
};

/** Письмо Ясны у колеса мельницы (story.json gladeLines.glade_4.letter). */
export const YASNA_LETTER = {
  title: 'Письмо Ясны',
  text: GL.glade_4?.letter || 'Не ищи меня. Ткач идёт за тем, кто не спит. Береги кота.',
  sign: '— Я.',
  after: GL.glade_4?.letterAfter,
};

/** Свиток Мирры: приглашение в Ведьмин Град (Мирра — подруга юности Ясны, хранит её письма). */
export const MIRRA_SCROLL = {
  title: 'Свиток из Ведьмина Града',
  from: 'Мирра, старшая ведьма Ведьмина Града',
  text: [
    '{Ведьма|Колдун} из Хижины Ясны, здравствуй.',
    'Слух о Заречье дошёл и до нас: четыре Сердца бьются, Мельник повержен. '
      + (GL.glade_4?.mirra?.text || 'Кто одолел Мельника — тому место в Круге ведьм.'),
    'Мы с Ясной дружили, когда были моложе тебя. Её письма до сих пор у меня. Думаю, тебе пора их прочесть.',
    'Приходи. Дорогу покажет птица.',
  ],
  sign: '— Мирра',
};

/** Экран конца главы. */
export const CHAPTER_END = {
  title: 'Глава I «Иней» пройдена',
  lines: [
    'Ясна жива — и ушла сама. Ткач идёт за тем, кто не спит.',
    'Ведьмин Град ждёт: глава II — скоро. А пока Заречье твоё — Башня снов, Охота, Разломы и Оранжерея.',
  ],
  cat: 'Я горжусь. Немножко. Не говори никому.',
};

/** Цели шагов для журнала, кольца и «Показать путь»: story.json id → id предметов мира. */
export const GLADE_STORY_TARGETS = {
  g2_open: ['ch1_agafya'],
  g2_enter: ['frost_glade_2', 'clue_basket_tracks'],
  g2_free: ['g2b_amber'],
  g2_spores: ['clue_spore_trail'],
  g2_seal: ['clue_seal_mushroom'],
  g2_guard: ['guard_2'],
  g2_lift: ['g2c_stone'],
  g2_ritual: ['g2c_heart'],
  g2_slab: ['g1_slab'],
  g2_verdict: [],
  g2_close: ['ch1_agafya'],
  g3_open: ['ch1_savva'],
  g3_enter: ['frost_glade_3', 'clue_boat_knot'],
  g3_free: ['g3b_reflection'],
  g3_boat: ['clue_night_boat'],
  g3_flour: ['clue_golden_flour'],
  g3_guard: ['guard_3'],
  g3_ritual: ['g3c_heart'],
  g3_ice: ['hot_spring_1'],
  g3_verdict: [],
  g3_close: ['ch1_savva'],
  g4_open: ['ch1_gordey'],
  g4_enter: ['frost_glade_4', 'clue_torn_sacks'],
  g4_free: ['g4b_cage'],
  g4_ledger: ['clue_miller_ledger'],
  g4_seal: ['clue_seal_wheel'],
  g4_guard: ['guard_4'],
  g4_choice: ['g4c_heart'],
  g4_ritual: ['g4c_heart'],
  g4_letter: ['yasna_letter'],
  g4_verdict: [],
  g4_close: ['village_well'],
  ch1_scroll: ['mirra_scroll'],
};

/** Подсказки журнала («Подробнее → Советы») к шагам полян 2–4. */
export const GLADE_STEP_HINTS = {
  g2_open: 'Изба Агафьи — в южной части Светлого Брода, у огорода.',
  g2_enter: 'Грибная тропа — к северу от деревни, за растаявшей стеной инея. Корзина — на первом участке, её следы видны во Взгляде.',
  g2_free: 'Лиса застыла в янтарной капле на втором участке тропы. Подойди и нажми Огонь.',
  g2_spores: 'Дорожка из спор — на втором участке, её видно только во Взгляде.',
  g2_seal: 'Печать на грибе-великане — на третьем участке, в Медвежьей берлоге. Нажми «Взгляд» рядом.',
  g2_guard: 'Смоляной Медведь ждёт в глубине берлоги. Перед боем подними отряд в Книге.',
  g2_lift: 'Камень лежит у корней гриба-великана. Подойди — кнопка Телекинеза поднимет его.',
  g2_ritual: 'Гриб-великан — Сердце тропы — в Медвежьей берлоге. Положи ладонь — ритуал пробуждения.',
  g2_slab: 'Плита с рунами — на первом участке Светлячковой опушки, справа от входа. С карты края можно перенестись к фонарю опушки.',
  g2_verdict: 'Открой Книгу → «Дела»: три улики собраны — выбери виновника.',
  g2_close: 'Настой прозрения: в котле Хижины (лунная трава, рунная пыль). Агафья — у своей избы в деревне.',
  g3_open: 'Савва — у причала, на юго-востоке деревни.',
  g3_enter: 'Зеркальный пруд — к северо-востоку от деревни, за растаявшей стеной инея. Лодка — у камышей на первом участке.',
  g3_free: 'Сова видна только в отражении: на втором участке нажми «Взгляд» у воды.',
  g3_boat: 'Ночная лодка — в отражении на втором участке. Взгляд её покажет.',
  g3_flour: 'Ивовый остров — третий участок. Золотая мука блестит у ивы.',
  g3_guard: 'Хозяйка пруда — на третьем участке. Огонь против её воды хорош.',
  g3_ritual: 'Старая ива — Сердце пруда — у самой воды, рядом с логовом Хозяйки.',
  g3_ice: 'Горячий ключ — на втором участке Светлячковой опушки, у старого дуба. Нажми Лёд.',
  g3_verdict: 'Открой Книгу → «Дела»: найди ложь Саввы.',
  g3_close: 'Капли правды: в котле (светящиеся грибы, смола). Савва — у причала.',
  g4_open: 'Гордей — у своего амбара, на юго-востоке деревни.',
  g4_enter: 'Старая мельница — к югу от деревни, за стеной инея у реки. Мучной след — на первом участке.',
  g4_free: 'Ворон в ледяной клетке — на втором участке, во дворе мельницы. Лёд ломает лёд.',
  g4_ledger: 'Книга Мельника — во дворе мельницы, видна во Взгляде.',
  g4_seal: 'Печать на колесе — на третьем участке, у плотины.',
  g4_guard: 'Жадный Мельник — у плотины. Перед боем загляни в «Сборы» и возьми зелья.',
  g4_choice: 'После боя у колеса решается судьба кошмара мельницы.',
  g4_ritual: 'Мельничное колесо — Сердце мельницы. Поверни его назад — ритуал пробуждения.',
  g4_letter: 'Письмо лежит у колеса мельницы.',
  g4_verdict: 'Открой Книгу → «Дела»: кто испортил колодец?',
  g4_close: 'Очищающий отвар: в котле (серебряная роса, мельничная пыльца, рунная пыль). Колодец — посреди деревни.',
  ch1_scroll: 'Бумажная птица села у колодца деревни.',
};

// ------------------------------------------------------------------------------------------------ состояние
const flag = (g, f) => !!g?.data?.story?.flags?.[f];
const caseDone = (g, id) => (g?.data?.casesCompleted || []).includes(id);
const CASE_ORDER = ['case_hearth_ember', ...(storyConfig.moreCases || []).map((c) => c.id)];
const caseDef = (id) => (storyConfig.moreCases || []).find((c) => c.id === id) || null;

/** Что сейчас с предметом сюжета полян 2–4: { show, active, done }. */
export function gladeStoryView(g, id) {
  switch (id) {
    case 'g2c_stone': return { show: true, active: !flag(g, 'g2_stone_lifted'), done: flag(g, 'g2_stone_lifted') };
    case 'g1_slab': return { show: true, active: !flag(g, 'slab_glade_1'), done: flag(g, 'slab_glade_1') };
    case 'yasna_letter': { const on = flag(g, 'ritual_glade_4') && !flag(g, 'yasna_letter'); return { show: on, active: on, done: flag(g, 'yasna_letter') }; }
    case 'village_well': return { show: true, active: true, done: caseDone(g, 'case_poisoned_well') };
    case 'mirra_scroll': { const on = caseDone(g, 'case_poisoned_well') && flag(g, 'yasna_letter') && !flag(g, 'chapter_done'); return { show: on, active: on, done: flag(g, 'chapter_done') }; }
    default: return { show: true, active: true, done: false };
  }
}

/**
 * Разговор с жителем о его деле: open — житель расскажет о беде (прошлое дело закрыто), close — можно отдать зелье дела,
 * wait — дело идёт, done — закрыто, null — жителю пока нечего сказать о деле (говорит свои строки).
 */
export function caseTalk(g, who) {
  const op = CASE_OPENERS[who];
  if (!op || !g?.data) return null;
  const c = caseDef(op.caseId);
  if (!c) return null;
  if (caseDone(g, c.id)) return 'done';
  if (!flag(g, `case_${c.no}_opened`)) {
    const prev = CASE_ORDER[CASE_ORDER.indexOf(c.id) - 1];
    return prev && caseDone(g, prev) ? 'open' : null;
  }
  const verdict = flag(g, `verdict_${c.id}`);
  if (c.closeAt === who && verdict && (g.itemQty?.(c.potion) || 0) > 0) return 'close';
  return 'wait';
}

/** Спасибо жителя после его дела. */
export const CASE_THANKS = {
  agafya: 'Грибы — твои. Белки, кстати, извинились. Хоть и не они.',
  savva: 'Перевоз снова ходит. Тебе — даром. И правду — тоже даром.',
  gordey: 'Вода сладкая! Мелю теперь только муку. Честное мельничное.',
};
