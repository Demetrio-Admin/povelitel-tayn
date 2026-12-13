// Глава I: нить расследования, необязательные тропы и следы в Книге.
// Исходные id общие с прототипом. Здесь меняется маршрут только /next.html.
import story from '../../../config/chapter1/story.json' with { type: 'json' };

const GOAL = {
  p9_tikhon: 'Отогрей засов на калитке Огнём II',
  p7_well: 'Выбери спутника у Лунного колодца',
  v1_village: 'Тихон клянётся, что печь не остыла',
  g1_seal: 'Отыщи Взглядом след у ручья',
  g1_tracks: 'Проследи за сажей до логова в чаще',
  g1_guard: 'Отбери уголёк у Матушки-Терновницы',
  g1_ritual: 'У старого дуба согрей светлячков',
  g2_enter: 'Кто опустошил корзину на Грибной тропе?',
  g2_free: 'В янтаре бьётся лисий хвост',
  g2_spores: 'В лощине след то есть, то нет',
  g2_seal: 'Знакомая метка на грибе в берлоге',
  g2_lift: 'Под камнем у гриба зажаты корни',
  g2_ritual: 'По грибнице бежит серебряная нитка',
  g3_open: 'Что скрывает Савва у причала?',
  g3_enter: 'Кто привязал лодку Саввы у камышей?',
  g3_free: 'Сова кричит из-под воды',
  g3_boat: 'Пруд помнит ночной рейс',
  g3_flour: 'Что блестит на Ивовом острове?',
  g3_ritual: 'У старой ивы два отражения',
  g4_open: 'Гордей из Светлого Брода боится пить воду',
  g4_enter: 'Откуда на тракте золотая мука?',
  g4_free: 'Лёд во дворе мельницы каркает',
  g4_ledger: 'Чьи имена исчезли из книги Мельника?',
  g4_choice: 'У колеса осталась тень. Как с ней быть?',
  g4_ritual: 'Куда колесо уносит сны?',
};

export const DETOURS = [
  { id: 'g1_cocoon', target: 'g1a_cocoon', title: 'Ёж у ручья',
    hint: 'На рисунке Ясны был этот ёж! Отвар тепла освободит его из кокона. Он может пойти с тобой.' },
  { id: 'g2_slab', power: 'telekinesis', target: 'g1_slab', title: 'Плита Ясны',
    hint: 'На опушке под рунами что-то звенит. Теперь Телекинезу хватит силы поднять плиту.' },
  { id: 'g3_ice', power: 'ice', target: 'hot_spring_1', title: 'За горячим ключом',
    hint: 'У дуба на опушке блестит тайник. Если сковать ключ Льдом, к нему можно пройти.' },
  { power: 'whirlwind', target: 'spore_ledge_2', title: 'Уступ в облаке спор',
    hint: 'Вихрь разгонит споры над тайником на Грибной тропе.' },
];

// Не меняем общие шаги и флаги сохранений. Барсук остаётся единственным
// спутником, пока в деревне не появится настоящее дело для отряда.
const well = story.steps.find(st => st.id === 'p7_well');
const fireLesson = { id: 'p8_fire', goal: 'Усиль Огонь до II в Книге', done: { power: 'fire', level: 2 } };
export const CHAPTER_ROUTE = story.steps
  .flatMap(st => {
    if (st.id === 'p7_well') return [];
    if (st.id === 'p8_brew') return [st, fireLesson];
    if (st.id === 'v1_village') return [st, well];
    return [st];
  })
  .filter(st => !DETOURS.some(d => d.id === st.id))
  .map(st => GOAL[st.id] ? { ...st, goal: GOAL[st.id] } : st);

export function availableDetours(g) {
  if (!g?.prologueDone) return [];
  return DETOURS.filter(d => {
    if (d.id === 'g1_cocoon' && !g.storyFlag('well_chosen')) return false;
    if (d.power && !g.powerLevel?.(d.power)) return false;
    return d.id ? !g._stepDone(story.steps.find(st => st.id === d.id)) : !g.data.worldState.openedSecrets?.glade_2;
  });
}

// Подсказка ведёт к действующей преграде, затем — к самому тайнику. Проверки
// помощника, открытия и выдачи добычи остаются в ZonesSystem.
export function brookCache(game) {
  const zone = game.zoneDef('glade_1_a');
  const found = game.data.worldState.zones?.[zone.id];
  const lock = zone.puzzles.find(p => p.id === 'g1a_lock');
  if (!lock || found?.chests?.[lock.opens]) return null;
  if (found?.puzzles?.[lock.id]) return { target: lock.opens, hint: 'Лаз открыт. Забери светогрибы и рунную пыль.' };
  if (!game.puzzleSolvable(lock)) return null;
  const who = game.data.units.fam_hedgehog?.unlocked ? 'Спорик' : 'Горностайка';
  return { target: lock.id, hint: who + ' пролезет под корнями. За ними спрятаны светогрибы и рунная пыль.' };
}

// В каждом деле есть наблюдение, по которому можно исключить ложную версию.
// До находки не раскрываем её текст. Игрок может прийти к уликам в любом порядке.
export const EVIDENCE = {
  clue_frost_in_oven: 'Кирпичи обжигают пальцы. Только на месте уголька белый иней.',
  clue_seal_stone: 'На камне отпечаталось крыло, как на пороге Ясны. Из него тянется чёрная нить.',
  clue_thorns_soot: 'В саже отпечатались босые пятки. Следы ведут в деревню, а тень бежит в другую сторону, под шипы.',
  clue_basket_tracks: 'Под корзиной вмятины от крошечных пяток. Ни коготка, ни следа хвоста.',
  clue_spore_trail: 'Споры оседают в воздухе на чьих-то плечах. Одни несут шляпку гриба, другие держат ножку.',
  clue_seal_mushroom: 'Из печати сыплется белая пыль. Она садится на ладонь, и пальцы пропадают.',
  clue_boat_knot: 'Сейчас лодка у берега. На сухой верёвке затянут свежий мокрый узел.',
  clue_night_boat: 'В отражении полночь. Савва гребёт и утирает лоб рукавом. На корме кто-то в плаще.',
  clue_golden_flour: 'На ивовой ветке зацепилась золотая мука. В пыли отпечаталось крыло мотылька.',
  clue_torn_sacks: 'Мешки сухие. Мука сама ползёт вверх по дороге, к деревенскому колодцу.',
  clue_miller_ledger: 'Гордей зачеркнул детские имена. Другой почерк вписал их обратно. В графе «плата» одно слово: «Ещё».',
  clue_seal_wheel: 'Гордей стоит неподвижно, а его тень сыплет муку в воду. На пальцах тени блестит печать.',
};

// Не требуем тайников. Даже если найти улики или очистить колодец заранее,
// птица прилетит лишь когда и сюжет, и журнал укажут на свиток.
export const scrollReady = g => !!g?.data?.story?.flags?.yasna_letter && g.storyStep?.id === 'ch1_scroll';
