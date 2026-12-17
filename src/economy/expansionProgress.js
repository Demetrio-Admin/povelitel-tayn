import { SAPPHIRE_FAMILIARS } from './sapphireFamiliars.js';
// Все главы одной пробной игры. Деньги, находки и открытия начисляются
// только при законном действии в журнале. Перемещение между картами бесплатно.
import { LATE_SCENES, isLateScene, lateState, lateDay, lateAccess, lateLead, lateScene, lateControls,
  lateMemories, applyLate } from './lateProgress.js';
const ADVENTURE_ACTIONS = new Set(['EXP_PUZZLE', 'EXP_WALK', 'EXP_ENTER', 'EXP_EXIT', 'EXP_FAMILIAR', 'EXP_EQUIP', 'EXP_GATHER']);
export const isExpansionAction = type => ADVENTURE_ACTIONS.has(type);

export const EXPANSION_SCENES = Object.freeze({
  garden: 'Зачарованный сад',
  mill: 'Затихшая мельница',
  chamber: 'Тайная комната мельника',
  forest: 'Лес, который забыл весну',
  swamp: 'Болота шепчущих огней',
  ...LATE_SCENES,
});
const PETS = {
  ...Object.fromEntries(Object.entries(SAPPHIRE_FAMILIARS).map(([id,f])=>[id,f.title])),
  kapel: 'Капель', veresk: 'Вереск', owl: 'Лунная сова',
  kryazh: 'Кряж', trill: 'Трель',
  salamander: 'Огненная саламандра', griffin: 'Серебряный грифон', dragon: 'Астральный дракон',
};
const BRAZIERS = ['ember-roots', 'ember-moon', 'ember-tide'];
const REFLECTIONS = ['reflect-leaf', 'reflect-eye', 'reflect-moon'];
const GARDEN_SIGN = 'На лепестке проступили месяц и звезда. Такой же знак Горан заметил у мельницы.';
const MILL_SIGN = 'Колесо сдвинуло засов. Слева от него открылась дверь со знаком Гильдии.';
const MURAL = 'У корней на фреске золотой росток; высоко над ним серебряный серп, под серпом его отблеск на воде. Уголёк шепчет: «Я караулил эту дверь… Но когда?»';
const MILL_RECORD = 'Запись мельника: «Гильдия велела спрятать линзу. Пламя должно подняться от того, что ушло в землю, к тому, что висит в небе. Отражение не может загореться раньше того, что отражает».';
const FOREST_SIGN = 'Через линзу видно, как свет уходит по корням живого дуба к болотам. Сила не исчезает, её отводят.';
const HERBALIST = 'Травница: «Не верь резьбе на камнях, смотри в воду. Она помнит то, что растёт у сапог путника, потом сам его взгляд, а в конце свет, которым ночь смотрит на него».';
const ECHO = 'В воде проступает печать Гильдии. Голос приказывает: «Соберите свет из всех родников. В отчёте пишите: погасли сами. Груз отправьте на север».';
const SOURCE_META = {
  forestroot: { scene: 'forest', title: 'Живой корень', amount: 1, interval: 180000 },
  pollen: { scene: 'forest', title: 'Серебряная пыльца', amount: 1, interval: 210000 },
  treesap: { scene: 'forest', title: 'Сок древнего дерева', amount: 1, interval: 300000 },
  marshreed: { scene: 'swamp', title: 'Болотный камыш', amount: 2, interval: 180000 },
  mistflower: { scene: 'swamp', title: 'Туманный цветок', amount: 1, interval: 240000 },
  astraldust: { scene: 'swamp', title: 'Астральная пыль', amount: 1, interval: 480000 },
  mistmint: { scene: 'road', title: 'Туманная мята', amount: 1, interval: 300000 },
};

export function newExpansion(s) {
  return {
    scene: null,
    garden: { mirrors: { west: 0, east: 0 }, done: false },
    mill: { stones: { west: 'channel', east: 'channel' }, gates: { west: 'closed', center: 'open', east: 'closed' }, done: false },
    chamber: { mural: false, record: false, braziers: [], done: false },
    forest: { entered: false, route: null, trace: false, veresk: false, stones: false, bramble: false, roots: false, restored: false, done: false },
    swamp: { entered: false, herbalist: false, water: false, roots: false, reflections: [], reflected: false, owl: false, echo: false, done: false },
    lens: { owned: false, equipped: false },
    active: s?.free?.adventure?.fox ? 'kapel' : null,
    nodes: {},
  };
}

function access(s, e, id) {
  if (!Object.hasOwn(EXPANSION_SCENES, id) || !e) return 'Эта тропа ещё не открылась.';
  if (isLateScene(id)) return lateAccess(s, id);
  if (id === 'garden') return s.orders ? '' : 'Сдай один заказ с доски. Тогда Веда доверит тебе свой сад.';
  if (id === 'mill') return e.garden.done ? '' : 'Веда знает путь к мельнице. Сначала помоги ей в саду.';
  if (id === 'chamber') return e.mill.done ? '' : 'Пока мельница стоит, замок не поддаётся.';
  if (id === 'forest') return !e.lens.owned ? 'Найди Лунную линзу в тайной комнате мельника.'
    : s.magic.fire >= 2 || s.magic.telekinesis >= 2 ? '' : 'Для лесной тропы нужны Огонь II или Телекинез II. Достаточно одной силы.';
  return e.forest.done ? '' : e.forest.restored
    ? 'Свет за дубом ведёт дальше, но новая тропа ещё скрыта.'
    : 'Оживи древний дуб и осмотри свет под правой аркой.';
}

