// node --test tests/economy-free-state-test.mjs
// All saves start at hero selection. Clocks below are synthetic, not playtime measurements.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE_KEY, initialState, reduce, getGoal, getOrder, dailyStatus, brewStatus,
  growthStatus, saveState, loadState,
} from '../src/economy/state.js';
import {
  freeBoard, freeRecipes, freeTrial, freeUpgrades, freePremium, freeItems, freeSource, freeLevel,
} from '../src/economy/freeEconomy.js';

const epoch = Date.UTC(2026, 11, 14, 8);
const evt = a => typeof a === 'string' ? { type: a } : a;
const gather = id => ({ type: 'GATHER', id });
const cast = (spell, target) => ({ type: 'CAST', spell, target });
const add = item => ({ type: 'ADD', item });
const buy = id => ({ type: 'FREE_BUY', id });
const premium = id => ({ type: 'FREE_PREMIUM', id });
const brew = kind => ({ type: 'FREE_BREW', kind });
const place = { type: 'PLACE', valid: true, position: { x: 1185, y: 4714 } };
const trade = (item, shopping = false) => ({ type: shopping ? 'FREE_RESTOCK' : 'FREE_RAW', item });
const job = (s, slot) => freeBoard(s).find(q => q.slot === slot);
const order = (s, slot, type = 'FREE_ACCEPT') => {
  const { id, target } = job(s, slot);
  return { type, orderId: id, target };
};
const sell = (s, slot) => order(s, slot, 'FREE_SELL');
const recipe = (s, kind) => freeRecipes(s).find(r => r.kind === kind);
const tick = now => ({ type: 'TICK', now });
const collect = s => ({ type: 'COLLECT', orderId: s.brewing.orderId, now: s.brewing.readyAt });
function play(state, ...actions) {
  return actions.reduce((s, action) => {
    const before = JSON.stringify(s);
    const r = reduce(s, evt(action));
    assert.ok(r.ok, JSON.stringify(action) + ' @' + s.stage + ' → ' + r.message);
    assert.equal(JSON.stringify(s), before);
    return r.state;
  }, state);
}
function reject(s, ...actions) {
  for (const a of actions) {
    const r = reduce(s, evt(a));
    assert.equal(r.ok, false, JSON.stringify(a));
    assert.equal(r.state, s);
    assert.ok(r.message);
  }
}
function replay(s) {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  assert.ok(saveState(s, storage));
  const saved = JSON.parse(data.get(SAVE_KEY));
  data.set(SAVE_KEY, JSON.stringify({ ...saved, coins: 999999, sapphires: 999, free: null, inventory: {} }));
  const r = loadState(storage, s.now);
  assert.deepEqual(r, s);
  return r;
}
function robin(log = true) {
  let s = play(initialState(epoch), { type: 'SELECT', hero: 'warlock' }, 'INTRO',
    ...['cobweb', 'rubbish', 'broom'].map(id => ({ type: 'CLEAN', id })),
    gather('wood1'), gather('wood2'), gather('stone1'), gather('stone2'),
    { type: 'REPAIR', target: 'hearth' }, cast('fire', 'hearth'), { type: 'REPAIR', target: 'cauldron' },
    'GORAN', gather('herb1'));
  if (log) s = play(s, cast('telekinesis', 'log'));
  s = play(s, gather(log ? 'mushroom1' : 'mushroom2'), add('herb'), add('mushroom'), 'BREW');
  reject(s, 'FREE_START');
  return play(s, { type: 'COLLECT', now: s.brewing.readyAt }, 'HEAL');
}
const start = () => play(robin(), 'FREE_START');
const ingredientsP = [gather('herb2'), gather('herb3'), gather('mushroom2'), gather('mushroom3')];
function earnFirst() {
  let s = start();
  s = play(s, order(s, 'P'), ...ingredientsP, brew('P'));
  return play(s, collect(s), sell(s, 'P'));
}
function study(s, spell) {
  const choices = spell === 'fire' ? ['ring', 'dim', 'stop'] : ['grip', 'lift', 'left'];
  const action = choice => ({ type: 'FREE_TRIAL', spell, choice });
  for (const choice of choices) {
    const trial = freeTrial(s, spell);
    assert.equal(trial.available, true);
    assert.ok(trial.choices.some(c => c.id === choice));
    reject(s, action('miss-' + choice), buy(spell));
    s = play(s, action(choice));
    reject(s, action(choice));
  }
  assert.ok(freeTrial(s, spell).passed);
  return play(replay(s), buy(spell));
}

