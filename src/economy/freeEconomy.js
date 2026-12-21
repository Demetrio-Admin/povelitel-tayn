import { storageStatus } from './expansionInventory.js';
import { supply, featherBatch, rainDelay } from './dominion.js';
import { mothRecipe } from './sapphireFamiliars.js';
// Первая свободная сессия. Только локальные сделки и явные действия игрока.
// Часы берём из журнала, не из Date.now(): один журнал всегда даёт один результат.
import { firstOrders, sealSpell, storyId } from './firstOrders.js';
import { applySpring, newAdventure, springStatus } from './springAdventure.js';
import { applyFamiliar, isFamiliarAction, recordFamiliarLesson, waterStatus,
  WATER_ITEM, WATER_TARGET, WATER_REFRESH_MS, WATER_SELL, WATER_BUY } from './familiarProgress.js';
import * as EE from './expansionEconomy.js';
import { homeInventory, consumeHome } from './expansionInventory.js';
import { expansionStatus, expansionSource } from './expansionProgress.js';
import { recipeDirections } from './recipeGrowth.js';

const day = now => Math.floor((now + 5 * 3600000) / 86400000);
const ids = (name, n) => Array.from({ length: n }, (_, i) => name + (i + 1));
const raw = (title, sell, buy, source, ids, delay, spell = null) =>
  ({ title, sell, buy, source, ids, delay: delay * 1000, spell });

export const freeItems = {
  feather:{title:'Лёгкое перо'},
  herb: raw('Лунная трава', 5, 18, 'Поляна или грядка', ids('herb', 5), 180),
  mushroom: raw('Лесной гриб', 6, 20, 'Под деревьями и бревном', ids('mushroom', 6), 150),
  resin: raw('Смола', 5, 20, 'Сосны · Огонь I', ids('resin', 2), 150, 'fire'),
  dust: raw('Руническая пыль', 13, 50, 'Рунные камни · Телекинез I', ids('dust', 2), 180, 'telekinesis'),
  rare: raw('Светящийся гриб', 16, 56, 'Тропа за валуном · Телекинез II', ['rare'], 480),
  frost: raw('Морозник', 18, 74, 'Ледяной источник · Огонь II', ['frost'], 480),
  [WATER_ITEM]: raw('Кувшинка', WATER_SELL, WATER_BUY, 'Заводь · Водная магия Капеля II', [WATER_TARGET],
    WATER_REFRESH_MS / 1000),
  potion: { title: 'Целебный настой' }, tonic: { title: 'Хвойный тоник' },
  balm: { title: 'Заживляющая мазь' }, coating: { title: 'Смоляная пропитка' },
  lantern: { title: 'Светящийся состав' }, essence: { title: 'Согревающая эссенция' },
  ...EE.expansionItemDefinitions,
};
const sourceMap = new Map(Object.entries(freeItems).filter(([id]) => !Object.hasOwn(EE.expansionItemDefinitions, id)).flatMap(([k, v]) => (v.ids || []).map(id => [id, k])));
const canonical = spell => spell === 'telekinesis' ? 'tk' : spell;
const has = (s, id) => !!s.free?.upgrades[id];
const magic = k => k === 'tk' ? 'telekinesis' : k;
const inventory = (s, delta) => {
  const inv = { ...s.inventory };
  for (const [k, n] of Object.entries(delta)) inv[k] = (inv[k] || 0) + n;
  return inv;
};
const supplyLock = (s, item) => item === 'rare' && !s.trailOpen ? 'Подними валун Телекинезом II.'
  : item === 'frost' && !s.springOpen ? 'Отогрей источник Огнём II.'
  : item === WATER_ITEM ? waterStatus(s).lock
  : Object.hasOwn(EE.expansionItemDefinitions, item) ? (EE.expandedSupplyLock?.(s, item) || '') : '';
export function freeSource(s, id, now = s.now) {
  const item = sourceMap.get(id);
  if (!item || (item === WATER_ITEM && !s.free?.adventure)) return null;
  const { spell, delay } = freeItems[item];
  const readyAt = s.nodes[id]?.readyAt ?? 0;
  const remainingMs = Math.max(0, readyAt - Math.max(now, s.now));
  const lock = id === 'mushroom1' && !s.logMoved ? 'Подними бревно Телекинезом.'
    : !s.free && ['resin', 'dust'].includes(item) && !s.trailOpen ? 'Сначала помоги малиновке.' : supplyLock(s, item);
  const reason = lock || (remainingMs ? 'Снова через ' + Math.ceil(remainingMs / 1000) + ' с.' : '');
  const amount = item === 'resin' ? 2 : item === 'herb' && has(s, 'sickle') && !s.free.cut ? 2 :
    item === 'mushroom' && s.free?.premium.knife &&
      (s.rubleOwned?.knife ? s.free.knifeBatch !== s.free.brewSeq : s.free.knifeUses % 2 === 1) ? 2 : 1;
  return { id, item, spell, readyAt, remainingMs, delay, amount, locked: !!lock, ready: !reason, reason };
}
export function depleted(s, now = s.now) {
  return Object.keys(s.nodes).filter(id => !sourceMap.has(id) || s.nodes[id].readyAt > now);
}

export function freeLevel(s) {
  // Порог для L ≥ 3: 180 + 110n + 10n², n = L − 3.
  const n = Math.floor((Math.sqrt(49 + 0.4 * s.xp) - 11) / 2);
  const level = s.xp < 40 ? 1 : s.xp < 180 ? 2 : n + 3;
  const nextXP = level === 1 ? 40 : 180 + 110 * (level - 2) + 10 * (level - 2) ** 2;
  return { level, nextXP };
}