// v0.6 allowed a first entry with the lens in the bag. Don't retroactively
// reject that receipt; only a newly discovered trail needs the lens worn.
function discoveryLock(s, e, target) {
  return access(s, e, target) || (target === 'forest' && !e.forest.route && !e.lens.equipped
    ? 'Надень Лунную линзу, чтобы разглядеть лесную тропу.' : '');
}

// Each door joins two actual maps. The source is part of the receipt: a
// delayed second tap cannot turn one step into two or a stale teleport.
const paths = {
  village: ['garden', 'mill', 'forest', 'road'],
  road: ['village', 'station', 'town'], station: ['road'], town: ['road'],
  garden: ['village'], mill: ['village', 'chamber'], chamber: ['mill'],
  forest: ['village', 'swamp'], swamp: ['forest'],
};
export function walkReason(s, target, choice) {
  const e = s.free?.expansion;
  if (!e) return 'Сначала помоги малиновке.';
  const from = e.scene || 'village';
  if (from === target) return 'Ты уже здесь.';
  if (!paths[from]?.includes(target)) {
    if (from === 'station' || from === 'town') return 'Сначала выйди на торговый тракт.';
    if (target === 'station' || target === 'town') return 'Вход на эту карту с торгового тракта за мельницей.';
    if (target === 'chamber') return 'Иди к мельнице. Вход в тайную комнату слева от колеса.';
    if (target === 'swamp') return 'К болотам ведёт правая арка у древнего дуба в лесу.';
    if (from === 'chamber') return 'Сначала поднимись к мельнице.';
    if (from === 'swamp') return 'Сначала вернись через арку в лес.';
    return 'Прямой тропы отсюда нет. Вернись в деревню.';
  }
  if (target === 'village') return '';
  // A return trip never requires re-equipping an artifact or finding a
  // companion, including for a save left behind the old menu-only entrance.
  if (from === 'swamp' || from === 'chamber' || from === 'station' || from === 'town') return '';
  const lock = discoveryLock(s, e, target);
  if (lock) return lock;
  if (target === 'forest' && !e.forest.route) {
    if (choice !== undefined) {
      const path = forestRoutes(s).find(route => route.id === choice);
      if (!path?.available) return path?.reason || 'Расчисти тропу Огнём II или Телекинезом II.';
    }
  }
  return '';
}

export function expansionFamiliars(s, e = s.free?.expansion) {
  const owned = {
    ...Object.fromEntries(Object.keys(SAPPHIRE_FAMILIARS).map(id=>[id,!!e?.pets?.licensed?.[id]])),
    kapel: !!s.free?.adventure?.fox, veresk: !!e?.forest.veresk, owl: !!e?.swamp.owl,
    kryazh: !!e?.late?.station.kryazh, trill: false,
    salamander: !!e?.pets?.licensed?.salamander, griffin: !!e?.pets?.licensed?.griffin, dragon: !!e?.pets?.licensed?.dragon,
  };
  const defaultId = owned.kapel ? 'kapel' : owned.veresk ? 'veresk' : owned.owl ? 'owl' : null;
  const active = e?.active && owned[e.active] ? e.active : defaultId;
  return { active, owned, names: { ...PETS } };
}

function sourceLock(s, e, id) {
  const spec = SOURCE_META[id];
  if (!spec || !e) return 'Это место ещё не открыто.';
  return access(s, e, spec.scene) || (
    id === 'forestroot' && !e.forest.veresk ? 'Сначала освободи Вереска.'
      : (id === 'pollen' || id === 'treesap') && !e.forest.restored ? 'Сначала оживи древнее дерево.'
      : id === 'marshreed' && !e.swamp.water ? 'Попроси Капеля отвести воду с тропы.'
      : id === 'mistflower' && !e.swamp.roots ? 'Попроси Вереска поднять корневую переправу.'
      : id === 'astraldust' && !(s.magic.astral > 0) ? 'Научись Астралу у лунной совы.' : ''
  );
}

export function expansionSource(s, id, now = s.now) {
  if (!Object.hasOwn(SOURCE_META, id)) return null;
  const e = s.free?.expansion, spec = SOURCE_META[id];
  const readyAt = e?.nodes[id] ?? 0;
  const current = Number.isSafeInteger(now) ? Math.max(now, s.now) : s.now;
  const remainingMs = Math.max(0, readyAt - current);
  const lock = sourceLock(s, e, id);
  return {
    ...spec, id, item: id, readyAt, remainingMs, visible: !lock,
    locked: !!lock, ready: !lock && !remainingMs,
    reason: lock || (remainingMs ? 'Снова через ' + Math.ceil(remainingMs / 1000) + ' с.' : ''),
  };
}

