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
  kapel: 'Капель', veresk: 'Вереск', owl: 'Лунная сова',
  kryazh: 'Кряж', trill: 'Трель',
  salamander: 'Огненная саламандра', griffin: 'Серебряный грифон', dragon: 'Астральный дракон',
};
const BRAZIERS = ['ember-roots', 'ember-moon', 'ember-tide'];
const REFLECTIONS = ['reflect-leaf', 'reflect-eye', 'reflect-moon'];
const GARDEN_SIGN = 'На лепестке проступили месяц и звезда. Такой же знак Горан заметил у мельницы.';
const MILL_SIGN = 'Колесо сдвинуло засов. Слева от него открылась дверь со знаком Гильдии.';
const MURAL = 'Между месяцем и звездой на фреске золотой росток. Уголёк шепчет: «Я караулил эту дверь… Но когда?»';
const MILL_RECORD = 'Запись мельника: «Гильдия велела спрятать линзу. Ключ к тайнику: сперва корень, потом луна, последней вода».';
const FOREST_SIGN = 'Через линзу видно, как свет уходит по корням живого дуба к болотам. Сила не исчезает, её отводят.';
const HERBALIST = 'Травница: «От совы осталось отражение. Ищи круги на воде: внизу лист, над ним глаз, выше всех луна».';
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
  if (id === 'chamber') return e.mill.done ? '' : 'Направь воду на колесо. Оно сдвинет засов двери слева.';
  if (id === 'forest') return !e.lens.owned ? 'Найди Лунную линзу в тайной комнате мельника.'
    : s.magic.fire >= 2 || s.magic.telekinesis >= 2 ? '' : 'Для лесной тропы нужны Огонь II или Телекинез II. Достаточно одной силы.';
  return e.forest.done ? '' : e.forest.restored
    ? 'Посмотри через Лунную линзу на свет под правой аркой.'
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
    const clue = !q.mural || !q.record ? 'Сначала осмотри рисунок и старую запись.' : '';
    return [
      control('mural', 'Роспись на стене', 'inspect', bit(q.mural), [inspect], q.mural, unless(q.mural)),
      control('record', 'Запись мельника', 'inspect', bit(q.record), [inspect], q.record, unless(q.record)),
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
        unless(q.veresk, q.trace ? '' : 'Рассмотри след под корнями через Лунную линзу.')),
      control('tree-stones', 'Камни на молодых корнях', 'cast', bit(q.stones), [choice('telekinesis', 'Сдвинуть Телекинезом')],
        q.stones, unless(q.stones, tree)),
      control('tree-bramble', 'Сухие путы', 'cast', bit(q.bramble), [choice('fire', 'Снять сухие путы Огнём')],
        q.bramble, unless(q.bramble, tree)),
      control('tree-roots', 'Корневая сеть', 'familiar', bit(q.roots), [choice('veresk', 'Попросить Вереска найти живые корни')],
        q.roots, unless(q.roots, tree || (!(q.stones && q.bramble) ? 'Освободи корни от камней и сухих пут.'
          : familiar.active !== 'veresk' ? 'Выбери Вереска своим спутником.' : ''))),
      control('tree-heart', 'Сердце древнего дерева', 'cast', bit(q.restored), [choice('life', 'Пробудить Жизнью')], q.restored,
        unless(q.restored, tree || (!q.roots ? 'Пусть Вереск найдёт живые корни.' : ''))),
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
      q.roots, unless(q.roots, !q.water ? 'Сначала попроси Капеля отвести воду с тропы.'
        : familiar.active !== 'veresk' ? 'Выбери Вереска своим спутником.' : '')),
    ...REFLECTIONS.map((id, i) => control(id, ['Отражение листа', 'Отражение глаза', 'Отражение луны'][i], 'inspect',
      bit(q.reflections.includes(id)), [inspect], q.reflections.includes(id),
      unless(q.reflections.includes(id), q.roots ? '' : 'Открой водный и корневой проходы.'))),
    control('owl', 'Сова за отражением', 'rescue', bit(q.owl), [choice('rescue', 'Освободить сову')], q.owl,
      unless(q.owl, q.reflected ? '' : 'Сначала сними иллюзию тремя отражениями.')),
    control('astral-echo', 'Шёпот под водой', 'cast', bit(q.echo), [choice('astral', 'Применить Астрал I')], q.echo,
      unless(q.echo, q.owl && s.magic.astral >= 1 ? '' : 'Освободи сову и узнай Астрал.')),
  ];
}