// В тренировочном круге меняется именно состояние предмета. Неверный приём
// не расходует пыль, время или деньги. У каждой фазы свой идентификатор.
const trials = {
  fire: [
    ['Лёд стянул корни. У бутона он тоньше, а под рыхлой кромкой вокруг ростка виднеется воздушный зазор.', 'ring', 'Греть лёд по кругу', 'Прогреть у бутона'],
    ['Корни уже проступили. На воде идут пузырьки, стебель согнулся к прохладному краю.', 'dim', 'Убавить жар', 'Ненадолго добавить огня'],
    ['Последняя льдинка всплыла. Корни свободны, но вода вокруг ещё парит.', 'stop', 'Погасить огонь', 'Поддержать жар'],
  ],
  tk: [
    ['Камень лежит в ямке и едва держится на глине. С той стороны, куда он может скатиться, показался росток.', 'grip', 'Взять за оба края', 'Сдвинуть сбоку'],
    ['Камень в захвате. Ниже ямки земля пронизана тонкими корнями.', 'lift', 'Поднять вверх', 'Вывести вдоль земли'],
    ['Под камнем видно макушку ростка, рядом есть ровная прогалина.', 'left', 'Уложить на прогалину', 'Опустить над ямкой'],
  ],
};
export function freeTrial(s, spell) {
  const id = canonical(spell);
  if (!Object.hasOwn(trials, id)) return null;
  const total = trials[id].length;
  const step = s.magic[magic(id)] >= 2 ? total : s.free?.trials[id] || 0;
  const passed = step === total;
  const [text, key, good, bad] = trials[id][step] || ['Испытание пройдено.'];
  const choices = passed ? [] : [{ id: key, title: good }, { id: 'miss-' + key, title: bad }];
  if ((id === 'fire') !== (step === 1)) choices.reverse();
  const reason = !s.free ? 'Спаси малиновку.' : passed ? 'Испытание пройдено.'
    : s.xp < 40 ? 'Нужен уровень 2 · ' + s.xp + '/40 опыта. ' +
      (s.logMoved ? 'Сдай обычный заказ.' : 'Подними бревно Телекинезом: +10 опыта.') : '';
  return { title: id === 'fire' ? 'Росток во льду' : 'Камень над ростком', text, step, total, choices,
    passed, reason, available: !reason };
}

const batches = [
  ['P', 'potion', 2, { herb: 2, mushroom: 2 }, 60, 44, 4, 10],
  ['A', 'tonic', 1, { herb: 2, resin: 1 }, 60, 44, 4, 10],
  ['B', 'balm', 1, { mushroom: 2, resin: 1 }, 60, 44, 4, 10],
  ['S', 'coating', 1, { resin: 2, dust: 1 }, 90, 76, 6, 15],
  ['F', 'lantern', 1, { rare: 1, resin: 1, dust: 1 }, 90, 100, 10, 20],
  ['T', 'essence', 1, { frost: 1, herb: 1, mushroom: 1 }, 90, 100, 10, 20],
  ['PP', 'potion', 4, { herb: 4, mushroom: 4 }, 100, 88, 8, 20],
];
function recipe(s, [kind, product, count, input, seconds, gross, fee, xp], legacy=false) {
  let needs = { ...input };
  const common = ['P', 'A', 'B', 'PP', 'PPP'].includes(kind);
  const saving = s.free.premium.spoon && common && s.free.spoonUses % 3 === 2;
  if (saving) needs[needs.herb ? 'herb' : 'mushroom']--;
  // New-opening games keep the first three ordinary brews short, while the
  // player is still learning the order loop. Older ledgers keep their pace.
  if (s.hook && common && s.free.brewSeq < 3) seconds = Math.min(seconds, 30);
  if (s.dryer && kind === 'S') seconds = 65;
  if (has(s, 'hearth') && common) seconds *= 0.75;
  if (s.free.oldPot) seconds = Math.min(seconds, common ? kind === 'PPP' ? 100 : kind === 'PP' ? 75 : 45 : kind === 'S' ? 52 : 70);
  const baseMs = seconds * 1000;
  let ms = Math.round(baseMs * (100 - (s.cat.heat ? 15 : 0) - (s.bellows ? 15 : 0)) / 100);
  if (s.free.expansion && EE.premBrewModifiers) {
    const modified = EE.premBrewModifiers(s, kind, needs, ms, legacy);
    if (modified) { if (Number.isFinite(modified.ms)) ms = Math.max(1000, Math.round(modified.ms)); if (modified.needs) needs = { ...modified.needs }; }
  }
  for (const k of Object.keys(needs)) if (needs[k]===0) delete needs[k];
  const lock = kind === 'S' && !s.mortar ? 'Купи ступку в хозяйстве.'
    : kind === 'F' ? supplyLock(s, 'rare') : kind === 'T' ? supplyLock(s, 'frost')
    : kind === 'PP' && !has(s, 'pot') ? 'Нужен широкий котёл.' : s.free.expansion ? (EE.expandedRecipeLock?.(s, kind) || '') : '';
  const stock = s.free.expansion ? homeInventory(s) : s.inventory;
  const missing = Object.keys(needs).filter(k => (stock[k] ?? 0) < needs[k]);
  const reason = lock || (kind==='FEATHER'&&!supply(s)?'Набери образец у лужи в «Печати власти».':'') || (!legacy && s.free.expansion?.scene ? 'Вернись к котлу в усадьбе.'
    : s.brewing ? 'Котёл занят.' : missing.length ?
    'Не хватает: ' + missing.map(k => freeItems[k].title + ' × ' + (needs[k] - (stock[k] ?? 0))).join(', ') : '');
  const title = kind === 'PPP' ? 'Три партии настоев' : kind === 'PP' ? 'Две партии настоев' : freeItems[product].title;
  return { kind, title, product, count, needs, ms, baseMs, gross, fee, pay: gross - fee, xp, common,
    saving, reason, available: !reason, unlocked: !lock, lock, missing, steps: [],...recipeDirections(kind) };
}
export function freeRecipes(s,legacy=false) {
  if (!s.free) return [];
  const extra = s.free.expansion ? EE.expandedRecipes(s) : [];
  return [...batches, ...extra, ...(s.seal?.bell?[featherBatch(s)]:[])].filter(b => b[0] !== 'PP' || has(s, 'pot')).map(b => recipe(s, b, legacy));
}

