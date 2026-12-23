// node --test tests/economy-home-test.mjs
// Дом: прежние покупки засчитаны, смена считается одинаково на телефоне и на
// сервере, стройка ждёт чащу, гости платят по уровню дома.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { initialState, reduce, replayLedger, foldLedger, OPENING } from '../src/economy/state.js';
import { verifyProgress } from '../src/economy-online/progressRules.js';
import { freeBoard } from '../src/economy/freeEconomy.js';
import { heroPower, powerParts, manaMax, gearCap } from '../src/economy/wilds.js';
import * as H from '../src/economy/home.js';

const epoch = Date.UTC(2026, 11, 18, 8), HOUR = 3600000, DAY = 24 * HOUR;
const gather = id => ({ type: 'GATHER', id }), cast = (spell, target) => ({ type: 'CAST', spell, target });
function run(s, ...events) {
  for (const a of events) {
    const r = reduce(s, typeof a === 'string' ? { type: a } : a);
    assert.ok(r.ok, JSON.stringify(a) + ' @' + s.stage + ': ' + r.message);
    s = r.state;
  }
  return s;
}
const refuse = (s, ...events) => events.forEach(a => assert.equal(reduce(s, a).ok, false, 'Прошло лишнее: ' + JSON.stringify(a)));
const wait = (s, ms) => run(s, { type: 'TICK', now: s.now + ms });
function rescued(at = epoch) {
  let s = run(initialState(at), { type: 'SELECT', hero: 'witch' }, { type: 'INTRO', step: OPENING }, { type: 'CLEAN', id: 'rubbish' }, gather('wood1'),
    { type: 'REPAIR', target: 'hearth' }, cast('fire', 'hearth'), { type: 'REPAIR', target: 'cauldron' }, gather('herb1'), cast('telekinesis', 'log'),
    gather('mushroom1'), { type: 'ADD', item: 'herb' }, { type: 'ADD', item: 'mushroom' }, 'BREW');
  return run(s, { type: 'COLLECT', now: s.brewing.readyAt }, 'HEAL', { type: 'FREE_START', id: 'trial7' }, 'EXPANSION_START');
}
const fresh = { ...rescued(), orders: 1 };
const open = run({ ...fresh, coins: 5000 }, 'HOME_OPEN');
const room = (id, step) => ({ type: 'HOME_ROOM', id, step: String(step) }), build = step => ({ type: 'HOME_BUILD', step: String(step) });
const grown = (level, patch = {}) => ({ ...open, coins: 1e6, wilds: { best: 99, camp: 95, runs: 1, day: -1, dayRuns: 0, extra: 0, order: 0, casts: { fire: 0, telekinesis: 0, life: 0, astral: 0 }, gear: { staff: 1, hat: 1, cloak: 1, amulet: 1 }, fams: {}, known: {}, run: null, last: null },
  home: { ...open.home, level, rooms: { pot: level, garden: level, shop: level, craft: level }, ...patch } });

test('дом открывает первый сданный заказ, а старые сохранения его не получают', () => {
  refuse(rescued(), 'HOME_OPEN');
  refuse(open, 'HOME_OPEN');
  refuse(fresh, 'HOME_TAKE', room('pot', 2), build(2), { type: 'HOME_GUEST', step: '0', choice: 'cast' });
  assert.deepEqual([open.home.level, open.home.rooms], [1, { pot: 1, garden: 0, shop: 0, craft: 0 }]);
  for (const file of readdirSync(new URL('./fixtures/', import.meta.url)).filter(f => /^economy-(estate|forest|owl|road)/.test(f))) {
    const s = replayLedger(JSON.parse(readFileSync(new URL('./fixtures/' + file, import.meta.url), 'utf8')));
    assert.ok(s, file);
    assert.equal('home' in s, false, file);
    // Купленное раньше уже стоит в комнатах, комната не выше дома.
    const { level, rooms } = H.homeCredit(s);
    assert.ok(level >= 1 && level <= 10, file);
    for (const [id, n] of Object.entries(rooms)) assert.ok(n <= level && (H.HOME_ROOMS[id].opens > level) === (n === 0), file + id);
  }
});

test('прежние покупки поднимают комнаты, и дом за них не просит второй платы', () => {
  const free = { ...fresh.free, upgrades: { ...fresh.free.upgrades, hearth: 1, pot: 1, bed: 1, growth: 1, yield: 1 } };
  const { level, rooms } = H.homeCredit({ ...fresh, free });
  assert.deepEqual([level, rooms], [3, { pot: 3, garden: 3, shop: 1, craft: 0 }]);
});

