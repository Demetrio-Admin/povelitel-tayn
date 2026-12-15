// node --test tests/economy-story-state-test.mjs
// All clocks are synthetic. Each route starts at hero selection, never at a patched wallet.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialState, reduce, getGoal, saveState, loadState } from '../src/economy/state.js';
import { freeBoard, freeLevel, freeUpgrades } from '../src/economy/freeEconomy.js';

const epoch = Date.UTC(2026, 11, 15, 8);
const trial = { type: 'FREE_START', id: 'trial6' };
const gather = id => ({ type: 'GATHER', id });
const cast = (spell, target = 'seal') => ({ type: 'CAST', spell, target });
const brew = { type: 'FREE_BREW', kind: 'P' };
const place = { type: 'PLACE', valid: true, position: { x: 1185, y: 4714 } };
const buy = id => ({ type: 'FREE_BUY', id });
const take = job => ({ type: 'FREE_ACCEPT', orderId: job.id, target: job.target });
const pay = job => ({ ...take(job), type: 'FREE_SELL' });
const back = job => ({ ...take(job), type: 'FREE_SKIP' });
const current = (s, id) => freeBoard(s).find(q => q.id === id);
const story = (s, who) => current(s, 'job-story-' + who);
const chapter = s => s.free.chapter;
const cards = s => freeBoard(s).filter(q => q.slot === 'story').map(q => q.story).sort();
const wallet = s => [s.coins, s.sapphires, s.xp, s.orders, s.free.sold.P];
const customers = {
  agafya: ['gardener', 'Агафья', 'Первый покупатель'],
  veda: ['veda', 'Веда', 'Травы, которые приживаются'],
  goran: ['goran', 'Горан', 'Камень под золой'],
  lada: ['daughter', 'Лада', 'Лекарство для двоих'],
};
function run(s, ...events) {
  for (const action of events) {
    const before = JSON.stringify(s);
    const r = reduce(s, typeof action === 'string' ? { type: action } : action);
    assert.ok(r.ok, JSON.stringify(action) + ' @' + s.stage + ': ' + r.message);
    assert.equal(JSON.stringify(s), before, 'Previous state modified');
    s = r.state;
  }
  return s;
}
function reject(s, ...events) {
  for (const action of events) {
    const r = reduce(s, action);
    assert.equal(r.ok, false, 'Unexpected success: ' + JSON.stringify(action));
    assert.equal(r.state, s);
    assert.ok(r.message);
  }
}
function replay(s) {
  const values = new Map();
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) };
  assert.ok(saveState(s, storage));
  const result = loadState(storage, s.now);
  assert.deepEqual(result, s);
  return result;
}
function rescue(hero = 'witch') {
  const before = run(initialState(epoch), { type: 'SELECT', hero }, 'INTRO',
    ...['cobweb', 'rubbish', 'broom'].map(id => ({ type: 'CLEAN', id })),
    gather('wood1'), gather('stone1'), gather('stone2'), { type: 'REPAIR', target: 'hearth' },
    cast('fire', 'hearth'), gather('wood2'), { type: 'REPAIR', target: 'cauldron' },
    'GORAN', gather('herb1'), cast('telekinesis', 'log'), gather('mushroom1'),
    { type: 'ADD', item: 'herb' }, { type: 'ADD', item: 'mushroom' }, 'BREW');
  reject(before, trial);
  return run(before, { type: 'COLLECT', now: before.brewing.readyAt }, 'HEAL');
}
const start = hero => run(rescue(hero), trial);
// The same four map nodes can feed subsequent jobs once their timers expire.
function batch(s) {
  const ids = ['herb2', 'herb3', 'mushroom2', 'mushroom3'];
  const ready = Math.max(...ids.map(id => s.nodes[id]?.readyAt ?? 0));
  if (s.now < ready) s = run(s, { type: 'TICK', now: ready });
  const hot = run(s, ...ids.map(gather), brew);
  const collect = { type: 'COLLECT', now: hot.brewing.readyAt, orderId: hot.brewing.orderId };
  reject(hot, { ...collect, now: collect.now - 1 });
  const result = run(hot, collect);
  reject(result, collect);
  assert.deepEqual(wallet(result), wallet(s), 'Charged glassware before sale');
  assert.equal(result.inventory.potion, s.inventory.potion + 2);
  return result;
}
function deliver(s, who) {
  const q = story(s, who);
  assert.deepEqual([q.target, q.client, q.title], customers[who]);
  assert.deepEqual([q.kind, q.product, q.count, q.gross, q.fee, q.proceeds, q.xp],
    ['P', 'potion', 2, 44, 4, 40, 10]);
  assert.ok(q.accepted && q.ready);
  reject(s, { ...pay(q), target: 'hearth' }, take(q));
  const after = run(s, pay(q));
  assert.deepEqual(wallet(after), [s.coins + 40, s.sapphires, s.xp + 10, s.orders + 1, s.free.sold.P + 1]);
  assert.equal(after.inventory.potion, s.inventory.potion - 2);
  assert.deepEqual(chapter(after).done, [...chapter(s).done, who]);
  assert.equal(story(after, who), undefined);
  assert.ok(freeBoard(after).some(j => j.slot === 'P'), 'Lost repeatable income');
  const loaded = replay(after);
  reject(loaded, take(q), pay(q), back(q));
  return loaded;
}
function first(s) {
  const a = story(s, 'agafya');
  reject(s, pay(a), back(a));
  s = run(s, take(a));
  reject(s, pay(a));
  const earned = deliver(batch(s), 'agafya');
  assert.deepEqual(wallet(earned), [60, 5, 40, 1, 1]);
  assert.equal(freeLevel(earned).level, 2);
  assert.deepEqual(cards(earned), ['goran', 'lada', 'veda']);
  return earned;
}