// У каждой карточки своя очередь. При продаже или отказе меняется только её
// место. Принятая ежедневная просьба не исчезает в полночь.
const commissions = {
  P: [
    ['goran', 'Горан', 'До дальней заставы', 'Следы ведут за овраг. Возьму два настоя для лесников.'],
    ['veda', 'Веда', 'Шипы шиповника', 'Ученики принесли корзину ягод и десяток царапин. Выручишь парой настоев?'],
    ['baker', 'Тихон', 'Жаркий день', 'Формы сегодня так и норовят обжечь руки. Два настоя оставлю у печи.'],
  ],
  A: [
    ['veda', 'Веда', 'Севший голос', 'Всю ночь перекликалась с совами. Есть что-нибудь хвойное для горла?'],
    ['baker', 'Тихон', 'Ночная смена', 'К рассвету мне печь двадцать караваев. Твой тоник пахнет утром в лесу.'],
    ['goran', 'Горан', 'Туман в низине', 'В дозоре глаза слипаются. Оставь мне флакон хвойного тоника.'],
  ],
  B: [
    ['ferryman', 'Савва', 'Руки в мозолях', 'Вёсла новые, а ладони старые. Сделаешь мазь?'],
    ['gardener', 'Агафья', 'Колючая изгородь', 'Этот шиповник щиплется не хуже гуся. Найдётся мазь для рук?'],
    ['miller', 'Гордей', 'Мука и занозы', 'Чинил лопасть колеса. Теперь пальцы щиплет от муки. Нужна мазь.'],
  ],
  S: [
    ['miller', 'Гордей', 'Дождь на мельнице', 'По стыкам течёт вода. Спасти зерно может только смоляная пропитка.'],
    ['ferryman', 'Савва', 'Сухой борт', 'Смола из швов вымылась. Пропитаю лодку до следующего рейса.'],
    ['veda', 'Веда', 'Семена на зиму', 'Хочу защитить новые ящики с семенами от сырости. Готова купить пропитку.'],
  ],
  F: [
    ['daughter', 'Лада', 'Два огонька', 'Папе не видно наш причал. Я зажгу фонарь и мигну ему дважды!'],
    ['goran', 'Горан', 'Свет без дыма', 'На тропе нельзя разводить костёр. Сделай светящийся состав для лампы.'],
  ],
  T: [
    ['gardener', 'Агафья', 'Ночь перед заморозком', 'Лёд уже на листьях. Согревающая эссенция спасёт первые яблони.'],
    ['ferryman', 'Савва', 'Стылое утро', 'Из тумана ребята вернулись в инее. Попросили согревающую эссенцию.'],
  ],
  daily: [
    ['scribe', 'Ровена', 'Письма на рассвете', 'До рассвета нужно переписать целый свиток. Принеси хвойный тоник.', 'A'],
    ['daughter', 'Лада', 'Чайка с пристани', 'Она запуталась в сетях. Поможешь мне обработать ей лапку мазью?', 'B'],
    ['scribe', 'Ровена', 'Посыльный из гильдии', 'Посыльный слетел с коня на повороте. Нужны два настоя.', 'P'],
  ],
};
function slotId(slot, n) { return 'job-' + slot + '-' + n; }
export function freeBoard(s) {
  const f = s.free;
  if (!f) return [];
  const jobs = [];
  if (f.chapter) {
    const batch = recipe(s, batches.find(b => b[0] === 'P'));
    const stocked = s.inventory[batch.product] >= batch.count;
    for (const story of firstOrders) {
      // The robin is the trigger for the mystery. Any first sale introduces
      // the other neighbours, even if the player picked an ordinary job.
      const key = story.key;
      if (f.chapter.done.includes(key) || (!s.orders && (key === 'veda' || key === 'lada'))) continue;
      const id = storyId(key), runePending = key === 'goran' && f.chapter.rune < 2;
      jobs.push({ ...batch, ...story, id, story: key, slot: 'story', text: story.text(s.hero),
        daily: false, accepted: f.accepted.includes(id), tracked: id === f.tracked,
        stocked, runePending, ready: stocked && !runePending, proceeds: batch.pay, prepaid: 0,
        available: true, reason: '' });
    }
  }
  for (const slot of Object.keys(commissions)) {
    const daily = slot === 'daily';
    if (daily && f.dailySold === day(s.now)) continue;
    const n = daily ? f.dailyHeld ?? day(s.now) : f.turns[slot] || 0;
    const pool = commissions[slot];
    // Let Tikhon open the P rotation in the new chapter: otherwise Goran
    // would be offering two different pairs of potions on the first board.
    const offset = f.chapter && slot === 'P' ? 2 : 0;
    const [target, client, title, text, dailyKind] = pool[(n + offset) % pool.length];
    const kind = dailyKind || slot;
    const batch = recipe(s, batches.find(b => b[0] === kind));
    if (!batch.unlocked) continue;
    const id = slotId(slot, n);
    const accepted = f.accepted.includes(id);
    const ready = s.inventory[batch.product] >= batch.count;
    const prepaid = f.prepaid === kind ? batch.fee : 0;
    const bonus = daily ? 5 : 0;
    const previous = f.legacy?.id === id ? f.legacy : null;
    jobs.push({ ...batch, id, slot, kind, client, target, title, text, ...previous, daily, accepted, ready,
      gross: batch.gross + bonus, pay: batch.pay + bonus, proceeds: batch.pay + prepaid + bonus,
      prepaid, available: true, reason: '', tracked: id === f.tracked });
  }
  if (f.expansion) {
    const all = [...batches, ...EE.expandedRecipes(s)];
    jobs.push(...EE.expandedJobs(s, kind => { const b=all.find(q=>q[0]===kind); return b ? recipe(s,b) : null; }));
  }
  if (f.expansion) {
    const {storage,forest,swamp}=f.expansion;
    // Let the player try a local supply chain without forcing another
    // order, purchase or real-world day before exploring the next path.
    const first = swamp.roots && (!f.sold.M && !f.sold.L)
      ? (swamp.herbalist ? 'M' : swamp.done ? 'L' : null)
      : forest.restored && !f.sold.R && !f.sold.O ? 'R' : null;
    return jobs.map(job => {
      const bonus = Math.max(0, Math.floor(EE.expandedPayoutBonus(s, job) || 0));
      const paid = bonus ? { ...job, gross:job.gross+bonus, pay:job.pay+bonus, proceeds:job.proceeds+bonus, expansionBonus:bonus } : job;
      // Only a completed sale spends empty vials. Clock previews, prepaid
      // jobs, declined bargains and multiple tabs of the board are free.
      const vialsUsed = !job.prepaid && (job.product==='potion'||job.product==='tonic')
        ? Math.min(job.count,s.packFixtures?.vials||0,Math.floor(job.fee/2)) : 0;
      const bottles = vialsUsed?{vialsUsed,fee:paid.fee-vialsUsed*2,pay:paid.pay+vialsUsed*2,proceeds:paid.proceeds+vialsUsed*2}:{};
      const short = job.count-(s.inventory[job.product]||0);
      const chest = storage?.chest?.[job.product]||0, reserve = storage?.overflow?.[job.product]||0;
      const stored = short>0 && chest>=short;
      const reserved = !stored && short>0 && chest+reserve>=short;
      return { ...paid, ...bottles, stored, reserved, recommended:!!first && job.kind===first,
        scene:job.target==='bog-herbalist'?'swamp':null };
    });
  }
  return jobs;
}
export function freeOrder(s) {
  if (!s.free) return null;
  if (s.brewing) return { ...s.brewing.recipe, id: s.brewing.orderId };
  const jobs = freeBoard(s);
  return jobs.find(j => j.tracked) || jobs.find(j => j.accepted) || jobs[0];
}

