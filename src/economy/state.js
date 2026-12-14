// Локальная альфа. Рецепты и цена пары настоев из основной игры; сессий,
// платежей и других ключей хранения этот модуль не читает и не изменяет.
import { RECIPES } from '../config/recipes.js';
import { DAILY_POOL } from '../config/daily.js';

export const SAVE_KEY = 'koldovstvo.economy.alpha.v1';
const VERSION = 1;
const simple = RECIPES.potion_life_small;
const coating = RECIPES.resin_flask.needs;
const physician = DAILY_POOL.healer_elixirs;
const daily = Object.freeze([3, 4, 5, 6, 8, 10, 14]);
export const TERMS = Object.freeze({
  help: 20, price: physician.reward.coins, batch: physician.goal.items[simple.result],
  harvest: 2, bed: 40, upgrade: 60, upgradeXP: 40, upgradeDust: 1, milestoneXP: 10,
  orderXP: Object.freeze({ P: 5, S: 8, F: 12 }), settlementXP: 5, extraXP: 2,
  mortar: 50, dryer: 100, coating: 70, lantern: 100, lampFee: 10,
  firstMs: 18000, pMs: 60000, sMs: 90000, dryMs: 65000, fMs: 90000, growMs: 90000,
  potUpgrade: 80, potUpgradeResin: 1, potUpgradeOrders: 7,
  improvedMs: Object.freeze({ P: 45000, S: 52000, F: 70000 }),
  daily, dayOffsetHours: 5,
});

const dayMs = 86400000;
const offset = TERMS.dayOffsetHours * 3600000;
const dayAt = now => Math.floor((now + offset) / dayMs);
const validTime = n => Number.isSafeInteger(n) && n >= 0 && n < 8.64e15 - dayMs;
const sec = ms => Math.max(0, Math.ceil(ms / 1000));
const timer = ms => `${Math.floor(sec(ms) / 60)}:${String(sec(ms) % 60).padStart(2, '0')}`;
const list = (n, item) => Array.from({ length: n }, (_, i) => item + (i + 1));
const points = {
  wood: list(2, 'wood'), stone: list(2, 'stone'),
  herb: list(3, 'herb'), mushroom: list(5, 'mushroom'),
  resin: list(2, 'resin'), dust: list(2, 'dust'), rare: ['rare'],
};
const itemAt = new Map(Object.entries(points).flatMap(([item, ids]) => ids.map(id => [id, item])));
const nodeDelay = { herb: 180000, mushroom: 150000, resin: 150000, dust: 180000 };
const names = {
  wood: 'Дрова', stone: 'Камень', herb: 'Лунная трава', mushroom: 'Лесной гриб',
  resin: 'Смола', dust: 'Руническая пыль', rare: 'Светящийся гриб',
  potion: 'Настой', coating: 'Смоляная пропитка', lantern: 'Светящийся состав',
};
const chores = ['cobweb', 'rubbish', 'broom'];
const gifts = { heal: 5, trail: 2, lantern: 5 };
const plots = [1050, 1185, 1320];

const recipes = {
  G: { needs: { herb: simple.needs.moon_herb, mushroom: simple.needs.forest_mushroom },
    pay: TERMS.help, fee: 0, product: 'potion', count: 1, ms: TERMS.firstMs },
  P: { needs: { herb: TERMS.batch * simple.needs.moon_herb, mushroom: TERMS.batch * simple.needs.forest_mushroom },
    pay: TERMS.price, fee: 0, product: 'potion', count: TERMS.batch, ms: TERMS.pMs },
  S: { needs: { resin: coating.tree_resin, dust: coating.rune_dust },
    pay: TERMS.coating, fee: 0, product: 'coating', count: 1, ms: TERMS.sMs },
  F: { needs: { rare: 1, resin: 1, dust: 1 },
    pay: TERMS.lantern, fee: TERMS.lampFee, product: 'lantern', count: 1, ms: TERMS.fMs },
};

// Дни — главы рассказа, а не календарные замки. Сделки никогда не повторяются
// за вход в окно, набор реплик, таймер или новое начало реального дня.
const help = { id: 'help', kind: 'G', xp: TERMS.milestoneXP, day: 1, client: 'Горан', target: 'goran',
  title: 'Помоги малиновке', text: 'У птицы поранено крыло. Приготовь один целебный настой.' };