const choice = (id, title) => ({ id, title });
function control(id, label, kind, value, choices, solved, reason = '') {
  return { id, label, title: label, kind, value, choices, solved, available: !reason, reason };
}
const bit = flag => flag ? 'on' : 'off';
const unless = (solved, reason = '') => solved ? 'Этот шаг уже выполнен.' : reason;
const inspect = choice('inspect', 'Рассмотреть');
function forestRoutes(s) {
  return [['fire', 'Прожечь сухие заросли', 'Огонь II'], ['telekinesis', 'Поднять каменную арку', 'Телекинез II']]
    .map(([id, title, tier]) => ({
      id, title, label: title, spell: id, available: s.magic[id] >= 2,
      reason: s.magic[id] >= 2 ? '' : 'Нужен ' + tier + '.',
    }));
}
function controls(s, e, scene, familiar) {
  if (!e) return [];
  if (isLateScene(scene)) return lateControls(s, scene, familiar);
  if (scene === 'garden') {
    const q = e.garden;
    return ['west', 'east'].map((side, i) => control('mirror-' + side, i ? 'Правое зеркало' : 'Левое зеркало',
      'rotate', String(q.mirrors[side]), [choice('turn', 'Повернуть Телекинезом')],
      q.mirrors[side] === (i ? 3 : 1), unless(q.done)));
  }
  if (scene === 'mill') {
    const q = e.mill;
    return ['west', 'east'].map((side, i) => control('stone-' + side, i ? 'Нижний камень' : 'Верхний камень', 'drag',
      q.stones[side], [choice('bank', 'Телекинезом на берег'), choice('channel', 'Вернуть в русло')],
      q.stones[side] === 'bank', unless(q.done))).concat(['west', 'center', 'east'].map((side, i) =>
      control('gate-' + side, ['Верхний шлюз', 'Боковой отвод', 'Нижний шлюз'][i], 'switch',
        q.gates[side], [choice('turn', q.gates[side] === 'open' ? 'Опустить' : 'Поднять')],
        q.gates[side] === (i === 1 ? 'closed' : 'open'), unless(q.done))));
  }
  if (scene === 'chamber') {
    const q = e.chamber;
    const clue = !q.mural || !q.record ? 'Чаша не отзывается. В комнате есть следы тех, кто пользовался ею.' : '';
    return [
      control('mural', 'Роспись на стене', 'inspect', bit(q.mural), [inspect], q.mural, q.mural ? MURAL : ''),
      control('record', 'Запись мельника', 'inspect', bit(q.record), [inspect], q.record, q.record ? MILL_RECORD : ''),
      ...(s.magic.astral >= 2 && e.late?.road.done && !e.late.niche ?
        [control('astral-niche', 'Ниша за фреской', 'cast', 'off', [choice('astral', 'Открыть Астралом II')], false)] : []),
      ...BRAZIERS.map((id, i) => control(id, ['Чаша Корня', 'Чаша Луны', 'Чаша Воды'][i], 'cast',
        bit(q.braziers.includes(id)), [choice('fire', 'Зажечь Огнём')], q.braziers.includes(id),
        unless(q.braziers.includes(id), clue))),
    ];
  }
  if (scene === 'forest') {
    const q = e.forest, lens = e.lens.equipped ? '' : 'Надень Лунную линзу.';
    const tree = q.veresk ? '' : 'Сначала помоги оленёнку у корней.';
    return [
      control('root-trace', 'След под мёртвыми корнями', 'inspect', bit(q.trace), [inspect], q.trace, unless(q.trace, lens)),
      control('fawn', 'Запутавшийся оленёнок', 'learn', bit(q.veresk), [choice('life', 'Разбудить живой росток')], q.veresk,
        unless(q.veresk, q.trace ? '' : 'Под корнями виднеется слабый свет.')),
      control('tree-stones', 'Камни на молодых корнях', 'cast', bit(q.stones), [choice('telekinesis', 'Сдвинуть Телекинезом')],
        q.stones, unless(q.stones)),
      control('tree-bramble', 'Сухие путы', 'cast', bit(q.bramble), [choice('fire', 'Снять сухие путы Огнём')],
        q.bramble, unless(q.bramble)),
      control('tree-roots', 'Корневая сеть', 'familiar', bit(q.roots), [choice('veresk', 'Попросить Вереска найти живые корни')],
        q.roots, unless(q.roots, tree || (!(q.stones && q.bramble) ? 'Часть корней всё ещё придавлена.'
          : familiar.active !== 'veresk' ? 'Выбери Вереска своим спутником.' : ''))),
      control('tree-heart', 'Сердце древнего дерева', 'cast', bit(q.restored), [choice('life', 'Пробудить Жизнью')], q.restored,
        unless(q.restored, tree || (!q.roots ? 'Сердце дуба не чувствует связи с живыми корнями.' : ''))),
      control('swamp-trace', 'Свет за деревом', 'inspect', bit(q.done), [inspect], q.done,
        unless(q.done, !q.restored ? 'Оживи древнее дерево.' : lens)),
    ];
  }
  const q = e.swamp;
  return [
    control('herbalist', 'Болотная травница', 'inspect', bit(q.herbalist), [choice('talk', 'Поговорить')],
      q.herbalist, unless(q.herbalist)),
    control('swamp-water', 'Затопленная тропа', 'familiar', bit(q.water), [choice('kapel', 'Позвать Капеля к воде')],
      q.water, unless(q.water, !familiar.owned.kapel ? 'Сначала освободи Капеля у Спящего родника.'
        : familiar.active !== 'kapel' ? 'Выбери Капеля своим спутником.' : '')),
    control('swamp-roots', 'Низкие корни над водой', 'familiar', bit(q.roots), [choice('veresk', 'Позвать Вереска к корням')],
      q.roots, unless(q.roots, !q.water ? 'До корней не добраться: тропа ушла под воду.'
        : familiar.active !== 'veresk' ? 'Выбери Вереска своим спутником.' : '')),
    ...REFLECTIONS.map((id, i) => control(id, ['Отражение листа', 'Отражение глаза', 'Отражение луны'][i], 'inspect',
      bit(q.reflections.includes(id)), [inspect], q.reflections.includes(id),
      unless(q.reflections.includes(id), q.roots ? '' : 'Открой водный и корневой проходы.'))),
    control('owl', 'Сова за отражением', 'rescue', bit(q.owl), [choice('rescue', 'Освободить сову')], q.owl,
      unless(q.owl, q.reflected ? '' : 'Виден лишь силуэт птицы. Его удерживает отражение.')),
    control('astral-echo', 'Шёпот под водой', 'cast', bit(q.echo), [choice('astral', 'Применить Астрал I')], q.echo,
      unless(q.echo, q.owl && s.magic.astral >= 1 ? '' : 'Освободи сову и узнай Астрал.')),
  ];
}