const offers = [
  ['bed', 'Первая грядка', 40, 'Выбери место. Две травы каждые 90 с при ручной посадке.'],
  ['hearth', 'Хороший очаг', 35, 'Обычная варка: 60 → 45 с до урока кота. Действует и на остаток времени.'],
  ['sickle', 'Острый серп', 45, 'Первая дикая трава в каждом обходе: 1 → 2. Новый обход после закладки в котёл.'],
  ['mortar', 'Каменная ступка', 50, 'Новый рецепт: смоляная пропитка. Заказ приносит 70 монет чистыми.'],
  ['tk', 'Телекинез II', 60, 'Подними валун. За ним светогриб для светящегося состава · 90 чистыми.'],
  ['fire', 'Огонь II', 60, 'Разбуди ледяной источник. Морозник нужен для согревающей эссенции · 90 чистыми.'],
  ['pot', 'Широкий котёл', 70, 'Сразу 4 настоя за 100 с вместо 120. Нужны 4 травы и 4 гриба.'],
  ['growth', 'Компост', 40, 'Рост травы: 90 → 60 с. Ускорит и посаженную грядку.'],
  ['yield', 'Плодородная почва', 85, 'С каждой грядки на одну траву больше: 2 → 3.'],
  ['dryer', 'Сушильный стол', 100, 'Смоляная пропитка: 90 → 65 с до урока кота.'],
];
const premium = [
  ['knife', 'Серебряный нож', 50, 'Каждый второй сбор лесных грибов даёт дополнительный гриб.'],
  ['spoon', 'Мерная ложка', 50, 'Каждая третья обычная варка экономит траву или гриб.'],
  ['tray', 'Лоток для рассады', 100, 'После каждого сбора с грядки получаешь ещё одну траву.'],
];
export function freeUpgrades(s,legacy=false) {
  if (!s.free) return [];
  const expanded=!legacy && s.free.expansion;
  return offers.map(([id, title, price, text]) => {
    const owned = has(s, id);
    const spell = ['tk', 'fire'].includes(id);
    const trial = spell && freeTrial(s, id);
    if (expanded && id==='dryer') {
      // One purchase, same price and prerequisites from both the old
      // bookmarks and the new homestead screen.
      const u=EE.expansionDryer(s);
      return { ...u, dust:0, requiredXP:0 };
    }
    const lock = owned ? 'Уже приобретено.'
      : expanded?.scene ? 'Вернись в деревню.'
      : id === 'mortar' && !s.free.sold.P ? 'Сдай один обычный заказ.'
      : id === 'pot' && s.free.sold.P < 2 ? 'Сдай два обычных заказа.'
      : id === 'growth' && s.harvests < 1 ? 'Собери первый урожай.'
      : id === 'yield' && s.harvests < 3 ? 'Собери три урожая.'
      : id === 'dryer' && !s.free.sold.S ? 'Сдай первую пропитку.'
      : spell && !trial.passed ? trial.reason || 'Пройди испытание в гримуаре.'
      : spell && !(expanded ? homeInventory(s).dust : s.inventory.dust) ? 'Нужна руническая пыль · 1.' : '';
    const reason = lock || (s.coins < price ? 'Не хватает монет: ' + (price - s.coins) + '.' : '');
    if (expanded && id==='yield') text='Урожай каждой культуры на всех грядках увеличится на 1.';
    return { id, title, price, text, owned, available: !reason, reason, dust: +spell, requiredXP: spell ? 40 : 0 };
  });
}
export function freeTradePrice(s,item,buy) {
  const spec = freeItems[item];
  if (!spec?.sell) return 0;
  if (!buy) return spec.sell;
  return s.free?.expansion && EE.expandedTradeBuy ? EE.expandedTradeBuy(s,item,spec.buy) : spec.buy;
}
export function freePremium(s) {
  if (!s.free) return [];
  return premium.map(([id, title, originalPrice, text]) => {
    const owned = !!s.free.premium[id];
    const price = s.free.expansion && id==='spoon' && !owned ? 100 : originalPrice;
    const later = s.free.expansion && id==='tray' && expansionStatus(s).day < 2;
    const reason = owned ? 'Уже приобретено.' : later ? 'Откроется после первого дня.' : id === 'tray' && !s.bed ? 'Сначала поставь грядку.'
      : s.sapphires < price ? 'Не хватает сапфиров: ' + (price - s.sapphires) + '.' : '';
    if (s.free.expansion && id==='tray') text='На каждой грядке +1 к урожаю любой культуры.';
    return { id, title, price, text, owned, available: !reason, reason };
  });
}