const orders = [
  { id: 'p1', day: 1, kind: 'P', xp: TERMS.milestoneXP, client: 'Лекарь', target: 'cart', title: 'Два флакона в дорогу',
    text: 'Горан рассказал про птицу. Перед отъездом хочу оставить у соседей два настоя. Если успеешь, передай их с моей тележкой.' },
  { id: 'p2', day: 1, kind: 'P', client: 'Веда', target: 'veda', title: 'Первый урожай',
    text: 'Мои ученики полезли в терновник за ягодами. Весь двор в царапинах! Собери свой первый урожай и свари два настоя.' },
  { id: 'p3', day: 1, kind: 'P', client: 'Горан', target: 'goran', title: 'Запас для лесников',
    text: 'Мы сняли с тропы ещё три силка. Оставлю в сторожке два флакона, чтобы в следующий раз не бежать до самой деревни.' },
  { id: 'p4', day: 2, kind: 'P', client: 'Лекарь', target: 'cart', title: 'Аптечка переправы',
    text: 'У переправы работают с утра. Руки в занозах, а до лавки далеко. Мне нужны ещё два флакона для их аптечки.' },
  { id: 's1', day: 2, kind: 'S', client: 'Веда', target: 'veda', title: 'Чтобы крыша не текла',
    text: 'Дождь пробрался в сушильню. Разотри пыль в ступке и добавь в смолу. Одна порция пропитки спасёт мои травы.' },
  { id: 's2', day: 2, kind: 'S', client: 'Паромщик', target: 'lantern', title: 'Мокрые доски',
    text: 'Вода точит настил. Дай мне порцию пропитки, только подсуши как следует. Скользкий причал хуже дырявого.' },
  { id: 'p5', day: 3, kind: 'P', client: 'Горан', target: 'goran', title: 'До дальней заставы',
    text: 'Лесники передали спасибо. В дальнюю сторожку я иду сам. Возьму ещё два настоя, если есть.' },
  { id: 's3', day: 3, kind: 'S', client: 'Возница', target: 'cart', title: 'Лекарства под дождём',
    text: 'Вчера промокла половина посылок. Нужна порция смоляной пропитки для тента, пока не пострадали остальные.' },
  { id: 's4', day: 3, kind: 'S', client: 'Веда', target: 'veda', title: 'Сухие семена',
    text: 'Крыша держится! Теперь хочу защитить ящики с семенами. Приготовь ещё порцию того же состава.' },
  { id: 's5', day: 3, kind: 'S', client: 'Паромщик', target: 'lantern', title: 'Опора для огня',
    text: 'Поставил столб у самой воды. Без пропитки к утру он отсыреет. Сделаешь? А я пока укреплю на нём оправу фонаря.' },
  { id: 'f', day: 3, kind: 'F', client: 'Девочка у реки', target: 'lantern', title: 'Огонёк на другом берегу',
    text: 'Папа говорит, что с воды наш дом совсем не виден. Зажги фонарь, который не погаснет под дождём. Я попрошу его мигнуть дважды!' },
];
const lessons = { help: ['herb', 'mushroom'], s1: ['dust', 'resin'], f: ['rare', 'dust', 'resin'] };
const repeat = [
  { kind: 'P', client: 'Лекарь', target: 'cart', title: 'Пополнить аптечку',
    text: 'Оставь в лавке два целебных настоя для следующей поездки.' },
  { kind: 'S', client: 'Веда', target: 'veda', title: 'Защита от дождя',
    text: 'Принеси порцию смоляной пропитки. Сегодня я обрабатываю стыки на крыше.' },
];

function describe(s, request) {
  if (!request) return null;
  const recipe = recipes[request.kind];
  const normalMs = request.kind === 'S' && s.dryer ? TERMS.dryMs : recipe.ms;
  return { ...request, ...recipe, needs: { ...recipe.needs }, steps: [...(lessons[request.id] ?? [])],
    xp: request.xp ?? TERMS.orderXP[request.kind],
    ms: s.potLevel === 2 ? TERMS.improvedMs[request.kind] ?? normalMs : normalMs };
}