// The same step drives the HUD, the journal and the cat. Nothing here is
// persisted: resuming an old save or taking a different order is harmless.
// The short reminder names the gesture; only a second request gives a solution.
const step = (focus, detail, hint, clue = hint) => ({ focus, detail, hint, clue });
const exit = (detail, hint) => step('scene-exit', detail, hint, 'Дойди до нижней тропы и коснись указателя.');
function gardenStep(e) {
  if (e.garden.done) return e.mill.done
    ? exit('Цветок ожил. Выйди в деревню.', 'Зеркала теперь сами держат свет.')
    : exit('Выйди из сада к мельнице Гордея.', 'На лепестке знак Гильдии. Такой же видели у колеса к северо-востоку от доски.');
  if (e.garden.mirrors.west !== 1)
    return step('mirror-west', 'Поверни левое зеркало к правому.', 'Свет падает на левое зеркало. Коснись его, чтобы повернуть луч.',
      'Поворачивай левое зеркало касаниями, пока луч не попадёт на правое.');
  return step('mirror-east', 'Правым зеркалом освети цветок.', 'Первый луч на месте. Теперь поверни второе зеркало.',
    'Касайся правого зеркала, пока свет не попадёт на бутон.');
}

function millStep(e) {
  const { stones, gates, done } = e.mill;
  if (done) return e.chamber.done
    ? exit('Колесо крутится. Выйди в деревню.', 'Для помола живых корней нужна мастерская.')
    : step('passage-chamber', 'Войди в дверь слева от колеса.', 'Слышишь? Колесо сдвинуло засов. Что за этой дверью?',
      'Подойди к двери вверху слева и коснись указателя.');
  if (stones.west === 'channel' || stones.east === 'channel') {
    const top = stones.west === 'channel';
    return step(top ? 'stone-west' : 'stone-east', 'Перетащи ' + (top ? 'верхний' : 'нижний') + ' камень на берег.',
      'В желобе застряли камни. С берега их можно вытянуть Телекинезом.',
      'Зажми камень и перетащи его в отмеченный круг на берегу.');
  }
  if (gates.center === 'open')
    return step('gate-center', 'Перекрой отвод мимо колеса.', 'Часть воды уходит в сторону. Проследи за потоком.',
      'Коснись бокового отвода слева. Верхний и нижний шлюзы должны быть открыты.');
  const upper = gates.west === 'closed';
  return step(upper ? 'gate-west' : 'gate-east', 'Пусти воду по желобу к колесу.',
    'Отвод закрыт. Где ещё задерживается вода?', 'Открой ' + (upper ? 'верхний' : 'нижний') + ' шлюз касанием.');
}

function chamberStep(e) {
  const { mural, record, braziers, done } = e.chamber;
  if (done) return exit('Поднимись обратно на мельницу.',
    e.forest.entered ? 'Тайник уже пуст.' : 'Линза покажет лесную тропу к северу от доски. Дома можно оставить лишнее в сундуке.');
  if (!mural) return step('mural', 'Рассмотри фреску на стене.', 'Видишь месяц и звезду? Присмотрись к знаку между ними.', 'Коснись старой фрески вверху слева.');
  if (!record) return step('record', 'Прочитай запись мельника.', 'На бумаге остался оттиск печати.', 'Коснись записи справа от двери.');
  const i = braziers.length;
  return step(BRAZIERS[i], 'Зажги чаши по записи · ' + i + '/3', 'Свет поднимается из земли в небо и отражается в воде.',
    'Удерживай чашу ' + ['Корня слева', 'Луны в центре', 'Воды справа'][i] + ' до вспышки Огня.');
}