// The journal states the problem. A requested hint directs attention to
// evidence, not the next correct move. None of these texts change a receipt.
const step = (focus, detail, hint, clue = hint) => ({ focus, detail, hint, clue });
const exit = (detail, hint) => step('scene-exit', detail, hint, 'Отсюда ведёт та же тропа, по которой мы пришли.');
function gardenStep(e) {
  if (e.garden.done) return e.mill.done
    ? exit('Лунный цветок спасён.', 'Зеркала теперь сами держат свет.')
    : exit('На ожившем цветке проступило клеймо.', 'Горан видел похожий знак у мельничного колеса.');
  return step('mirror-west', 'Лунному цветку не хватает света.',
    'Луч видно даже между деревьями. Проследи, где он теряется.',
    'Вода в пруду тоже отражает свет. Могут ли здешние зеркала делать это вместе?');
}

function millStep(e) {
  if (e.mill.done) return e.chamber.done
    ? exit('Вода снова крутит колесо.', 'Для помола живых корней нужна мастерская.')
    : step('passage-chamber', 'За работающим колесом что-то щёлкнуло.',
      'Гордей рассказывал, что его дед прятал вещи от Гильдии.',
      'Рядом с колесом теперь виден старый дверной проём.');
  return step('gate-center', 'Гордею нужна вода для колеса.',
    'Присмотрись к сухим участкам желоба и к тому, где сейчас течёт вода.',
    'В мельнице есть рабочее русло и отвод. По какому из них вода доходит до колеса?');
}

function chamberStep(e) {
  const { mural, record, done } = e.chamber;
  if (done) return exit('Лунная линза теперь у тебя.',
    e.forest.entered ? 'Тайник уже пуст.' : 'С Лунной линзой старые дорожные знаки выглядят иначе.');
  return step(!mural ? 'mural' : 'record', 'Мельник оставил за собой запертый тайник.',
    'Знаки на чашах не случайны: такие же есть в комнате.',
    record ? 'Запись и фреску можно прочитать ещё раз. Почему одно из изображений не может возникнуть само собой?'
      : 'Мельник писал об этом месте. Поищи бумагу с его печатью.');
}

function forestStep(e, f) {
  const q = e.forest;
  if (q.done) {
    if (e.swamp.owl) return exit('Источник утечки ведёт дальше болот.', 'За мельницей начинается торговый тракт. У дома ждёт Савва.');
    if (!f.owned.kapel)
      return exit('Свет уходит в болота. Тропа затоплена.', 'В Спящем роднике может быть кто-то, кто знает воду лучше нас.');
    return step('passage-swamp', 'След утечки уходит за дуб.',
      'За аркой свет теряется в тумане. У кого из твоих спутников получается менять течение?',
      'По другую сторону арки начинается болото.');
  }
  if (!e.lens.equipped && (!q.trace || q.restored))
    return step(null, q.restored ? 'Дуб ожил, но след пропал.' : 'У старых корней гаснет свет.',
      'Без Лунной линзы свет под корой не разглядеть.', 'Линза хранится в снаряжении.');
  if (!q.trace) return step('root-trace', 'Кто-то попал в ловушку у дуба.',
    'Линза различает светлые узлы и сухие ответвления.',
    'Посмотри, откуда тянется живая нить к стволу.');
  if (!q.veresk) return step('fawn', 'Оленёнка держат корни.',
    'Рожки оленёнка отливают зелёным в такт маленькому ростку.',
    'Если присмотреться, росток отвечает на прикосновение к свету.');
  if (!q.restored) return step(!q.stones ? 'tree-stones' : !q.bramble ? 'tree-bramble' : !q.roots ? 'tree-roots' : 'tree-heart',
    'Древний дуб теряет силу.',
    q.roots ? 'Живые корни снова проводят свет, но в стволе ещё темно.'
      : 'У молодых побегов тяжёлый груз и сухая лоза. Живые ветви трогать не надо.',
    q.roots ? 'В стволе и в ростке, который освободил Вереска, пульсирует одна и та же сила.'
      : 'Вереск различает живые корни даже под землёй.');
  return step('swamp-trace', 'Дуб ожил, но кто-то всё ещё забирает свет.',
    'Лунная линза отличает его след от обычных бликов.',
    'За стволом тускло светится тропа.');
}

