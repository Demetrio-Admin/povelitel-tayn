// node tests/economy-village-test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { findPath } from '../src/world/nav.js';
import { approach, art, entities, navigation, plots, start, terrain } from '../src/economy/worldData.js';
import { onWater } from '../src/world/terrain.js';
import { neighbours } from '../src/economy/village.js';
import { initialState, reduce, getGoal, getOrder, dailyStatus, saveState, loadState } from '../src/economy/state.js';

const now = Date.UTC(2026, 11, 14, 8);
const play = (s, ...actions) => actions.reduce((state, a) => {
  const result = reduce(state, typeof a === 'string' ? { type: a } : a);
  assert.ok(result.ok, JSON.stringify(a) + ' at ' + state.stage + ': ' + result.message);
  return result.state;
}, s);
const reject = (s, a) => {
  const result = reduce(s, a);
  assert.equal(result.ok, false, JSON.stringify(a));
  assert.equal(result.state, s);
};
const job = (id, step, n = 1) => ({ type: 'VILLAGE', id, step, orderId: 'v-' + id + '-' + n });
const take = (id, n) => job(id, 'accept', n);
const give = (id, n) => job(id, 'give', n);
const pick = id => ({ type: 'GATHER', id });
const cast = (spell, target) => ({ type: 'CAST', spell, target });
const repair = target => ({ type: 'REPAIR', target });

test('all houses and the shore are reachable with each old bed; the mill lane cannot bypass the boulder', () => {
  assert.deepEqual(plots.map(p => [p.x, p.y]), [[1050, 4714], [1185, 4714], [1320, 4714]]);
  const s = { ...initialState(now), stage: 'done', bird: 'returned', trailOpen: true, logMoved: true,
    potLevel: 2, bellows: true, cleaned: ['broom', 'rubbish', 'cobweb'] };
  const closed = navigation(null, { trailOpen: false, logMoved: true });
  for (const bed of plots) {
    const grid = navigation(bed, s);
    for (const p of entities({ ...s, bed })) {
      const path = findPath(grid, start, approach(p));
      assert.ok(path?.complete, p.id);
      const q = path.points.at(-1);
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y) <= 125, p.id);
      if (bed === plots[0] && /^(rare|dust|resin)/.test(p.id)) {
        assert.ok(!findPath(closed, start, approach(p))?.complete, 'locked: ' + p.id);
      }
    }
  }
});

test('both river residents stay in their own place for the whole story; boat and wheel touch water', () => {
  const byShore = stage => entities({ ...initialState(now), stage, lanternLit: stage === 'done' })
    .filter(p => ['daughter', 'ferryman'].includes(p.id));
  const pair = byShore('cleanup');
  assert.equal(pair.length, 2);
  assert.notEqual(pair[0].k, pair[1].k);
  assert.ok(Math.abs(pair[0].y - pair[1].y) > pair[1].h);
  for (const stage of ['lantern', 'contract', 'sell', 'deliver', 'complaint', 'done']) assert.deepEqual(byShore(stage), pair);
  assert.ok(onWater(terrain, 702, 4131));
  assert.ok(onWater(terrain, 2840, 3657));
  for (const file of Object.values(art)) assert.ok(existsSync(new URL('../public/' + file, import.meta.url)), file);
});

