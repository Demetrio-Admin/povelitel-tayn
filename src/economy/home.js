// Дом, который растёт: уровень, комнаты, работа без игрока и гости на крыльце.
// Экран и сервер считают по одному журналу. Цены и сроки лежат готовыми
// таблицами: их посчитала модель на полгода игры (см. паспорт ECONOMY.md).
import { hasExpansionUpgrade } from './expansionEconomy.js';
import { expansionFamiliars } from './expansionProgress.js';
import { freeRecipes } from './freeEconomy.js';
import { fromPantry } from './expansionInventory.js';

export const isHomeAction = type => type.startsWith('HOME_');
const HOUR = 3600000, MINUTE = 60000;

export const HOME_ROOMS = {
  pot: { title: 'Зельеварня', opens: 1 }, garden: { title: 'Оранжерея', opens: 2 },
  shop: { title: 'Лавка', opens: 3 }, craft: { title: 'Мастерская', opens: 4 },
};
// Эти комнаты уже видны в разрезе, но ещё не построены.
export const HOME_LATER = { clinic: ['Лечебница', 5], tower: ['Башня', 6], nest: ['Гнездо', 8], cellar: ['Погреб', 10] };
export const HOME_MAX = 12;

// Индекс — текущий уровень: ROOM_COST[3] переводит комнату с третьего на четвёртый.
const ROOM_COST = [0, 25, 35, 55, 90, 145, 220, 340, 500, 720, 1000, 1400, 1900, 2500, 3300, 4300, 5500, 7000, 8900, 11100, 13800,
  17000, 21000, 25500, 30500, 37000, 44500, 59000, 84000, 121000, 172500, 242500, 336000, 458500, 617000, 819500, 1076000, 1398000, 1799000, 2295500];
const BUILD_COST = [0, 60, 90, 135, 220, 340, 530, 800, 1200, 1700, 2400, 3300, 4500, 6000, 7900, 10200, 13100, 16700, 21000, 26500, 32500,
  40000, 49000, 60000, 72500, 87500, 105000, 140500, 199500, 287000, 409000, 575000, 796500, 1086500, 1462000, 1942000, 2550000, 3313500, 4264000, 5441000];
// Минуты стройки и лучшая поляна, без которой следующий уровень не открыть.
const BUILD_MIN = [0, 0, 0, 0, 30, 43, 59, 77, 97, 120, 145, 173];
const NEED_GLADE = [0, 0, 5, 6, 10, 11, 15, 16, 20, 21, 25, 26];
const BOTTLE = [24, 32, 44, 59, 80, 108, 145, 196];
export const GUEST_TIERS = ['Соседи', 'Мастера', 'Купцы тракта', 'Лесничие', 'Люди городка', 'Маги Гильдии', 'Столичная знать', 'Совет магов'];
export const roomCost = level => ROOM_COST[level];
export const homeTier = H => Math.min(7, Math.floor((H - 1) / 5));
export const bottlePrice = H => BOTTLE[homeTier(H)];

export const SHIFT = 4 * HOUR;          // столько дом работает без хозяйки
export const RARE_ITEMS = ['rare', 'frost'];
const RARE_GAIN = 130;                  // % дохода смены с редкой травой
const GUEST_EVERY = 3 * MINUTE;
const TAKE_MIN = 5;
const TREAT_MS = 50 * MINUTE;           // столько готовится одно лакомство

// Всё, что игрок уже купил для хозяйства, стоит в своих комнатах.
const WORKS = {
  pot: ['hearth', 'pot', 'capacity', 'alchemy', 'runeburner', 'window', 'enchantedhearth', 'gemwindow', 'still', 'gemstill', 'apprentice', 'alchemist'],
  garden: ['bed', 'bed2', 'growth', 'yield', 'roof', 'seeds', 'land', 'greenhouse', 'irrigation', 'seedrack', 'gemroof', 'gemglass', 'glassseedbed', 'log', 'gemlog', 'pollinators', 'gardener'],
  shop: ['showcase', 'facade', 'stocktable', 'shelf', 'showcaseplus', 'portfolio', 'desk', 'seller', 'clerk', 'stall'],
  craft: ['mortar', 'dryer', 'workshop', 'lens', 'artifact', 'sieve', 'goldsieve', 'bowl', 'mechanic'],
};
const CREDIT_MAX = 10;
const hasWork = (s, id) => !!(s.free?.upgrades?.[id] || s.free?.expansion?.trade?.owned?.[id] || hasExpansionUpgrade(s, id));
export const roomWorks = (s, room) => WORKS[room].filter(id => hasWork(s, id));

