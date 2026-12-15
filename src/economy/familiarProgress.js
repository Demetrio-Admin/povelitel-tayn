// Связь с Капелем живёт в уже существующей Trial 7. Источник истины —
// журнал действий: ни загруженный кошелёк, ни часы экрана не выдают награду.
export const CACHE2_TARGET = 'fox-cache2';
export const WATER_TARGET = 'water-pool';
export const WATER_ITEM = 'waterlily';
export const WATER_REFRESH_MS = 480000;
export const WATER_SELL = 22;
export const WATER_BUY = 64;

const XP = [0, 15, 75, 250, 700];
const PRICES = [0, 50, 250, 850, 2500];
const WORKING_TIER = 2;
const roman = ['', 'I', 'II', 'III', 'IV', 'V'];
const BRANCHES = [
  ['sense', 'Чутьё источника', { herb: 2 }, [
    'Замечает первый тайник и подсказывает, где искать руническую пыль.',
    'Находит второй тайник. Его ещё надо открыть на месте.',
    'Будет различать следы редких ингредиентов.',
    'Будет различать несколько следов в новой области.',
    'Будет находить следы особых находок.',
  ]],
  ['water', 'Водная магия', { mushroom: 1 }, [
    'Капель прислушивается к воде у родника.',
    'Открывает испытание у заводи. Пройди его, чтобы собирать кувшинку.',
    'Появятся новые задачи у воды.',
    'Появятся задачи на открытие водных проходов.',
    'Появятся задачи на восстановление источников.',
  ]],
  ['garden', 'Садовая роса', { herb: 2 }, [
    'Капель знакомится с грядками.',
    'По твоей просьбе убирает 20% оставшегося времени. Один раз на каждую посадку.',
    'Появятся приёмы для более редких растений.',
    'Появятся приёмы для защиты посадок.',
    'Появятся приёмы для целого участка.',
  ]],
];
const resources = { herb: 'лунная трава', mushroom: 'лесной гриб' };
const LESSON_SOURCES = new Set(['dust1', 'dust2']);
const ACTIONS = new Set(['FOX_UPGRADE', 'FOX_SENSE2', 'FOX_CACHE2', 'FOX_WATER', 'FOX_WATER_HARVEST', 'FOX_BLESS']);
export const isFamiliarAction = type => ACTIONS.has(type);
const familiar = s => s.free?.adventure?.familiar;
const branchLevel = (s, id) => familiar(s)?.levels?.[id] ?? 1;
const hasFox = s => s.free?.adventure?.fox === true;
const clock = (s, t) => Number.isSafeInteger(t) ? Math.max(s.now, t) : s.now;

const TRIAL = [
  {
    title: 'Пробуждение заводи',
    text: 'У притока в камышах застряла ветка. За ней рябь стихает, и росток у дальней кромки совсем поник.',
    choices: [
      { id: 'stir-silt', title: 'Взбаламутить ил в заводи' },
      { id: 'free-reeds', title: 'Освободить приток от ветки' },
    ],
    answer: 'free-reeds', miss: 'Ил поднялся, но струя не пошла. Посмотри, что держит воду у камыша.',
    success: 'Приток ожил. По воде к дальнему берегу побежали круги.',
  },
  {
    title: 'Где распустится кувшинка?',
    text: 'Капель пускает круг по воде. У берега тянется неподвижный бутон, а по кругам на дальней кромке виден новый росток.',
    choices: [
      { id: 'follow-ripple', title: 'Провести воду по ряби к ростку' },
      { id: 'grab-bud', title: 'Сорвать неподвижный бутон' },
    ],
    answer: 'follow-ripple', miss: 'Пустая оболочка всплыла. Живой росток откликается на круги Капеля.',
    success: 'Кувшинка распустилась. Теперь её можно собрать!',
  },
];

export function waterStatus(s, now = s.now) {
  const step = familiar(s)?.waterStep ?? 0;
  const ready = step === TRIAL.length;
  const nextAt = s.nodes?.[WATER_TARGET]?.readyAt ?? 0;
  const remainingMs = Math.max(0, nextAt - clock(s, now));
  const lock = !hasFox(s) ? 'Сначала познакомься с Капелем.'
    : branchLevel(s, 'water') < WORKING_TIER ? 'Нужна Водная магия II.'
    : !ready ? 'Сначала закончи испытание у заводи.' : '';
  const canTrial = hasFox(s) && branchLevel(s, 'water') >= WORKING_TIER && !ready;
  const current = canTrial ? TRIAL[step] : undefined;
  const trial = current ? { title: current.title, text: current.text, choices: current.choices.map(ch => ({ ...ch })) } : null;
  return {
    step, ready, canTrial, canHarvest: !lock && !remainingMs, lock,
    reason: lock || (remainingMs ? 'Новый цветок через ' + Math.ceil(remainingMs / 1000) + ' с.' : ''),
    nextAt, remainingMs, trial, target: WATER_TARGET,
  };
}