function forestStep(e, f) {
  const q = e.forest;
  if (q.done) {
    if (e.swamp.owl) return exit('Вернись в деревню к мельнице.', 'За мельницей начинается торговый тракт. У дома ждёт Савва.');
    if (!f.owned.kapel)
      return exit('Вернись к Спящему роднику за Капелем.', 'У воды понадобится лисёнок. Родник к юго-востоку от доски.');
    return step('passage-swamp', 'Пройди под правой аркой на болота.',
      e.swamp.owl ? 'У руин осталось эхо старого заклятия.' : e.swamp.water ? 'Продолжи путь к руинам за водой.'
        : 'За аркой свет теряется в тумане. Возьми с собой Капеля.',
      'Коснись указателя за дубом, вверху справа.');
  }
  if (!e.lens.equipped && (!q.trace || q.restored))
    return step(null, 'Надень Лунную линзу.', 'Без неё свет под корой не разглядеть.', 'В журнале выбери Лунную линзу и надень её.');
  if (!q.trace) return step('root-trace', 'Проведи свет от земли к дубу.', 'Соедини светлые узелки корня. Чёрная ветвь мертва.',
    'Веди пальцем от нижнего узелка вверх по зелёной нити. Не отрывайся до конца.');
  if (!q.veresk) return step('fawn', 'Удерживай свет у оленёнка.', 'Смотри на рожки. Оленёнок показывает, как разбудить живой росток.',
    'Нажми и удерживай оленёнка, пока росток не раздвинет корни.');
  if (!q.stones) return step('tree-stones', 'Убери завал у дуба Телекинезом.', 'Камень слева придавил молодые побеги.',
    'Перетащи камень слева от ствола к метке на земле.');
  if (!q.bramble) return step('tree-bramble', 'Сожги сухие путы на корнях.', 'Справа лоза иссохла. Живые побеги не трогай.',
    'Нажми и удерживай сухие путы справа от дуба.');
  if (!q.roots) return step('tree-roots', f.active === 'veresk' ? 'Покажи Вереску корни дуба.' : 'Возьми Вереска в спутники.',
    'Вереск слышит, в каком корне ещё бьётся жизнь.', 'Выбери Вереска спутником, затем коснись корней под дубом.');
  if (!q.restored) return step('tree-heart', 'Пробуди сердце дуба Жизнью.', 'Корень светится. Дай дереву ту же силу, что и ростку.',
    'Удерживай светящееся сердце в стволе дуба.');
  return step('swamp-trace', 'Осмотри свет под правой аркой.', 'Дерево ожило, но свет всё ещё уходит из корней.',
    'Коснись светящегося следа справа вверху. Линза покажет, куда уходит сила.');
}

