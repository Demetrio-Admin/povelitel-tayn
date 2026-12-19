// node --test tests/economy-opening-test.mjs
// The new opening (INTRO step 'hook1'): Goran knocks first, the hut needs only
// the copper hoop, one bundle of wood and Fire. Bare INTRO ledgers keep the
// original prologue byte for byte. All clocks are synthetic.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialState, reduce, getGoal, saveState, loadState, OPENING } from '../src/economy/state.js';
import { freeGoal } from '../src/economy/freeEconomy.js';

const epoch = Date.UTC(2026, 11, 18, 8);
const gather = id => ({ type: 'GATHER', id });
const cast = (spell, target) => ({ type: 'CAST', spell, target });
const clean = id => ({ type: 'CLEAN', id });
const repair = target => ({ type: 'REPAIR', target });
const opening = { type: 'INTRO', step: OPENING };
function run(s, ...events) {
  for (const action of events) {
    const r = reduce(s, typeof action === 'string' ? { type: action } : action);
    assert.ok(r.ok, JSON.stringify(action) + ' @' + s.stage + ': ' + r.message);
    s = r.state;
  }
  return s;
}
function reject(s, ...events) {
  for (const action of events) assert.equal(reduce(s, action).ok, false, 'Unexpected success: ' + JSON.stringify(action));
}
function replay(s) {
  const values = new Map();
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) };
  assert.ok(saveState(s, storage));
  const result = loadState(storage, s.now);
  assert.deepEqual(result, s);
  return result;
}
const potion = [gather('herb1'), cast('telekinesis', 'log'), gather('mushroom1'),
  { type: 'ADD', item: 'herb' }, { type: 'ADD', item: 'mushroom' }, 'BREW'];
function newRescue() {
  const hot = run(initialState(epoch), { type: 'SELECT', hero: 'witch' }, opening, clean('rubbish'),
    gather('wood1'), repair('hearth'), cast('fire', 'hearth'), repair('cauldron'), ...potion);
  return run(hot, { type: 'COLLECT', now: hot.brewing.readyAt }, 'HEAL');
}
function oldRescue() {
  const hot = run(initialState(epoch), { type: 'SELECT', hero: 'witch' }, 'INTRO',
    ...['cobweb', 'rubbish', 'broom'].map(clean), gather('wood1'), gather('stone1'), gather('stone2'),
    repair('hearth'), cast('fire', 'hearth'), gather('wood2'), repair('cauldron'), 'GORAN', ...potion);
  return run(hot, { type: 'COLLECT', now: hot.brewing.readyAt }, 'HEAL');
}

test('new opening: the hoop, one bundle of wood and Fire lead straight to the robin', () => {
  let s = run(initialState(epoch), { type: 'SELECT', hero: 'warlock' }, opening);
  assert.equal(s.stage, 'cleanup');
  assert.equal(s.hook, 1);
  assert.equal(getGoal(s).target, 'rubbish');
  reject(s, 'GORAN', repair('hearth'));
  s = run(s, clean('rubbish'));
  assert.equal(s.stage, 'repair');
  assert.deepEqual(getGoal(s), { ...getGoal(s), target: 'wood1' });
  reject(s, repair('hearth'));
  s = run(s, gather('wood1'));
  assert.equal(getGoal(s).target, 'hearth');
  reject(s, repair('cauldron'));
  s = run(s, repair('hearth'));
  assert.equal(s.inventory.wood, 0);
  assert.equal(s.inventory.stone, 0);
  s = run(s, cast('fire', 'hearth'));
  assert.equal(getGoal(s).target, 'cauldron');
  s = run(s, repair('cauldron'));
  assert.equal(s.stage, 'first', 'Goran already asked in the opening');
  assert.equal(s.potLevel, 1);
  assert.deepEqual(s.cleaned, ['rubbish', 'cobweb', 'broom'], 'The cat tidies the skipped chores');
  s = run(s, ...potion);
  assert.equal(s.stage, 'first');
  s = run(s, { type: 'COLLECT', now: s.brewing.readyAt }, 'HEAL');
  assert.equal(s.stage, 'contract');
  assert.deepEqual([s.coins, s.xp, s.sapphires, s.bird], [20, 30, 5, 'away']);
  replay(s);
});