export function freeGoal(s) {
  const b = s.brewing;
  const jobs = freeBoard(s);
  const job = jobs.find(q => q.tracked) || jobs.find(q => q.accepted);
  const e=s.free.expansion;
  // Don't send a player home for an unrelated ready brew while the current
  // delivery, and the customer, are already standing on the same map.
  if (b && b.readyAt <= s.now && !(e && job?.ready && job.scene===e.scene))
    return { title: freeItems[b.product].title, detail: 'Забери из котла', target: 'cauldron' };
  if (!job && s.free.adventure?.started && !s.free.adventure.claimed) {
    const { title, detail, target } = springStatus(s);
    return { title, detail, target };
  }
  if (job?.runePending) return { title: job.title, detail: s.free.chapter.rune === 0
    ? 'Высуши мох · Огонь I' : 'Переверни камень · Телекинез I', target: 'seal' };
  if (job?.ready) return { title: job.title, detail: 'Передай заказ · ' + job.client, target: job.target,
    ...(job.scene ? {scene:job.scene} : {}) };
  if (job?.stored || job?.reserved) return { title:job.title,
    detail:(job.stored?'Забери из сундука: ':'Забери с хранения: ')+freeItems[job.product].title,
    target:job.stored || e.lens.owned ? 'house-chest' : 'board' };
  if (b && (!job || job.product === b.product)) return { title: freeItems[b.product].title,
    detail: (b.tendedAt === undefined ? 'Поймай жар у котла · ' : 'Варится · ') +
      Math.ceil((b.readyAt - s.now) / 1000) + ' с', target: 'cauldron' };
  if (!job) return { title: 'Своё дело', detail: 'Выбери заказ на доске', target: 'board' };
  const item = job.missing[0];
  if (!item) return { title: job.title, detail: 'Свари: ' + freeItems[job.product].title, target: 'cauldron' };
  if (e) {
    const plots=EE.expandedGardenStatus(s).plots;
    const ripe=plots.find(p=>p.item===item && p.ready);
    if (ripe) return { title:job.title, detail:'Собери урожай: '+freeItems[item].title, target:ripe.id };
    const source=expansionSource(s,item);
    if (source) {
      const need=job.needs[item];
      const have=homeInventory(s)[item]||0;
      const crop=plots.find(p=>p.item===item && p.remainingMs<source.remainingMs);
      if (crop) return {title:job.title,detail:source.title+' · урожай через '+Math.ceil(crop.remainingMs/1000)+' с',target:crop.id};
      const detail=source.title+' · '+have+'/'+need;
      return { title:job.title,detail:source.locked?source.reason:source.remainingMs?
        detail+' · '+Math.ceil(source.remainingMs/1000)+' с':detail,
        target:source.locked?EE.expandedSourceTarget(item):item,scene:source.scene };
    }
  } else if (item === 'herb' && s.crop && s.crop.readyAt <= s.now) {
    return { title: job.title, detail: 'Собери урожай', target: 'bed' };
  }
  const node = (freeItems[item].ids || []).map(id => freeSource(s, id)).filter(n => n && !n.locked)
    .sort((a, b) => a.remainingMs - b.remainingMs)[0];
  const stock = s.free.expansion ? homeInventory(s) : s.inventory;
  const detail = freeItems[item].title + ' · ' + (stock[item] || 0) + '/' + job.needs[item];
  return { title: job.title, detail: node?.remainingMs ? detail + ' · ' + Math.ceil(node.remainingMs / 1000) + ' с' : detail,
    target: node?.id || (s.free.expansion && EE.expandedSourceTarget ? EE.expandedSourceTarget(item) : null) || 'board' };
}


// Рубеж новой версии — отдельная запись в журнале. Старые операции, включая
// списание тары для фонаря, сначала воспроизводятся по прежним правилам.
export function beginFree(s, request, completed, ok, fail, profile) {
  if (s.free || !['away', 'returned'].includes(s.bird)) return fail('Сначала спаси малиновку.');
  const pending = ['order', 'sell', 'deliver'].includes(s.stage) ? request : null;
  const accepted = pending ? [slotId(pending.kind, 0)] : [];
  // Старому покупателю не приходится искать свой заказ у другого жителя.
  // Прежний адрес «фонарь» заменяется встречей с человеком у фонаря.
  const legacy = pending ? { id: accepted[0], client: pending.client, target: pending.target,
    title: pending.title, text: pending.text } : null;
  if (legacy?.target === 'lantern') {
    legacy.target = pending.kind === 'F' ? 'daughter' : 'ferryman';
    legacy.client = pending.kind === 'F' ? 'Лада' : 'Савва';
  }
  if (pending?.id === 'p2') legacy.text = 'Ученики полезли в терновник. Нужны два настоя, траву бери хоть с поляны, хоть с грядки.';
  const sold = { P: 0, A: 0, B: 0, S: 0, F: 0, T: 0 };
  for (const q of completed) sold[q.kind]++;
  const upgrades = { bed: !!s.bed, mortar: s.mortar, dryer: s.dryer, growth: s.gardenLevel >= 1,
    pot: s.potLevel >= 2, hearth: s.potLevel >= 2, tk: s.magic.telekinesis >= 2, fire: s.magic.fire >= 2 };
  const brewing = s.brewing ? { ...s.brewing, recipe: request, orderId: request.id } : null;
  const free = { upgrades, sold, legacy, trials: { tk: upgrades.tk ? 3 : 0, fire: upgrades.fire ? 3 : 0 },
    turns: {}, premium: {}, accepted, tracked: accepted[0] || null, dailyHeld: null, dailySold: null,
    oldPot: s.potLevel >= 2, prepaid: pending?.fee && (s.brewing || s.stage === 'deliver') ? pending.kind : null,
    brewSeq: 0, knifeUses: 0, spoonUses: 0, picked: 0, cut: false,
    pathReward: s.trailOpen, deliveryReward: s.lanternLit };
  // Keep the legacy shape and replay rules when the original event has no
  // profile. A URL alone must never change the contents of an older save.
  if (profile === 'trial6' || profile === 'trial7') free.chapter = { done: [], rune: 0 };
  if (profile === 'trial7') free.adventure = newAdventure();
  const nodes = s.nodes.rare ? { ...s.nodes, rare: { ...s.nodes.rare, readyAt: s.nodes.rare.readyAt + freeItems.rare.delay } } : s.nodes;
  return ok('free', '', { free, brewing, nodes, extra: null, springOpen: false, gathered: depleted({ nodes }, s.now),
    inventory: { tonic: 0, balm: 0, frost: 0, essence: 0, ...s.inventory } });
}

