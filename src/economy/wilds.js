// Дальняя чаща: правила вылазки. Экран чащи и сервер считают по одному журналу.
// Поляны собираются из числа, поэтому повтор журнала всегда даёт тот же лес.
// Событие пишется одно на поляну: что взято и убрано, в каком порядке, куда ушли.
import { freeItems, freeLevel } from './freeEconomy.js';
import { hasExpansionUpgrade, houseStage } from './expansionEconomy.js';
import { expansionFamiliars } from './expansionProgress.js';

export const isWildAction = type => type.startsWith('WILD_');
const ACTIONS = new Set(['WILD_START', 'WILD_GLADE', 'WILD_HOME', 'WILD_GEAR', 'WILD_STAR', 'WILD_CHARM']);

export const CAMP = 5;
export const RICH_RUNS = 3;       // вылазок в сутки с осколками и сундуками
export const EXTRA_RUNS = 3;      // столько можно докупить за сапфиры
export const extraPrice = n => 15 + 10 * n;
const POTIONS = { '+': ['tonic', 20], '*': ['essence', 35] };
export const POTION_GAIN = { tonic: 20, essence: 35 };

export const SCHOOLS = {
  fire: { title: 'Огонь', of: 'Огню' }, telekinesis: { title: 'Телекинез', of: 'Телекинезу' },
  life: { title: 'Жизнь', of: 'Жизни', teacher: 'Её подарит Вереск из старого леса.' },
  astral: { title: 'Астрал', of: 'Астралу', teacher: 'Его откроет лунная сова с болот.' },
};
export const KINDS = {
  thorn: { title: 'Терновник', school: 'fire' }, ice: { title: 'Лёд', school: 'fire' },
  rock: { title: 'Завал', school: 'telekinesis' }, stream: { title: 'Ручей', school: 'life' },
  mist: { title: 'Морок', school: 'astral' },
};
// Помощь фамильяра растёт со звёздами и оберегами. Все они уже живут в игре,
// кроме Малиновки: спасённая птица первой показывает дорогу.
export const WILD_FAMS = {
  robin: { title: 'Малиновка', of: 'Малиновки', trait: '+2 чары в запас', solo: 'ещё +2 чары', mana: 2 },
  kapel: { title: 'Капель', of: 'Капеля', trait: 'ведёт через ручьи', solo: 'ручьи берут на 1 чару меньше', kinds: ['stream'], school: 'life' },
  veresk: { title: 'Вереск', of: 'Вереска', trait: 'раздвигает терновник', solo: 'терновник берёт на 1 чару меньше', kinds: ['thorn'], school: 'life' },
  owl: { title: 'Лунная сова', of: 'Лунной совы', trait: 'видит сквозь морок', solo: 'морок берёт на 1 чару меньше', kinds: ['mist'], school: 'astral' },
  kryazh: { title: 'Кряж', of: 'Кряжа', trait: 'сдвигает завалы', solo: 'завалы берут на 1 чару меньше', kinds: ['rock'], school: 'telekinesis' },
  salamander: { title: 'Саламандра', of: 'Саламандры', trait: 'жжёт терновник и лёд', solo: 'они берут на 1 чару меньше', kinds: ['thorn', 'ice'], school: 'fire' },
  hedgehog: { title: 'Моховой ёж', of: 'Ежа', trait: '+1 с каждого куста', solo: 'ещё +1 с каждого куста', bush: 1 },
  magpie: { title: 'Янтарная сорока', of: 'Сороки', trait: 'монет в сундуках больше на 25%', solo: 'монет больше на 50%', coins: 25 },
  hare: { title: 'Туманный заяц', of: 'Зайца', trait: '+3 чары в запас', solo: 'ещё +3 чары', mana: 3 },
  moth: { title: 'Чернильный мотылёк', of: 'Мотылька', trait: '+1 осколок в каждой находке', solo: 'ещё +1 осколок', shards: 1 },
  griffin: { title: 'Серебряный грифон', of: 'Грифона', trait: 'помогает с любой преградой', solo: 'ещё +10 к любой преграде', all: 15 },
  dragon: { title: 'Астральный дракон', of: 'Дракона', trait: 'помогает с любой преградой', solo: 'ещё +10 к любой преграде', all: 25 },
};
export const BIOMES = [
  { id: 'autumn', title: 'Осенний лес', kinds: ['thorn', 'rock', 'stream', 'mist'], items: ['mushroom', 'resin', 'herb'], rare: 'dust' },
  { id: 'moon', title: 'Лунная чаща', kinds: ['thorn', 'rock', 'stream', 'mist'], items: ['herb', 'mushroom', 'dust'], rare: 'rare' },
  { id: 'swamp', title: 'Топь', kinds: ['thorn', 'rock', 'stream', 'mist'], items: ['resin', 'mushroom', 'marshreed'], rare: 'rare' },
  { id: 'frost', title: 'Морозный бор', kinds: ['ice', 'rock', 'stream', 'mist'], items: ['frost', 'resin', 'dust'], rare: 'frost' },
  { id: 'glass', title: 'Стеклянная роща', kinds: ['ice', 'rock', 'stream', 'mist'], items: ['frost', 'dust', 'herb'], rare: 'astraldust' },
];
export const biomeAt = n => BIOMES[Math.floor((n - 1) / CAMP) % BIOMES.length];
export const isCamp = n => n % CAMP === 0;
export const strengthAt = n => 60 + 10 * n + Math.max(0, n - 15) * 4;