// Один личный заказ от каждого клиента за игровые сутки. Перенос через
// полночь не отменяет готовый товар; спрос расходуется в день продажи.
export function extraOrders(s, now = s.now) {
  const day = dayAt(validTime(now) ? Math.max(now, s.now) : s.now);
  return repeat.map(job => {
    const reason = s.stage !== 'done' ? 'Заверши текущее дело.'
      : s.extraDays[job.kind] === day ? 'Сегодня заказ уже выполнен.' : '';
    const id = `extra-${job.kind}-${s.extraSold + 1}`;
    return { ...describe(s, { ...job, id, xp: TERMS.extraXP }), available: !reason, reason, resetAt: (day + 1) * dayMs - offset };
  });
}

export function getOrder(s) {
  if (s.extra) return extraOrders(s).find(job => job.kind === s.extra);
  return describe(s, ['first', 'heal', 'goran'].includes(s.stage) ? help : orders[s.orders]);
}

/** Модернизация необязательна. Не трогаем оплаченную варку и сырьё принятого заказа. */
export function potUpgradeStatus(s) {
  const unavailable = reason => ({ available: false, reason });
  if (!s.potLevel) return unavailable('Сначала почини старый котёл.');
  if (s.potLevel >= 2) return unavailable('Котёл уже улучшен.');
  if (s.orders < TERMS.potUpgradeOrders) return unavailable(`Выполни заказов: ${s.orders}/${TERMS.potUpgradeOrders}.`);
  if (s.brewing || s.brew.length) return unavailable('Заверши текущую варку.');
  if (!['contract', 'order', 'done'].includes(s.stage)) return unavailable('Сначала заверши текущее дело.');
  const reserve = s.lanternLit ? 0 : TERMS.lampFee;
  if (s.coins < TERMS.potUpgrade + reserve) return unavailable(reserve
    ? 'Оставь 10 монет на расходники для фонаря.' : 'Не хватает монет.');
  const forOrder = s.stage === 'order' ? getOrder(s).needs.resin ?? 0 : 0;
  if (s.inventory.resin < TERMS.potUpgradeResin + forOrder) return unavailable(forOrder
    ? 'Нужна ещё одна порция смолы сверх заказа.' : 'Прогрей смолу на грибной тропе Огнём.');
  return { available: true, reason: '' };
}

export function initialState(now = Date.now()) {
  return {
    version: VERSION, now: validTime(now) ? now : 0, history: [],
    stage: 'select', hero: null, cleaned: [], hearthRepaired: false, hearthLit: false, potLevel: 0,
    coins: 0, sapphires: 0, xp: 0, magic: { fire: 1, telekinesis: 1 },
    inventory: { wood: 0, stone: 0, herb: 0, mushroom: 0, dust: 0, resin: 0, rare: 0,
      potion: 0, coating: 0, lantern: 0 },
    nodes: {}, gathered: [], logMoved: false, trailOpen: false, bird: 'injured',
    bed: null, crop: null, planted: false, harvested: false, harvests: 0,
    orders: 0, brew: [], brewing: null, mortar: false, dryer: false, lanternLit: false, lanternShade: false,
    settlement: null, daily: { lastDay: null, streak: 0 },
    extra: null, extraSold: 0, extraDays: { P: null, S: null },
  };
}

export function dailyStatus(s, now = s.now) {
  const day = dayAt(validTime(now) ? Math.max(now, s.now) : s.now);
  const { lastDay } = s.daily;
  const streak = lastDay !== null && day - lastDay <= 1 ? s.daily.streak : 0;
  const next = streak % daily.length + 1;
  return { streak, next, reward: daily[next - 1], resetAt: (day + 1) * dayMs - offset,
    claimable: !['select', 'expulsion'].includes(s.stage) && lastDay !== day };
}

// Сеть точек ограничена. Обычная точка восстанавливается после паузы, до
// четырёх сборов за игровые сутки; ни одна глава не требует ждать смены дня.
function unavailable(nodes, now) {
  return Object.entries(nodes).filter(([id, n]) => !nodeDelay[itemAt.get(id)] ||
    n.readyAt > now || (n.uses >= 4 && n.day === dayAt(now))).map(([id]) => id);
}

