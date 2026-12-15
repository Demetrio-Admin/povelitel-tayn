// node --test tests/economy-spring-state-test.mjs
// Bring a fresh profile through the actual tutorial; no fabricated XP, loot or unlocks.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialState, reduce, getGoal, saveState, loadState } from '../src/economy/state.js';
import { freeBoard, freeSource, freeRecipes } from '../src/economy/freeEconomy.js';
import { springStatus, RUNES, BRAZIERS } from '../src/economy/springAdventure.js';
import { approach, entities, navigation, plots, start } from '../src/economy/worldData.js';
import { findPath } from '../src/world/nav.js';
import { stones, sockets, braziers, springHit, springGesture } from '../src/economy/springWorld.js';

const epoch = Date.UTC(2026, 11, 15, 8);
const trial = { type: 'FREE_START', id: 'trial7' };
const begin = { type: 'SPRING_START', target: 'shrine' };
const move = (id, choice = id) => ({ type: 'SPRING_MOVE', target: 'shrine', id, choice });
const heat = ({ id, min, max }, value = (min + max) / 2) =>
  ({ type: 'SPRING_HEAT', target: 'shrine', id, choice: String(value) });
const awaken = { type: 'SPRING_AWAKEN', target: 'shrine' };
const sense = { type: 'FOX_SENSE' };
const cache = { type: 'FOX_CACHE', target: 'fox-cache' };
const pick = id => ({ type: 'GATHER', id });
const cast = (spell, target) => ({ type: 'CAST', spell, target });
const accept = ({ id, target }) => ({ type: 'FREE_ACCEPT', orderId: id, target });
const sell = job => ({ ...accept(job), type: 'FREE_SELL' });
const job = (s, id) => freeBoard(s).find(q => q.id === id);
const wallet = s => [s.coins, s.sapphires, s.xp, s.orders, s.inventory.rare];
const stage = s => springStatus(s).stage;
const moves = () => RUNES.map(id => move(id));
const fires = () => BRAZIERS.map(b => heat(b));