// Дела, за которыми зовут в чащу. Все трое уже живут в деревне.
export const ERRANDS = [
  { id: 'sleep', client: 'Савва', role: 'паромщик', target: 'ferryman', item: 'Лунный корень', at: 6, coins: 70, sapphires: 3, xp: 40, art: 'root',
    ask: 'Двое с вечерней лодки третий день спят и улыбаются. Не добудиться! А на борту иней, посреди осени.',
    thanks: 'Проснулись! И оба видели во сне одну дверь, со знаком Гильдии. Что бы это значило?' },
  { id: 'deer', client: 'Горан', role: 'лесничий', target: 'goran', item: 'Слеза топи', at: 11, coins: 120, sapphires: 5, xp: 60, art: 'drop',
    ask: 'Олени ходят кругами у старого пня и не едят. На рогах такой же иней, как у Саввы на лодке.',
    thanks: 'Ушли в лес! А под пнём лежала печать Гильдии. Кто-то морозит лес нарочно.' },
  { id: 'clock', client: 'Ровена', role: 'переписчица', target: 'scribe', item: 'Ледяное сердце', at: 16, coins: 200, sapphires: 8, xp: 90, art: 'heart',
    ask: 'Чернила замёрзли прямо в чернильнице, и часы встали. А из Гильдии прислали письмо: велят молчать.',
    thanks: 'Часы пошли! Лёд сошёл, и в письме проступила вторая строка: «Соберите тепло со всех земель».' },
];

export const GEAR = {
  staff: { title: 'Посох', gain: 10, coins: 60, item: 'resin', qty: 3 },
  hat: { title: 'Шляпа', gain: 5, coins: 30, item: 'mushroom', qty: 3 },
  cloak: { title: 'Плащ', gain: 5, coins: 30, item: 'herb', qty: 3 },
  amulet: { title: 'Амулет', gain: 7, coins: 45, item: 'dust', qty: 1 },
};
export const gearCost = (id, level) => ({ coins: Math.round(GEAR[id].coins * level * (level + 3) / 20) * 5,
  item: GEAR[id].item, qty: GEAR[id].qty + (level - 1) * (id === 'amulet' ? 1 : 2) });

export const STAR_COST = [0, 8, 20, 40, 75, 130];
export const RANKS = ['лесной', 'лунный', 'морозный', 'звёздный'];
const CHARMS = [['mushroom', 3], ['resin', 3], ['herb', 3], ['mushroom', 4], ['resin', 4], ['dust', 1]];
export const charmCost = (rank, i) => ({ item: rank > 1 && i % 3 === 2 ? 'frost' : rank > 0 && i === 2 ? 'rare' : CHARMS[i][0],
  qty: i === 5 ? 1 + rank : CHARMS[i][1] + rank * 2 - (rank === 1 && i === 2 ? 3 : 0) });
const LEVELS = [0, 5, 15, 30, 50, 75, 105, 140, 180, 225];
export const mastery = casts => LEVELS.filter(n => casts >= n).length;
export const nextMastery = casts => LEVELS[mastery(casts)] ?? null;

