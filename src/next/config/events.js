// Event keys прототипа (First Location Blueprint v0.1 §16) и цепочка задач для quest panel.
import { chapterWorld, chapterGame } from '../game/chapterLink.js';
import { GLADE_IDS } from './chapter1.plan.js';
import { gladeTitle, guardOf } from './chapter1.content.js';
import storyConfig from '../../../config/chapter1/story.json' with { type: 'json' };
import { LADDER } from './ladder.js';

export const EV = {
  UNLOCK_TELEKINESIS_1: 'unlock_telekinesis_1',
  FIRST_WORLD_INTERACTION: 'first_world_interaction',
  FIRE_REQUIRED_01: 'fire_required_01',
  COMBAT_INTRO_01: 'combat_intro_01',
  LUNAR_QUEST_START: 'lunar_quest_start',
  LUNAR_QUEST_COMPLETE: 'lunar_quest_complete',
  TELEKINESIS_2_START: 'telekinesis_2_start',
  TELEKINESIS_2_COMPLETE: 'telekinesis_2_complete',
  HEAVY_PATH_OPEN: 'heavy_path_open',
  UNLOCK_FIRE_1: 'unlock_fire_1',
  FIRE_GATE_OPEN: 'fire_gate_open',
  FOREST_GUARDIAN_01: 'forest_guardian_01',
  GUARDIAN_DEFEATED: 'guardian_defeated',
  SEAL_REQUIRED_01: 'seal_required_01',
  PROTOTYPE_COMPLETE: 'prototype_complete',
  // адаптация: дополнительный ключ для маленького врага у огонька C
  LUNAR_GUARD_01: 'lunar_guard_01',
  HEAVY_BLOCKED_01: 'heavy_blocked_01',
  // v0.8
  MIRRA_TAUGHT_ALCHEMY: 'mirra_taught_alchemy',
  HUNTER_THREAT_01: 'hunter_threat_01',
  // v0.10.0 — первая глава «Лес, который забыл нас» (карта ключей — README, раздел «Состояния главы»)
  FIRST_CRAFT_COMPLETE: 'first_craft_complete',
  LUNAR_WICK_CRAFTED: 'lunar_wick_crafted',
  REVEALING_COMPOUND_CRAFTED: 'revealing_compound_crafted',
  GATE_MARKS_REVEALED: 'gate_marks_revealed',
  UNLOCK_SEAL_1: 'unlock_seal_1',
  SEAL_TRAINING_COMPLETE: 'seal_training_complete',
  ANCIENT_GATE_OPEN: 'ancient_gate_open',
  CHAPTER_TRIAL_DEFEATED: 'chapter_trial_defeated',
  RESTORATION_BUNDLE_CRAFTED: 'restoration_bundle_crafted',
  CHAPTER_1_COMPLETE: 'chapter_1_complete',
  // v0.20.0 — глава II «Город под инеем», квесты 1–5 (docs/design/chapter-2-quests-v0.1.md)
  CH2_START: 'ch2_start',
  CH2_CITY_ARRIVED: 'ch2_city_arrived',
  CH2_PLAZA_CLEARED: 'ch2_plaza_cleared',
  CH2_MET_ILARIA: 'ch2_met_ilaria',
  CH2_TRACE_ASTRAL: 'ch2_trace_astral',
  CH2_TRACE_DEBRIS: 'ch2_trace_debris',
  CH2_TRACE_FOUND: 'ch2_trace_found',
  CH2_ARCHIVE_READ: 'ch2_archive_read',
  CH2_MET_SEVERIN: 'ch2_met_severin',
  CITY_MERCHANT_OPEN: 'city_merchant_open',
};

// Финальная запись главы (журнал, HUD, финальное окно)
export const CHAPTER_1_FINAL = 'Край пробуждён: все четыре Сердца бьются. След беды ведёт в город';