function swampStep(e, f) {
  const q = e.swamp;
  if (q.echo) return exit('За утечкой стоит Гильдия.', 'В журнале остался приказ. Груз увезли на север.');
  if (q.owl) return step('astral-echo', 'Сова спасена. Под мостом осталось эхо.',
    'Это шёпот под водой, а не новая опасность. Можно уйти и вернуться позже.',
    'Печать в отражении отзывается на Астрал.');
  if (q.reflected) return step('owl', 'Иллюзия исчезла. У руин видна сова.',
    'Мы слышали крылья совсем рядом.', 'На камнях у воды видно настоящее перо.');
  if (!q.herbalist && !q.water) return step('herbalist', 'На болотах слышны взмахи крыльев.',
    'Похоже, мы не первые, кто заметил эти огни.', 'Травница у старой косы здешняя.');
  if (!q.water) {
    if (!f.owned.kapel) return exit('Вода затопила край моста.', 'Лисёнок у Спящего родника умеет менять течение.');
    return step('swamp-water', 'Вода затопила край моста.',
      'Лисёнок умеет управлять течением.', 'У косы течение меняет направление.');
  }
  if (!q.roots) return step('swamp-roots', 'Вода ушла, но корни перекрыли дальний край моста.',
    'Там, где сошла вода, показались живые корни.', 'Вереск умеет разговаривать с тем, что растёт под ногами.');
  return step('herbalist', 'Что на самом деле отражается в воде?',
    'Вырезанное на камнях не совпадает с тем, что видно снизу.',
    'Травница помнит, как путник смотрел на эти места. Её слова можно перечитать в журнале.');
}

const guides = { garden: gardenStep, mill: millStep, chamber: chamberStep, forest: forestStep, swamp: swampStep };
function sceneIntro(e, id) {
  if (id === 'garden') return e.garden.done ? 'В саду Веды снова цветёт лунный цветок.'
    : 'Веда: «Кто-то отвернул зеркала. Ещё немного, и мой последний лунный цветок погибнет».';
  if (id === 'mill') return e.mill.done ? 'Колесо снова крутится. Для помола живых корней нужна мастерская.'
    : 'Гордей: «Тихон с утра ждёт муку. А вода-то вся в обход колеса идёт!»';
  if (id === 'chamber') return e.chamber.done ? 'За потайной дверью осталась пустая оправа от линзы.'
    : 'На фреске знак с пера малиновки. Как открыть тайник, подскажут рисунок и запись мельника.';
  if (id === 'forest') return e.forest.done ? FOREST_SIGN : e.forest.veresk
    ? 'Вереск на свободе, но дуб ещё теряет силу. Свет уходит через корни.' : 'Из-под корней доносится тихое фырканье. Кто-то попал в ловушку.';
  return e.swamp.echo ? 'Кто-то из Гильдии собирает свет родников и отправляет его на север.' : e.swamp.owl
    ? 'Сова свободна. Астрал позволяет услышать эхо прошлого.' : 'Над водой бьют крылья. Вижу только отражение, а самой птицы нет.';
}

// On the village map the next chapter is a lead, not an instruction to walk.
// `target` remains solely a destination for an explicitly requested map hint.
function villageLead(s, e, f) {
  const lead = (id, title, detail, target, hint, clue = hint) => ({ id, title, detail, target, hint, clue });
  if (!s.orders) return lead('board', 'Первый заказ', 'Жители ищут нового знахаря.', 'board',
    'У доски объявлений можно выбрать, кому помочь.');
  if (!e.garden.done) return lead('garden', 'Сад Веды', 'У Веды гаснет последний лунный цветок.', 'veda-garden',
    'Веда рассказывала о зачарованном саде.', 'Вход в сад к западу от площади.');
  if (!e.mill.done) return lead('mill', 'Знак у мельницы', 'Горан заметил знакомый знак у мельника.', 'mill',
    'Колесо Гордея встало в ту же ночь, когда погас цветок.', 'Мельница стоит к северо-востоку от площади.');
  if (!e.chamber.done) return lead('chamber', 'Тайна мельника', 'За работающим колесом открылась старая дверь.', 'mill',
    'У мельника есть история о дедовом тайнике.', 'Дверь находится внутри мельницы.');
  if (!e.forest.done) {
    const reason = access(s, e, 'forest');
    const hint = reason ? 'Для завала пригодится усиленный Огонь или Телекинез. Испытания записаны в гримуаре.'
      : !e.lens.equipped && !e.forest.route ? 'Лунная линза помогает искать тропы. Сейчас она в коллекции.' :
        'У дороги есть знак, который видно только через линзу.';
    return lead('forest', 'Лесная тропа', e.forest.entered ? 'Древний дуб теряет силу.' : 'У старого леса исчезла тропа.',
      'forest-gate', hint, reason ? hint : 'Лесной указатель стоит к северу от площади.');
  }
  if (!f.owned.kapel) return lead('shrine', 'Водяной лисёнок', 'Для пути через болото нужен кто-то, кто знает воду.', 'shrine',
    'У Спящего родника кто-то скулит подо льдом.', 'Тропа к роднику начинается к юго-востоку от площади.');
  if (!e.swamp.owl) return lead('swamp', 'Болотные огни', 'След утечки ведёт к затопленным руинам.', 'forest-gate',
    'В болота можно попасть через лес.', 'За древним дубом есть арка.');
  return lateLead(s);
}