const freshFam = () => ({ shards: 0, stars: 1, rank: 0, charms: [0, 0, 0, 0, 0, 0] });
const freshLoot = () => ({ coins: 0, items: {}, shards: {} });
const FRESH = { best: 0, camp: 0, runs: 0, day: -1, dayRuns: 0, extra: 0, order: 0, casts: { fire: 0, telekinesis: 0, life: 0, astral: 0 },
  gear: { staff: 1, hat: 1, cloak: 1, amulet: 1 }, fams: {}, known: {}, run: null, last: null };
export const wildsOf = s => s.wilds || FRESH;
export const wildFam = (s, id) => wildsOf(s).fams[id] || freshFam();
const dayAt = now => Math.floor((now + 5 * 3600000) / 86400000);

export function wildsLock(s) {
  if (!s.free?.expansion) return 'Сначала спаси малиновку.';
  return s.orders ? '' : 'Сдай один заказ с доски. Тогда Савва позовёт в чащу.';
}
export function ownedWildFams(s) {
  const owned = expansionFamiliars(s).owned;
  return Object.keys(WILD_FAMS).filter(id => id === 'robin' || owned[id]);
}
export const errandNow = s => ERRANDS[wildsOf(s).order] || null;

// ---- Сила ----
const count = o => Object.values(o || {}).filter(Boolean).length;
export function homeWorks(s) {
  const e = s.free?.expansion;
  if (!e) return 0;
  return count(s.free.upgrades) + Object.keys(e.economy?.upgrades || {}).filter(id => id !== 'dryer' && hasExpansionUpgrade(s, id)).length +
    count(e.trade?.owned) + count(e.regional?.owned) + count(e.forestRegion?.owned) + count(e.swampRegion?.owned);
}
export function powerParts(s) {
  const w = wildsOf(s), { level } = freeLevel(s), works = homeWorks(s);
  const gear = Object.keys(GEAR).reduce((sum, id) => sum + GEAR[id].gain * (w.gear[id] - 1), 0);
  const stars = ownedWildFams(s).reduce((sum, id) => sum + wildFam(s, id).stars - 1, 0);
  return [
    { id: 'hero', title: s.hero === 'warlock' ? 'Колдун' : 'Ведьма', n: 100 },
    { id: 'level', title: 'Уровень ' + level, n: 4 * level },
    { id: 'home', title: 'Хозяйство: ' + works, n: 3 * works },
    { id: 'lens', title: 'Лунная линза', n: s.free?.expansion?.lens?.owned ? 8 : 0 },
    { id: 'gear', title: 'Вещи', n: gear },
    { id: 'stars', title: 'Звёзды фамильяров: ' + stars, n: 3 * stars },
  ];
}
export const heroPower = s => powerParts(s).reduce((sum, p) => sum + p.n, 0);
// Вторая ступень чар из гримуара теперь не только ключ от валуна или льда.
export const schoolBonus = (s, id, casts = wildsOf(s).casts[id]) => !s.magic[id] ? 0 : (s.magic[id] >= 2 ? 12 : 0) + 6 * (mastery(casts) - 1);
export function famBonus(s, id) {
  const f = wildFam(s, id), xp = s.free?.expansion?.pets?.entries?.[id]?.xp || 0;
  const bond = [15, 75, 250, 700].filter(n => xp >= n).length;
  const grown = 10 * (f.stars - 1) + 14 * f.rank + 2 * f.charms.filter(Boolean).length + 4 * bond;
  const spec = WILD_FAMS[id];
  return spec.kinds ? 25 + grown : spec.all ? spec.all + (f.stars > 1 ? 10 : 0) + Math.floor(grown / 2) : 0;
}
const perk = (s, team, key) => team.reduce((sum, id) => sum + (WILD_FAMS[id][key] || 0) * (wildFam(s, id).stars > 1 ? 2 : 1), 0);
export const manaMax = (s, team) => 10 + 2 * houseStage(s) + perk(s, team, 'mana');

