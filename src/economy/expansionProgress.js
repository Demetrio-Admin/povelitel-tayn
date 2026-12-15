// Три главы одной пробной игры. Все деньги, находки и открытия начисляются
// только при законном действии в журнале. Перемещение между картами бесплатно.
const ADVENTURE_ACTIONS = new Set(['EXP_PUZZLE', 'EXP_ENTER', 'EXP_EXIT', 'EXP_FAMILIAR', 'EXP_EQUIP', 'EXP_GATHER']);
export const isExpansionAction = type => ADVENTURE_ACTIONS.has(type);

export const EXPANSION_SCENES = Object.freeze({
  garden: 'Зачарованный сад',
  mill: 'Затихшая мельница',
  chamber: 'Тайная комната мельника',
  forest: 'Лес, который забыл весну',
  swamp: 'Болота шепчущих огней',
});
const PETS = {
  kapel: 'Капель', veresk: 'Вереск', owl: 'Лунная сова',
  salamander: 'Огненная саламандра', griffin: 'Серебряный грифон', dragon: 'Астральный дракон',
};
const BRAZIERS = ['ember-roots', 'ember-moon', 'ember-tide'];
const REFLECTIONS = ['reflect-leaf', 'reflect-eye', 'reflect-moon'];
const MURAL = 'На росписи дерево стоит в лунном свете, внизу вода несёт этот свет к мельнице.';
const MILL_RECORD = 'В записи: «Сперва разбуди корни, потом позови луну, а уж после отпусти волну».';
const HERBALIST = 'Травница: «Ищи настоящий след. Снизу лист, выше глаз, в небе луна. Не верь тем огням, что не оставляют кругов».';
const ECHO = 'Астрал вернул забытый голос: «Отнеси свет к северной башне. В журнале Гильдии запиши: источник погас сам».';
const SOURCE_META = {
  forestroot: { scene: 'forest', title: 'Живой корень', amount: 1, interval: 180000 },
  pollen: { scene: 'forest', title: 'Серебряная пыльца', amount: 1, interval: 210000 },
  treesap: { scene: 'forest', title: 'Сок древнего дерева', amount: 1, interval: 300000 },
  marshreed: { scene: 'swamp', title: 'Болотный камыш', amount: 2, interval: 180000 },
  mistflower: { scene: 'swamp', title: 'Туманный цветок', amount: 1, interval: 240000 },
  astraldust: { scene: 'swamp', title: 'Астральная пыль', amount: 1, interval: 480000 },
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
  if (id === 'garden') return s.orders ? '' : 'Сначала выполни первый заказ жителя.';
  if (id === 'mill') return e.garden.done ? '' : 'Веда знает путь к мельнице. Сначала помоги ей в саду.';
  if (id === 'chamber') return e.mill.done ? '' : 'Оживи мельницу, чтобы открыть дверцу.';
  if (id === 'forest') return !e.lens.owned ? 'Найди Лунную линзу в тайной комнате мельника.'
    : s.magic.fire >= 2 || s.magic.telekinesis >= 2 ? '' : 'Для лесной тропы нужны Огонь II или Телекинез II. Достаточно одной силы.';
  return e.forest.done ? '' : 'Восстанови дерево и найди болотную тропу у его корней.';
}