export function homeLock(s) {
  if (!s.free?.expansion) return 'Сначала спаси малиновку.';
  return s.orders ? '' : 'Сдай один заказ с доски. Тогда соседи потянутся к дому.';
}
export const homeOpen = s => !!s.home;
const openRooms = H => Object.keys(HOME_ROOMS).filter(id => HOME_ROOMS[id].opens <= H);
const dayAt = now => Math.floor((now + 5 * HOUR) / (24 * HOUR));

// Готовая стройка вступает в силу сама, в нужную минуту.
export const homeLevel = (s, now = s.now) => !s.home ? 1 : s.home.build && s.home.build.readyAt <= now ? s.home.build.to : s.home.level;
export function homeRooms(s, now = s.now) {
  const H = homeLevel(s, now);
  return Object.fromEntries(openRooms(H).map(id => [id, Math.max(1, s.home?.rooms[id] || 1)]));
}
/** Уровни комнат, которые засчитываются за прежние покупки. */
export function homeCredit(s) {
  const have = Object.fromEntries(Object.keys(WORKS).map(id => [id, 1 + roomWorks(s, id).length]));
  let level = 1;
  while (level < CREDIT_MAX && openRooms(level).every(id => have[id] > level)) level++;
  return { level, rooms: Object.fromEntries(Object.keys(HOME_ROOMS).map(id => [id, HOME_ROOMS[id].opens <= level ? Math.min(level, have[id]) : 0])) };
}

// ---- Работа дома ----
const familiars = s => 1 + Object.values(expansionFamiliars(s).owned).filter(Boolean).length;
// Трое ходят в чащу, остальные помогают дома: каждый +10%, но не больше троих.
export const homeHelpers = s => Math.min(3, Math.max(0, familiars(s) - 3));
/** Доход в тысячных монеты за час: целые числа одинаковы на телефоне и на сервере. */
function hourMilli(s, now) {
  const H = homeLevel(s, now), rooms = homeRooms(s, now);
  const slow = Math.min(...['pot', 'garden', 'shop'].filter(id => rooms[id]).map(id => rooms[id]));
  return (30 + 6 * (slow - 1)) * bottlePrice(H) * (10 + homeHelpers(s)) * 10;
}
export const homeHour = (s, now = s.now) => Math.floor(hourMilli(s, now) / 1000);
export function slowRoom(s, now = s.now) {
  const rooms = homeRooms(s, now), list = ['pot', 'garden', 'shop'].filter(id => rooms[id]);
  return list.reduce((a, b) => rooms[b] < rooms[a] ? b : a);
}
function earned(s, now) {
  const h = s.home, end = Math.min(now, h.at + SHIFT);
  let { from, acc } = h;
  const grow = (to, at) => { if (to > from) { acc += Math.round(hourMilli(s, at) * (to - from) / HOUR); from = to; } };
  if (h.build && h.build.readyAt > from && h.build.readyAt < end) grow(h.build.readyAt, h.build.readyAt - 1);
  grow(end, end);
  return { from: Math.max(from, h.from), acc };
}
export function homeShift(s, now = s.now) {
  const { acc } = earned(s, now), base = Math.floor(acc / 1000);
  return { coins: Math.floor(acc * (s.home.rare ? RARE_GAIN : 100) / 100000), base, rare: s.home.rare, treats: Math.floor(Math.min(SHIFT, Math.max(0, now - s.home.at)) / TREAT_MS),
    full: now >= s.home.at + SHIFT, endsAt: s.home.at + SHIFT };
}