// ---- Поляна ----
const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export { rng as wildRandom };
const seedFor = (s, run) => run === 0 ? 12 : (Math.imul(run, 48271) ^ Math.imul((s.history?.[0]?.now || 0) % 2147483647, 16807)) >>> 0;
const helpers = (team, kind) => team.filter(id => WILD_FAMS[id].kinds?.includes(kind));
const passable = (s, team, kind) => !!s.magic[KINDS[kind].school] || helpers(team, kind).length > 0;
export function wildTheme(s, run = wildsOf(s).runs) {
  if (run === 0) return ['fire', 'telekinesis'];
  const r = rng(seedFor(s, run)), list = Object.keys(SCHOOLS).filter(id => s.magic[id]);
  const a = list.splice(Math.floor(r() * list.length), 1)[0];
  return [a, list[Math.floor(r() * list.length)]].filter(Boolean);
}
const NPCS = ['boot', 'hungry', 'glasses', 'trader', 'iva'];

function rewardFor(r, s, run, k) {
  const n = run.n + 1, x = r(), biome = biomeAt(n), who = r(), sub = r();
  const herbs = { type: 'items', item: sub < .5 ? biome.rare : biome.items[0], qty: Math.round((sub < .5 ? 1.3 : 2.6) * k) };
  if (!run.rich) return x < .8 ? herbs : { type: 'mana', qty: 3 };
  if (x < .42) {
    const own = ownedWildFams(s);
    return { type: 'shards', fam: who < .7 ? run.team[Math.floor(sub * run.team.length)] : own[Math.floor(sub * own.length)], qty: Math.round((3 + n / 6) * k) };
  }
  if (x < .64) return { type: 'coins', qty: Math.round((8 + n) * k) };
  return x < .85 ? herbs : { type: 'mana', qty: k > 1 ? 4 : 3 };
}

export function wildGlade(s) {
  const w = wildsOf(s), run = w.run, n = run.n, r = rng(run.seed + n * 7919 + run.pick * 131);
  const pick = a => a[Math.floor(r() * a.length)], biome = biomeAt(n), camp = isCamp(n), first = w.runs === 0 && run.from === 0 && n <= 2;
  const errand = errandNow(s), exits = [];
  if (camp) exits.push({ slot: 'E', kind: null, power: 0, reward: rewardFor(r, s, run, 1) });
  else {
    const many = first ? 2 : r() < .34 ? 3 : 2;
    const slots = pick(many === 2 ? [['A', 'B'], ['A', 'D'], ['C', 'B'], ['C', 'D']] : [['C', 'E', 'D'], ['A', 'B', 'D'], ['C', 'A', 'B']]);
    const hard = Math.floor(r() * many), open = biome.kinds.filter(kind => passable(s, run.team, kind));
    // Незнакомая школа встречается, но всегда рядом с посильной дорогой.
    const shut = biome.kinds.filter(kind => !open.includes(kind)), tease = !first && shut.length && r() < .3 ? hard : -1, used = [];
    for (let i = 0; i < many; i++) {
      const pool = i === tease ? shut : open.filter(kind => !used.includes(kind));
      const from = pool.length ? pool : open;
      const weights = from.map(kind => run.theme.includes(KINDS[kind].school) ? 3 : 1);
      let x = r() * weights.reduce((a, b) => a + b, 0), at = 0;
      while (at < from.length - 1 && (x -= weights[at]) >= 0) at++;
      const kind = from[at], k = i === hard ? 1.1 + r() * .1 : .84 + r() * .12;
      used.push(kind);
      exits.push({ slot: slots[i], kind, power: Math.round(strengthAt(n) * k), hard: i === hard, reward: rewardFor(r, s, run, i === hard ? 1.6 : 1) });
    }
    if (first && n === 1) {
      Object.assign(exits[0], { slot: 'A', kind: 'thorn', power: 70, hard: false, reward: { type: 'items', item: 'herb', qty: 4 } });
      Object.assign(exits[1], { slot: 'D', kind: 'rock', power: 92, hard: true, reward: { type: 'shards', fam: 'robin', qty: 5 } });
    }
    // Находка для заказа обязательно попадётся на посильной дороге.
    if (errand && !run.found && n + 1 >= errand.at && !isCamp(n + 1)) {
      const easy = exits.findIndex((e, i) => i !== hard && open.includes(e.kind));
      const at = (n + 1 - errand.at) % 2 || !open.includes(exits[hard].kind) ? Math.max(0, easy) : hard;
      exits[at].reward = { type: 'errand', id: errand.id };
    }
  }
  const things = [], add = (type, data = {}) => things.push({ id: things.length, type, ...data });
  const bushes = camp ? 2 : 3 + Math.floor(r() * 3);
  for (let i = 0; i < bushes; i++) add('bush', { item: r() < .14 ? biome.rare : pick(biome.items), qty: 1 + Number(r() < .15) });
  if (run.reward) add('reward', { gift: run.reward });
  if (camp) add('fire');
  else {
    const pool = ['wilt', 'lamp', 'high', 'hidden'], events = first ? [n === 1 ? 'lamp' : 'high'] : [pool.splice(Math.floor(r() * 4), 1)[0]];
    if (!first && r() < .45) events.push(pick(pool));
    for (const e of events) {
      const gold = r() < .5, fam = pick(run.team), qty = 6 + Math.floor(n / 2) + Math.floor(r() * 5);
      add(e, { school: { wilt: 'life', lamp: 'fire', high: 'telekinesis', hidden: 'astral' }[e],
        gift: e === 'wilt' ? { type: 'items', item: biome.rare, qty: 2 } : !run.rich ? { type: 'items', item: biome.items[1], qty: 2 }
          : gold ? { type: 'coins', qty } : { type: 'shards', fam, qty: 2 } });
    }
    if (first && n === 2) add('npc', { who: 'hungry' });
    else if (!first && r() < .38) add('npc', { who: pick(NPCS) });
    else if (!first && n % CAMP <= 2 && r() < .16) add('wisp');
  }
  return { n, biome, camp, exits, things, seed: Math.floor(r() * 1e9) };
}