test('explicit rescue boundary; ordinary sales, gardens, stock and order choice fit the first-session budget', () => {
  let s = start();
  assert.equal(s.stage, 'free');
  assert.deepEqual([s.coins, s.sapphires, s.xp], [20, 5, 30]);
  reject(s, 'FREE_START', 'HEAL', 'CONTRACT', 'START_LINE', 'BUY_BELLOWS', 'AUTO_SELL', 'DONATE');
  assert.equal(freeBoard(s).filter(q => !q.daily).length, 3);
  assert.equal(new Set(freeBoard(s).filter(q => !q.daily).map(q => q.product)).size, 3);
  assert.equal(freeUpgrades(s).length, 10);
  assert.equal(getGoal(s).target, 'board');
  const first = job(s, 'P');
  const second = job(s, 'A');
  const receipt = sell(s, 'P');
  s = play(s, order(s, 'P'), order(s, 'A'), order(s, 'P', 'FREE_TRACK'), ...ingredientsP, brew('P'));
  reject(s, receipt, order(s, 'P'), brew('P'), { ...collect(s), now: s.now }, 'COLLECT');
  s = play(replay(s), collect(s));
  assert.equal(getGoal(s).target, first.target);
  reject(s, { ...receipt, target: second.target }, { type: 'FREE_SELL', orderId: first.id });
  s = play(s, receipt);
  reject(s, receipt);
  assert.notEqual(job(s, 'P').client, first.client);
  assert.equal(job(s, 'A').id, second.id);
  assert.ok(job(s, 'A').accepted);
  assert.equal(s.coins, 60);
  reject(s, buy('bed'), { ...place, valid: false });
  s = play(s, place, 'PLANT', gather('herb4'), gather('herb5'), cast('fire', 'resin1'), brew('A'));
  assert.ok(s.crop.readyAt > s.brewing.readyAt);
  assert.equal(s.harvested, false);
  s = play(s, collect(s), sell(s, 'A'), buy('hearth'));
  assert.equal(recipe(s, 'B').ms, 45000);
  s = play(s, gather('mushroom4'), gather('mushroom5'), brew('B'));
  // Stock is available without an accepted buyer. A bed never locks the cauldron.
  s = play(s, collect(s), 'HARVEST', order(s, 'B'), sell(s, 'B'));
  s = play(s, tick(s.now + 180000), gather('mushroom1'), gather('mushroom2'), brew('P'));
  s = play(s, collect(s), order(s, 'P'), sell(s, 'P'));
  assert.deepEqual([s.orders, s.free.sold.P, s.coins, s.xp], [4, 4, 105, 70]);
  replay(s);
});