function atTime(s, now) {
  if (s.now === now) return s;
  const streak = dailyStatus(s, now).streak;
  return { ...s, now, gathered: unavailable(s.nodes, now), daily: { ...s.daily, streak } };
}

function enough(s, needs) {
  return Object.entries(needs).every(([key, n]) => s.inventory[key] >= n);
}

function exchange(s, changes) {
  const inventory = { ...s.inventory };
  for (const [k, delta] of Object.entries(changes)) inventory[k] += delta;
  return inventory;
}

function apply(s, a) {
  const { stage, now, inventory } = s;
  const ok = (stage, message = '', patch = {}) => ({ ok: true, state: { ...s, ...patch, stage }, message });
  const fail = message => ({ ok: false, state: s, message });
  const type = a.type;
  if (type === 'EXTRA') {
    const job = extraOrders(s).find(job => job.kind === a.kind);
    if (!job || (a.orderId !== undefined && job.id !== a.orderId)) return fail('Этот заказ уже недоступен.');
    if (!job.available) return fail(job.reason);
    return ok('order', `Заказ принят: ${job.title}.`, { extra: job.kind });
  }
  const request = getOrder(s);
  if (a.orderId !== undefined && request?.id !== a.orderId) return fail('Этот заказ уже закрыт.');
  if (type === 'DAILY') {
    const bonus = dailyStatus(s);
    if (!bonus.claimable) return fail('Сегодняшняя награда уже получена.');
    const unit = bonus.reward <= 4 ? 'сапфира' : 'сапфиров';
    return ok(stage, `+${bonus.reward} ${unit} за вход`, { sapphires: s.sapphires + bonus.reward,
      daily: { streak: bonus.next, lastDay: dayAt(now) } });
  }
  if (type === 'POT_UPGRADE') {
    const status = potUpgradeStatus(s);
    if (!status.available) return fail(status.reason);
    return ok(stage, 'Котёл II: варка стала быстрее.', { potLevel: 2,
      coins: s.coins - TERMS.potUpgrade, inventory: exchange(s, { resin: -TERMS.potUpgradeResin }) });
  }
  if (type === 'CAST') {
    if (a.spell === 'fire' && a.target === 'hearth' && stage === 'repair' && s.hearthRepaired && !s.hearthLit) {
      return ok(stage, 'В печке затрещали дрова. +10 опыта', { hearthLit: true, xp: s.xp + TERMS.milestoneXP });
    }
    if (a.spell === 'telekinesis' && a.target === 'log' && s.potLevel && !s.logMoved) {
      return ok(stage, 'Под бревном лесной гриб и руническая пыль. +10 опыта', {
        logMoved: true, xp: s.xp + TERMS.milestoneXP, inventory: exchange(s, { dust: 1 }) });
    }
    if (a.spell === 'telekinesis' && a.target === 'trail' && stage === 'trail' && s.magic.telekinesis === 2) {
      return ok('lantern', 'Тропа открыта! +2 сапфира', { trailOpen: true, sapphires: s.sapphires + gifts.trail });
    }
    if (a.spell === 'fire' && a.target === 'lantern' && stage === 'deliver' && inventory.lantern === 1) {
      return ok('complaint', `С другого берега дважды мигнул свет! +100 монет, ${request.xp} опыта и 5 сапфиров`, {
        lanternLit: true, orders: s.orders + 1, coins: s.coins + TERMS.lantern, xp: s.xp + request.xp,
        sapphires: s.sapphires + gifts.lantern, inventory: exchange(s, { lantern: -1 }) });
    }
    if (!(a.spell === 'fire' && itemAt.get(a.target) === 'resin')) return fail('Этот дар здесь пока не нужен.');
  }

  if (type === 'GATHER' || type === 'CAST') {
    const id = type === 'CAST' ? a.target : a.id;
    const item = itemAt.get(id);
    if (!item) return fail('Здесь нечего собирать.');
    if (s.gathered.includes(id)) return fail('Здесь уже всё собрано.');
    if (['wood', 'stone'].includes(item) ? stage !== 'repair' : !s.potLevel || stage === 'goran') {
      return fail('Сначала приведи дом в порядок и поговори с Гораном.');
    }
    if (['resin', 'rare', 'dust'].includes(item) && !s.trailOpen) return fail('Сначала открой грибную тропу.');
    if (id === 'mushroom1' && !s.logMoved) return fail('Подними бревно Телекинезом.');
    if (item === 'resin' && type !== 'CAST') return fail('Прогрей смолу Огнём.');
    const amount = item === 'resin' ? 2 : 1;
    const day = dayAt(now);
    const prev = s.nodes[id];
    const uses = prev?.day === day ? prev.uses + 1 : 1;
    const nodes = { ...s.nodes, [id]: { uses, day, readyAt: now + (nodeDelay[item] || 0) } };
    return ok(stage, `${names[item]} +${amount}`, {
      nodes, gathered: unavailable(nodes, now), inventory: exchange(s, { [item]: amount }) });
  }

  if (type === 'PLANT' && s.bed && !s.crop) {
    return ok(stage === 'plant' ? 'contract' : stage, 'Лунная трава посажена.', {
      crop: { plantedAt: now, readyAt: now + TERMS.growMs }, planted: true });
  }
  if (type === 'HARVEST' && s.crop) {
    if (s.crop.readyAt > now) return fail(`До урожая: ${timer(s.crop.readyAt - now)}`);
    return ok(stage, `Лунная трава с грядки +${TERMS.harvest}`, {
      crop: null, planted: false, harvested: true, harvests: s.harvests + 1,
      inventory: exchange(s, { herb: TERMS.harvest }) });
  }

  if (stage === 'first' || stage === 'order') {
    if (s.brewing) {
      if (type !== 'COLLECT') return fail('Котёл уже занят.');
      if (now < s.brewing.readyAt) return fail(`До готовности: ${timer(s.brewing.readyAt - now)}`);
      const next = request.kind === 'G' ? 'heal' : request.kind === 'F' ? 'deliver' : 'sell';
      return ok(next, `${names[request.product]} +${request.count}`,
        { brewing: null, inventory: exchange(s, { [request.product]: request.count }) });
    }
    if (type === 'ADD' || type === 'BREW' || type === 'BATCH' || type === 'CRAFT') {
      if (request.id === 'p2' && !s.harvested) return fail('Сначала собери свой первый урожай.');
      if (!enough(s, request.needs)) return fail('Сначала собери недостающие ингредиенты.');
      if (type === 'ADD') {
        const item = request.steps[s.brew.length];
        if (!item) return fail('Рецепт готов к варке.');
        if (a.item !== item) return fail(`Следующий ингредиент: ${names[item]}.`);
        return ok(stage, `В котле: ${names[item]}.`, { brew: [...s.brew, item] });
      }
      const method = request.kind === 'G' ? 'BREW' : request.kind === 'F' ? 'CRAFT' : 'BATCH';
      if (type !== method || request.steps.length !== s.brew.length) return fail('Сверься с рецептом в котле.');
      if (s.coins < request.fee) return fail('Не хватает монет на расходники.');
      const cost = Object.fromEntries(Object.entries(request.needs).map(([k, n]) => [k, -n]));
      return ok(stage, 'Котёл нагревается. Можно заняться другими делами.', {
        coins: s.coins - request.fee, inventory: exchange(s, cost), brew: [],
        brewing: { startedAt: now, readyAt: now + request.ms, count: request.count, product: request.product },
      });
    }
  }

  switch (stage) {
    case 'select':
      if (type === 'SELECT' && ['witch', 'warlock'].includes(a.hero)) return ok('expulsion', '', { hero: a.hero });
      break;
    case 'expulsion':
      if (type === 'INTRO') return ok('cleanup');
      break;
    case 'cleanup':
      if (type === 'CLEAN' && chores.includes(a.id) && !s.cleaned.includes(a.id)) {
        const cleaned = [...s.cleaned, a.id];
        const text = { cobweb: 'Паутина снята.', rubbish: 'В хламе нашёлся медный обруч от котла!', broom: 'Пол чист.' };
        return ok(cleaned.length === chores.length ? 'repair' : stage, text[a.id], { cleaned });
      }
      break;
    case 'repair':
      if (type === 'REPAIR' && a.target === 'hearth' && !s.hearthRepaired) {
        if (!enough(s, { wood: 1, stone: 2 })) return fail('Нужны два камня и одна связка дров.');
        return ok(stage, 'Камни встали на место. Осталось зажечь огонь.', {
          hearthRepaired: true, inventory: exchange(s, { wood: -1, stone: -2 }) });
      }
      if (type === 'REPAIR' && a.target === 'cauldron' && s.hearthLit && inventory.wood >= 1) {
        return ok('goran', 'Обруч сел плотно. Котёл больше не течёт!', {
          potLevel: 1, inventory: exchange(s, { wood: -1 }) });
      }
      break;
    case 'goran':
      if (type === 'GORAN') return ok('first');
      break;
    case 'heal':
      if (type === 'HEAL' && inventory.potion === 1) {
        return ok('contract', 'Малиновка взлетела! +20 монет, 10 опыта и 5 сапфиров', {
          coins: s.coins + TERMS.help, sapphires: s.sapphires + gifts.heal, xp: s.xp + request.xp,
          bird: 'away', inventory: exchange(s, { potion: -1 }) });
      }
      break;
    case 'contract':
      if (type === 'CONTRACT') return ok('order');
      break;
    case 'sell':
      if (type === 'SELL' && inventory[request.product] >= request.count) {
        const message = `Заказ выполнен. +${request.pay} монет · +${request.xp} опыта`;
        const payment = { coins: s.coins + request.pay, xp: s.xp + request.xp,
          inventory: exchange(s, { [request.product]: -request.count }) };
        if (s.extra) {
          return ok('done', message, { ...payment,
            extra: null, extraDays: { ...s.extraDays, [s.extra]: dayAt(now) }, extraSold: s.extraSold + 1 });
        }
        const next = { p1: 'veda', p2: 'bird', p3: 'upgrade', p4: 'mortar', s1: 'dryer' }[request.id] ?? 'contract';
        return ok(next, message, { ...payment, orders: s.orders + 1 });
      }
      break;
    case 'veda':
      if (type === 'VEDA') return ok('place');
      break;
    case 'place':
      if (type === 'PLACE' && a.valid === true && plots.includes(a.position?.x) && a.position.y === 4714 && s.coins >= TERMS.bed) {
        return ok('plant', 'Первая грядка! −40 монет', { bed: { ...a.position }, coins: s.coins - TERMS.bed });
      }
      break;
    case 'bird':
      if (type === 'BIRD') return ok('contract', 'Малиновка принесла гриб!', {
        bird: 'returned', inventory: exchange(s, { mushroom: 1 }) });
      break;
    case 'upgrade':
      if (type === 'UPGRADE' && a.spell === 'telekinesis' && s.logMoved && s.xp >= TERMS.upgradeXP &&
          s.coins >= TERMS.upgrade && inventory.dust >= TERMS.upgradeDust) {
        return ok('trail', 'Телекинез II освоен. Теперь тебе под силу валун.', {
          coins: s.coins - TERMS.upgrade, magic: { ...s.magic, telekinesis: 2 },
          inventory: exchange(s, { dust: -TERMS.upgradeDust }) });
      }
      break;
    case 'lantern':
      if (type === 'LANTERN' && inventory.rare) return ok('contract');
      break;
    case 'mortar':
    case 'dryer':
      if (type === 'BUY' && a.item === stage && s.coins >= TERMS[stage]) {
        return ok('contract', `${stage === 'mortar' ? 'Ступка' : 'Сушильный стол'} · −${TERMS[stage]} монет`,
          { [stage]: true, coins: s.coins - TERMS[stage] });
      }
      break;
    case 'deliver':
      if (type === 'DELIVER') return fail('Выбери Огонь и зажги фонарь.');
      break;
    case 'complaint':
      if (type === 'SETTLE' && ['repair', 'shore'].includes(a.choice)) {
        const repair = a.choice === 'repair';
        if (repair && !inventory.resin) return fail('Нужна ещё одна порция смолы. Прогрей сосну Огнём.');
        const payment = repair ? 70 : 55;
        const result = repair ? 'Козырёк отсекает блик.' : 'Фонарь продан для берега.';
        return ok('done', `${result} +${payment} монет · +${TERMS.settlementXP} опыта`, {
          settlement: a.choice, coins: s.coins + payment, lanternShade: repair, xp: s.xp + TERMS.settlementXP,
          inventory: repair ? exchange(s, { resin: -1 }) : inventory });
      }
      break;
  }
  return fail(getGoal(s).detail);
}