function speedPatch(s, patch, hearthOnly) {
  const b = s.brewing;
  if (!b || b.readyAt <= s.now) return patch;
  const current = b.recipe;
  // Recipes depend on the batch number (hook1 keeps the first three short), so
  // price the running brew with the counter it started with.
  // Older ledgers are untouched: only hook1 games change pace by batch.
  const running = x => !x.hook ? x : { ...x, free: { ...x.free, brewSeq: Math.max(0, x.free.brewSeq - 1) } };
  const next = freeRecipes(running({ ...s, ...patch })).find(r => r.kind === current.kind);
  if (!next || next.ms >= current.ms) return patch;
  let ms=next.ms;
  if (hearthOnly) {
    // The basic hearth can shorten a running brew. A floor installed after
    // that brew began only affects future batches, even when bought first.
    const before=freeRecipes(running(s)).find(r=>r.kind===current.kind);
    if (!before || next.ms>=before.ms) return patch;
    ms=Math.max(ms,current.ms-(before.ms-next.ms));
  }
  const readyAt = s.now + Math.ceil((b.readyAt - s.now) * ms / current.ms);
  return { ...patch, brewing: { ...b, readyAt, recipe: { ...current, ms, baseMs: next.baseMs } } };
}

function purchase(s, a, ok, fail) {
  const f = s.free;
  const id = a.type === 'PLACE' ? 'bed' : a.type === 'GARDEN_UPGRADE' ? 'growth' : a.id;
  const expanded=a.rules==='walk1' && f.expansion;
  if (expanded && id==='dryer') return EE.applyExpansionEconomy(s,{...a,type:'ECON_BUY'},ok,fail);
  const offer = freeUpgrades(s,!expanded).find(q => q.id === id);
  if (!offer?.available) return fail(offer?.reason || 'Такого улучшения нет.');
  const patch = { coins: s.coins - offer.price, free: { ...f, upgrades: { ...f.upgrades, [id]: true } } };
  if (offer.dust) {
    if (expanded) {
      const stock=consumeHome(s,{dust:1});
      if (!stock) return fail('Нужна руническая пыль · 1.');
      patch.inventory=stock.inventory;
      patch.free={ ...stock.free, upgrades:patch.free.upgrades };
    } else patch.inventory = inventory(s, { dust: -1 });
    patch.magic = { ...s.magic, [magic(id)]: 2 };
  }
  if (id === 'bed') {
    if (a.type !== 'PLACE' || !a.valid || ![1050, 1185, 1320].includes(a.position?.x) || a.position.y !== 4714)
      return fail('Выбери свободное место для грядки.');
    patch.bed = { ...a.position };
  }
  if (id === 'mortar' || id === 'dryer') patch[id] = true;
  if (id === 'sickle') patch.free.cut = false;
  if (id === 'pot') patch.potLevel = 2;
  if (id === 'growth') {
    if (a.type === 'GARDEN_UPGRADE' && a.step !== '1') return fail('Проверь уровень грядки.');
    patch.gardenLevel = 1;
    const compost = crop => crop && crop.readyAt>s.now && (!expanded || !crop.item || crop.item==='herb')
      ? { ...crop, readyAt:s.now+Math.ceil((crop.readyAt-s.now)*2/3) } : crop;
    patch.crop=compost(s.crop);
    if (expanded) {
      const q=expanded.economy;
      const plots=Object.fromEntries(Object.entries(q.plots).map(([id,p])=>[id,{...p,crop:compost(p.crop)}]));
      patch.free.expansion={ ...expanded,economy:{...q,plots} };
    }
  }
  const msg = offer.title + ' · −' + offer.price + ' монет' + (offer.dust ? ' и 1 пыль' : '');
  const hearthOnly=expanded && id==='hearth' && a.step==='hearth-only';
  return ok('free', msg, ['dryer', 'hearth'].includes(id) ? speedPatch(s, patch, hearthOnly) : patch);
}
function jobAction(s, a, ok, fail) {
  const job = freeBoard(s).find(q => q.id === a.orderId);
  if (!job || (a.target !== undefined && job.target !== a.target)) return fail('Этой просьбы уже нет.');
  const f = s.free;
  const expanded=a.rules==='walk1' && f.expansion;
  if (a.type === 'FREE_ACCEPT') {
    if (job.accepted) return fail('Заказ уже принят.');
    return ok('free', 'Заказ принят: ' + job.title, { free: { ...f, accepted: [...f.accepted, job.id],
      tracked: job.id, dailyHeld: job.daily ? day(s.now) : f.dailyHeld } });
  }
  if (a.type === 'FREE_TRACK') {
    if (!job.accepted || job.tracked) return fail('Выбери другой принятый заказ.');
    return ok('free', 'Цель: ' + job.title, { free: { ...f, tracked: job.id } });
  }
  const accepted = f.accepted.filter(id => id !== job.id);
  const turns = job.daily || job.story ? f.turns : { ...f.turns, [job.slot]: (f.turns[job.slot] || 0) + 1 };
  let free = { ...f, turns, accepted, tracked: job.tracked ? accepted[0] || null : f.tracked,
    dailyHeld: job.daily ? null : f.dailyHeld };
  if (f.legacy?.id === job.id) free.legacy = null;
  if (a.type === 'FREE_SKIP') {
    if (job.story || expanded && job.expandedStory) return job.accepted ? ok('free', 'Просьба осталась на доске.', { free })
      : fail('Историю жителя можно оставить на потом.');
    if (job.daily && !job.accepted) return fail('Новая особая просьба появится завтра.');
    return ok('free', job.daily ? 'Просьба осталась на доске.' : 'На доске новая просьба.', { free });
  }
  if (!job.accepted) return fail('Сначала прими заказ.');
  if (expanded && job.scene!==expanded.scene)
    return fail(job.scene==='swamp'?'Передай заказ травнице на болотах.':'Заказчик ждёт в деревне.');
  if (job.target !== a.target) return fail('Передай товар лично: ' + job.client + '.');
  if (job.runePending) return fail('Сначала осмотри камень у тропы.');
  if (!job.ready) return fail(job.stored?'Забери готовый заказ из сундука.':
    job.reserved?'Сначала забери готовый заказ с хранения.':
    'Ещё нужно приготовить: ' + freeItems[job.product].title + ' × ' + job.count + '.');
  // Marfa's demand is an explicit choice, never a hidden loss or forced discount.
  const haggle = !!job.haggle;
  if (haggle && !['insist','discount','decline'].includes(a.choice)) return fail('Выбери: настоять на цене, уступить или оставить товар себе.');
  if (haggle && a.choice==='decline') {
    if (EE.expandedJobOutcome) free = EE.expandedJobOutcome(s,a,job,free) || free;
    return ok('free','Товар остался у тебя. Можно продать другому жителю.',{free});
  }
  const proceeds = haggle && a.choice==='discount' ? Math.max(0,job.proceeds-10) : job.proceeds;
  const group = job.common ? 'P' : job.kind;
  free.sold = { ...f.sold, [group]: (f.sold[group] || 0) + 1 };
  if (job.common && job.kind !== 'P') free.sold[job.kind]++;
  if (job.story) free.chapter = { ...f.chapter, done: [...f.chapter.done, job.story] };
  if (job.daily) free.dailySold = day(s.now);
  if (job.prepaid) free.prepaid = null;
  const reward = ['F', 'T'].includes(job.kind) && !f.deliveryReward ? 5 : 0;
  if (reward) free.deliveryReward = true;
  if (f.expansion && EE.expandedJobOutcome) free=EE.expandedJobOutcome(s,a,job,free)||free;
  const msg = job.client + ': +' + proceeds + ' монет · +' + job.xp + ' опыта' + (reward ? ' · +5 сапфиров' : '');
  return ok('free', msg, { free,...(job.vialsUsed?
    {packFixtures:{...s.packFixtures,vials:s.packFixtures.vials-job.vialsUsed}}:{}), orders: s.orders + 1, xp: s.xp + job.xp, coins: s.coins + proceeds,
    sapphires: s.sapphires + reward, lanternLit: s.lanternLit || job.kind === 'F', inventory: inventory(s, { [job.product]: -job.count }) });
}

