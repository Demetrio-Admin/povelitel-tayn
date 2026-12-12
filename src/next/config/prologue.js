// Новая версия, этап 8 — пролог и Поляна 1 в мире (дизайн объединённой игры, разделы 5 и 10.1–10.2).
//
// Сессия 1 (~40 минут): ночь и голос Ясны → кот будит героя → Барсук в терне у крыльца (Огонь) → Куст-воришка (первый
// бой) → чужая печать на двери (Взгляд) → Лунный колодец и Селена (один зверь из трёх) → Книга оживает (рецепт) →
// две лунные травы → первая варка → Тихон стучит в калитку («Третью ночь гаснет печь») → печь Тихона в деревне (первая
// улика) → корни → Поляна 1, участки а и б (кокон Ежа, печать на камне) → дома: «Ложись. Сегодня ночью тебе приснится
// что-то важное». Сессия 2: сон Ясны → Матушка-Терновница → ритуал у Сердца → выбор виновника в Книге → уголёк в печь.
//
// Шаги и флаги — движок сцен прототипа (config/chapter1/story.json, game/systems/story.js): каждый шаг закрывает
// действие gameState.act. Здесь только данные и чистые функции: предметы пролога в мире, реплики, цели шагов.
// Без Phaser и DOM: читают сцена мира, журнал, наведение и тесты.

import storyConfig from '../../../config/chapter1/story.json' with { type: 'json' };
import { GLADE_STORY_TARGETS } from './chapter1.finale.js';

/** Порог, у которого стоит Хижина: дверь в северной стене дома (стены — world.layout.js, дом x 640–1160, y 4880–5300). */
export const PORCH = { x: 900, y: 4878 };
/** Где героиня просыпается: у кровати. */
export const WAKE_POINT = { x: 800, y: 5190 };

/**
 * Предметы пролога в мире (вид ch1_story, objects/StoryObjects.js). role — что это; step — флаг шага варки.
 * Видимость и доступность считает сам объект по хранилищу отряда (prologueView ниже).
 */
export const PROLOGUE_OBJECTS = [
  // П3: Барсук попал в заколдованный терн у крыльца — терн жжёт Огонь
  { id: 'porch_badger', kind: 'ch1_story', role: 'badger', x: 772, y: 4812, texture: 'prop_bramble_cursed', size: [128, 121],
    collide: { w: 90, h: 26 }, radius: 150, hint: 'Барсук в терновнике' },
  // П4: Куст-воришка выскакивает из кустов (первый бой — учебный бой отряда)
  { id: 'porch_briar', kind: 'ch1_story', role: 'briar', x: 1012, y: 4772, texture: 'enemy_briar_idle', size: [118, 108],
    radius: 170, hint: 'Куст-воришка' },
  // П5: чужая печать на пороге — видна во «Взгляде»
  { id: 'porch_seal', kind: 'ch1_story', role: 'seal', x: PORCH.x, y: PORCH.y - 14, texture: 'prop_alien_seal', size: [86, 69],
    radius: 150, flat: true, hint: 'Чужая печать' },
  // П8: две лунные травы у забора для первой варки
  { id: 'brew_herb_1', kind: 'ch1_story', role: 'herb', x: 318, y: 4702, texture: 'node_lunar_herb', size: [58, 62], radius: 110, hint: 'Лунная трава' },
  { id: 'brew_herb_2', kind: 'ch1_story', role: 'herb', x: 1498, y: 4560, texture: 'node_lunar_herb', size: [58, 62], radius: 110, hint: 'Лунная трава' },
  // П9: Тихон стучит в калитку двора (живая изгородь x 1700–1800, проход y 4330–4760)
  { id: 'yard_tikhon', kind: 'ch1_story', role: 'gate', x: 1748, y: 4600, texture: 'ch1_npc_tikhon', size: [79, 118], radius: 170, hint: 'Калитка' },
  // В1 и финал дела: печь Тихона в пекарне Светлого Брода — холодная, с инеем внутри; уголёк Терновницы зажжёт её снова
  { id: 'village_oven', kind: 'ch1_story', role: 'oven', x: 2236, y: 4566, texture: 'prop_baker_hearth', size: [92, 120],
    collide: { w: 70, h: 24 }, radius: 160, hint: 'Печь Тихона' },
];