const goal = (title, detail, target) => ({ title, detail, target });
function sourceGoal(s, title, item, count) {
  const available = points[item].find(id => !s.gathered.includes(id) && (id !== 'mushroom1' || s.logMoved));
  const n = Math.min(s.inventory[item], count);
  if (item === 'herb' && s.bed && (!s.crop || s.crop.readyAt <= s.now)) {
    if (s.crop) return goal(title, 'Собери урожай с грядки', 'bed');
    if (!available) return goal(title, 'Посади лунную траву', 'bed');
  }
  if (available) return goal(title, item === 'resin' ? 'Прогрей смолу Огнём' : `${names[item]} ${n}/${count}`, available);
  if (item === 'mushroom' && !s.logMoved) return goal(title, 'Подними бревно Телекинезом', 'log');
  if (item === 'herb' && s.crop) return goal(title, `До урожая: ${timer(s.crop.readyAt - s.now)}`, 'bed');
  const day = dayAt(s.now);
  const next = Math.min(...points[item].map(id => {
    const node = s.nodes[id];
    return node?.uses >= 4 && node.day === day
      ? Math.max(node.readyAt, (day + 1) * dayMs - offset)
      : node?.readyAt ?? s.now;
  }));
  return goal(title, `${names[item]} через ${timer(next - s.now)}`, s.trailOpen ? 'trail' : 'cauldron');
}