test('new opening is shorter than the original and gives the same rescue reward', () => {
  const fresh = newRescue(), old = oldRescue();
  assert.equal(old.history.length - fresh.history.length, 6);
  for (const k of ['stage', 'coins', 'xp', 'sapphires', 'potLevel', 'hearthLit', 'logMoved', 'bird'])
    assert.deepEqual(fresh[k], old[k], k);
  assert.deepEqual([...fresh.cleaned].sort(), [...old.cleaned].sort());
  assert.equal(old.hook, undefined);
  replay(old);
  replay(fresh);
});

test('new opening: the cobweb and the broom stay optional while the hut is the map', () => {
  let s = run(initialState(epoch), { type: 'SELECT', hero: 'witch' }, opening, clean('cobweb'));
  assert.equal(s.stage, 'cleanup');
  assert.equal(getGoal(s).target, 'rubbish');
  s = run(s, clean('rubbish'), clean('broom'));
  assert.equal(s.stage, 'repair');
  assert.deepEqual(s.cleaned, ['cobweb', 'rubbish', 'broom']);
  reject(s, clean('broom'));
  replay(s);
});

test('original opening: bare INTRO ledgers still need every chore, stones and Goran', () => {
  let s = run(initialState(epoch), { type: 'SELECT', hero: 'witch' }, 'INTRO', clean('rubbish'));
  assert.equal(s.stage, 'cleanup');
  s = run(s, clean('cobweb'), clean('broom'), gather('wood1'));
  reject(s, repair('hearth'));
  s = run(s, gather('stone1'), gather('stone2'), repair('hearth'), cast('fire', 'hearth'));
  reject(s, repair('cauldron'));
  s = run(s, gather('wood2'), repair('cauldron'));
  assert.equal(s.stage, 'goran');
});

function brewP(s) {
  const ids = ['herb2', 'herb3', 'mushroom2', 'mushroom3'];
  const ready = Math.max(...ids.map(id => s.nodes[id]?.readyAt ?? 0));
  if (s.now < ready) s = run(s, { type: 'TICK', now: ready });
  const hot = run(s, ...ids.map(gather), { type: 'FREE_BREW', kind: 'P' });
  return { ms: hot.brewing.readyAt - hot.now, hot,
    done: run(hot, { type: 'COLLECT', now: hot.brewing.readyAt, orderId: hot.brewing.orderId }) };
}

test('new opening: the first three ordinary brews take 30 s, then the usual time', () => {
  for (const [rescue, expected] of [[newRescue, [30000, 30000, 30000, 60000]], [oldRescue, [60000, 60000, 60000, 60000]]]) {
    let s = run(rescue(), { type: 'FREE_START', id: 'trial6' });
    const seen = [];
    for (let i = 0; i < 4; i++) {
      const b = brewP(s);
      seen.push(b.ms);
      if (i === 0) {
        assert.match(freeGoal(b.hot).detail, /^Поймай жар у котла · \d+ с$/);
        const tended = run(b.hot, { type: 'BREW_TEND', orderId: b.hot.brewing.orderId, startedAt: b.hot.brewing.startedAt });
        assert.match(freeGoal(tended).detail, /^Варится · \d+ с$/);
      }
      s = b.done;
    }
    assert.deepEqual(seen, expected, rescue.name);
    replay(s);
  }
});

test('new opening: a hearth bought mid-brew shortens the running short batch', () => {
  const s = run(newRescue(), { type: 'FREE_START', id: 'trial6' });
  for (const [seq, ms] of [[0, 30000], [2, 30000], [3, 60000]]) {
    const b = brewP({ ...s, coins: 100, free: { ...s.free, brewSeq: seq } });
    assert.equal(b.ms, ms);
    const now = b.hot.now + 10000;
    const r = reduce(b.hot, { type: 'FREE_BUY', id: 'hearth', now });
    assert.ok(r.ok, r.message);
    // A quarter off what is left of the batch, as for every other brew.
    assert.equal(r.state.brewing.readyAt, now + Math.ceil((b.hot.brewing.readyAt - now) * 0.75), 'seq ' + seq);
    assert.equal(r.state.brewing.recipe.ms, ms * 0.75);
  }
});