export function expansionStatus(s, now = s.now) {
  const e = s.free?.expansion;
  const familiar = expansionFamiliars(s, e);
  const scenes = Object.fromEntries(Object.entries(EXPANSION_SCENES).map(([id, title]) => {
    const reason = discoveryLock(s, e, id);
    const resources = Object.keys(SOURCE_META).filter(key => SOURCE_META[key].scene === id)
      .map(key => expansionSource(s, key, now));
    if (isLateScene(id)) return [id, { ...lateScene(s, id, familiar, reason), resources }];
    return [id, {
      id, title, reason, available: !reason, done: !!e?.[id]?.done, entered: !!e?.[id]?.entered,
      intro: e ? sceneIntro(e, id) : reason,
      ...(reason ? step(null, reason, reason) : guides[id](e, familiar)),
      controls: controls(s, e, id, familiar),
      resources,
      ...(id === 'forest' ? { route: e?.forest.route ?? null, routes: forestRoutes(s) } : {}),
    }];
  }));
  // Taking off a lens must not change the economic chapter of an old save.
  const day = lateDay(s, !e ? 0 : scenes.swamp.available ? 3 : !access(s, e, 'forest') ? 2 : 1);
  const next = Object.keys(scenes).find(id => !scenes[id].done) || null;
  const lens = { owned: !!e?.lens.owned, equipped: !!e?.lens.equipped };
  const memories = [
    ...(e?.garden.done ? [{ scene: 'garden', id: 'petal', text: GARDEN_SIGN }] : []),
    ...(e?.mill.done ? [{ scene: 'mill', id: 'mill-stone', text: MILL_SIGN }] : []),
    ...(e?.chamber.mural ? [{ scene: 'chamber', id: 'mural', text: MURAL }] : []),
    ...(e?.chamber.record ? [{ scene: 'chamber', id: 'record', text: MILL_RECORD }] : []),
    ...(e?.forest.done ? [{ scene: 'forest', id: 'forest-flow', text: FOREST_SIGN }] : []),
    ...(e?.swamp.herbalist ? [{ scene: 'swamp', id: 'herbalist', text: HERBALIST }] : []),
    ...(e?.swamp.echo ? [{ scene: 'swamp', id: 'astral-echo', text: ECHO }] : []),
    ...(e?.late ? lateMemories(s) : []),
  ];
  // "complete" is also consumed by old day-three checkpoints.
  return { enabled: !!e, scene: e?.scene ?? null, day, complete: !!e?.swamp.done, next, scenes, lens, familiar,
    late: lateState(s), lateComplete: !!e?.late?.town.done,
    lead: e ? villageLead(s, e, familiar) : null,
    magic: { life: s.magic.life ?? 0, astral: s.magic.astral ?? 0 }, memories,
    items: { ...SOURCE_META },
  };
}