// ---- Преграда ----
export function wildOdds(s, run, exit, potion = null) {
  const { school } = KINDS[exit.kind], w = wildsOf(s), base = heroPower(s), learned = schoolBonus(s, school, run.casts?.[school] ?? w.casts[school]);
  const famId = helpers(run.team, exit.kind).sort((a, b) => famBonus(s, b) - famBonus(s, a))[0] || null;
  const fam = famId ? famBonus(s, famId) : 0, all = run.team.reduce((sum, id) => sum + (WILD_FAMS[id].all ? famBonus(s, id) : 0), 0);
  const drink = POTION_GAIN[potion] || 0, total = base + learned + fam + all + drink, ratio = total / exit.power;
  const known = !!s.magic[school] || !!famId;
  let cost = ratio >= 1.5 ? 1 : ratio >= 1.2 ? 2 : ratio >= 1 ? 3 : ratio >= .82 ? 5 : 0;
  if (cost > 1 && famId && wildFam(s, famId).stars >= 2) cost--;
  return { school, base, learned, famId, fam, all, drink, total, cost, known, lack: Math.max(0, exit.power - total),
    strain: cost > 0 && ratio < 1, can: known && cost > 0 && cost <= run.mana };
}
export const schoolHelper = (team, school) => team.find(id => WILD_FAMS[id].school === school) || null;

// ---- Ход по поляне ----
const put = (box, key, n) => { box[key] = (box[key] || 0) + n; if (!box[key]) delete box[key]; };
const itemsIn = l => Object.values(l.items).reduce((a, b) => a + b, 0);
export const lootEmpty = l => !l.coins && !itemsIn(l) && !Object.keys(l.shards).length;
export const lootCount = l => itemsIn(l) + Object.values(l.shards).reduce((a, b) => a + b, 0);
const cloneLoot = l => ({ coins: l.coins, items: { ...l.items }, shards: { ...l.shards } });
const merge = (a, b) => { a.coins += b.coins; for (const key of ['items', 'shards']) for (const [k, n] of Object.entries(b[key])) put(a[key], k, n); return a; };
export const half = l => ({ coins: Math.ceil(l.coins / 2), items: Object.fromEntries(Object.entries(l.items).map(([k, n]) => [k, Math.ceil(n / 2)])),
  shards: Object.fromEntries(Object.entries(l.shards).map(([k, n]) => [k, Math.ceil(n / 2)])) });