export function getGoal(s) {
  const { stage, inventory, cleaned, brewing, now, crop } = s;
  const r = getOrder(s);
  switch (stage) {
    case 'select': return goal('Выбор героя', 'Выбери ведьму или колдуна', 'select');
    case 'expulsion': return goal('Без печати', 'Вернись к старой хижине', 'expulsion');
    case 'cleanup': {
      const id = chores.find(id => !cleaned.includes(id));
      return goal(`Уборка · ${cleaned.length}/3`,
        { cobweb: 'Сними паутину', rubbish: 'Разбери хлам', broom: 'Подмети пол' }[id], id);
    }
    case 'repair': {
      const title = s.hearthLit ? 'Почини котёл' : 'Восстанови печку';
      if (s.hearthRepaired && !s.hearthLit) return goal(title, 'Примени Огонь к печке', 'hearth');
      if (!inventory.wood) return sourceGoal(s, title, 'wood', 1);
      if (s.hearthLit) return goal(title, 'Закрепи медный обруч', 'cauldron');
      if (inventory.stone < 2) return sourceGoal(s, title, 'stone', 2);
      return goal(title, 'Заделай трещины в печке', 'hearth');
    }
    case 'goran': return goal('Стук в дверь', 'Поговори с Гораном', 'goran');
    case 'first':
    case 'order': {
      if (brewing) return goal(r.title, brewing.readyAt <= now ? 'Забери из котла' :
        `До готовности: ${timer(brewing.readyAt - now)}`, 'cauldron');
      if (r.id === 'p2' && !s.harvested) {
        if (inventory.mushroom < r.needs.mushroom) return sourceGoal(s, r.title, 'mushroom', r.needs.mushroom);
        return goal(r.title, crop.readyAt <= now ? 'Собери урожай' : `До урожая: ${timer(crop.readyAt - now)}`, 'bed');
      }
      for (const [item, count] of Object.entries(r.needs)) {
        if (inventory[item] >= count) continue;
        if (item === 'mushroom' && !s.logMoved) return goal(r.title, 'Подними бревно Телекинезом', 'log');
        return sourceGoal(s, r.title, item, count);
      }
      const next = r.steps[s.brew.length];
      return goal(r.title, next ? `В котёл: ${names[next]}` : 'Приготовь заказ в котле', 'cauldron');
    }
    case 'heal': return goal('Помоги малиновке', 'Отнеси настой Горану', 'goran');
    case 'contract': return goal(r.title, `Новый заказ · ${r.client}`, r.target);
    case 'sell': return goal(r.title, `Передай заказ · +${r.pay} монет`, r.target);
    case 'veda': return goal('Собственный сад', 'Спроси Веду о семенах', 'veda');
    case 'place': return goal('Первая грядка', `Выбери место · ${TERMS.bed} монет`, 'place');
    case 'plant': return goal('Первая грядка', 'Посади лунную траву', 'bed');
    case 'bird': return goal('Знакомый голос', 'Посмотри, кто прилетел', 'bird');
    case 'upgrade': return s.logMoved ? goal('Изучи Телекинез II', 'Открой гримуар у печки', 'hearth')
      : goal('Пыль для усиления', 'Подними бревно Телекинезом', 'log');
    case 'trail': return goal('Грибная тропа', 'Подними валун Телекинезом', 'trail');
    case 'lantern': return inventory.rare ? goal('Свет на переправе', 'Подойди к девочке у реки', 'lantern')
      : goal('За валуном', 'Найди светящийся гриб', 'rare');
    case 'mortar': return goal('Новая мастерская', 'Купи ступку у Веды · 50', 'veda');
    case 'dryer': return goal('Сушка пропиток', 'Купи стол у Веды · 100', 'veda');
    case 'deliver': return goal(r.title, 'Зажги фонарь Огнём', 'lantern');
    case 'complaint': return goal('Два причала?', 'Выслушай паромщика', 'lantern');
    case 'done': return goal('Своя печать', extraOrders(s).some(o => o.available)
      ? 'Новые заказы у переправы' : 'Итоги у переправы', 'lantern');
    default: return goal('Новый дом', 'Вернись к хижине', 'hearth');
  }
}