export function expansionFamiliars(s, e = s.free?.expansion) {
  const owned = {
    kapel: !!s.free?.adventure?.fox, veresk: !!e?.forest.veresk, owl: !!e?.swamp.owl,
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
      : id === 'marshreed' && !e.swamp.water ? 'Попроси Капеля провести воду к мосткам.'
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
  if (scene === 'garden') {
    const q = e.garden;
    return ['west', 'east'].map((side, i) => control('mirror-' + side, i ? 'Правое зеркало' : 'Левое зеркало',
      'rotate', String(q.mirrors[side]), [choice('turn', 'Повернуть Телекинезом')],
      q.mirrors[side] === (i ? 3 : 1), unless(q.done)));
  }
  if (scene === 'mill') {
    const q = e.mill;
    return ['west', 'east'].map((side, i) => control('stone-' + side, i ? 'Камень справа' : 'Камень слева', 'drag',
      q.stones[side], [choice('bank', 'Телекинезом на берег'), choice('channel', 'Вернуть в русло')],
      q.stones[side] === 'bank', unless(q.done))).concat(['west', 'center', 'east'].map((side, i) =>
      control('gate-' + side, ['Левая заслонка', 'Средняя заслонка', 'Правая заслонка'][i], 'switch',
        q.gates[side], [choice('turn', q.gates[side] === 'open' ? 'Опустить' : 'Поднять')],
        q.gates[side] === (i === 1 ? 'closed' : 'open'), unless(q.done))));
  }
  if (scene === 'chamber') {
    const q = e.chamber;
    const clue = !q.mural || !q.record ? 'Сначала осмотри рисунок и старую запись.' : '';
    return [
      control('mural', 'Роспись на стене', 'inspect', bit(q.mural), [inspect], q.mural, unless(q.mural)),
      control('record', 'Запись мельника', 'inspect', bit(q.record), [inspect], q.record, unless(q.record)),
      ...BRAZIERS.map((id, i) => control(id, ['Руна корней', 'Руна луны', 'Руна волны'][i], 'cast',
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
          : familiar.active !== 'veresk' ? 'Позови Вереска в активный слот.' : ''))),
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
    control('swamp-water', 'Обмелевшие мостки', 'familiar', bit(q.water), [choice('kapel', 'Позвать Капеля к воде')],
      q.water, unless(q.water, !familiar.owned.kapel ? 'Сначала освободи Капеля у Спящего родника.'
        : familiar.active !== 'kapel' ? 'Позови Капеля в активный слот.' : '')),
    control('swamp-roots', 'Низкие корни над водой', 'familiar', bit(q.roots), [choice('veresk', 'Позвать Вереска к корням')],
      q.roots, unless(q.roots, !q.water ? 'Капель сначала должен провести воду к мосткам.'
        : familiar.active !== 'veresk' ? 'Позови Вереска в активный слот.' : '')),
    ...REFLECTIONS.map((id, i) => control(id, ['Отражение листа', 'Отражение глаза', 'Отражение луны'][i], 'inspect',
      bit(q.reflections.includes(id)), [inspect], q.reflections.includes(id),
      unless(q.reflections.includes(id), q.roots ? '' : 'Открой водный и корневой проходы.'))),
    control('owl', 'Сова за отражением', 'rescue', bit(q.owl), [choice('rescue', 'Освободить сову')], q.owl,
      unless(q.owl, q.reflected ? '' : 'Сначала сними иллюзию тремя отражениями.')),
    control('astral-echo', 'Шёпот под водой', 'cast', bit(q.echo), [choice('astral', 'Применить Астрал I')], q.echo,
      unless(q.echo, q.owl && s.magic.astral >= 1 ? '' : 'Освободи сову и узнай Астрал.')),
  ];
}

const instructions = {
  garden: 'Поверни два зеркала Телекинезом. Луч должен пройти от первого зеркала ко второму, затем к увядшему ростку.',
  mill: 'Вытяни оба камня на берег. Средний канал течёт мимо колеса — закрой его заслонкой. Пусть вода идёт по двум боковым.',
  chamber: 'Сопоставь роспись со старой записью. Зажги руны в том порядке, о котором рассказал мельник.',
  forest: 'Лунная линза показывает светящиеся следы. Осмотри корни, а затем узнай, почему дерево не просыпается.',
  swamp: 'Капель управляет водой, Вереск — корнями. У руин прочитай на воде историю пути: живое у земли, наблюдающее в сумерках, свет над ними.',
};
const starts = { garden: 'Веда просит вернуть свет увядшему ростку.', mill: 'Гордей не слышит колесо: поток пропал.',
  chamber: 'Под мельницей сохранилась запись о древней Лунной линзе.',
  forest: 'Из-за мёртвых корней слышится тонкое фырканье.',
  swamp: 'Травница говорит, что огни над болотом повторяют только часть правды.' };

export function expansionStatus(s, now = s.now) {
  const e = s.free?.expansion;
  const familiar = expansionFamiliars(s, e);
  const scenes = Object.fromEntries(Object.entries(EXPANSION_SCENES).map(([id, title]) => {
    const reason = access(s, e, id);
    const hint = id === 'chamber' && e?.chamber.record ? MILL_RECORD
      : id === 'swamp' && e?.swamp.herbalist ? HERBALIST : instructions[id];
    return [id, {
      id, title, reason, available: !reason, done: !!e?.[id]?.done, entered: !!e?.[id]?.entered,
      intro: starts[id], hint,
      controls: controls(s, e, id, familiar),
      resources: Object.keys(SOURCE_META).filter(key => SOURCE_META[key].scene === id)
        .map(key => expansionSource(s, key, now)),
      ...(id === 'forest' ? { route: e?.forest.route ?? null, routes: forestRoutes(s) } : {}),
    }];
  }));
  const day = !e ? 0 : scenes.swamp.available ? 3 : scenes.forest.available ? 2 : 1;
  const next = Object.keys(scenes).find(id => !scenes[id].done) || null;
  const lens = { owned: !!e?.lens.owned, equipped: !!e?.lens.equipped };
  const memories = [
    ...(e?.chamber.mural ? [{ scene: 'chamber', id: 'mural', text: MURAL }] : []),
    ...(e?.chamber.record ? [{ scene: 'chamber', id: 'record', text: MILL_RECORD }] : []),
    ...(e?.swamp.herbalist ? [{ scene: 'swamp', id: 'herbalist', text: HERBALIST }] : []),
    ...(e?.swamp.echo ? [{ scene: 'swamp', id: 'astral-echo', text: ECHO }] : []),
  ];
  return { enabled: !!e, scene: e?.scene ?? null, day, complete: !!e?.swamp.done, next, scenes, lens, familiar,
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
    if (reward.xp) changes.xp = s.xp + reward.xp;
    if (reward.magic) changes.magic = { ...s.magic, ...reward.magic };
    if (reward.item) {
      changes.inventory = { ...s.inventory, [reward.item]: (s.inventory[reward.item] ?? 0) + (reward.amount ?? 1) };
    }
    return ok(s.stage, message, changes);
  };
  if (type === 'EXP_ENTER') {
    const reason = access(s, e, target);
    if (reason) return fail(reason);
    if (e.scene === target) return fail('Ты уже здесь.');
    let visited = target === 'forest' || target === 'swamp' ? { [target]: { ...e[target], entered: true } } : {};
    if (target === 'forest') {
      const selected = picked ?? e.forest.route;
      const route = forestRoutes(s).find(path => path.id === selected);
      if (!route?.available) return fail(route?.reason || 'Выбери, как открыть лесную тропу: Огнём II или Телекинезом II.');
      visited = { forest: { ...e.forest, entered: true, route: e.forest.route || route.id } };
    }
    return update({ scene: target, ...visited });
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
      ? 'Лунный цветок раскрылся! Веда оставила семена · +25 монет · +10 опыта.'
      : 'Зеркало повернулось. Проследи за лучом.', done ? { coins: 25, xp: 10, item: 'seedLunarflower' } : {});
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
      ? 'Колесо снова крутится. Открыты помол и дверца вниз · +45 монет · +15 опыта.'
      : stone ? 'Камень переместился. Слышно, как меняется поток.' : 'Поток сменил русло.',
      done ? { coins: 45, xp: 15 } : {});
  }

  if (!button.choices.some(c => c.id === picked)) return fail('Выбери действие у отмеченного объекта.');
  if (target === 'chamber') {
    if (id === 'mural') return update({ chamber: { ...q, mural: true } }, MURAL);
    if (id === 'record') return update({ chamber: { ...q, record: true } }, MILL_RECORD);
    if (!(s.magic.fire >= 1)) return fail('Для жаровни нужен Огонь I.');
    if (BRAZIERS[q.braziers.length] !== id) {
      const message = 'Пламя не удержалось. Вспомни запись: с чего начинается путь воды?';
      return q.braziers.length ? update({ chamber: { ...q, braziers: [] } }, message) : fail(message);
    }
    const braziers = [...q.braziers, id], done = braziers.length === BRAZIERS.length;
    const found = done ? { lens: { owned: true, equipped: true } } : {};
    return update({ chamber: { ...q, braziers, done }, ...found }, done
      ? 'Лунная линза найдена и надета · +30 монет · +20 опыта.'
      : 'Руна откликнулась. Возьми следующий знак из записи.', done ? { coins: 30, xp: 20 } : {});
  }
  if (target === 'forest') {
    if (id === 'root-trace') return update({ forest: { ...q, trace: true } },
      'Линза показала нить света. Она ведёт к ростку и оленёнку под корнями.');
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
    return update({ forest: { ...q, done: true } }, 'Под корнями видна тропа к болотным огням · +20 монет · +10 опыта.',
      { coins: 20, xp: 10 });
  }
  if (id === 'herbalist') return update({ swamp: { ...q, herbalist: true } }, HERBALIST);
  if (id === 'swamp-water') return update({ swamp: { ...q, water: true } },
    'Капель подвёл воду к мосткам. Путь до корней открыт · +20 монет · +10 опыта.', { coins: 20, xp: 10 });
  if (id === 'swamp-roots') return update({ swamp: { ...q, roots: true } },
    'Вереск поднял корневую переправу к руинам · +25 монет · +15 опыта.', { coins: 25, xp: 15 });
  if (id === 'owl') return update({ swamp: { ...q, owl: true, done: true } },
    'Сова свободна! Теперь тебе доступен Астрал I. Прислушайся к шёпоту в воде · +75 монет · +30 опыта.',
    { coins: 75, xp: 30, magic: { astral: Math.max(s.magic.astral ?? 0, 1) } });
  if (id === 'astral-echo') return update({ swamp: { ...q, echo: true } }, ECHO);
  if (REFLECTIONS[q.reflections.length] !== id) {
    const message = 'На воде дрогнул ложный след. Вспомни: от земли к небу.';
    return q.reflections.length ? update({ swamp: { ...q, reflections: [] } }, message) : fail(message);
  }
  const reflections = [...q.reflections, id], reflected = reflections.length === REFLECTIONS.length;
  return update({ swamp: { ...q, reflections, reflected } }, reflected
    ? 'Иллюзия рассеялась. Теперь можно освободить лунную сову.' : 'На воде остался настоящий знак.');
}