// Шаги маршрута. Текущая цель = первый невыполненный шаг.
// done(state) — чистая функция от GameState, без ссылок на сцены.
// v0.10.0: craft — сюжетный рецепт шага (журнал показывает его состав и где взять недостающее),
// use — сюжетный предмет, который шаг просит применить (журнал показывает, есть ли он в сумке).
const has = (s, k) => s.hasEvent(k);
const WH_GUARDS = ['wh_collector_1', 'wh_collector_2', 'wh_elite'];   // v0.21.0: сборщики на складах (квест 6)
const LAB_FIGHTS = ['ch2_vol_1', 'ch2_vol_2', 'ch2_lab_construct'];      // v0.22.0: лаборатория (квест 12)
const FINAL_ROUTE = ['ch2_fin_tk', 'ch2_fin_fire', 'ch2_fin_ice', 'ch2_fin_seal'];   // v0.22.0: экзамен по четырём дарам (квест 15)
const RAVINE = ['ch3_ravine_1', 'ch3_ravine_2'];                                   // v0.38.0: глава III
const JARS = ['ch3_jar_bird', 'ch3_jar_fox'];
const NEEDLES = ['ch3_needle_1', 'ch3_needle_2', 'ch3_needle_3'];
const LOCKS = ['ch3_lock_wall', 'ch3_lock_bridge', 'ch3_lock_sapling', 'ch3_lock_ward'];
// этап 7: глава 1 — стражи и Сердца полян живут в хранилище отряда (game/chapterLink.js)
const gladeMastered = g => (chapterWorld().masteredGlades || []).includes(g);
const gladeAwake = g => (chapterWorld().awakenedGlades || []).includes(g);
const ch1Passed = s => has(s, EV.CHAPTER_1_COMPLETE) || has(s, EV.CH2_START);
// этап 8: шаги пролога и Поляны 1 до возвращения уголька (дальше — поляны 2–4 этапа 7); «Кем ты будешь?» — выбор в меню
const STORY_STEPS_CH1 = storyConfig.steps.slice(0, storyConfig.steps.findIndex((st) => st.id === 'g1_oven') + 1).filter((st) => st.id !== 'p6_hero');
const storyStepDone = (st) => !!chapterGame()?._stepDone?.(st);
const storyFlagOn = (f) => !!chapterGame()?.data?.story?.flags?.[f];
const storyClues = () => chapterGame()?.data?.story?.clues || [];
/** Цели прототипа, которые в мире звучат иначе (Книга лежит в Хижине, печать — на пороге). */
const STORY_TEXT = {
  p5_seal: 'На пороге чужая печать — посмотри Взглядом',
  p8_book: 'Книга Ясны светится — открой её в Хижине',
};
const STORY_PROGRESS = {
  p8_herbs: () => `${['brew_herb_1', 'brew_herb_2'].filter(storyFlagOn).length}/2`,
};
/** Шаг журнала ступени лестницы: l1_powers, l2_hunt… */
export const ladderStepId = (r) => `l${r.no}_${r.id}`;
export const STORY_CLUE_IDS = storyConfig.case.clues;
export const storyCluesFound = () => STORY_CLUE_IDS.filter((c) => storyClues().includes(c)).length;
export const QUEST_STEPS = [
  // Новая версия, этап 8: пролог и Поляна 1 — шаги движка сцен прототипа (config/chapter1/story.json), их закрывают
  // действия хранилища отряда. Шаг «Кем ты будешь?» закрыт выбором героя в меню. После деревни — корни у двора.
  ...STORY_STEPS_CH1.flatMap((st) => [
    { id: st.id, text: STORY_TEXT[st.id] || st.goal, story: true, progress: STORY_PROGRESS[st.id], done: s => storyStepDone(st) || ch1Passed(s) },
    ...(st.id === 'v1_village' ? [{ id: 'roots', text: 'Сожги Огнём чёрные корни за двором — тропа на Светлячковую опушку',
      done: s => has(s, EV.FIRE_GATE_OPEN) || ch1Passed(s) }] : []),
  ]),
  // Этап 9: лестница открытий после Поляны 1 (раздел 10.3) — одно новое за раз: «Силы», Охота, огород, Лавка Фрола, просьбы
  ...LADDER.map((r) => ({ id: ladderStepId(r), text: r.goal, ladder: r.id,
    done: s => !!chapterGame()?.ladderDone?.(r.id) || !!chapterGame()?.ladder?.legacy || ch1Passed(s) })),
  // Этап 7: поляны 2–4 — страж и Сердце (сюжет полян 2–4 — этап 11)
  ...GLADE_IDS.slice(1).flatMap((g, i) => [
    { id: `g${i + 2}_guard`, text: `${gladeTitle(g)}: одолей стража — ${guardOf(g).label}`, glade: g,
      done: s => gladeMastered(g) || ch1Passed(s) },
    { id: `g${i + 2}_heart`, text: `${gladeTitle(g)}: пробуди Сердце поляны`, glade: g,
      done: s => gladeAwake(g) || ch1Passed(s) },
  ]),
  // v0.20.0: финал главы I — пока герой не поговорил с Миррой о городе
  { id: 'end',      text: CHAPTER_1_FINAL, done: s => has(s, EV.CH2_START) },
  // ---- глава II «Город под инеем», квесты 1–5
  { id: 'ch2_road',    text: 'Дорога в большой мир: идите по восточной тропе в город', done: s => has(s, EV.CH2_CITY_ARRIVED) },
  { id: 'ch2_plaza',   text: 'Морозная вспышка на площади! Остановите инеевого зверька', done: s => has(s, EV.CH2_PLAZA_CLEARED) },
  { id: 'ch2_ilaria',  text: 'Поговорите с Иларией Восс у Архива', done: s => has(s, EV.CH2_MET_ILARIA) },
  { id: 'ch2_trace',   text: 'Осмотрите площадь: Астрал проявит иней, Телекинез уберёт ящик',
    progress: s => `${[EV.CH2_TRACE_ASTRAL, EV.CH2_TRACE_DEBRIS].filter(k => has(s, k)).length}/2`,
    done: s => (has(s, EV.CH2_TRACE_ASTRAL) && has(s, EV.CH2_TRACE_DEBRIS)) || has(s, EV.CH2_TRACE_FOUND) },
  { id: 'ch2_tell',    text: 'Расскажите Иларии о находках', done: s => has(s, EV.CH2_TRACE_FOUND) },
  { id: 'ch2_archive', text: 'В Архиве прочтите старый документ Астралом', done: s => has(s, EV.CH2_ARCHIVE_READ) },
  { id: 'ch2_severin', text: 'Найдите Северина Вейра в Обществе Преображения', done: s => has(s, EV.CH2_MET_SEVERIN) },
  // ---- v0.21.0: квесты 6–10
  { id: 'ch2_cargo_talk', text: 'Торговец Борис что-то потерял — расспросите его у лавки', done: s => has(s, 'ch2_cargo_start') },
  { id: 'ch2_warehouse',  text: 'Складской квартал: одолейте морозных сборщиков',
    progress: s => `${WH_GUARDS.filter(id => s.isEnemyDefeated(id)).length}/${WH_GUARDS.length}`,
    done: s => WH_GUARDS.every(id => s.isEnemyDefeated(id)) || has(s, 'ch2_cargo_found') },
  { id: 'ch2_cargo',      text: 'Найдите груз: Телекинез сдвинет ящики, Астрал прочтёт клеймо на оборудовании',
    progress: s => `${['ch2_cargo_found', 'ch2_serials_read'].filter(k => has(s, k)).length}/2`,
    done: s => (has(s, 'ch2_cargo_found') && has(s, 'ch2_serials_read')) || has(s, 'ch2_cargo_reported') },
  { id: 'ch2_cargo_tell', text: 'Расскажите Иларии о списанном оборудовании', done: s => has(s, 'ch2_cargo_reported') },
  { id: 'ch2_ask',        text: 'Спросите Северина, откуда на складах оборудование Общества', done: s => has(s, 'ch2_severin_asked') },
  { id: 'ch2_lab',        text: 'У дверей Общества — сбежавший зверь! Остановите его', done: s => has(s, 'ch2_lab_critter') },
  { id: 'ch2_wave',       text: 'Расскажите обо всём Иларии', done: s => has(s, 'ch2_frost_wave') },
  { id: 'ch2_quarter',    text: 'Волна холода! Растопите ледяную стену на пути в Замёрзший квартал', done: s => has(s, 'ch2_quarter_open') },
  { id: 'ch2_construct',  text: 'Замёрзший квартал: уберите ледяную конструкцию с улицы', done: s => has(s, 'ch2_construct_unstable') },
  { id: 'ch2_nerys',      text: 'Поговорите с незнакомкой в синем плаще', done: s => has(s, 'ch2_nerys_met') },
  { id: 'ch2_rescue',     text: 'Спасите жителей: обледеневшая дверь и завал над погребом',
    progress: s => `${['ch2_rescue_door', 'ch2_rescue_cellar'].filter(k => has(s, k)).length}/2`,
    done: s => (has(s, 'ch2_rescue_door') && has(s, 'ch2_rescue_cellar')) || has(s, 'ch2_rescue_done') },
  { id: 'ch2_rescue_tell', text: 'Вернитесь к Нэрис', done: s => has(s, 'ch2_rescue_done') },
  { id: 'ch2_warm',       text: 'Сварите Тёплый настой в котле Нэрис', craft: 'warm_potion', done: s => has(s, 'warm_potion_crafted') || has(s, 'unlock_ice_1') },
  { id: 'ch2_lesson',     text: 'Нэрис готова учить Льду — поговорите с ней', done: s => has(s, 'unlock_ice_1') },
  { id: 'ch2_water',      text: 'Поставьте Лёд в слот и заморозьте затопленный пролом в ограде', done: s => has(s, 'ch2_water_frozen') },
  { id: 'ch2_training',   text: 'Тренировка: одолейте инеевого зверька во дворе за оградой', done: s => has(s, 'ch2_training_done') },
  { id: 'ch2_trained',    text: 'Расскажите Нэрис о тренировке', done: s => has(s, 'ch2_ice_trained') },
  { id: 'ch2_choice',     text: 'Выберите три дара и пройдите в глубину квартала: два сборщика и Ледяной страж',
    progress: s => `${['ch2_deep_1', 'ch2_deep_2', 'ch2_ice_guardian_defeated'].filter(k => has(s, k)).length}/3`,
    done: s => ['ch2_deep_1', 'ch2_deep_2', 'ch2_ice_guardian_defeated'].every(k => has(s, k)) || has(s, 'ch2_quarter_cleared') },
  { id: 'ch2_choice_tell', text: 'Вернитесь к Нэрис', done: s => has(s, 'ch2_quarter_cleared') },
  // ---- v0.22.0: квесты 11–15
  { id: 'ch2_ice2',        text: 'Нэрис готова к следующему уроку — поговорите с ней', done: s => has(s, 'unlock_ice_2') },
  { id: 'ch2_brittle',     text: 'Хрупкость: одолейте два учебных конструкта во дворе квартала',
    progress: s => `${['ch2_brittle_1', 'ch2_brittle_2'].filter(k => has(s, k)).length}/2`,
    done: s => (has(s, 'ch2_brittle_1') && has(s, 'ch2_brittle_2')) || has(s, 'ch2_brittle_done') },
  { id: 'ch2_brittle_craft', text: 'Сварите Флакон хрупкости в котле Нэрис', craft: 'brittle_flask', done: s => has(s, 'brittle_flask_crafted') || has(s, 'ch2_brittle_done') },
  { id: 'ch2_brittle_tell', text: 'Покажите Нэрис, чему научились', done: s => has(s, 'ch2_brittle_done') },
  { id: 'ch2_lab_lead',    text: 'Илария что-то нашла — поговорите с ней', done: s => has(s, 'ch2_lab_found') },
  { id: 'ch2_lab_door',    text: 'Тайная лаборатория за западной стеной: успокойте печать на двери Льдом', done: s => has(s, 'ch2_lab_open') },
  { id: 'ch2_lab_fight',   text: 'Обезвредьте добровольцев, потерявших контроль, и конструкт',
    progress: s => `${LAB_FIGHTS.filter(k => has(s, k)).length}/${LAB_FIGHTS.length}`, done: s => LAB_FIGHTS.every(k => has(s, k)) },
  { id: 'ch2_stabilize',   text: 'Сварите два Стабилизирующих настоя и отдайте их Тихону', craft: 'stabilizing_potion', done: s => has(s, 'ch2_stabilized') },
  { id: 'ch2_lab_journal', text: 'Прочтите лабораторный журнал Астралом', done: s => has(s, 'ch2_lab_journal') },
  { id: 'ch2_lab_tell',    text: 'Расскажите Иларии, что было в лаборатории', done: s => has(s, 'ch2_lab_reported') },
  { id: 'ch2_confront',    text: 'Поговорите с Северином начистоту', done: s => has(s, 'ch2_severin_confronted') },
  { id: 'ch2_coven',       text: 'Дом Ковенов: найдите Ровену', done: s => has(s, 'ch2_coven_met') },
  { id: 'ch2_coven_tasks', text: 'Помогите Ковену: две нестабильные конструкции, Кристальный покров и 2 морозника',
    progress: s => `${['ch2_unstable_1', 'ch2_unstable_2', 'ch2_coven_supplies'].filter(k => has(s, k)).length}/3`,
    done: s => ['ch2_unstable_1', 'ch2_unstable_2', 'ch2_coven_supplies'].every(k => has(s, k)) || has(s, 'ch2_coven_ready') },
  { id: 'ch2_coven_tell',  text: 'Вернитесь к Ровене', done: s => has(s, 'ch2_coven_ready') },
  { id: 'ch2_final_go',    text: 'Илария зовёт — что-то случилось', done: s => has(s, 'ch2_final_start') },
  { id: 'ch2_final_route', text: 'Город во льду! Четыре преграды: Телекинез, Огонь, Лёд и Астрал (даров — три, меняйте)',
    progress: s => `${FINAL_ROUTE.filter(k => has(s, k)).length}/4`, done: s => FINAL_ROUTE.every(k => has(s, k)) || has(s, 'ch2_ice3') },
  { id: 'ch2_ice3',        text: 'Нэрис у Дуэльного зала: Лёд III и выбор ветки', done: s => has(s, 'ch2_ice3') },
  { id: 'ch2_boss',        text: 'Остановите Северина в Дуэльном зале', done: s => has(s, 'ch2_severin_defeated') },
  { id: 'ch2_letters',     text: 'Прочтите письма Северина Астралом', done: s => has(s, 'ch2_letters_read') },
  { id: 'ch2_epilogue',    text: 'Город оттаивает — поговорите с Иларией', done: s => has(s, 'ch2_epilogue') },
  { id: 'ch2_home',        text: 'Вернитесь домой, к Мирре', done: s => has(s, 'chapter_2_complete') },
  { id: 'ch2_next',    text: 'Глава II завершена. Дальше — поручения, Ковены и Магическая Дуэль', done: s => has(s, 'ch3_start') },
  // ---- v0.38.0: глава III «Безымянная роща» (docs/design/chapter-3-story-v0.1.md)
  { id: 'ch3_call',      text: 'Мирра хочет поговорить', done: s => has(s, 'ch3_start') },
  { id: 'ch3_ilaria',    text: 'Илария в Архиве: что ещё было в письмах Северина?', done: s => has(s, 'ch3_ilaria_talk') },
  { id: 'ch3_severin',   text: 'Северин разбирает бумаги в Архиве: спросите его о Садовнице', done: s => has(s, 'ch3_severin_talk') },
  { id: 'ch3_leaf',      text: 'Прочтите Астралом стеклянный лист из последнего письма', done: s => has(s, 'ch3_leaf_read') },
  { id: 'ch3_road',      text: 'Безымянная роща появилась на карте мира: идите в Сухую балку', done: s => has(s, 'ch3_grove_arrived') },
  { id: 'ch3_nerys',     text: 'В балке разбила лагерь Нэрис — поговорите с ней', done: s => has(s, 'ch3_nerys_met') },
  { id: 'ch3_ravine',    text: 'Сухая балка: два стеклянных горностая',
    progress: s => `${RAVINE.filter(k => has(s, k)).length}/2`, done: s => RAVINE.every(k => has(s, k)) },
  { id: 'ch3_nameless',  text: 'Серебряная тень на Стеклянной опушке — поговорите с ней', done: s => has(s, 'ch3_nameless_met') },
  { id: 'ch3_echo1',     text: 'Эхо у ручья: прочтите его Астралом', done: s => has(s, 'ch3_echo_stream') },
  { id: 'ch3_draught',   text: 'Сварите Отвар памяти: 2 искры памяти, ивовая кора и стеклянный лист', craft: 'memory_draught',
    done: s => has(s, 'memory_draught_crafted') || has(s, 'ch3_name_stream') },
  { id: 'ch3_name1',     text: 'Верните ручью имя: поговорите с Безымянной', done: s => has(s, 'ch3_name_stream') },
  { id: 'ch3_dam',       text: 'Ручей вспомнил себя: растопите Огнём стеклянную плотину у брода', done: s => has(s, 'ch3_dam_open') },
  { id: 'ch3_jars',      text: 'Сад под колпаками: освободите Огнём малиновку и лисёнка',
    progress: s => `${JARS.filter(k => has(s, k)).length}/2`, done: s => JARS.every(k => has(s, k)) || has(s, 'ch3_iva_met') },
  { id: 'ch3_iva',       text: 'Хозяйка сада — поговорите с Ивой', done: s => has(s, 'ch3_iva_met') },
  { id: 'ch3_echo2',     text: 'Эхо у корней старой ивы: прочтите его Астралом', done: s => has(s, 'ch3_echo_willow') },
  { id: 'ch3_draught2',  text: 'Сварите второй Отвар памяти — в остывшем котле Ивы', craft: 'memory_draught',
    done: s => s.item('memory_draught') > 0 || has(s, 'ch3_name_willow') },
  { id: 'ch3_name2',     text: 'Назовите старую иву: поговорите с Безымянной у корней', done: s => has(s, 'ch3_name_willow') },
  { id: 'ch3_roots',     text: 'Ракита вспомнила себя: отогрейте Огнём её стеклянные корни', done: s => has(s, 'ch3_roots_open') },
  { id: 'ch3_needles',   text: 'Игольники Ивы тянут из рощи последнее: остановите всех троих',
    progress: s => `${NEEDLES.filter(k => has(s, k)).length}/3`, done: s => NEEDLES.every(k => has(s, k)) },
  { id: 'ch3_mirra',     text: 'В рощу пришла Мирра — поговорите с ней', done: s => has(s, 'ch3_mirra_met') },
  { id: 'ch3_echo3',     text: 'Эхо последнего мига — у стеклянной стены: Астрал', done: s => has(s, 'ch3_echo_vetla') },
  { id: 'ch3_locks',     text: 'Путь к сердцу: стена (Лёд, потом Телекинез), мост (Лёд), кокон (Огонь), завеса (Астрал)',
    progress: s => `${LOCKS.filter(k => has(s, k)).length}/4`, done: s => LOCKS.every(k => has(s, k)) },
  { id: 'ch3_guardian',  text: 'Стеклянный страж у сердца рощи', done: s => has(s, 'ch3_guardian_defeated') },
  { id: 'ch3_iva_last',  text: 'Сердце рощи: поговорите с Ивой', done: s => has(s, 'ch3_iva_refused') },
  { id: 'ch3_boss',      text: 'Отражение Ивы', done: s => has(s, 'ch3_reflection_defeated') },
  { id: 'ch3_name3',     text: 'Последнее имя: поговорите с Ивой', done: s => has(s, 'ch3_name_vetla') },
  { id: 'ch3_vetla',     text: 'Роща оживает — поговорите с Ветлой', done: s => has(s, 'ch3_vetla_blessing') },
  { id: 'ch3_epilogue',  text: 'Поговорите с Ивой', done: s => has(s, 'ch3_epilogue') },
  { id: 'ch3_home',      text: 'Мирра ждёт у Ракиты', done: s => has(s, 'chapter_3_complete') },
  { id: 'ch3_next',      text: 'Глава III завершена. Дальше — роща, поручения, Ковены и Магическая Дуэль', done: () => false },
];