for (const spell of ['tk', 'fire']) test(spell + ' first: 3 practical steps, independent sources, zero coins, equivalent first sale', () => {
  let s = start();
  reject(s, buy(spell), { type: 'FREE_TRIAL', spell, choice: 'ring' }, cast('fire', 'spring'),
    cast('telekinesis', 'trail'), gather('frost'), gather('rare'), trade('frost', true), trade('rare', true));
  s = study(earnFirst(), spell);
  const fire = spell === 'fire';
  const route = fire ? cast('fire', 'spring') : cast('telekinesis', 'trail');
  const resource = fire ? 'frost' : 'rare';
  const kind = fire ? 'T' : 'F';
  assert.deepEqual([s.inventory.dust, s.coins, s.xp], [0, 0, 40]);
  reject(s, buy(spell), gather(resource), brew(kind));
  s = play(s, route, gather(resource));
  reject(s, route, gather(resource), gather('dust1'), gather('resin1'));
  const readyAt = s.nodes[resource].readyAt;
  assert.equal(freeSource(s, resource).remainingMs, 480000);
  assert.equal(job(s, fire ? 'F' : 'T'), undefined);
  s = fire ? play(s, gather('herb4'), gather('mushroom4')) :
    play(s, cast('fire', 'resin1'), cast('telekinesis', 'dust1'));
  s = play(s, brew(kind));
  assert.equal(s.coins, 0);
  assert.equal(brewStatus(s).remainingMs, 90000);
  const { gross, fee, pay } = job(s, kind);
  assert.deepEqual([gross, fee, pay], [100, 10, 90]);
  s = play(s, collect(s), order(s, kind), sell(s, kind));
  assert.deepEqual([s.coins, s.xp, s.sapphires], [90, 60, 12]);
  s = play(replay(s), tick(readyAt), gather(resource), cast('telekinesis', 'dust2'));
  s = study(s, fire ? 'tk' : 'fire');
  s = play(s, fire ? cast('telekinesis', 'trail') : cast('fire', 'spring'));
  assert.equal(s.sapphires, 12, 'second path does not duplicate milestone');
  replay(s);
});

test('visible resource timers, no hidden daily quota, independent free market and no raw arbitrage', () => {
  let s = start();
  for (let i = 0; i < 7; i++) {
    s = play(s, gather('herb5'));
    const at = s.nodes.herb5.readyAt;
    assert.equal(freeSource(s, 'herb5').remainingMs, 180000);
    assert.equal(freeSource(s, 'herb5', at).ready, true);
    reject(s, { ...gather('herb5'), now: at - 1 });
    s = play(s, tick(at));
    assert.ok(!s.gathered.includes('herb5'));
  }
  assert.equal(s.inventory.herb, 7);
  s = play(s, trade('herb'), trade('mushroom', true));
  assert.deepEqual([s.inventory.herb, s.inventory.mushroom, s.coins], [6, 1, 5]);
  reject(s, trade('potion'), trade('toString'), trade('dust', true), trade('frost'), premium('knife'));
  for (const q of freeRecipes(s)) {
    const cost = Object.entries(q.needs).reduce((n, [id, count]) => n + freeItems[id].buy * count, 0);
    assert.ok(cost > q.pay + (q.common ? 5 : 0));
  }
  replay(s);
});

test('expired ordinary card, accepted daily at midnight, one sale per day, regular jobs stay available', () => {
  let s = start();
  const skip = order(s, 'A', 'FREE_SKIP');
  const other = job(s, 'B').id;
  s = play(s, skip);
  reject(s, skip);
  assert.equal(job(s, 'B').id, other);
  const q = job(s, 'daily');
  s = play(s, order(s, 'daily'), ...ingredientsP, cast('fire', 'resin1'), brew(q.kind));
  s = play(s, collect(s), tick(dailyStatus(s).resetAt));
  assert.equal(job(s, 'daily').id, q.id);
  const receipt = sell(s, 'daily');
  s = play(s, receipt);
  reject(s, receipt);
  assert.equal(s.coins, 65);
  assert.equal(job(s, 'daily'), undefined);
  assert.equal(freeBoard(s).length, 3);
  s = play(replay(s), tick(dailyStatus(s).resetAt));
  assert.notEqual(job(s, 'daily').id, q.id);
  replay(s);
});

test('genuine early milestones only; a skipped log remains an independent way to earn its missing 10 XP', () => {
  let s = play(robin(false), 'FREE_START');
  assert.equal(s.xp, 20);
  s = play(s, gather('herb2'), gather('herb3'), cast('fire', 'resin1'), brew('A'));
  s = play(s, collect(s), order(s, 'A'), sell(s, 'A'));
  assert.equal(s.xp, 30);
  assert.ok(freeUpgrades(s).find(q => q.id === 'mortar').available);
  s = play(s, cast('telekinesis', 'log'));
  assert.equal(s.xp, 40);
  reject(s, cast('telekinesis', 'log'));
  for (const [xp, level] of [[0, 1], [40, 2], [179, 2], [180, 3], [300, 4], [1440, 10], [6380, 23]]) {
    assert.equal(freeLevel({ xp }).level, level);
    assert.ok(freeLevel({ xp }).nextXP > xp);
  }
  replay(s);
});