// ---- Стройка ----
export function homeNext(s, now = s.now) {
  const H = homeLevel(s, now), h = s.home, rooms = homeRooms(s, now), best = s.wilds?.best || 0;
  if (h?.build && h.build.readyAt > now) return { to: h.build.to, building: true, readyAt: h.build.readyAt, needs: [], can: false };
  if (H >= HOME_MAX) return { to: null, max: true, needs: [], can: false };
  const coins = BUILD_COST[H], glade = NEED_GLADE[H], ms = BUILD_MIN[H] * MINUTE;
  const needs = [
    ...Object.keys(rooms).filter(id => rooms[id] < H).map(id => ({ id: 'room', room: id, level: H, done: false })),
    ...(glade ? [{ id: 'glade', glade, best, done: best >= glade }] : []),
    { id: 'coins', coins, done: s.coins >= coins },
  ];
  return { to: H + 1, coins, glade, ms, needs, can: needs.every(n => n.done), opens: Object.keys(HOME_ROOMS).find(id => HOME_ROOMS[id].opens === H + 1) || null };
}

// ---- Гости ----
const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const guestRoom = H => 3 + Math.floor(H / 5);
export const guestShare = served => served < 24 ? 1 : served < 60 ? .5 : .25;
export function guestsWaiting(s, now = s.now) {
  const h = s.home, max = guestRoom(homeLevel(s, now)), n = Math.min(max, Math.floor((now - h.guestAt) / GUEST_EVERY));
  return { n, max, nextAt: n >= max ? null : h.guestAt + (n + 1) * GUEST_EVERY };
}
const servedToday = (h, now) => h.day === dayAt(now) ? h.dayGuests : 0;
const SCHOOLS = ['fire', 'telekinesis', 'life', 'astral'];
/** Гость собирается из своего номера, поэтому сервер видит того же человека. */
export function homeGuest(s, now = s.now) {
  const h = s.home, n = h.guests, H = homeLevel(s, now), r = rng(Math.imul(n + 1, 48271) ^ (h.seed % 2147483647)), x = r(), y = r(), look = Math.floor(r() * 1e6);
  const share = guestShare(servedToday(h, now)), pay = Math.max(45, 30 + Math.floor(homeHour(s, now) / 4)), xp = Math.round((10 + 2 * homeTier(H)) * share);
  const recipes = freeRecipes(s).filter(q => q.unlocked && q.kind !== 'PP' && q.kind !== 'PPP' && q.product && q.pay);
  if (n > 1 && x < .3 && recipes.length) {
    const q = recipes[Math.floor(y * recipes.length)];
    return { n, look, tier: homeTier(H), kind: 'potion', item: q.product, qty: q.count, recipe: q.kind, coins: Math.round(pay * share) + q.pay, xp };
  }
  const known = SCHOOLS.filter(id => s.magic[id]);
  return { n, look, tier: homeTier(H), kind: 'cast', school: known[n < 2 ? n % known.length : Math.floor(y * known.length)], coins: Math.round(pay * share), xp };
}