export function applyFree(s, a, ok, fail) {
  const f = s.free;
  const { type, spell, now } = a;
  if (f.expansion && f.adventure?.fox && type.startsWith('FOX_') && type!=='FOX_UPGRADE' && f.expansion.active && f.expansion.active!=='kapel')
    return fail('Выбери Капель активным фамильяром.');
  if (isFamiliarAction(type)) return f.adventure ? applyFamiliar(s, a, ok, fail) : fail('Действие недоступно.');
  if (f.adventure && (type.startsWith('SPRING_') || type.startsWith('FOX_'))) return applySpring(s, a, ok, fail);
  if (['FREE_ACCEPT', 'FREE_SKIP', 'FREE_SELL', 'FREE_TRACK'].includes(type)) return jobAction(s, a, ok, fail);
  if (type === 'FREE_BUY' || type === 'PLACE' || type === 'GARDEN_UPGRADE') return purchase(s, a, ok, fail);
  if (type === 'FREE_PREMIUM') {
    const offer = freePremium(s).find(q => q.id === a.id);
    if (!offer?.available) return fail(offer?.reason || 'Такого товара нет.');
    return ok('free', offer.title + ' · −' + offer.price + ' сапфиров', { sapphires: s.sapphires - offer.price,
      free: { ...f, premium: { ...f.premium, [offer.id]: true } } });
  }
  if (type === 'FREE_TRIAL') {
    const id = canonical(spell);
    const trial = freeTrial(s, id);
    if (!trial?.available) return fail(trial?.reason || 'Неизвестная сила.');
    if (a.choice !== trials[id][trial.step][1]) return fail(id === 'fire' ?
      'Лёд треснул у стебля! Попробуй бережнее.' : 'Камень качнулся. Не зацепи росток!');
    const next = trial.step + 1;
    return ok('free', next === trial.total ? 'Испытание пройдено!' : '', {
      free: { ...f, trials: { ...f.trials, [id]: next } },
    });
  }
  if (type === 'CAST' && a.target === 'seal' && f.chapter) {
    const need = sealSpell(s);
    if (!need) return fail(f.chapter.rune === 2 ? 'Печать уже найдена.' : 'Сначала расспроси Горана о камне.');
    if (spell !== need || s.magic[need] < 1)
      return fail(need === 'fire' ? 'Мокрый мох держится за камень. На нём не видно знаков.' : 'Здесь виден только край плиты. Лицевая сторона снизу.');
    const rune = f.chapter.rune + 1;
    return ok('free', rune === 1 ? 'Мох осыпался. На нижней стороне плиты что-то блеснуло.'
      : 'Уголёк: «Я уже видел эту Печать…» В журнале новая запись.', {
      free: { ...f, chapter: { ...f.chapter, rune } },
    });
  }
  if (type === 'CAST' && ['spring', 'trail'].includes(a.target)) {
    const fire = a.target === 'spring';
    const field = fire ? 'springOpen' : 'trailOpen';
    const key = fire ? 'fire' : 'telekinesis';
    if (s[field]) return fail('Путь уже открыт.');
    if (magic(canonical(spell)) !== key || s.magic[key] < 2)
      return fail(fire ? 'Здесь нужен Огонь II.' : 'Здесь нужен Телекинез II.');
    const bonus = f.pathReward ? 0 : 2;
    const message = fire ? 'Источник оттаял. Собери морозник!' : 'За валуном растёт светящийся гриб!';
    return ok('free', message + (bonus ? ' +2 сапфира' : ''), { [field]: true, sapphires: s.sapphires + bonus,
      free: { ...f, pathReward: true } });
  }
  if (type === 'GATHER' || type === 'CAST') {
    const id = type === 'CAST' ? a.target : a.id;
    if (id === WATER_TARGET && f.adventure) return fail('Собери кувшинку вместе с Капелем.');
    const node = freeSource(s, id);
    if (!node?.ready) return fail(node?.reason || 'Здесь нечего собирать.');
    if (node.spell ? type !== 'CAST' || node.spell !== magic(canonical(spell)) : type !== 'GATHER')
      return fail(node.spell ? freeItems[node.item].source : 'Собери вручную.');
    const prev = s.nodes[id];
    const uses = prev?.day === day(now) ? prev.uses + 1 : 1;
    const nodes = { ...s.nodes, [id]: { uses, day: day(now), readyAt: now + node.delay } };
    const free = { ...f, picked: f.picked + 1, cut: f.cut || node.item === 'herb',
      knifeUses: f.knifeUses + Number(node.item === 'mushroom' && !!f.premium.knife) };
    if (node.item==='mushroom' && s.rubleOwned?.knife) free.knifeBatch=f.brewSeq;
    const lesson = type === 'CAST' && (!f.expansion || !f.expansion.active || f.expansion.active==='kapel') ? recordFamiliarLesson(s, id) : null;
    if (lesson) free.adventure = lesson;
    const bond = lesson ? ' · связь с Капелем +5 опыта' : '';
    return ok('free', freeItems[node.item].title + ' +' + node.amount + ' · снова через ' + node.delay / 1000 + ' с' + bond,
      { free, nodes, gathered: depleted({ nodes }, now), inventory: inventory(s, { [node.item]: node.amount }) });
  }
  if (type === 'FREE_RAW' || type === 'FREE_RESTOCK') {
    const item = Object.hasOwn(freeItems, a.item) && freeItems[a.item];
    if (!item?.sell || (a.item === WATER_ITEM && !f.adventure) || (Object.hasOwn(EE.expansionItemDefinitions, a.item) && !f.expansion)) return fail('Можно обменять только сырьё.');
    if (f.lastTrade?.now === now && f.lastTrade.item === a.item && f.lastTrade.type === type)
      return fail('Этот обмен уже учтён.');
    const buy = type === 'FREE_RESTOCK';
    const reason = supplyLock(s, a.item);
    if (buy && reason) return fail(reason);
    const price=freeTradePrice(s,a.item,buy);
    if (!Number.isSafeInteger(price) || price <= 0) return fail(buy?'Этот ингредиент нельзя купить.':'Этот предмет нельзя продать.');
    if (buy ? s.coins < price : !s.inventory[a.item]) return fail(buy ? 'Не хватает монет.' : 'В сумке пусто.');
    const cost = buy ? -price : price;
    return ok('free', item.title + (buy ? ' +1 · −' : ' −1 · +') + Math.abs(cost) + ' монет',
      { coins: s.coins + cost, inventory: inventory(s, { [a.item]: buy ? 1 : -1 }),
        free: { ...f, lastTrade: { now, type, item: a.item } } });
  }
  if (type === 'FREE_BREW') {
    if (f.expansion?.scene) return fail('Чтобы варить, вернись к котлу в усадьбе.');
    const base=freeRecipes(s,a.rules!=='walk1').find(row => row.kind === a.kind);
    const r=a.choice==='moth'?mothRecipe(s,base,homeInventory(s)):base;
    if (!r?.available) return fail(r?.reason || 'Рецепт недоступен.');
    const cost = Object.fromEntries(Object.entries(r.needs).map(([k, n]) => [k, -n]));
    const sourced = f.expansion ? consumeHome(s, r.needs) : { inventory: inventory(s, cost), free: f };
    if (!sourced) return fail('Не хватает ингредиентов в сумке и сундуке.');
    const brewSeq = f.brewSeq + 1;
    const counters=a.rules==='walk1' && f.expansion ? {commonBrews:(f.commonBrews??f.brewSeq)+Number(r.common)} : {};
    const {useNote,expandedChapter,contract,...recipeSnapshot}=r;
    // Тара предоставляется заказчиком. Её стоимость удерживается из
    // выручки только в момент передачи, в том числе при нулевом балансе.
    return ok('free', r.fee?'Варка началась. Тару оплатит заказчик из выручки.':'Варка началась.', {
      ...(r.kind==='FEATHER'?{seal:{...s.seal,sample:false,rainAt:s.now+rainDelay(s)}}:{}),
      inventory: sourced.inventory, brew: [], free: { ...sourced.free, cut: false, brewSeq,...counters,
        spoonUses: f.spoonUses + Number(r.common && !!f.premium.spoon) },
      brewing: { recipe: recipeSnapshot, orderId: 'pot-' + brewSeq, startedAt: now, readyAt: now + r.ms, count: r.count, product: r.product },
    });
  }
  if (type === 'COLLECT') {
    const b = s.brewing;
    if (!b || a.orderId !== b.orderId) return fail('Эта варка уже закончилась.');
    if (b.product==='feather' && storageStatus(s).bagFree<b.count) return fail('Освободи место в сумке. Зелье останется в котле.');
    if (now < b.readyAt) return fail('До готовности ' + Math.ceil((b.readyAt - now) / 1000) + ' с.');
    return ok('free', freeItems[b.product].title + ' +' + b.count, {
      brewing: null, inventory: inventory(s, { [b.product]: b.count }),
    });
  }
  return fail('Действие недоступно.');
}