test('garden, extra yield, active heat and batch improvements do not charge twice or reset timers', () => {
  let s = earnFirst();
  s = play(s, place, 'PLANT', cast('fire', 'resin1'), gather('herb4'), gather('herb5'), brew('A'));
  s = play(s, collect(s), order(s, 'A'), sell(s, 'A'), tick(s.crop.readyAt), 'HARVEST', 'PLANT');
  const plantedAt = s.crop.plantedAt;
  s = play(s, tick(s.now + 30000), buy('growth'));
  assert.equal(s.crop.plantedAt, plantedAt);
  assert.equal(s.crop.readyAt - s.now, 40000);
  assert.equal(growthStatus(s).growMs, 60000);
  reject(s, buy('growth'), { type: 'GARDEN_UPGRADE', step: '1' }, buy('yield'));
  s = play(s, brew('A'), tick(s.crop.readyAt), 'HARVEST', 'PLANT', tick(s.crop.readyAt + 60000), 'HARVEST');
  s = play(s, collectAtCurrentTime(s), order(s, 'A'), sell(s, 'A'));
  s = play(s, ...ingredientsP, brew('P'), tick(s.now + 20000), buy('hearth'));
  assert.equal(s.brewing.readyAt - s.now, 30000);
  s = play(s, 'CAT_TEACH');
  assert.equal(s.brewing.readyAt - s.now, 25500);
  const b = brewStatus(s);
  const accel = { type: 'BREW_ACCELERATE', orderId: b.orderId, startedAt: b.startedAt, price: b.price };
  const coins = s.coins, xp = s.xp, gems = s.sapphires;
  s = play(replay(s), accel);
  assert.deepEqual([s.coins, s.xp, s.sapphires], [coins, xp, gems - 2]);
  reject(s, accel);
  s = play(s, collect(s), order(s, 'P'), sell(s, 'P'));
  s = play(s, tick(s.now + 180000), ...ingredientsP, brew('P'));
  s = play(s, collect(s), order(s, 'P'), sell(s, 'P'), buy('yield'), 'PLANT');
  const startingHerbs = s.inventory.herb;
  s = play(s, tick(s.crop.readyAt), 'HARVEST');
  assert.equal(growthStatus(s).yield, 3);
  assert.equal(s.inventory.herb - startingHerbs, 3);
  replay(s);
});
function collectAtCurrentTime(s) {
  return { type: 'COLLECT', orderId: s.brewing.orderId };
}

test('mortar, S, dryer and wide cauldron give distinct economics and stock for two clients', () => {
  let s = start();
  reject(s, buy('mortar'), buy('dryer'), buy('pot'), brew('S'));
  s = play(earnFirst(), buy('mortar'), cast('fire', 'resin1'), brew('S'));
  assert.equal(brewStatus(s).remainingMs, 90000);
  assert.deepEqual([job(s, 'S').gross, job(s, 'S').fee, job(s, 'S').pay], [76, 6, 70]);
  s = play(s, collect(s), order(s, 'S'), sell(s, 'S'));
  assert.deepEqual([s.coins, s.xp], [80, 55]);
  s = play(s, cast('fire', 'resin2'), cast('telekinesis', 'dust1'), brew('S'));
  s = play(s, collect(s), order(s, 'S'), sell(s, 'S'), buy('dryer'));
  assert.equal(recipe(s, 'S').ms, 65000);
  s = play(s, ...ingredientsP, brew('P'));
  s = play(s, collect(s), order(s, 'P'), sell(s, 'P'), buy('pot'));
  assert.equal(recipe(s, 'PP').ms, 100000);
  s = play(s, tick(s.now + 180000), ...ingredientsP, gather('herb4'), gather('herb5'),
    gather('mushroom4'), gather('mushroom5'), brew('PP'));
  assert.equal(s.brewing.count, 4);
  const receipt = collect(s);
  s = play(replay(s), receipt, order(s, 'P'), sell(s, 'P'));
  assert.equal(s.inventory.potion, 2);
  reject(s, receipt);
  s = play(s, order(s, 'P'), sell(s, 'P'));
  assert.equal(s.inventory.potion, 0);
  assert.equal(s.coins, 100);
  replay(s);
});