/** Предметы, которых не видно до конца пролога (не мешают «одному новому за раз»): жители двора, травы, камни, тайник. */
export const AFTER_PROLOGUE = ['npc_veda', 'npc_goran', 'herb_g1', 'herb_g2', 'herb_g3', 'moon_plant', 'glade_rock', 'glade_cache'];
/**
 * Мирра в главе 1 — только свиток (раздел 3): лично она — во второй главе, в Ведьмином Граде (этап 14). Этап 11: в Хижине
 * она не появляется и после свитка — её событие ch2_start ставит глава 2.
 */
export const MIRRA_AFTER = 'ch2_start';

const flag = (g, f) => !!g?.data?.story?.flags?.[f];
const step = (g) => g?.data?.onboardingStep || 0;

/** Пролог пройден (Тихон постучал): открываются деревня, карта края, тропа на Поляну 1. */
export const prologueDone = (g) => flag(g, 'tikhon_knocked');

/** Карта открыта: пролог пройден или глава 1 пройдена в старом лесу (сохранения первой версии). */
export const mapOpen = (g, world) => prologueDone(g) || !!world?.hasEvent?.('chapter_1_complete') || !!world?.hasEvent?.('ch2_start');

/**
 * Что сейчас с предметом пролога: { show, active } — виден ли и можно ли его коснуться.
 * Порядок строгий: следующий предмет появляется, когда закрыт прошлый шаг.
 */
export function prologueView(g, id) {
  const ob = step(g);
  switch (id) {
    case 'porch_badger': return { show: ob < 1, active: ob < 1 };
    case 'porch_briar': return { show: ob === 1, active: ob === 1 };
    case 'porch_seal': return { show: ob >= 2, active: ob === 2 };
    case 'brew_herb_1':
    case 'brew_herb_2': {
      const need = brewNext(g) === 'need_herbs';
      return { show: need, active: need };
    }
    case 'yard_tikhon': return { show: flag(g, 'brew_done') && !flag(g, 'tikhon_knocked'), active: flag(g, 'brew_done') && !flag(g, 'tikhon_knocked') };
    case 'village_oven': return { show: true, active: prologueDone(g) };
    default: return { show: true, active: true };
  }
}

/** Для рецепта важна сама трава в сумке и сундуке. После списания шаг закрыт навсегда. */
export const brewHasHerbs = (g) => flag(g, 'brew_herbs_in') || flag(g, 'brew_done')
  || (g?.itemQty?.('lunar_herb') ?? g?.data?.inventory?.lunar_herb ?? 0) >= storyConfig.brew.recipe.lunar_herb;

/** Первая варка в Котле: следующий шаг или null (до Книги и после варки котёл — обычный котёл). */
export function brewNext(g) {
  if (!flag(g, 'book_opened') || flag(g, 'brew_done')) return null;
  if (!brewHasHerbs(g)) return 'need_herbs';
  for (const s of ['brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done']) if (!flag(g, s)) return s;
  return null;
}
/** Кнопка котла на каждом шаге варки — одно действие на касание. */
export const BREW_LABEL = { brew_cauldron: 'Разжечь', brew_herbs_in: 'Травы в котёл', brew_stirred: 'Помешать', brew_done: 'Разлить' };

/** Котёл и Книга в доме под инеем, пока до них не дошёл сюжет (новая игра; старое сохранение их уже отогрело). */
export const bookFrozen = (g) => !!g?.data?.story && !flag(g, 'well_chosen') && !flag(g, 'book_opened');
export const cauldronFrozen = (g) => !!g?.data?.story && !flag(g, 'book_opened') && !flag(g, 'brew_done');

/** Печь Тихона: cold — холодная (иней внутри), clue — улика найдена, lit — уголёк вернули (дело закрыто). */
export function ovenState(g) {
  if ((g?.data?.casesCompleted || []).includes(storyConfig.case.id)) return 'lit';
  return (g?.data?.story?.clues || []).includes('clue_frost_in_oven') ? 'clue' : 'cold';
}

/** Конец первой сессии: Поляна 1 исследована (кокон открыт, второй участок пройден) — кот зовёт спать. */
export const sessionEndDue = (g, visitedB) => !flag(g, 'session_end_line') && !!g?.data?.units?.fam_hedgehog?.unlocked && !!visitedB
  && !(g?.data?.worldState?.masteredGlades || []).includes('glade_1');