// Пишем лишь подтверждённые решения, а не движение героя или кадры таймера.
// При чтении переигрываем решения с их временем. Восстановление не доверяет
// сохранённым ценам, кошельку, датам готовности, флагам и счётчикам наград.
const fields = ['id', 'target', 'item', 'hero', 'spell', 'orderId', 'choice', 'kind'];
function eventFor(action, now) {
  if (!action || typeof action.type !== 'string' || action.type === 'TICK') return null;
  const event = { type: action.type, now };
  for (const k of fields) {
    if (action[k] === undefined) continue;
    if (typeof action[k] !== 'string' || action[k].length > 32) return null;
    event[k] = action[k];
  }
  if (event.type === 'PLACE') {
    event.valid = action.valid === true;
    event.position = { x: action.position?.x, y: action.position?.y };
  }
  return event;
}

export function reduce(s, action) {
  const now = action?.now === undefined ? s.now : action.now;
  const fail = message => ({ ok: false, state: s, message });
  if (!validTime(now) || now < s.now) return fail('Проверь время на устройстве.');
  const current = atTime(s, now);
  if (action?.type === 'TICK') return current === s ? fail('Время не изменилось.')
    : { ok: true, state: current, message: '' };
  const event = eventFor(action, now);
  if (!event) return fail('Действие недоступно.');
  const result = apply(current, event);
  if (!result.ok) return fail(result.message);
  result.state.history = [...s.history, event];
  return result;
}