test('дом работает четыре часа без хозяйки и копит монеты и лакомства', () => {
  const hour = H.homeHour(open);
  assert.equal(hour, 72, 'три флакона по 24 монеты');
  const s = wait(open, HOUR);
  assert.equal(H.homeShift(s).coins, hour);
  const done = run(s, 'HOME_TAKE');
  assert.equal(done.coins - s.coins, hour);
  assert.equal(done.treats, 1);
  refuse(done, 'HOME_TAKE');
  const long = run(wait(open, 30 * HOUR), 'HOME_TAKE');
  assert.equal(long.coins - open.coins, hour * 4);
  assert.equal(long.treats, 4);
  // Сборы по кусочкам не дают больше одной долгой смены.
  let bits = open;
  for (let i = 0; i < 40; i++) bits = run(wait(bits, 6 * 60000), 'HOME_TAKE');
  assert.ok(bits.coins <= long.coins && bits.coins > long.coins - 40);
});

test('редкая трава делает дороже одну смену', () => {
  refuse(open, { type: 'HOME_RARE', item: 'frost' }, { type: 'HOME_RARE', item: 'herb' });
  let s = run({ ...open, inventory: { ...open.inventory, frost: 2 } }, { type: 'HOME_RARE', item: 'frost' });
  refuse(s, { type: 'HOME_RARE', item: 'frost' });
  s = run(wait(s, 4 * HOUR), 'HOME_TAKE');
  assert.equal(s.coins - open.coins, Math.floor(72 * 4 * 1.3));
  assert.deepEqual([s.home.rare, s.inventory.frost], [false, 1]);
});

test('самая слабая комната держит весь доход, свободные фамильяры помогают', () => {
  const s = grown(6), weak = { ...s, home: { ...s.home, rooms: { ...s.home.rooms, garden: 2 } } };
  assert.equal(H.homeHour(s), 6 * 32);
  assert.equal(H.homeHour(weak), Math.floor(3.6 * 32));
  assert.equal(H.slowRoom(weak), 'garden');
});

test('комната не выше дома, дом ждёт комнаты, поляну и монеты', () => {
  refuse(open, room('pot', 2), room('garden', 1), room('clinic', 1), room('constructor', 1), build(3), build(1));
  let s = run(open, build(2));
  assert.deepEqual([s.home.level, s.home.rooms.garden, open.coins - s.coins], [2, 1, 60]);
  refuse(s, build(3), room('pot', 3), room('shop', 1));
  s = run(s, room('pot', 2), room('garden', 2));
  refuse(s, build(3));
  assert.deepEqual(H.homeNext(s).needs.filter(n => !n.done).map(n => n.id), ['glade']);
  s = run({ ...s, wilds: { ...grown(1).wilds, best: 5 } }, build(3));
  assert.equal(s.home.level, 3);
  assert.equal(open.coins - s.coins, 60 + 25 + 25 + 90);
  s = run(s, room('pot', 3), room('garden', 3), room('shop', 2), room('shop', 3));
  refuse(s, build(4));
  assert.equal(H.homeNext(s).needs.find(n => !n.done).id, 'glade');
  s = run({ ...s, wilds: { ...grown(1).wilds, best: 6 } }, build(4));
  assert.equal(s.home.rooms.craft, 1);
  refuse({ ...grown(4), coins: 100 }, build(5));
});

test('долгая стройка кончается сама, без нажатия и без потери дохода', () => {
  const s = run(grown(9), build(10)), ms = s.home.build.readyAt - s.now;
  assert.equal(ms, 120 * 60000);
  refuse(s, build(10), build(11));
  assert.equal(H.homeLevel(s), 9);
  const later = wait(s, ms);
  assert.equal(H.homeLevel(later), 10);
  refuse(s, room('pot', 10));
  assert.equal(run(later, room('pot', 10)).home.rooms.pot, 10);
  // Доход до конца стройки считается по старому уровню, после по новому.
  const old = grown(10, { rooms: { pot: 10, garden: 10, shop: 10, craft: 10 } }), up = run(old, build(11)), wait11 = up.home.build.readyAt - up.now;
  const end = wait(up, wait11 + HOUR);
  const got = H.homeShift(end).coins, sum = H.homeHour(old) * wait11 / HOUR + H.homeHour(end);
  assert.ok(got >= Math.floor(sum) && got < sum + 4, got + ' ' + sum);
  refuse(grown(H.HOME_MAX), build(H.HOME_MAX + 1));
});

