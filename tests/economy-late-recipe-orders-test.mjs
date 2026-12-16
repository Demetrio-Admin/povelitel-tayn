import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadState, reduce, saveState } from '../src/economy/state.js';
import { freeBoard, freeRecipes } from '../src/economy/freeEconomy.js';
import { tradeView, TRADE_TERMS } from '../src/economy/lateEconomy.js';
import { expansionSource } from '../src/economy/expansionProgress.js';
import { recipeContracts, recipeResidents } from '../src/economy/lateRecipeOrders.js';

const old = JSON.parse(readFileSync(new URL('./fixtures/economy-owl-7d7a535.json', import.meta.url), 'utf8'));
const load = (raw = old) => loadState({ getItem: () => JSON.stringify(raw) }, raw.now);
const exp = s => s.free.expansion;
const recipe = (s, kind) => freeRecipes(s).find(q => q.kind === kind);
const order = (s, kind) => freeBoard(s).find(q => q.kind === kind);
const stocked = (s, item) => s.inventory[item] || 0;
const walk = (id, target) => ({ type: 'EXP_WALK', id, target });
const pick = (target, id) => ({ type: 'EXP_GATHER', target, id });
const solve = target => (id, choice = 'inspect') => ({ type: 'EXP_PUZZLE', target, id, choice });
const pet = id => ({ type: 'EXP_FAMILIAR', id });
const plant = { type: 'ECON_PLANT', target: 'bed', item: 'lunarflower' };
const trade = (suffix, options = {}) => ({ type: 'TRADE_' + suffix, ...options });
const buy = id => trade('BUY', { id });
const tick = now => ({ type: 'TICK', now });
function go(state, ...events) {
  for (const a of events) {
    const r = reduce(state, a);
    assert.ok(r.ok, JSON.stringify(a) + ' · ' + r.message);
    state = r.state;
  }
  return state;
}
function no(state, ...events) {
  for (const a of events) {
    const r = reduce(state, a);
    assert.equal(r.ok, false, JSON.stringify(a));
    assert.equal(r.state, state);
  }
}
function replay(s) {
  let raw;
  assert.ok(saveState(s, { setItem: (_, value) => { raw = JSON.parse(value); } }));
  assert.deepEqual(load(raw), s);
}
function flower(s) {
  s = go(s, plant);
  return go(s, { type: 'ECON_HARVEST', target: 'bed', now: s.crop.readyAt });
}
function brew(s, kind) {
  const q = recipe(s, kind);
  assert.ok(q?.available, q?.reason || kind);
  const prep = go(s, { type: 'FREE_BREW', kind });
  for (const [ingredient, amount] of Object.entries(q.needs))
    assert.equal(stocked(s, ingredient) - stocked(prep, ingredient), amount, ingredient);
  no(prep, { type: 'COLLECT', orderId: prep.brewing.orderId });
  const out = go(prep, { type: 'COLLECT', orderId: prep.brewing.orderId, now: prep.brewing.readyAt });
  assert.equal(stocked(out, q.product) - stocked(s, q.product), q.count);
  return out;
}
const jobAction = (type, q) => ({ type: 'FREE_' + type, orderId: q.id, target: q.target });
const road = solve('road'), station = solve('station'), town = solve('town');
function bringMint(s) {
  const at = Math.max(s.now, expansionSource(s, 'mistmint').readyAt);
  return go(s, walk('village', 'road'), { ...pick('road', 'mistmint'), now: at }, walk('road', 'village'));
}

test('Old diary loads intact. New requests are not offered before the corresponding craft', () => {
  const before = old.history.findIndex(a => a.type === 'EXPANSION_START') + 1;
  assert.ok(before > 0);
  const early = load({ ...old, history: old.history.slice(0, before) });
  for (const [kind, pool] of Object.entries(recipeResidents)) {
    assert.equal(pool.length, 2);
    assert.notEqual(pool[0][0], pool[1][0]);
    assert.equal(order(early, kind), undefined);
    no(early, { type: 'FREE_BREW', kind });
  }
  assert.equal(new Set(recipeContracts.map(r => r.id)).size, recipeContracts.length);
  const s = load();
  assert.deepEqual(s.history, old.history);
  assert.deepEqual([s.coins, s.sapphires, s.xp, s.orders], [old.coins, old.sapphires, old.xp, old.orders]);
  assert.equal(exp(s).trade, undefined);
  replay(s);
});