function swampStep(e, f) {
  const q = e.swamp;
  if (q.echo) return exit('Вернись через лес в деревню.', 'В журнале остался приказ Гильдии. Дальше след ведёт на север.');
  if (q.owl) return step('astral-echo', 'Исследуй эхо Печати Астралом I.', 'Сова на свободе. Слышишь шёпот под водой? Астрал покажет прошлое.',
    'Удерживай отблеск Печати у руин, чтобы услышать приказ.');
  if (q.reflected) return step('owl', 'Освободи сову у руин.', 'Отражение рассеялось. Теперь видна настоящая сова.', 'Коснись совы справа у руин.');
  if (!q.herbalist && !q.water) return step('herbalist', 'Расспроси травницу у воды.', 'Похоже, мы не первые, кто заметил эти огни.',
    'Подойди к травнице слева от тропы и коснись её.');
  if (!q.water) {
    if (!f.owned.kapel) return exit('Вернись через лес за Капелем.', 'Освободи лисёнка у Спящего родника к юго-востоку от доски.');
    return step('swamp-water', f.active === 'kapel' ? 'Попроси Капеля отвести воду.' : 'Возьми Капеля в спутники.',
      'Лисёнок умеет управлять течением.', 'Выбери Капеля спутником и коснись воды на тропе у травницы.');
  }
  if (!q.roots) return step('swamp-roots', f.active === 'veresk' ? 'Подними с Вереском корневой мост.' : 'Возьми Вереска в спутники.',
    'Там, где сошла вода, показались живые корни.', 'Выбери Вереска спутником и коснись корней у воды.');
  const i = q.reflections.length;
  return step(REFLECTIONS[i], 'Проверь отражения · ' + i + '/3',
    'Ищи круги на воде. Начни с того, что растёт у земли, и поднимайся к небу.',
    'Коснись отражения ' + ['листа', 'глаза', 'луны'][i] + '. Весь путь: лист, глаз, луна.');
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

// Outside, direct the player to a reachable landmark, not a room in another
// map. The optional evidence remains visible after the owl's actual rescue.
function villageLead(s, e, f) {
  const lead = (id, title, detail, target) => ({ id, title, detail, target });
  if (!s.orders) return lead('board', 'Первый заказ', 'Сдай заказ с доски. Веда ждёт вестей.', 'board');
  if (!e.garden.done) return lead('garden', 'Сад Веды', 'Помоги цветку в саду к западу от доски.', 'veda-garden');
  if (!e.mill.done) return lead('mill', 'Знак у мельницы', 'Проверь колесо к северо-востоку от доски.', 'mill');
  if (!e.chamber.done) return lead('chamber', 'Тайная комната', 'На мельнице войди в дверь слева от колеса.', 'mill');
  if (!e.forest.done) {
    const reason = access(s, e, 'forest');
    const detail = reason ? 'Изучи Огонь II или Телекинез II.' : !e.lens.equipped && !e.forest.route
      ? 'Надень Лунную линзу у лесной тропы.' : e.forest.entered ? 'Вернись к дубу в лесу.' : 'След линзы ведёт на север от доски.';
    return lead('forest', 'Лесная тропа', detail, 'forest-gate');
  }
  if (!f.owned.kapel) return lead('shrine', 'Водяной лисёнок', 'Освободи Капеля у Спящего родника.', 'shrine');
  if (!e.swamp.owl) return lead('swamp', 'Болотные огни', 'Пройди через арку справа от дуба.', 'forest-gate');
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
      : mirrors.west === 1 ? 'Луч попал на правое зеркало. Поверни его к цветку.'
        : 'Луч не доходит до правого зеркала. Поверни левое.', done ? { coins: 25, xp: 10, item: 'seedLunarflower' } : {});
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
      ? 'Колесо крутится! Слева открылась дверь · +45 монет · +15 опыта.'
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
      const message = 'Чаши погасли. Начни с корня, дальше следуй записи мельника.';
      return q.braziers.length ? update({ chamber: { ...q, braziers: [] } }, message) : fail(message);
    }
    const braziers = [...q.braziers, id], done = braziers.length === BRAZIERS.length;
    const found = done ? { lens: { owned: true, equipped: true } } : {};
    return update({ chamber: { ...q, braziers, done }, ...found }, done
      ? 'Линза надета. Видна тропа в лес. Дома открыт сундук · +30 монет · +20 опыта.'
      : 'Руна откликнулась. Возьми следующий знак из записи.', done ? { coins: 30, xp: 20 } : {});
  }
  if (target === 'forest') {
    if (id === 'root-trace') return update({ forest: { ...q, trace: true } },
      'Оленёнок тянется к свету. Удерживай его сияние, чтобы пробудить росток.');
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
      'Вереск нашёл живой корень. Направь к нему Жизнь.');
    if (id === 'tree-heart') {
      if (!(s.magic.life >= 1)) return fail('Сначала изучи Жизнь I.');
      return update({ forest: { ...q, restored: true } }, 'Древнее дерево зеленеет. Открыты пыльца и сок · +55 монет · +25 опыта.',
        { coins: 55, xp: 25 });
    }
    return update({ forest: { ...q, done: true } }, 'Свет уходит к болотам. Там понадобится Капель · +20 монет · +10 опыта.',
      { coins: 20, xp: 10 });
  }
  if (id === 'herbalist') return update({ swamp: { ...q, herbalist: true } }, HERBALIST);
  if (id === 'swamp-water') return update({ swamp: { ...q, water: true } },
    'Капель отвёл воду с тропы. Путь к корням открыт · +20 монет · +10 опыта.', { coins: 20, xp: 10 });
  if (id === 'swamp-roots') return update({ swamp: { ...q, roots: true } },
    'Вереск поднял корневую переправу к руинам · +25 монет · +15 опыта.', { coins: 25, xp: 15 });
  if (id === 'owl') return update({ swamp: { ...q, owl: true, done: true } },
    'Сова свободна! Теперь тебе доступен Астрал I. Прислушайся к шёпоту в воде · +75 монет · +30 опыта.',
    { coins: 75, xp: 30, magic: { astral: Math.max(s.magic.astral ?? 0, 1) } });
  if (id === 'astral-echo') return update({ swamp: { ...q, echo: true } }, ECHO);
  if (REFLECTIONS[q.reflections.length] !== id) {
    const message = 'Отражения погасли. Начни с листа и двигайся от земли к небу.';
    return q.reflections.length ? update({ swamp: { ...q, reflections: [] } }, message) : fail(message);
  }
  const reflections = [...q.reflections, id], reflected = reflections.length === REFLECTIONS.length;
  return update({ swamp: { ...q, reflections, reflected } }, reflected
    ? 'Иллюзия рассеялась. Теперь можно освободить лунную сову.' : 'На воде остался настоящий знак.');
}