function play(s, ...events) {
  for (const action of events) {
    const before = JSON.stringify(s);
    const r = reduce(s, typeof action === 'string' ? { type: action } : action);
    assert.ok(r.ok, JSON.stringify(action) + ' @' + stage(s) + ': ' + r.message);
    assert.equal(JSON.stringify(s), before, 'Modified previous state');
    s = r.state;
  }
  return s;
}
function reject(s, ...events) {
  const before = JSON.stringify(s);
  for (const action of events) {
    const r = reduce(s, action);
    assert.equal(r.ok, false, 'Unexpected success: ' + JSON.stringify(action));
    assert.equal(r.state, s);
    assert.ok(r.message);
    assert.equal(JSON.stringify(s), before, 'Failed attempt charged or committed');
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
function rescued(hero = 'witch') {
  const hot = play(initialState(epoch), { type: 'SELECT', hero }, 'INTRO',
    ...['cobweb', 'rubbish', 'broom'].map(id => ({ type: 'CLEAN', id })),
    pick('wood1'), pick('stone1'), pick('stone2'), { type: 'REPAIR', target: 'hearth' },
    cast('fire', 'hearth'), pick('wood2'), { type: 'REPAIR', target: 'cauldron' },
    'GORAN', pick('herb1'), cast('telekinesis', 'log'), pick('mushroom1'),
    { type: 'ADD', item: 'herb' }, { type: 'ADD', item: 'mushroom' }, 'BREW');
  reject(hot, trial, begin, sense);
  return play(hot, { type: 'COLLECT', now: hot.brewing.readyAt }, 'HEAL');
}
const brew = (s, n = 2) => play(s, ...['herb', 'mushroom'].flatMap(item =>
  [pick(item + n), pick(item + (n + 1))]), { type: 'FREE_BREW', kind: 'P' });
const collect = s => play(s, { type: 'COLLECT', orderId: s.brewing.orderId, now: s.brewing.readyAt });
function paid(hero, id = 'job-story-agafya') {
  const s = play(rescued(hero), trial);
  const a = job(s, id);
  const ready = collect(brew(play(s, accept(a))));
  assert.equal(stage(ready), 'locked');
  reject(ready, begin, awaken, sense, cache);
  const result = replay(play(ready, sell(a)));
  assert.equal(stage(result), 'available');
  assert.equal(getGoal(result).target, 'board');
  assert.deepEqual(wallet(result), [60, 5, 40, 1, s.inventory.rare]);
  return result;
}

test('Only trial7 enrolls; no legacy map, migration, pre-sale or duplicate adventure access', () => {
  for (const hero of ['witch', 'warlock']) {
    const after = rescued(hero);
    assert.equal(stage(after), 'off');
    for (const id of [undefined, 'trial5', 'trial6']) {
      const legacy = play(after, { type: 'FREE_START', id });
      const order = job(legacy, 'job-P-0');
      const s = replay(play(collect(brew(play(legacy, accept(order)))), sell(order)));
      assert.equal(stage(s), 'off');
      assert.ok(!s.free.adventure);
      assert.equal(!!s.free.chapter, id === 'trial6');
      assert.ok(!entities(s).some(p => ['shrine', 'fox-cache'].includes(p.id)));
      reject(s, trial, begin, ...moves(), ...fires(), awaken, sense, cache);
    }
    const s = replay(play(after, trial));
    assert.deepEqual(s.free.chapter, { done: [], rune: 0 });
    assert.equal(stage(s), 'locked');
    reject(s, trial, begin, ...moves(), ...fires(), awaken, sense, cache);
    assert.ok(job(s, 'job-story-agafya'));
    assert.ok(job(s, 'job-story-goran'));
    const ordinary = paid(hero, 'job-P-0');
    assert.deepEqual(ordinary.free.chapter.done, []);
    reject(ordinary, trial, { ...begin, target: 'spring' }, ...moves(), ...fires(), awaken, sense, cache);
    reject(play(ordinary, begin), begin);
  }
});

test('Telekinesis I: match three distinct runes in any order; wrong drops and replays are free', () => {
  assert.deepEqual(RUNES, ['crescent', 'star', 'spiral']);
  const s = play(paid(), begin);
  assert.equal(stage(s), 'stones');
  reject(s, move('crescent', 'star'), move('missing'), move('star', 'missing'),
    { ...move('star'), target: 'seal' }, ...fires(), awaken, sense, cache);
  let progress = s;
  for (const [i, id] of [...RUNES].reverse().entries()) {
    progress = replay(play(progress, move(id)));
    const info = springStatus(progress);
    assert.ok(info.stones.includes(id));
    assert.equal(info.stones.length, i + 1);
    assert.equal(info.stage, i < 2 ? 'stones' : 'heat');
    assert.deepEqual(progress.inventory, s.inventory);
    assert.deepEqual(wallet(progress), wallet(s));
    assert.deepEqual(progress.magic, { fire: 1, telekinesis: 1 });
    reject(progress, begin, move(id), awaken, sense, cache);
  }
});

test('Fire I: three independent inclusive bands, no penalty or advance for a miss or held duplicate', () => {
  assert.deepEqual(BRAZIERS.map(b => [b.id, b.min, b.max]),
    [['left', 25, 55], ['center', 40, 70], ['right', 55, 85]]);
  const s = play(paid('warlock'), begin, ...moves());
  for (const b of BRAZIERS) {
    reject(s, heat(b, b.min - 1), heat(b, b.max + 1), heat(b, 'NaN'), heat(b, '44x'),
      { ...heat(b), id: 'unknown' }, { ...heat(b), target: 'hearth' });
    for (const at of [b.min, b.max]) assert.deepEqual(springStatus(play(s, heat(b, at))).flames, [b.id]);
  }
  let progress = s;
  for (const [i, b] of [...BRAZIERS].reverse().entries()) {
    progress = replay(play(progress, heat(b)));
    const info = springStatus(progress);
    assert.equal(info.flames.length, i + 1);
    assert.equal(info.stage, i < 2 ? 'heat' : 'awaken');
    assert.deepEqual(wallet(progress), wallet(s));
    assert.deepEqual(progress.inventory, s.inventory);
    assert.equal(info.fox, false);
    reject(progress, begin, ...moves(), heat(b), sense, cache);
  }
});

test('Finger hit zones and heat timing use the same IDs and limits as the adventure ledger', () => {
  const started = play(paid(), begin);
  const heating = play(started, ...moves());
  for (const zoom of [360 / 720, 390 / 720, 800 / 1280]) {
    const status = springStatus(started);
    for (const p of stones) {
      const hit = springHit(status, p, zoom);
      assert.equal(hit?.id, p.id);
      for (const socket of sockets) {
        const a = springGesture({ ...hit, spell: 'telekinesis' }, socket, 250);
        if (p.id === socket.id) {
          const moved = springStatus(play(started, a));
          assert.deepEqual(moved.stones, [p.id]);
          assert.ok(!springHit(moved, p, zoom), 'Collected stone remains draggable');
        } else reject(started, a);
      }
    }
    for (const p of braziers) {
      const hit = springHit(springStatus(heating), p, zoom);
      assert.equal(hit?.id, p.id);
      const hand = { ...hit, spell: 'fire' };
      reject(heating, springGesture(hand, p, 100), springGesture(hand, p, 3000));
      const lit = springStatus(play(heating, springGesture(hand, p, (p.min + p.max) * 11)));
      assert.deepEqual(lit.flames, [p.id]);
      assert.ok(!springHit(lit, p, zoom), 'Lit brazier is still clickable');
    }
  }
});

test('The awakened spring, one fox, active sense and one cache survive reload without farming or bypassing II', () => {
  const s = play(paid(), begin, ...moves(), ...fires());
  reject(s, { ...awaken, target: 'spring' });
  const awake = replay(play(s, awaken));
  assert.equal(stage(awake), 'sense');
  assert.ok(springStatus(awake).awake && springStatus(awake).fox);
  assert.deepEqual(wallet(awake), wallet(s));
  assert.deepEqual(awake.inventory, s.inventory);
  assert.ok(!entities(awake).some(p => p.id === 'fox-cache'));
  reject(awake, begin, awaken, cache);
  const found = replay(play(awake, sense));
  assert.equal(stage(found), 'cache');
  assert.equal(getGoal(found).target, 'fox-cache');
  assert.deepEqual(found.inventory, s.inventory);
  reject(found, awaken, sense, { ...cache, target: 'shrine' });
  const done = replay(play(found, cache));
  assert.equal(stage(done), 'done');
  assert.ok(springStatus(done).claimed && springStatus(done).fox);
  assert.deepEqual(wallet(done), [60, 5, 45, 1, s.inventory.rare + 1]);
  assert.deepEqual(done.inventory, { ...s.inventory, rare: s.inventory.rare + 1 });
  assert.equal(done.springOpen, false);
  assert.ok(freeSource(done, 'frost').locked && freeSource(done, 'rare').locked);
  assert.equal(getGoal(done).target, 'board');
  assert.equal(freeRecipes(done).find(r => r.kind === 'F').unlocked, false);
  const trade = { type: 'FREE_RAW', item: 'rare' };
  const buy = { type: 'FREE_RESTOCK', item: 'rare' };
  reject(done, pick('rare'), buy);
  const traded = replay(play(done, trade));
  assert.deepEqual(wallet(traded), [76, 5, 45, 1, 0]);
  reject(traded, { ...trade, now: traded.now + 1 }, buy, cache, pick('rare'));
  reject(done, begin, ...moves(), ...fires(), awaken, sense, cache);
  const later = replay(play(done, { type: 'TICK', now: done.now + 86400000 }));
  reject(later, begin, awaken, sense, cache);
  for (const event of [awaken, sense, cache]) {
    assert.equal(later.history.filter(a => a.type === event.type).length, 1);
    const duplicate = { ...event, now: done.now };
    const storage = { setItem: () => assert.fail('Invalid ledger persisted') };
    assert.equal(saveState({ ...done, history: [...done.history, duplicate] }, storage), false);
  }
});

test('A pending job and brewing timer keep priority; adventure may be interrupted or ignored', () => {
  const s = paid();
  const a = job(s, 'job-story-veda');
  const prepared = brew(s, 4);
  assert.equal(getGoal(prepared).target, 'cauldron');
  assert.equal(getGoal(play(prepared, begin)).target, 'shrine');
  const hot = play(prepared, accept(a));
  assert.equal(getGoal(hot).target, 'cauldron');
  const partial = replay(play(hot, begin, move('crescent'), { type: 'TICK', now: hot.brewing.readyAt }));
  assert.deepEqual(partial.brewing, hot.brewing);
  assert.equal(getGoal(partial).target, 'cauldron');
  const ready = collect(partial);
  assert.equal(getGoal(ready).target, 'veda');
  const sold = replay(play(ready, sell(a)));
  assert.equal(stage(sold), 'stones');
  assert.deepEqual(springStatus(sold).stones, ['crescent']);
  assert.deepEqual(sold.free.chapter.done, ['agafya', 'veda']);
  assert.deepEqual(wallet(sold), [100, 5, 50, 2, s.inventory.rare]);
  const ordinary = play(collect(hot), sell(a));
  assert.equal(stage(ordinary), 'available');
  assert.deepEqual(wallet(ordinary), wallet(sold));
  const complete = replay(play(sold, move('star'), move('spiral'), ...fires(), awaken, sense, cache));
  assert.deepEqual(complete.free.chapter, sold.free.chapter);
  assert.deepEqual(wallet(complete), [100, 5, 55, 2, s.inventory.rare + 1]);
});

test('The shrine, hidden cache, old spring, orders and cauldron remain reachable on foot with every plot', () => {
  const open = paid();
  const stones = play(open, begin);
  const fire = play(stones, ...moves());
  const awake = play(fire, ...fires(), awaken);
  const sensed = play(awake, sense);
  const done = play(sensed, cache);
  for (const bed of [null, ...plots]) for (const phase of [open, stones, fire, awake, sensed, done]) {
    const s = { ...phase, bed };
    const grid = navigation(bed, s);
    const ids = ['shrine', 'spring', 'seal', 'goran', 'gardener', 'board', 'cauldron', 'veda', 'daughter'];
    if (phase === sensed) ids.push('fox-cache');
    const points = entities(s).filter(p => ids.includes(p.id));
    assert.deepEqual(points.map(p => p.id).sort(), [...ids].sort(), stage(s));
    for (const p of points) assert.ok(findPath(grid, start, approach(p))?.complete, p.id + ' / ' + stage(s));
  }
});