test('sickle starts on purchase; weekly rewards buy functional premium bonuses without payments', () => {
  let s = play(earnFirst(), gather('herb4'), buy('sickle'));
  assert.equal(freeSource(s, 'herb5').amount, 2);
  s = play(s, gather('herb5'));
  assert.equal(s.inventory.herb, 3);
  assert.equal(freeSource(s, 'herb1').amount, 1);
  assert.equal(freePremium(s).length, 3);
  for (let i = 0; i < 30; i++) {
    s = play(s, { type: 'DAILY', now: i ? dailyStatus(s).resetAt : s.now });
    reject(s, 'DAILY');
    if (i === 6) assert.equal(s.sapphires, 55);
  }
  assert.equal(s.sapphires, 212);
  s = play(replay(s), premium('knife'), premium('spoon'));
  reject(s, premium('knife'), premium('tray'), 'BUY_BELLOWS');
  s = play(s, gather('mushroom1'), gather('mushroom2'));
  assert.equal(s.inventory.mushroom, 3);
  s = play(s, brew('P'));
  assert.equal(freeSource(s, 'herb1').amount, 2);
  s = play(s, collect(s), order(s, 'P'), sell(s, 'P'), place, premium('tray'), 'PLANT');
  s = play(s, tick(s.crop.readyAt), 'HARVEST', gather('mushroom3'), brew('P'));
  assert.equal(growthStatus(s).yield, 3);
  assert.equal(s.inventory.herb, 2);
  assert.equal(s.sapphires, 12);
  s = play(s, collect(s), gather('mushroom4'));
  assert.deepEqual(recipe(s, 'P').needs, { herb: 1, mushroom: 2 });
  s = play(s, brew('P'));
  assert.equal(s.inventory.herb, 1);
  assert.equal(recipe(s, 'P').saving, false);
  replay(s);
});