export const NPC_DEALS = {
  boot: [{ school: 'life', gift: n => ({ type: 'coins', qty: 12 + Math.floor(n / 2) }) }],
  hungry: [{ pay: ['mushroom', 2], gift: () => ({ type: 'items', item: 'tonic', qty: 1 }) }],
  glasses: [{ school: 'astral', gift: () => ({ type: 'items', item: 'dust', qty: 2 }) }],
  trader: [{ pay: ['resin', 3], gift: n => ({ type: 'coins', qty: 20 + Math.floor(n / 2) }) }, { coins: 20, gift: () => ({ type: 'items', item: 'tonic', qty: 1 }) }],
  iva: [{ gift: () => ({ type: 'mana', qty: 3 }) }, { gift: (n, team) => ({ type: 'shards', fam: team[0], qty: 3 }) }],
};
export function dealState(s, v, thing, i) {
  const deal = NPC_DEALS[thing.who]?.[i];
  if (!deal) return { can: false };
  const helper = deal.school ? schoolHelper(v.team, deal.school) : null, cost = deal.school && !helper ? 1 : 0;
  const have = deal.pay ? (v.loot.items[deal.pay[0]] || 0) + (v.safe.items[deal.pay[0]] || 0) : 0;
  const can = deal.school && !helper && !s.magic[deal.school] ? false : cost > v.mana ? false : deal.pay && have < deal.pay[1] ? false
    : !(deal.coins && s.coins + v.coins < deal.coins);
  return { deal, helper, cost, have, can };
}

// Находка для заказа уже в сумке: вторая такая же за дверью не нужна.
export const exitReward = (run, v, exit) => exit.reward.type !== 'errand' || !v.found ? exit.reward
  : run.rich ? { type: 'shards', fam: run.team[0], qty: 5 } : { type: 'mana', qty: 3 };

/** Разыгрывает строку действий на текущей поляне. null — такого хода быть не могло. */
export function playGlade(s, acts, glade = wildGlade(s)) {
  const run = wildsOf(s).run;
  const v = { n: run.n, team: run.team, mana: run.mana, found: run.found, casts: { ...wildsOf(s).casts }, loot: cloneLoot(run.loot), safe: cloneLoot(run.safe),
    taken: [], open: glade.camp ? ['E'] : [], used: {}, coins: 0, wisp: false, last: null };
  const max = manaMax(s, run.team);
  const gain = g => {
    if (g.type === 'mana') { const had = v.mana; v.mana = Math.max(had, Math.min(max, had + g.qty)); return { ...g, qty: v.mana - had }; }
    if (g.type === 'errand') { v.found = true; return g; }
    if (g.type === 'coins') { const qty = Math.round(g.qty * (100 + perk(s, run.team, 'coins')) / 100); v.loot.coins += qty; return { ...g, qty }; }
    if (g.type === 'shards') { const qty = g.qty + perk(s, run.team, 'shards'); put(v.loot.shards, g.fam, qty); return { ...g, qty }; }
    put(v.loot.items, g.item, g.qty);
    return g;
  };
  const cast = (school, cost) => { v.mana -= cost; if (s.magic[school]) v.casts[school]++; };
  for (let i = 0; i < acts.length; i++) {
    const ch = acts[i];
    if (/[A-E+*]/.test(ch)) {
      const potion = POTIONS[ch]?.[0] || null, slot = potion ? acts[++i] : ch, exit = glade.exits.find(e => e.slot === slot);
      if (!exit?.kind || v.open.includes(slot)) return null;
      if (potion) {
        if (v.loot.items[potion]) put(v.loot.items, potion, -1);
        else if (v.safe.items[potion]) put(v.safe.items, potion, -1);
        else if ((s.inventory[potion] || 0) > (v.used[potion] || 0)) v.used[potion] = (v.used[potion] || 0) + 1;
        else return null;
      }
      const o = wildOdds(s, v, exit, potion);
      if (!o.can) return null;
      cast(o.school, o.cost); v.open.push(slot); v.last = { slot, odds: o };
      continue;
    }
    const thing = glade.things[parseInt(ch, 36)];
    if (!thing || v.taken.includes(thing.id) || thing.type === 'fire') return null;
    if (thing.type === 'bush') v.last = { thing, gift: gain({ type: 'items', item: thing.item, qty: thing.qty + perk(s, run.team, 'bush') }) };
    else if (thing.type === 'reward') v.last = { thing, gift: gain(thing.gift) };
    else if (thing.type === 'wisp') { v.wisp = true; v.last = { thing }; }
    else if (thing.type === 'npc') {
      const at = '!?'.indexOf(acts[++i]), q = at < 0 ? null : dealState(s, v, thing, at);
      if (!q?.can) return null;
      if (q.cost) cast(q.deal.school, 1);
      if (q.deal.pay) { let left = q.deal.pay[1]; for (const l of [v.loot, v.safe]) { const m = Math.min(left, l.items[q.deal.pay[0]] || 0); if (m) put(l.items, q.deal.pay[0], -m); left -= m; } }
      if (q.deal.coins) v.coins -= q.deal.coins;
      v.last = { thing, choice: at, gift: gain(q.deal.gift(run.n, run.team)) };
    } else {
      const free = schoolHelper(run.team, thing.school);
      if (!free) { if (!s.magic[thing.school] || v.mana < 1) return null; cast(thing.school, 1); }
      v.last = { thing, helper: free, gift: gain(thing.gift) };
    }
    v.taken.push(thing.id);
  }
  return v;
}