/** Реплики пролога (кот — Варфоломей; mood — его портрет). Пары { witch, warlock } — для двух форм героя. */
export const PROLOGUE_LINES = {
  yasna: 'Пей до дна, {родная|родной}. Завтра будет долгим.',
  title: 'Глава I «Иней»',
  wake: 'Ясны нет. Печь горит, а пол в инее… Слышишь скулёж за дверью?',
  badger: 'Шипы всё туже… Согрей их Огнём, пока Барсук не замёрз!',
  afterFight: 'Мотылёк исчез прямо на пороге… Что там увидит твой Взгляд?',
  fightAgain: 'Ещё раз! Барсук сбивает — ты бьёшь. Куст никуда не делся.',
  seal: 'Печать изнутри… Если Ясна ушла, кто тогда запер дом?',
  wellPick: 'Ещё один рот. А сметаны не прибавилось.',
  book: 'Книга Ясны светится. Сама открылась — значит, пора.',
  bookFrozen: 'Страницы смёрзлись… На обложке отпечаток крыла.',
  herbs: 'Мало травы? У забора есть ещё. Посмотри, где мерцают листья.',
  cauldronFrozen: 'Котёл замёрз. Ясна всегда начинала с Книги.',
  brew: 'У Ясны в книге пятно от этого отвара. Оно до сих пор тёплое!',
  brewDone: 'Отвар тепла! Растапливает лёд и коконы. Береги склянку.',
  knock: 'Слышишь? В калитку стучат. Я не открываю — у меня лапки.',
  gateAnswered: 'Деревня — за калиткой, на восток. Пекарня — первая справа. Загляни в печь.',
  oven: 'Иней. В горячей печи. Так не бывает — если только кто-то не принёс его нарочно.',
  ovenLocked: 'Печь Тихона. Холодная.',
  roots: 'Корни подождут. Сначала разберись дома — я знаю, с чего начать.',
  village: 'Светлый Брод. Тихо, как в погребе. Пекарня — вон та, с трубой.',
  emberNeed: 'Огонь у Терновницы в чаще. Забери уголёк — и назад, к печи.',
  verdictNeed: 'Сначала реши в Книге, кто украл огонь. Закладка «Дела».',
  ovenLit: storyConfig.glade1Lines.ovenLit,
  weaver: storyConfig.glade1Lines.weaver,
  sessionEnd: storyConfig.sessionEndLine,
  bed: 'Ложись. Я посторожу. Сегодня — я.',
  morning: 'Доброе утро. Ты во сне звал{а|} Ясну. Пошли — Терновница сама себя не одолеет.',
};

/** Строка в форме героя: { witch, warlock } или «{а|}» внутри строки. */
export function lineOf(text, gender = 'witch') {
  if (text && typeof text === 'object') return text[gender] || text.witch || '';
  return String(text || '').replace(/\{([^|{}]*)\|([^|{}]*)\}/g, (_, w, m) => (gender === 'warlock' ? m : w));
}

/** Сон первой ночи: первая страница ленты снов (config/dreams.json), подпись — голос Ясны. */
export const FIRST_NIGHT = { hint: 'Коснись, чтобы проснуться' };

/** Цели шагов для журнала и наведения: story.json id → id предметов мира. */
export const STORY_TARGETS = {
  p3_badger: ['porch_badger'],
  p4_fight: ['porch_briar'],
  p5_seal: ['porch_seal'],
  p7_well: ['hub_well'],
  p8_book: ['magic_book'],
  p8_herbs: ['brew_herb_1', 'brew_herb_2'],
  p8_brew: ['house_cauldron'],
  p9_tikhon: ['yard_tikhon'],
  v1_village: ['village_oven'],
  g1_cocoon: ['g1a_cocoon'],
  g1_seal: ['seal_glade_1'],
  g1_tracks: ['clue_thorns_soot'],
  g1_guard: ['guard_1'],
  g1_ritual: ['g1b_heart'],
  g1_oven: ['village_oven'],
  // этап 11: поляны 2–4 и финал (дело №2 зовёт кот после лестницы открытий — его кольцо ставит режиссёр полян)
  ...Object.fromEntries(Object.entries(GLADE_STORY_TARGETS).filter(([id]) => id !== 'g2_open')),
};