test('Three new regional batches deliver only to their resident, then rotate without duplicate rewards', () => {
  let s = go(load(), pet('kapel'), { type: 'FOX_WATER_HARVEST', target: 'water-pool' });
  s = flower(s);
  for (const [kind, pay, xp, client] of [
    ['LILYTEA', 58, 12, 'Веда'], ['ROOTLACQUER', 67, 14, 'Гордей'], ['REEDWAX', 68, 14, 'Болотная травница'],
  ]) {
    if (kind === 'REEDWAX') {
      s = go(s, { type: 'CAST', spell: 'fire', target: 'resin1' },
        walk('village', 'forest'), walk('forest', 'swamp'),
        pick('swamp', 'marshreed'), pick('swamp', 'mistflower'),
        walk('swamp', 'forest'), walk('forest', 'village'));
    }
    const q = order(s, kind);
    assert.equal(q.client, client);
    assert.ok(q.text && q.thanks);
    s = go(s, jobAction('ACCEPT', q));
    no(s, jobAction('SELL', q));
    s = brew(s, kind);
    if (q.scene === 'swamp') {
      no(s, jobAction('SELL', q));
      s = go(s, walk('village', 'forest'), walk('forest', 'swamp'));
    }
    no(s, { ...jobAction('SELL', q), target: 'goran' });
    const oldCoins = s.coins, oldXP = s.xp;
    s = go(s, jobAction('SELL', q));
    assert.deepEqual([s.coins - oldCoins, s.xp - oldXP, stocked(s, q.product)], [pay, xp, 0]);
    no(s, jobAction('SELL', q));
    assert.notEqual(order(s, kind)?.title, q.title);
    if (q.scene === 'swamp') s = go(s, walk('swamp', 'forest'), walk('forest', 'village'));
  }
  replay(s);
});

test('New trade orders use the normal reservation, stock, cooldown and replay rules', () => {
  const lock = kind => ({ type: 'FREE_BREW', kind });
  let s = go(load(), trade('OPEN'));
  no(s, lock('MINTOIL'), lock('STARCORDIAL'), trade('CONTRACT', { id: 'mint-lamp' }));
  s = go(s, walk('village', 'road'), road('innkeeper', 'talk'), pet('veresk'), road('bridge-roots', 'life'),
    pet('owl'), road('wheel-track', 'astral'),
    ...['bridge','pine','pine','pine','inn','inn'].map(k => road('waystone-' + k, 'turn')),
    road('driver', 'talk'), road('road-seal', 'astral'), walk('road', 'village'));
  s = flower(bringMint(s));
  s = brew(s, 'MINTOIL');
  function tradeBatch(s, id, expected) {
    const cash = s.coins, contract = recipeContracts.find(q => q.id === id);
    const row = tradeView(s).sections.find(group => group.id === 'contracts').rows.find(q => q.id === id);
    assert.ok(row);
    assert.ok(JSON.stringify(row).includes(contract.client));
    s = go(s, trade('CONTRACT', { id }));
    assert.equal(stocked(s, contract.item), 0);
    const raw = reduce(s, trade('DELIVER', { id }));
    assert.ok(raw.ok && raw.message.includes(contract.thanks));
    s = raw.state;
    assert.equal(s.coins - cash, expected);
    no(s, trade('DELIVER', { id }), trade('CONTRACT', { id }), trade('STOCK', { item: contract.item, choice: 'one' }));
    return s;
  }
  s = tradeBatch(s, 'mint-lamp', 68);
  s = go(s, walk('village', 'road'), walk('road', 'station'), station('keeper', 'talk'),
    ...['west','center','east'].map(k => station('sample-' + k, 'life')),
    ...['west','center','east'].map(k => station('valve-' + k, 'turn')),
    station('dispatch'), station('workshop', 'talk'), walk('station', 'road'), walk('road', 'village'),
    buy('still'));
  no(s, lock('STARCORDIAL'), trade('CONTRACT', { id: 'star-fair' }));
  s = bringMint(s);
  s = go(s, trade('DISTILL', { choice: 'start' }));
  s = go(s, { ...trade('DISTILL', { choice: 'take' }), now: exp(s).trade.distill[0].at });
  no(s, lock('STARCORDIAL'));
  s = go(s, walk('village', 'forest'), pick('forest', 'pollen'), walk('forest', 'village'),
    walk('village', 'road'), walk('road', 'town'), town('fair-driver', 'talk'), town('vial', 'astral'),
    town('fair-stall', 'place'), town('fair-cart', 'place'), town('fair-lantern', 'place'),
    walk('town', 'road'), walk('road', 'village'));
  assert.equal(exp(s).late.town.done, false);
  s = brew(s, 'STARCORDIAL');
  s = tradeBatch(s, 'star-fair', 105);
  replay(go(s, tick(s.now + TRADE_TERMS.shift)));
});