// Replay all the way to a prepaid order using only authentic pre-free actions.
// A long synthetic interval clears ordinary nodes, but no clock awards money.
function oldPath() {
  let s = robin();
  const states = [];
  for (let i = 0; i < 220; i++) {
    const order = getOrder(s);
    const target = getGoal(s).target;
    if (s.stage === 'done') return states.concat(s);
    const story = {
      contract: 'CONTRACT', sell: 'SELL', veda: 'VEDA', place, plant: 'PLANT', bird: 'BIRD',
      upgrade: { type: 'UPGRADE', spell: 'telekinesis' }, trail: cast('telekinesis', 'trail'),
      lantern: s.inventory.rare ? 'LANTERN' : gather('rare'), mortar: { type: 'BUY', item: 'mortar' },
      dryer: { type: 'BUY', item: 'dryer' }, deliver: cast('fire', 'lantern'),
      complaint: { type: 'SETTLE', choice: 'shore' },
    };
    let a = story[s.stage];
    if (s.stage === 'order') {
      if (s.brewing) a = 'COLLECT';
      else if (target === 'cauldron') a = order.steps[s.brew.length] ? add(order.steps[s.brew.length])
        : order.kind === 'F' ? 'CRAFT' : 'BATCH';
      else if (target === 'bed') a = s.crop ? 'HARVEST' : 'PLANT';
      else if (target.indexOf('resin') === 0) a = cast('fire', target);
      else if (target === 'trail') a = 'TICK';
      else a = gather(target);
    }
    states.push(s);
    s = play(s, { ...evt(a), now: s.now + 180000 });
    if (s.stage === 'veda') s = play(s, 'DAILY', 'CAT_TEACH', 'BUY_BELLOWS');
    if (s.stage === 'order' && s.brewing && getOrder(s).id === 'p2') s = play(s, 'PLANT');
  }
  throw Error('legacy story not reached');
}
test('legacy saves: every old stage replays unchanged; active deadlines, accepted buyer, prepaid fees and one-offs survive', () => {
  const states = oldPath();
  const helper = states.find(s => s.stage === 'order' && getOrder(s).id === 'p1');
  const held = play(replay(helper), 'FREE_START');
  assert.equal(job(held, 'P').target, 'cart');
  const old = states.find(s => getOrder(s)?.id === 'p2' && s.brewing);
  let s = play(replay(old), 'FREE_START');
  assert.equal(s.brewing.readyAt, old.brewing.readyAt);
  assert.deepEqual(s.crop, old.crop);
  assert.equal(s.bellows, true);
  assert.deepEqual(s.cat, old.cat);
  assert.deepEqual(s.daily, old.daily);
  assert.equal(s.sapphires, old.sapphires);
  assert.equal(job(s, 'P').accepted, true);
  assert.equal(job(s, 'P').target, 'veda');
  s = play(replay(s), collect(s), sell(s, 'P'));
  assert.equal(s.coins, old.coins + 40);
  for (const before of states) {
    const migrated = play(before, 'FREE_START');
    assert.equal(migrated.coins, before.coins);
    assert.equal(migrated.xp, before.xp);
    for (const [k,v] of Object.entries(before.inventory)) assert.equal(migrated.inventory[k], v);
    reject(migrated, 'FREE_START', 'HEAL', 'SELL', 'BUY_BELLOWS');
  }
  for (const before of states.filter(v => (v.brewing?.product === 'lantern' || v.stage === 'deliver'))) {
    s = play(replay(before), 'FREE_START');
    assert.equal(job(s, 'F').proceeds, 100);
    if (s.brewing) s = play(s, collect(s));
    const receipt = sell(s, 'F');
    s = play(s, receipt);
    assert.equal(s.coins, before.coins + 100);
    assert.equal(job(s, 'F').proceeds, 90);
    assert.equal(s.sapphires, before.sapphires + 5);
    reject(s, receipt, cast('fire', 'lantern'));
    replay(s);
  }
  s = play(replay(states.at(-1)), 'FREE_START');
  assert.equal(s.lanternLit, true);
  assert.equal(s.free.deliveryReward, true);
  assert.equal(s.free.pathReward, true);
  assert.equal(s.settlement, 'shore');
  replay(s);
});

test('legacy village receipts migrate once; free side hand-ins use only their own goods and prices', () => {
  const errand = (id, step, n = 1) => ({ type: 'VILLAGE', id, step, orderId: 'v-' + id + '-' + n });
  const gardenPay = errand('gardener', 'give');
  let s = play(robin(), gather('herb2'), gather('herb3'), gather('herb4'), errand('gardener', 'accept'), gardenPay,
    errand('baker', 'accept'));
  assert.equal(s.coins, 23);
  s = play(replay(s), 'FREE_START');
  reject(s, gardenPay, errand('gardener', 'accept', 2));
  s = play(s, order(s, 'P'), gather('mushroom2'), errand('baker', 'give'));
  assert.equal(s.coins, 38);
  reject(s, errand('baker', 'give'));
  s = play(s, errand('scribe', 'accept'), errand('scribe', 'give'));
  assert.equal(s.coins, 55);
  assert.equal(s.inventory.dust, 0);
  s = play(s, cast('fire', 'resin1'), cast('telekinesis', 'dust1'), errand('miller', 'accept'), errand('miller', 'give'));
  assert.equal(s.coins, 79);
  s = play(s, tick(dailyStatus(s).resetAt), errand('gardener', 'accept', 2), errand('gardener', 'give', 2));
  assert.equal(s.coins, 86);
  assert.equal(s.xp, 30);
  reject(s, gardenPay, errand('gardener', 'give', 2), errand('miller', 'accept', 2), errand('scribe', 'accept', 2));
  replay(s);
});