export function richLeft(s, now = s.now) {
  const w = wildsOf(s), today = w.day === dayAt(now), used = today ? w.dayRuns : 0, extra = today ? w.extra : 0;
  return { left: Math.max(0, RICH_RUNS - used), extra, price: extra < EXTRA_RUNS ? extraPrice(extra) : null };
}

export function applyWilds(s, a, ok, fail) {
  const lock = wildsLock(s);
  if (lock) return fail(lock);
  if (!ACTIONS.has(a.type)) return fail('Такого в чаще не бывает.');
  const w = wildsOf(s), run = w.run;
  const save = (patch, message = '', extra = {}) => ok('free', message, { ...extra, wilds: { ...w, ...patch } });
  const pay = (item, qty) => (s.inventory[item] || 0) >= qty ? { ...s.inventory, [item]: s.inventory[item] - qty } : null;

  if (a.type === 'WILD_START') {
    if (run) return fail('Ты уже в чаще.');
    if (s.free.expansion.scene) return fail('Тропа в чащу начинается у деревни.');
    const team = String(a.id || '').split(',').filter(Boolean), own = ownedWildFams(s), from = Number(a.step || 0);
    if (!team.length || team.length > 3 || new Set(team).size !== team.length || team.some(id => !own.includes(id))) return fail('Выбери, кого взять с собой.');
    if (!Number.isSafeInteger(from) || from < 0 || from % CAMP || from > w.camp) return fail('До этого привала ты ещё не доходил.');
    const today = dayAt(s.now), used = w.day === today ? w.dayRuns : 0, rows = richLeft(s), paid = a.choice === 'sapphire';
    if (paid && (rows.left || rows.price === null || s.sapphires < rows.price)) return fail(rows.left ? 'Сегодня ещё есть богатые вылазки.' : 'Не хватает сапфиров.');
    const rich = rows.left > 0 || paid, seed = seedFor(s, w.runs);
    return save({ day: today, dayRuns: used + Number(!paid), extra: rows.extra + Number(paid), last: null,
      run: { seed, from, n: from + 1, pick: 0, team, rich, theme: wildTheme(s), mana: manaMax(s, team), found: false, reward: null, loot: freshLoot(), safe: freshLoot() } },
    '', paid ? { sapphires: s.sapphires - rows.price } : {});
  }
  if (a.type === 'WILD_GLADE' || a.type === 'WILD_HOME') {
    if (!run) return fail('Сначала выйди в чащу.');
    if (a.step !== String(run.n) || !/^[0-9a-z!?A-E+*]{0,32}$/.test(a.id || '')) return fail('Эта поляна уже позади.');
    const glade = wildGlade(s), v = playGlade(s, a.id || '', glade);
    if (!v) return fail('Здесь так не пройти.');
    const inventory = { ...s.inventory };
    for (const [k, n] of Object.entries(v.used)) inventory[k] -= n;
    if (a.type === 'WILD_GLADE') {
      const exit = glade.exits.find(e => e.slot === a.choice);
      if (a.choice === 'W' ? !v.wisp : !exit || !v.open.includes(a.choice)) return fail('Эта тропа ещё закрыта.');
      const n = run.n + 1, fresh = n > w.best, camp = isCamp(n), newCamp = camp && n > w.camp, max = manaMax(s, run.team);
      const next = { ...run, n, pick: a.choice === 'W' ? 0 : 'ABCDE'.indexOf(a.choice) + 1, mana: v.mana, found: v.found, loot: v.loot, safe: v.safe,
        reward: a.choice === 'W' ? { type: 'mana', qty: 3 } : exitReward(run, v, exit) };
      if (camp) { next.safe = merge(cloneLoot(v.safe), v.loot); next.loot = freshLoot(); next.mana = Math.max(v.mana, Math.min(max, v.mana + 4)); }
      // Каждая поляна вместе укрепляет связь с фамильярами.
      const e = s.free.expansion, entries = { ...e.pets.entries };
      for (const id of run.team) if (id !== 'robin') entries[id] = { xp: 0, seen: {}, levels: {}, charges: 0, progress: {}, ...entries[id], xp: (entries[id]?.xp || 0) + 1 };
      return save({ casts: v.casts, best: Math.max(w.best, n), camp: newCamp ? n : w.camp, run: next }, '', { inventory, coins: s.coins + v.coins,
        xp: s.xp + (fresh ? 6 : 0), sapphires: s.sapphires + (newCamp ? 2 : 0), free: { ...s.free, expansion: { ...e, pets: { ...e.pets, entries } } } });
    }
    const camp = isCamp(run.n), all = merge(cloneLoot(v.safe), camp ? v.loot : half(v.loot)), errand = v.found ? errandNow(s) : null;
    const fams = { ...w.fams }, known = { ...w.known };
    for (const [k, n] of Object.entries(all.items)) { inventory[k] = (inventory[k] || 0) + n; known[k] = true; }
    for (const [id, n] of Object.entries(all.shards)) { const f = fams[id] || freshFam(); fams[id] = { ...f, shards: f.shards + n }; }
    return save({ casts: v.casts, fams, known, runs: w.runs + 1, order: w.order + Number(!!errand), run: null,
      last: { n: run.n, camp, all, lost: !camp && !lootEmpty(v.loot), errand: errand?.id || null } },
    errand ? errand.client + ' ждёт с благодарностью' : 'Ты дома', { inventory, coins: s.coins + v.coins + all.coins + (errand?.coins || 0),
      sapphires: s.sapphires + (errand?.sapphires || 0), xp: s.xp + (errand?.xp || 0) });
  }
  if (run) return fail('Сначала вернись домой.');
  if (a.type === 'WILD_GEAR') {
    if (!Object.hasOwn(GEAR, a.id)) return fail('Такой вещи нет.');
    const c = gearCost(a.id, w.gear[a.id]), inventory = pay(c.item, c.qty);
    if (s.coins < c.coins) return fail('Не хватает монет: ' + (c.coins - s.coins) + '.');
    if (!inventory) return fail('Не хватает: ' + freeItems[c.item].title + '.');
    return save({ gear: { ...w.gear, [a.id]: w.gear[a.id] + 1 } }, GEAR[a.id].title + ': Сила +' + GEAR[a.id].gain, { coins: s.coins - c.coins, inventory });
  }
  if (!ownedWildFams(s).includes(a.id)) return fail('Этот фамильяр ещё не с тобой.');
  const f = wildFam(s, a.id), grow = (next, message, extra) => save({ fams: { ...w.fams, [a.id]: next } }, message, extra);
  if (a.type === 'WILD_STAR') {
    const c = STAR_COST[f.stars];
    if (!c || f.shards < c) return fail(c ? 'Не хватает осколков: ' + (c - f.shards) + '.' : 'Все звёзды уже горят.');
    return grow({ ...f, shards: f.shards - c, stars: f.stars + 1 }, WILD_FAMS[a.id].title + ': ' + '★'.repeat(f.stars + 1));
  }
  const i = Number(a.choice);
  if (!Number.isSafeInteger(i) || i < 0 || i > 5 || f.charms[i]) return fail('Этот оберег уже на месте.');
  const c = charmCost(f.rank, i), inventory = pay(c.item, c.qty);
  if (!inventory) return fail('Не хватает: ' + freeItems[c.item].title + '.');
  const charms = f.charms.map((v, j) => j === i ? 1 : v), up = charms.every(Boolean) && f.rank < RANKS.length - 1;
  return grow({ ...f, charms: up ? freshFam().charms : charms, rank: f.rank + Number(up) },
    up ? WILD_FAMS[a.id].title + ': ранг «' + RANKS[f.rank + 1] + '»' : 'Оберег на месте', { inventory });
}