function gardenStatus(s, now) {
  const crop = s.crop;
  const remainingMs = crop ? Math.max(0, crop.readyAt - clock(s, now)) : 0;
  const savedMs = Math.floor(remainingMs / 5);
  const reason = !hasFox(s) ? 'Сначала познакомься с Капелем.'
    : branchLevel(s, 'garden') < WORKING_TIER ? 'Нужна Садовая роса II.'
    : !s.bed ? 'Поставь грядку в усадьбе.'
    : !crop ? 'Посади лунную траву.'
    : !remainingMs ? 'Трава уже созрела.'
    : crop.blessed ? 'На этой посадке уже есть роса.'
    : !savedMs ? 'Трава почти созрела.' : '';
  return { available: !reason, reason, remainingMs, savedMs, plantedAt: crop?.plantedAt ?? null };
}

function senseStatus(s) {
  const a = s.free?.adventure, f = familiar(s);
  const claimed = !!f?.cache2Claimed, sensed = !!f?.cache2Sensed;
  const reason = !hasFox(s) ? 'Сначала познакомься с Капелем.'
    : !a.claimed ? 'Сначала открой первый тайник у родника.'
    : branchLevel(s, 'sense') < WORKING_TIER ? 'Нужно Чутьё источника II.'
    : claimed ? 'Второй тайник уже открыт.'
    : sensed ? 'Иди к найденному тайнику.' : '';
  return { sensed, claimed, canSense: !reason, reason, target: CACHE2_TARGET };
}

export function familiarStatus(s, now = s.now) {
  const a = s.free?.adventure;
  const present = hasFox(s);
  const marks = familiar(s)?.marks ?? [];
  const extraXP=Math.max(0,s.free?.expansion?.pets?.entries?.kapel?.xp||0);
  const xp = present ? (a.claimed ? 10 : 0) + 5 * marks.length + extraXP : 0;
  const rank = present ? XP.reduce((value, threshold) => value + Number(xp >= threshold), 0) : 0;
  const nextXP = XP[Math.max(1, rank)] ?? null;
  const branches = Object.fromEntries(BRANCHES.map(([id, title, ingredients, effects]) => {
    const level = present ? branchLevel(s, id) : 0;
    const tiers = XP.map((threshold, i) => {
      const step = i + 1;
      const price = PRICES[i];
      const materials = step === WORKING_TIER ? { ...ingredients } : {};
      const future = step > WORKING_TIER, owned = level >= step;
      const missing = Object.entries(materials).find(([key, n]) => (s.inventory[key] ?? 0) < n);
      const reason = future ? 'Появится в следующих обновлениях.'
        : !present ? 'Сначала познакомься с Капелем.'
        : owned ? 'Уже изучено.'
        : xp < threshold ? 'Связь с Капелем: ' + xp + '/' + threshold + ' опыта.'
        : s.coins < price ? 'Не хватает монет: ' + (price - s.coins) + '.'
        : missing ? 'Не хватает: ' + resources[missing[0]] + ' × ' + (missing[1] - (s.inventory[missing[0]] ?? 0)) + '.' : '';
      return { level: step, rankLabel: roman[step], xp: threshold, price, materials,
        available: !reason, reason, future, owned, effect: effects[i] };
    });
    return [id, { id, title, level, next: tiers[level] ?? null, tiers }];
  }));
  return { present, xp, xpDust: [...marks], rank, rankLabel: roman[rank], nextXP, branches,
    cache2: senseStatus(s), water: waterStatus(s, now), garden: gardenStatus(s, now) };
}

// Срабатывает при успешном CAST, а не при открытии подсказки. Для старого
// сохранения это же событие начисляет связь при воспроизведении журнала.
export function recordFamiliarLesson(s, target) {
  if (!hasFox(s) || !LESSON_SOURCES.has(target)) return null;
  const f = familiar(s), marks = f?.marks ?? [];
  if (marks.includes(target)) return null;
  return { ...s.free.adventure, familiar: { ...f, marks: [...marks, target] } };
}