test('an old replay gains optional errands; they consume only surplus, do not advance story and cannot pay twice', () => {
  const brew = play(initialState(now), { type: 'SELECT', hero: 'witch' }, 'INTRO',
    ...['cobweb', 'rubbish', 'broom'].map(id => ({ type: 'CLEAN', id })), ...['wood1', 'stone1', 'stone2'].map(pick),
    repair('hearth'), cast('fire', 'hearth'), pick('wood2'), repair('cauldron'), 'GORAN',
    pick('herb1'), cast('telekinesis', 'log'), pick('mushroom1'), { type: 'ADD', item: 'herb' },
    { type: 'ADD', item: 'mushroom' }, 'BREW');
  reject(brew, take('gardener'));
  let s = play(brew, { type: 'COLLECT', now: brew.brewing.readyAt }, 'HEAL');
  let saved = JSON.stringify({ ...s, village: undefined });
  const store = { getItem: () => saved, setItem: (_, v) => { saved = v; } };
  assert.deepEqual(loadState(store, s.now), s);
  const before = s;
  reject(s, take('scribe'));
  reject(s, take('miller'));
  reject(s, give('gardener'));
  reject(s, take('__proto__'));
  s = play(s, take('gardener'), take('baker'), ...['herb2', 'herb3', 'mushroom2', 'mushroom3'].map(pick));
  reject(s, take('baker'));
  reject(s, give('baker'));
  reject(s, give('gardener'));
  assert.ok(saveState(s, store));
  s = play(loadState(store, s.now), pick('herb4'), give('gardener'), pick('herb5'));
  reject(s, give('gardener'));
  reject(s, give('baker'));
  s = play(s, pick('mushroom6'), give('baker'));
  assert.equal(s.coins, before.coins + 9);
  for (const key of ['stage', 'orders', 'xp', 'sapphires']) assert.equal(s[key], before[key]);
  assert.deepEqual(getGoal(s), getGoal(before));
  assert.equal(s.inventory.dust, 1);
  assert.ok(saveState(s, store));
  assert.deepEqual(loadState(store, s.now), s);
  reject(s, { ...take('baker', 2), now: dailyStatus(s).resetAt });
  s = play(s, 'CONTRACT', 'BATCH');
  assert.equal(s.inventory.herb + s.inventory.mushroom, 0);
});

test('mill repair protects the complaint, repeatable work has day and receipt limits, unique work stays done', () => {
  let s = { ...initialState(now), stage: 'complaint', orders: 11, potLevel: 1, bird: 'returned', trailOpen: true };
  s.inventory = { ...s.inventory, herb: 4, mushroom: 4, resin: 1, dust: 2 };
  assert.equal(getOrder(s), null);
  s = play(s, take('miller'), take('scribe'), give('scribe'));
  reject(s, give('miller'));
  assert.equal(s.inventory.resin, 1);
  s = play(s, cast('fire', 'resin1'), give('miller'));
  assert.equal(s.coins, 16);
  assert.equal(s.inventory.dust, 0);
  assert.equal(s.inventory.resin, 2);
  s = play(s, { type: 'SETTLE', choice: 'repair' }, take('baker'), give('baker'), take('gardener'));
  const reset = dailyStatus(s).resetAt;
  reject(s, { ...take('baker', 2), now: reset - 1 });
  s = play(s, { type: 'TICK', now: reset }, give('gardener'), take('baker', 2));
  reject(s, give('baker'));
  s = play(s, give('baker', 2));
  for (const { id } of neighbours) reject(s, take(id, s.village[id].count + 1));
  assert.equal(s.village.baker.count, 2);
  assert.equal(s.stage, 'done');
});

test('trial6 stone and first customers are reachable through all rune phases, with or without a plot', () => {
  const names = ['seal', 'goran', 'gardener', 'daughter', 'veda', 'board', 'cauldron'];
  for (const rune of [0, 1, 2]) for (const bed of [null, ...plots]) for (const trailOpen of [false, true]) {
    const s = { ...initialState(now), stage: 'free', bird: 'away', trailOpen, logMoved: true,
      potLevel: 1, hearthLit: true, bed, free: { chapter: { done: [], rune }, accepted: ['job-story-goran'], upgrades: {} },
      cleaned: ['broom', 'rubbish', 'cobweb'] };
    const grid = navigation(bed, s);
    const points = entities(s).filter(p => names.includes(p.id));
    assert.deepEqual(points.map(p => p.id).sort(), [...names].sort());
    for (const p of points) assert.ok(findPath(grid, start, approach(p))?.complete, p.id + ' / rune ' + rune);
    assert.ok(!entities({ ...s, free: { ...s.free, chapter: undefined } }).some(p => p.id === 'seal'), 'legacy map contains trial6 stone');
  }
});