export function applyExpansion(s, a, ok, fail) {
  const e = s.free?.expansion;
  const { type, target, id, choice: picked } = a;
  if (!s.free?.adventure || !e || !isExpansionAction(type)) return fail('Это действие пока недоступно.');
  const update = (patch, message = '', reward = {}) => {
    const changes = { free: { ...s.free, expansion: { ...e, ...patch } } };
    if (reward.coins) changes.coins = s.coins + reward.coins;
    if (reward.sapphires) changes.sapphires = s.sapphires + reward.sapphires;
    if (reward.inventory) changes.inventory = reward.inventory;
    if (reward.xp) changes.xp = s.xp + reward.xp;
    if (reward.magic) changes.magic = { ...s.magic, ...reward.magic };
    if (reward.item) {
      changes.inventory = { ...s.inventory, [reward.item]: (s.inventory[reward.item] ?? 0) + (reward.amount ?? 1) };
    }
    return ok(s.stage, message, changes);
  };
  // Keep the original menu receipts readable. Once this journey has used a
  // physical doorway, neither legacy command is a valid shortcut anymore.
  const walking = type === 'EXP_WALK';
  if (type === 'EXP_ENTER' && isLateScene(target)) return fail('Подойди к проходу на карте.');
  if ((e.walked || a.rules === 'walk1') && (type === 'EXP_ENTER' || type === 'EXP_EXIT'))
    return fail('Подойди к проходу на карте.');
  if (walking || type === 'EXP_ENTER') {
    if (walking && id !== (e.scene || 'village')) return fail('Ты уже в другом месте.');
    const reason = walking ? walkReason(s, target, picked) : access(s, e, target);
    if (reason) return fail(reason);
    if (walking && picked !== undefined && (target !== 'forest' || e.forest.route))
      return fail('Этот проход уже открыт. Просто иди по тропе.');
    if (walking && target === 'village') return update({ scene: null, walked: true });
    if (e.scene === target) return fail('Ты уже здесь.');
    if (isLateScene(target)) {
      const late = lateState(s);
      return update({ scene: target, walked: true, late: { ...late, [target]: { ...late[target], entered: true } } });
    }
    let visited = walking || target === 'forest' || target === 'swamp' ? { [target]: { ...e[target], entered: true } } : {};
    if (target === 'forest') {
      const selected = picked ?? e.forest.route;
      const route = forestRoutes(s).find(path => path.id === selected);
      if (!route?.available) return fail(route?.reason || 'Выбери, как открыть лесную тропу: Огнём II или Телекинезом II.');
      visited = { forest: { ...e.forest, entered: true, route: e.forest.route || route.id } };
    }
    return update({ scene: target, ...visited, ...(walking ? { walked: true } : {}) });
  }
  if (type === 'EXP_EXIT') {
    if (!e.scene || (target !== undefined && target !== e.scene)) return fail('Ты уже на поляне.');
    return update({ scene: null });
  }
  if (type === 'EXP_FAMILIAR') {
    const f = expansionFamiliars(s, e);
    if (!Object.hasOwn(f.owned, id) || !f.owned[id]) return fail('Сначала познакомься с этим фамильяром.');
    if (f.active === id) return fail('Этот фамильяр уже рядом.');
    return update({ active: id }, PETS[id] + ' теперь рядом.');
  }
  if (type === 'EXP_EQUIP') {
    if (id !== 'lunar-lens' || !e.lens.owned) return fail('Сначала найди Лунную линзу.');
    if (picked !== 'equip' && picked !== 'remove') return fail('Выбери действие с Лунной линзой.');
    const equipped = picked === 'equip';
    if (e.lens.equipped === equipped) return fail(equipped ? 'Линза уже надета.' : 'Линза уже снята.');
    return update({ lens: { owned: true, equipped } }, equipped ? 'Лунная линза надета.' : 'Лунная линза убрана.');
  }
  const lock = access(s, e, target);
  if (lock) return fail(lock);
  if (e.scene !== target) return fail('Сначала подойди к этому месту.');
  if (type === 'EXP_GATHER') {
    const source = expansionSource(s, id);
    if (!source || source.scene !== target) return fail('Здесь нет такого ингредиента.');
    if (!source.ready) return fail(source.reason);
    return update({ nodes: { ...e.nodes, [id]: s.now + source.interval } },
      source.title + ' +' + source.amount + ' · снова через ' + Math.ceil(source.interval / 1000) + ' с.',
      { item: id, amount: source.amount });
  }

  const f = expansionFamiliars(s, e);
  const button = controls(s, e, target, f).find(op => op.id === id);
  if (!button) return fail('Здесь нечего делать с этим предметом.');
  if (!button.available) return fail(button.reason);
  const q = e[target];
  if (target === 'garden') {
    if (!(s.magic.telekinesis >= 1)) return fail('Нужен Телекинез I.');
    const side = id.slice('mirror-'.length), from = q.mirrors[side];
    if (picked !== 'turn' && !['0', '1', '2', '3'].includes(picked)) return fail('Поверни зеркало, чтобы передать луч.');
    const to = picked === 'turn' ? (from + 1) % 4 : Number(picked);
    if (from === to) return fail('Зеркало уже повёрнуто так.');
    const mirrors = { ...q.mirrors, [side]: to };
    const done = mirrors.west === 1 && mirrors.east === 3;
    return update({ garden: { ...q, mirrors, done } }, done
      ? 'Веда дала семена. На лепестке знак с мельницы! · +25 монет · +10 опыта.'
      : mirrors.west === 1 ? 'Луч попал на второе зеркало. Бутон пока в тени.'
        : 'Отражение потерялось в ветках.', done ? { coins: 25, xp: 10, item: 'seedLunarflower' } : {});
  }
  if (target === 'mill') {
    const stones = { ...q.stones }, gates = { ...q.gates }, stone = id.startsWith('stone-');
    const side = id.slice(stone ? 'stone-'.length : 'gate-'.length);
    if (stone) {
      if (!(s.magic.telekinesis >= 1)) return fail('Нужен Телекинез I.');
      if (!['channel', 'bank'].includes(picked)) return fail('Перемести камень в русло или на берег.');
      if (stones[side] === picked) return fail('Камень уже здесь.');
      stones[side] = picked;
    } else {
      if (!['closed', 'open', 'turn'].includes(picked)) return fail('Подними или опусти заслонку.');
      const position = picked === 'turn' ? gates[side] === 'open' ? 'closed' : 'open' : picked;
      if (gates[side] === position) return fail('Заслонка уже в этом положении.');
      gates[side] = position;
    }
    const done = stones.west === 'bank' && stones.east === 'bank' &&
      gates.west === 'open' && gates.center === 'closed' && gates.east === 'open';
    return update({ mill: { ...q, stones, gates, done } }, done
      ? 'На колесе снова вода. За спиной щёлкнул засов · +45 монет · +15 опыта.'
      : stone ? (picked === 'bank' ? 'Камень теперь на берегу.' : 'Камень снова перекрыл желоб.')
        : (gates[side] === 'open' ? 'Заслонка поднята.' : 'Заслонка опущена.'),
      done ? { coins: 45, xp: 15 } : {});
  }

  if (!button.choices.some(c => c.id === picked)) return fail('Выбери действие у отмеченного объекта.');
  if (isLateScene(target) || id === 'astral-niche') return applyLate(s, a, update, fail);
  if (target === 'chamber') {
    if (id === 'mural') return update({ chamber: { ...q, mural: true } }, MURAL);
    if (id === 'record') return update({ chamber: { ...q, record: true } }, MILL_RECORD);
    if (!(s.magic.fire >= 1)) return fail('Для жаровни нужен Огонь I.');
    if (BRAZIERS[q.braziers.length] !== id) {
      const message = 'Чаши погасли. Пламя не нашло связи с рисунком на стене.';
      return q.braziers.length ? update({ chamber: { ...q, braziers: [] } }, message) : fail(message);
    }
    const braziers = [...q.braziers, id], done = braziers.length === BRAZIERS.length;
    const found = done ? { lens: { owned: true, equipped: true } } : {};
    return update({ chamber: { ...q, braziers, done }, ...found }, done
      ? 'Линза надета. Видна тропа в лес. Дома открыт сундук · +30 монет · +20 опыта.'
      : 'Руна откликнулась. Пламя держится.', done ? { coins: 30, xp: 20 } : {});
  }
  if (target === 'forest') {
    if (id === 'root-trace') return update({ forest: { ...q, trace: true } },
      'Живые корни привели к оленёнку. У него рядом тлеет крошечный росток.');
    if (id === 'fawn') return update({ forest: { ...q, veresk: true } },
      'Росток разжал корни. Вереск свободен и показал тебе Жизнь I · +25 монет · +15 опыта.',
      { coins: 25, xp: 15, magic: { life: Math.max(s.magic.life ?? 0, 1) } });
    if (id === 'tree-stones') {
      if (!(s.magic.telekinesis >= 1)) return fail('Нужен Телекинез I.');
      return update({ forest: { ...q, stones: true } }, 'Под камнями показались молодые корни.');
    }
    if (id === 'tree-bramble') {
      if (!(s.magic.fire >= 1)) return fail('Нужен Огонь I.');
      return update({ forest: { ...q, bramble: true } }, 'Сухие путы осыпались, зелёные корни целы.');
    }
    if (id === 'tree-roots') return update({ forest: { ...q, roots: true } },
      'Вереск нашёл живой корень. По коре побежали зелёные искры.');
    if (id === 'tree-heart') {
      if (!(s.magic.life >= 1)) return fail('Сначала изучи Жизнь I.');
      return update({ forest: { ...q, restored: true } }, 'Древнее дерево зеленеет. Открыты пыльца и сок · +55 монет · +25 опыта.',
        { coins: 55, xp: 25 });
    }
    return update({ forest: { ...q, done: true } }, 'Свет уходит к болотам. Через арку слышно воду · +20 монет · +10 опыта.',
      { coins: 20, xp: 10 });
  }
  if (id === 'herbalist') return update({ swamp: { ...q, herbalist: true } }, HERBALIST);
  if (id === 'swamp-water') return update({ swamp: { ...q, water: true } },
    'Капель отвёл воду от моста. Путь к корням открыт · +20 монет · +10 опыта.', { coins: 20, xp: 10 });
  if (id === 'swamp-roots') return update({ swamp: { ...q, roots: true } },
    'Вереск развёл корни у дальнего края моста · +25 монет · +15 опыта.', { coins: 25, xp: 15 });
  if (id === 'owl') return update({ swamp: { ...q, owl: true, done: true } },
    'Сова свободна! Теперь тебе доступен Астрал I. Прислушайся к шёпоту в воде · +75 монет · +30 опыта.',
    { coins: 75, xp: 30, magic: { astral: Math.max(s.magic.astral ?? 0, 1) } });
  if (id === 'astral-echo') return update({ swamp: { ...q, echo: true } }, ECHO);
  if (REFLECTIONS[q.reflections.length] !== id) {
    const message = 'На воде прошла рябь, и отражения погасли. Резьба на камнях не изменилась.';
    return q.reflections.length ? update({ swamp: { ...q, reflections: [] } }, message) : fail(message);
  }
  const reflections = [...q.reflections, id], reflected = reflections.length === REFLECTIONS.length;
  return update({ swamp: { ...q, reflections, reflected } }, reflected
    ? 'Иллюзия рассеялась. Теперь можно освободить лунную сову.' : 'На воде остался настоящий знак.');
}