export function applyFamiliar(s, a, ok, fail) {
  if (!hasFox(s)) return fail('Сначала познакомься с Капелем.');
  const { type, id, target } = a;
  const f = familiar(s), adventure = s.free.adventure;
  const advance = (change, message, patch = {}) => ok('free', message, {
    free: { ...s.free, adventure: { ...adventure, familiar: { ...f, ...change } } },
    ...patch,
  });
  if (type === 'FOX_UPGRADE') {
    if (target !== undefined && target !== 'kapel') return fail('Попроси об этом Капеля.');
    const branch = familiarStatus(s).branches;
    if (!Object.hasOwn(branch, id)) return fail('Выбери одно умение Капеля.');
    const { level, next, title } = branch[id];
    if (a.step !== undefined && a.step !== String(next?.level)) return fail('Проверь ступень умения.');
    if (!next?.available || level !== 1) return fail(next?.reason || 'Это умение уже изучено.');
    const inventory = { ...s.inventory };
    for (const [item, amount] of Object.entries(next.materials)) inventory[item] -= amount;
    return advance({ levels: { ...f?.levels, [id]: next.level } },
      title + ' ' + next.rankLabel + ' · −' + next.price + ' монет',
      { inventory, coins: s.coins - next.price });
  }
  if (type === 'FOX_SENSE2' || type === 'FOX_CACHE2') {
    const q = senseStatus(s);
    if (target !== undefined && target !== q.target && !(type === 'FOX_SENSE2' && target === 'kapel'))
      return fail('Здесь нет этого тайника.');
    if (type === 'FOX_SENSE2') {
      if (!q.canSense) return fail(q.reason);
      return advance({ cache2Sensed: true }, 'Капель уловил новый след. Тайник отмечен на карте.');
    }
    if (!q.sensed || q.claimed) return fail(q.reason || 'Сначала попроси Капеля найти тайник.');
    return advance({ cache2Claimed: true }, 'Тайник открыт: руническая пыль +1 · смола +1.', {
      inventory: { ...s.inventory, dust: (s.inventory.dust ?? 0) + 1, resin: (s.inventory.resin ?? 0) + 1 },
    });
  }
  if (type === 'FOX_WATER' || type === 'FOX_WATER_HARVEST') {
    if (target !== undefined && target !== WATER_TARGET) return fail('Капель ждёт у заводи.');
    const w = waterStatus(s);
    if (type === 'FOX_WATER') {
      if (!w.canTrial) return fail(w.ready ? 'Заводь уже ожила.' : w.reason);
      const puzzle = TRIAL[w.step];
      if (a.choice !== puzzle.answer) return fail(puzzle.miss);
      return advance({ waterStep: w.step + 1 }, puzzle.success);
    }
    if (!w.canHarvest) return fail(w.reason);
    // Учитываем время последнего успешного сбора, а не количество
    // открытий окна. Никаких фоновых начислений за пропущенные циклы.
    const previous = s.nodes[WATER_TARGET];
    const day = Math.floor((s.now + 18000000) / 86400000);
    return ok('free', 'Кувшинка +1 · следующий цветок через 8 мин', {
      inventory: { ...s.inventory, [WATER_ITEM]: (s.inventory[WATER_ITEM] ?? 0) + 1 },
      nodes: { ...s.nodes, [WATER_TARGET]: {
        uses: previous?.day === day ? previous.uses + 1 : 1, day, readyAt: s.now + WATER_REFRESH_MS,
      } },
      gathered: s.gathered.includes(WATER_TARGET) ? s.gathered : [...s.gathered, WATER_TARGET],
    });
  }
  if (type === 'FOX_BLESS') {
    if (target !== undefined && target !== 'bed') return fail('Роса нужна лунной траве на грядке.');
    const g = gardenStatus(s, s.now);
    if (!g.available) return fail(g.reason);
    if (a.step !== undefined && a.step !== String(g.plantedAt)) return fail('На грядке уже другая посадка.');
    return ok('free', 'Капель оставил росу · до урожая на ' + Math.ceil(g.savedMs / 1000) + ' с меньше', {
      crop: { ...s.crop, readyAt: s.crop.readyAt - g.savedMs, blessed: true },
    });
  }
  return fail('Такого умения нет.');
}