function restore(data) {
  if (data?.version !== VERSION || !validTime(data.now) || !Array.isArray(data.history)) return null;
  let state = initialState(0);
  const history = [];
  for (const action of data.history) {
    const event = eventFor(action, action?.now);
    if (!event || !validTime(event.now) || event.now < state.now || event.now > data.now) return null;
    const result = apply(atTime(state, event.now), event);
    if (!result.ok) return null;
    state = result.state;
    history.push(event);
  }
  return { ...atTime(state, data.now), history };
}

export function loadState(storage, now = Date.now()) {
  try {
    const saved = (storage ?? globalThis.localStorage).getItem(SAVE_KEY);
    if (saved) {
      const state = restore(JSON.parse(saved));
      if (state) return validTime(now) && now > state.now ? atTime(state, now) : state;
    }
  } catch {
    // Заблокированное хранилище не мешает играть в текущей вкладке.
  }
  return initialState(now);
}

export function saveState(state, storage) {
  try {
    const clean = restore(state);
    if (!clean) return false;
    (storage ?? globalThis.localStorage).setItem(SAVE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export function resetState(storage, now = Date.now()) {
  try {
    (storage ?? globalThis.localStorage).removeItem(SAVE_KEY);
  } catch {
    // Начать заново можно и без доступа к хранилищу.
  }
  return initialState(now);
}