test('Both heroes: trial6 starts at the rescue boundary; historic free ledgers never enroll', () => {
  for (const hero of ['witch', 'warlock']) {
    const rescued = rescue(hero);
    const regular = replay(run(rescued, 'FREE_START'));
    assert.deepEqual(cards(regular), []);
    reject(regular, trial, cast('fire'));
    const s = replay(run(rescued, trial));
    assert.deepEqual(wallet(s), [20, 5, 30, 0, 0]);
    assert.deepEqual(s.free.accepted, []);
    assert.deepEqual(chapter(s).done, []);
    assert.equal(chapter(s).rune, 0);
    assert.deepEqual(cards(s), ['agafya', 'goran']);
    assert.equal(freeBoard(s).filter(q => q.daily).length, 1);
    assert.ok(freeBoard(s).some(q => q.slot === 'P'));
    reject(s, trial, { type: 'HEAL' }, cast('fire'), cast('telekinesis'),
      { type: 'FREE_ACCEPT', orderId: 'job-story-lada', target: 'daughter' });
  }
});

test('Control budget: four P sales, a plot, a live crop and a faster hearth → 105 coins', () => {
  let s = first(start());
  for (const [id, price] of [['bed', 40], ['hearth', 35], ['tk', 60], ['fire', 60]]) {
    assert.equal(freeUpgrades(s).find(x => x.id === id).price, price);
  }
  // Prepare the second batch while the first crop still has 30 s remaining.
  s = run(s, take(story(s, 'veda')), place, 'PLANT');
  const crop = s.crop;
  const hot = run(s, gather('herb4'), gather('herb5'), gather('mushroom4'), gather('mushroom5'), brew);
  assert.equal(crop.readyAt - hot.brewing.readyAt, 30000);
  s = deliver(run(hot, { type: 'COLLECT', orderId: hot.brewing.orderId, now: hot.brewing.readyAt }), 'veda');
  assert.deepEqual(s.crop, crop);
  s = run(s, buy('hearth'), take(story(s, 'goran')));
  s = batch(s);
  const request = story(s, 'goran');
  reject(s, pay(request), cast('telekinesis'));
  const one = replay(run(s, cast('fire')));
  assert.equal(chapter(one).rune, 1);
  reject(one, pay(request), cast('fire'));
  s = replay(run(one, cast('telekinesis')));
  assert.equal(chapter(s).rune, 2);
  assert.deepEqual(wallet(s), wallet(one));
  assert.deepEqual(s.inventory, one.inventory);
  reject(s, cast('fire'), cast('telekinesis'));
  s = deliver(s, 'goran');
  s = batch(s); // Brew in advance, then accept Lada without having to gather again.
  s = run(s, take(story(s, 'lada')));
  assert.equal(getGoal(s).target, 'daughter');
  s = deliver(s, 'lada');
  assert.deepEqual(cards(s), []);
  assert.deepEqual(wallet(s), [105, 5, 70, 4, 4]);
  assert.equal(s.history.filter(a => a.type === 'FREE_SELL').length, 4);
  assert.equal(s.history.filter(a => a.type === 'FREE_BREW').length, 4);
});

for (const [school, choices] of [['tk', ['grip', 'lift', 'left']], ['fire', ['ring', 'dim', 'stop']]]) {
  test(school + ' II first: Veda accepts wild plants with no bed, no dust and zero coins', () => {
    let s = first(start('warlock'));
    for (const choice of choices) s = run(s, { type: 'FREE_TRIAL', spell: school, choice });
    s = replay(run(s, buy(school)));
    assert.deepEqual([s.coins, s.inventory.dust, s.bed], [0, 0, null]);
    s = run(s, take(story(s, 'veda')));
    s = deliver(batch(s), 'veda');
    assert.deepEqual(wallet(s), [40, 5, 50, 2, 2]);
    assert.equal(chapter(s).rune, 0);
  });
}

test('Holding or returning Goran cannot lock an ordinary sale or Lada, even before Agafya', () => {
  let s = start();
  const goran = story(s, 'goran');
  const ordinary = current(s, 'job-P-0');
  s = run(s, take(goran), cast('fire'), back(goran));
  assert.equal(chapter(s).rune, 1);
  assert.ok(!story(s, 'goran').accepted);
  s = run(replay(s), take(goran), take(ordinary));
  s = run(batch(s), pay(ordinary));
  assert.deepEqual(wallet(s), [60, 5, 40, 1, 1]);
  reject(s, pay(ordinary));
  assert.deepEqual(chapter(s).done, []);
  assert.ok(story(s, 'goran').accepted);
  assert.deepEqual(cards(s), ['agafya', 'goran', 'lada', 'veda']);
  s = deliver(run(batch(s), take(story(s, 'lada'))), 'lada');
  assert.equal(chapter(s).rune, 1);
  s = deliver(batch(run(s, cast('telekinesis'))), 'goran');
  assert.deepEqual(wallet(s), [140, 5, 60, 3, 3]);
  assert.deepEqual(cards(s), ['agafya', 'veda']);
});