export function applyHome(s, a, ok, fail) {
  const lock = homeLock(s);
  if (lock) return fail(lock);
  const h = s.home, now = s.now;
  if (a.type === 'HOME_OPEN') {
    if (h) return fail('Дом уже открыт.');
    const { level, rooms } = homeCredit(s);
    return ok('free', 'Дом ожил', { home: { level, rooms, build: null, at: now, from: now, acc: 0, rare: false, seed: now,
      guestAt: now - 2 * GUEST_EVERY, guests: 0, day: dayAt(now), dayGuests: 0, total: 0 } });
  }
  if (!h) return fail('Сначала загляни в дом.');
  if (s.free.expansion.scene) return fail('Вернись домой.');
  if (s.wilds?.run) return fail('Сначала вернись из чащи.');
  // Готовый этаж становится частью дома, а заработанное до этой минуты — монетами смены.
  const level = homeLevel(s), kept = Object.fromEntries(Object.keys(HOME_ROOMS).map(id => [id, HOME_ROOMS[id].opens <= level ? Math.max(1, h.rooms[id] || 0) : 0]));
  const settled = { ...h, ...earned(s, now), level, rooms: kept, build: h.build && h.build.readyAt > now ? h.build : null };
  const save = (patch, message = '', extra = {}) => ok('free', message, { ...extra, home: { ...settled, ...patch } });

  if (a.type === 'HOME_TAKE') {
    const { coins, treats } = homeShift(s);
    if (coins < TAKE_MIN) return fail('Дом только начал работать.');
    return save({ at: now, from: now, acc: 0, rare: false, total: h.total + coins }, 'Дом заработал +' + coins, { coins: s.coins + coins, treats: (s.treats || 0) + treats });
  }
  if (a.type === 'HOME_RARE') {
    if (!RARE_ITEMS.includes(a.item)) return fail('В котёл просится редкая трава из чащи.');
    if (h.rare) return fail('В этой смене уже варится дорогое зелье.');
    const spent = fromPantry(s, a.item, 1);
    if (!spent) return fail('Редкая трава растёт в чаще.');
    return save({ rare: true }, 'Дорогое зелье: +30% к смене', spent);
  }
  if (a.type === 'HOME_ROOM') {
    if (!Object.hasOwn(HOME_ROOMS, a.id) || !kept[a.id]) return fail('Этой комнаты ещё нет.');
    const from = kept[a.id];
    if (a.step !== String(from + 1)) return fail('Комната уже изменилась.');
    if (from >= level) return fail('Сначала подними весь дом до уровня ' + (from + 1) + '.');
    const coins = roomCost(from);
    if (s.coins < coins) return fail('Не хватает монет: ' + (coins - s.coins) + '.');
    return save({ rooms: { ...kept, [a.id]: from + 1 } }, HOME_ROOMS[a.id].title + ' · ' + (from + 1), { coins: s.coins - coins });
  }
  if (a.type === 'HOME_BUILD') {
    const next = homeNext(s);
    if (next.building) return fail('Стройка уже идёт.');
    if (next.max) return fail('Выше дом пока не растёт.');
    if (a.step !== String(next.to)) return fail('Дом уже изменился.');
    const lack = next.needs.find(n => !n.done);
    if (lack) return fail(lack.id === 'room' ? HOME_ROOMS[lack.room].title + ': нужен уровень ' + lack.level + '.' : lack.id === 'glade' ? 'Дойди в чаще до поляны ' + lack.glade + '.' : 'Не хватает монет: ' + (lack.coins - s.coins) + '.');
    if (next.ms) return save({ build: { to: next.to, readyAt: now + next.ms } }, 'Стройка началась', { coins: s.coins - next.coins });
    return save({ level: next.to, rooms: { ...kept, ...(next.opens ? { [next.opens]: 1 } : {}) } }, 'Дом ' + next.to, { coins: s.coins - next.coins });
  }
  if (a.type === 'HOME_GUEST') {
    const wait = guestsWaiting(s);
    if (!wait.n) return fail('На крыльце пока пусто.');
    if (a.step !== String(h.guests)) return fail('Этот гость уже ушёл.');
    const g = homeGuest(s), left = { guests: h.guests + 1, guestAt: wait.n >= wait.max ? now - (wait.max - 1) * GUEST_EVERY : h.guestAt + GUEST_EVERY };
    if (a.choice === 'skip') return save(left, 'Гость зайдёт в другой раз');
    if (a.choice !== (g.kind === 'potion' ? 'give' : 'cast')) return fail('Гость просит о другом.');
    const day = { ...left, day: dayAt(now), dayGuests: servedToday(h, now) + 1 }, gain = { coins: s.coins + g.coins, xp: s.xp + g.xp };
    if (g.kind === 'potion') {
      const spent = fromPantry(s, g.item, g.qty);
      if (!spent) return fail('Такого зелья пока нет.');
      return save(day, 'Гость доволен · +' + g.coins, { ...gain, ...spent });
    }
    // Чары для гостей растят мастерство так же, как преграды в чаще.
    return save({ ...day, casts: { ...h.casts, [g.school]: (h.casts?.[g.school] || 0) + 1 } }, 'Гость доволен · +' + g.coins, gain);
  }
  return fail('Дома так не делают.');
}