test('гости стучатся каждые три минуты, платят по дому и не заканчиваются', () => {
  assert.equal(H.guestsWaiting(open).n, 2);
  assert.equal(H.guestsWaiting(wait(open, DAY)).n, H.guestRoom(1));
  const g = H.homeGuest(open), go = (s, choice) => ({ type: 'HOME_GUEST', step: String(s.home.guests), choice });
  assert.equal(g.kind, 'cast');
  assert.equal(g.coins, Math.max(45, 30 + Math.floor(H.homeHour(open) / 4)));
  refuse(open, go(open, 'give'), go(open, ''), { type: 'HOME_GUEST', step: '1', choice: 'cast' });
  let s = run(open, go(open, 'cast'));
  assert.equal(s.coins - open.coins, g.coins);
  assert.equal(s.home.casts[g.school], 1);
  s = run(s, go(s, 'cast'));
  refuse(s, go(s, 'cast'));
  const pays = [];
  for (let i = 0; i < 80; i++) {
    s = wait(s, 3 * 60000);
    const q = H.homeGuest(s);
    if (q.kind === 'potion') {
      refuse({ ...s, inventory: {}, free: { ...s.free, expansion: { ...s.free.expansion, storage: undefined } } }, go(s, 'give'));
      s = { ...s, inventory: { ...s.inventory, [q.item]: q.qty } };
    }
    const next = run(s, go(s, q.kind === 'potion' ? 'give' : 'cast'));
    if (q.kind === 'cast') pays.push(next.coins - s.coins);
    s = next;
  }
  assert.deepEqual([pays[0], pays.at(-1)], [48, 12]);
  const skipped = run(wait(s, HOUR), go(s, 'skip'));
  assert.equal(skipped.coins, s.coins);
  const morning = wait(s, DAY);
  assert.equal(H.guestShare(0), 1);
  assert.ok(H.homeGuest(morning).coins >= 48);
});

test('Сила, чары и вещи растут вместе с домом', () => {
  const a = grown(3, { rooms: { pot: 3, garden: 3, shop: 3, craft: 0 } }), b = grown(9);
  assert.equal(powerParts(a).find(p => p.id === 'home').n, 27);
  assert.equal(heroPower(b) - heroPower(a), 3 * (36 - 9));
  assert.deepEqual([manaMax(a, []), manaMax(b, [])], [11, 13]);
  assert.deepEqual([gearCap(a), gearCap(grown(4, { rooms: { pot: 4, garden: 4, shop: 4, craft: 1 } })), gearCap(b)], [4, 4, 10]);
});

// Первый заказ с доски: журнал собирается честно, с самого начала.
function neighbour() {
  let s = rescued();
  const go = a => { const r = reduce(s, a); if (r.ok) s = r.state; return r.ok; };
  for (let i = 0; i < 400 && !s.orders; i++) {
    for (const id of ['herb1', 'herb2', 'herb3', 'mushroom1', 'mushroom2', 'mushroom3']) go(gather(id));
    if (s.brewing && s.brewing.readyAt <= s.now) go({ type: 'COLLECT', orderId: s.brewing.orderId });
    if (!s.brewing) go({ type: 'FREE_BREW', kind: 'P' });
    const j = freeBoard(s).find(q => q.kind === 'P');
    if (j && !j.accepted) go({ type: 'FREE_ACCEPT', orderId: j.id });
    if (j) go({ type: 'FREE_SELL', orderId: j.id, target: j.target });
    s = wait(s, 15000);
  }
  assert.ok(s.orders, 'заказ сдан');
  return s;
}
test('сервер повторяет дом по журналу и после снимка, чужие монеты не проходят', () => {
  let s = run(neighbour(), 'HOME_OPEN');
  for (let i = 0; i < 12; i++) {
    s = wait(s, 20 * 60000);
    s = run(s, 'HOME_TAKE');
    for (const a of [{ type: 'HOME_GUEST', step: String(s.home.guests), choice: 'cast' }, build(H.homeNext(s).to), room('pot', s.home.rooms.pot + 1)]) { const r = reduce(s, a); if (r.ok) s = r.state; }
  }
  assert.ok(s.home.level === 2 && s.home.rooms.pot === 2 && s.home.guests > 0, JSON.stringify(s.home));
  const end = s.history.at(-1).now, plain = x => { const { history, base, ...rest } = x; return JSON.parse(JSON.stringify(rest)); };
  const full = verifyProgress({ stored: null, request: { from: 0, events: s.history }, serverNow: end });
  assert.ok(full.ok, full.code + ' @' + full.at);
  assert.deepEqual(full.state.home, s.home);
  assert.deepEqual([full.state.coins, full.state.treats, full.state.inventory], [s.coins, s.treats, s.inventory]);
  const folded = foldLedger(s, s.history.length - 5);
  assert.deepEqual(plain(folded), plain(s));
  const more = x => run(wait(x, HOUR), 'HOME_TAKE');
  assert.deepEqual(plain(more(folded)), plain(more(s)));
  const bad = (...extra) => verifyProgress({ stored: null, request: { from: 0, events: [...s.history, ...extra.map(a => ({ now: end, rules: 'walk1', ...a }))] }, serverNow: end }).code;
  assert.equal(bad({ type: 'HOME_TAKE' }), 'invalid_progress');
  assert.equal(bad({ type: 'HOME_COINS', id: '999' }), 'invalid_progress');
  assert.equal(bad(room('pot', 9)), 'invalid_progress');
});
