// node tests/economy-alpha-state-test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE_KEY, TERMS, initialState, reduce, getGoal, getOrder, dailyStatus, saveState, loadState, resetState,
  potUpgradeStatus, extraOrders,
} from '../src/economy/state.js';

const epoch = Date.UTC(2026, 11, 14, 8);
const day = 86400000;
const gather = id => ({ type: 'GATHER', id });
const clean = id => ({ type: 'CLEAN', id });
const cast = (spell, target) => ({ type: 'CAST', spell, target });
const repair = target => ({ type: 'REPAIR', target });
const add = item => ({ type: 'ADD', item });
const select = hero => ({ type: 'SELECT', hero });
const place = (x = 1185) => ({ type: 'PLACE', valid: true, position: { x, y: 4714 } });
const otherStores = [
  'witch_rpg_auth_v2', 'koldovstvo_next_save_v1', 'koldovstvo.economy.prologue.v1',
  'koldovstvo.economy.prologue.v2', 'koldovstvo.economy.prologue.v3',
].map(k => [k, 'untouched']);
function memory() {
  const values = new Map(otherStores);
  const touched = new Set();
  return {
    values, touched,
    getItem(k) { touched.add(k); return values.get(k) ?? null; },
    setItem(k, v) { touched.add(k); values.set(k, v); },
    removeItem(k) { touched.add(k); values.delete(k); },
  };
}

const event = (a, now) => typeof a === 'string' ? { type: a, now } : { ...a, now };
function reject(s, a, now = s.now) {
  const r = reduce(s, event(a, now));
  assert.equal(r.ok, false, `Unexpected success: ${JSON.stringify(a)} at ${s.stage}`);
  assert.equal(r.state, s);
  assert.ok(r.message);
}
function play(s, a, now = s.now) {
  const before = JSON.stringify(s);
  const r = reduce(s, event(a, now));
  assert.equal(r.ok, true, `${JSON.stringify(a)} at ${s.stage}: ${r.message}`);
  assert.equal(JSON.stringify(s), before, 'transition never mutates old state');
  assert.equal(r.state.now, now);
  reject(r.state, a, now); // repeated input, callback or double tap
  return r.state;
}

function advance(s, ...actions) {
  return actions.reduce((state, a) => play(state, a), s);
}

function resume(s, store = memory(), now = s.now) {
  assert.ok(saveState(s, store));
  const recovered = loadState(store, now);
  if (s.now === now) assert.deepEqual(recovered, s);
  assert.deepEqual([...store.touched], [SAVE_KEY]);
  return recovered;
}

const start = () => advance(initialState(epoch), select('witch'), 'INTRO');
const oldHut = () => advance(start(), ...['cobweb', 'rubbish', 'broom'].map(clean));
const first = () => advance(oldHut(), gather('wood1'), gather('stone1'), gather('stone2'),
  repair('hearth'), cast('fire', 'hearth'), gather('wood2'), repair('cauldron'), 'GORAN');
const firstBrew = () => advance(first(), gather('herb1'), cast('telekinesis', 'log'), gather('mushroom1'),
  add('herb'), add('mushroom'), 'BREW');

test('choose a hero, three individual cleanup jobs, two separate repairs and explicit magic', () => {
  const blank = initialState(epoch);
  assert.equal(blank.stage, 'select');
  assert.equal(blank.hero, null);
  for (const a of [null, {}, 'INTRO', 'DAILY', select('other'), 'START_LINE', 'GORAN', 'HEAL', gather('wood1')]) reject(blank, a);
  let s = play(blank, select('warlock'));
  assert.equal(s.stage, 'expulsion');
  reject(s, select('witch'));
  s = advance(resume(s), 'INTRO', clean('broom'), clean('cobweb'));
  assert.equal(s.hero, 'warlock');
  assert.equal(getGoal(s).target, 'rubbish');
  reject(s, clean('cobweb'));
  reject(s, clean('__proto__'));
  reject(s, gather('wood1'));
  s = play(resume(s), clean('rubbish'));
  assert.equal(s.stage, 'repair');
  for (const a of [repair('hearth'), repair('cauldron'), cast('fire', 'hearth'), gather('herb1')]) reject(s, a);
  s = advance(s, gather('stone2'), gather('wood2'), gather('wood1'), gather('stone1'), repair('hearth'));
  assert.equal(s.inventory.wood, 1);
  assert.equal(s.inventory.stone, 0);
  assert.equal(s.hearthRepaired, true);
  assert.equal(s.hearthLit, false);
  assert.equal(s.potLevel, 0);
  reject(s, repair('cauldron'));
  reject(s, cast('telekinesis', 'hearth'));
  s = play(resume(s), cast('fire', 'hearth'));
  assert.equal(s.xp, 10);
  assert.equal(s.hearthLit, true);
  reject(s, 'GORAN');
  s = play(s, repair('cauldron'));
  assert.equal(s.inventory.wood, 0);
  assert.equal(s.potLevel, 1);
  assert.equal(s.stage, 'goran');
  assert.equal(s.coins + s.sapphires, 0);
});

test('manual lesson, unique dust under log, ingredient reservation, real deadline and no offline auto-sale', () => {
  let s = first();
  for (const a of ['BATCH', 'HEAL', add('herb'), 'BREW', 'START_LINE', gather('rare'), gather('resin1'),
    gather('mushroom1'), cast('fire', 'log'), cast('telekinesis', 'trail')]) reject(s, a);
  s = advance(s, cast('telekinesis', 'log'), gather('mushroom1'), gather('herb3'));
  assert.equal(s.inventory.dust, 1);
  reject(s, add('mushroom'));
  s = play(s, add('herb'));
  assert.deepEqual(resume(s).brew, ['herb']);
  assert.equal(s.inventory.herb, 1);
  reject(s, 'BREW');
  s = advance(s, add('mushroom'), 'BREW');
  assert.equal(s.brewing.readyAt, epoch + 18000);
  assert.equal(s.inventory.herb + s.inventory.mushroom + s.inventory.potion, 0);
  reject(s, 'COLLECT', epoch + 17999);
  s = play(s, gather('herb1'), epoch + 10000);
  assert.equal(s.brewing.readyAt, epoch + 18000, 'gather during a brew without restarting it');
  s = resume(s, memory(), epoch + 3 * day);
  assert.equal(s.stage, 'first');
  assert.equal(s.coins, 0);
  assert.equal(s.inventory.potion, 0);
  assert.equal(s.inventory.herb, 1);
  assert.equal(s.inventory.dust, 1);
  reject(s, cast('telekinesis', 'log'));
  s = play(s, 'COLLECT');
  assert.equal(s.inventory.potion, 1);
  s = play(s, 'HEAL');
  assert.equal(s.coins, 20);
  assert.equal(s.sapphires, 5);
  assert.equal(s.xp, 30);
  assert.equal(s.bird, 'away');
  assert.equal(getOrder(s).id, 'p1');
  reject(resume(s), 'HEAL');
});

test('limited regrowth, manual repeat harvest and no early completion on reload', () => {
  const pick = first();
  let s = pick;
  for (let n = 0; n < 4; n++) {
    s = play(s, gather('herb1'), epoch + 180000 * n);
    reject(s, gather('herb1'), s.now + 179999);
  }
  assert.equal(s.inventory.herb, 4);
  reject(s, gather('herb1'), epoch + 1800000);
  s = play(s, gather('herb1'), epoch + day);
  assert.equal(s.inventory.herb, 5);
  assert.equal(s.xp, pick.xp);
  assert.equal(s.sapphires, 0);
  s = firstBrew();
  s = play(s, 'COLLECT', s.brewing.readyAt);
  s = advance(s, 'HEAL', 'CONTRACT', gather('herb2'), gather('herb3'), gather('mushroom2'), gather('mushroom3'), 'BATCH');
  assert.equal(s.brewing.count, 2);
  assert.equal(s.brewing.readyAt - s.now, 60000);
  reject(s, 'SELL');
  s = play(s, 'COLLECT', s.brewing.readyAt);
  reject(s, { type: 'SELL', orderId: 'p2' });
  s = advance(s, 'SELL', 'VEDA');
  assert.equal(s.coins, 60);
  assert.equal(s.xp, 40);
  for (const a of [place(1), place(NaN), { ...place(), valid: 'true' }, { ...place(), position: { x: 1185, y: -1 } }]) reject(s, a);
  s = advance(s, place(1320), 'PLANT', 'CONTRACT');
  assert.equal(s.coins, 20);
  assert.equal(s.crop.readyAt - s.now, 90000);
  assert.equal(s.harvested, false);
  s = advance(s, gather('mushroom5'), gather('mushroom4'));
  reject(s, 'HARVEST', s.crop.readyAt - 1);
  reject(s, 'BATCH');
  s = resume(s, memory(), s.crop.readyAt);
  assert.equal(s.inventory.herb, 0);
  assert.equal(s.harvested, false);
  s = advance(s, 'HARVEST', 'BATCH', 'PLANT');
  assert.equal(s.inventory.herb, 0);
  assert.equal(s.harvests, 1);
  assert.ok(s.crop && s.brewing);
  s = resume(s, memory(), s.now + 2 * day);
  assert.equal(s.inventory.herb + s.inventory.potion, 0);
  s = advance(s, 'COLLECT', 'SELL', 'HARVEST');
  assert.equal(s.coins, 60);
  assert.equal(s.xp, 45);
  assert.equal(s.inventory.herb, 2);
  assert.equal(s.harvests, 2);
  assert.equal(s.sapphires, 5);
});

test('a single daily reward at UTC+05 midnight, weekly rollover and skipped days preserve all earnings', () => {
  const midnight = Date.UTC(2026, 11, 14, 19);
  assert.equal(reduce(start(), { type: 'DAILY' }).message, '+3 сапфира за вход');
  let s = play(start(), 'DAILY', midnight - 1);
  assert.equal(reduce(s, { type: 'DAILY', now: midnight }).message, '+4 сапфира за вход');
  assert.equal(s.sapphires, 3);
  assert.equal(dailyStatus(s).resetAt, midnight);
  assert.equal(dailyStatus(s).claimable, false);
  assert.equal(dailyStatus(s, midnight).reward, 4);
  for (let i = 1; i < 30; i++) {
    s = play(resume(s), 'DAILY', midnight + (i - 1) * day);
    if (i === 6) {
      assert.equal(s.sapphires, 50);
      assert.equal(s.daily.streak, 7);
      assert.equal(dailyStatus(s).next, 1);
    }
  }
  assert.equal(s.sapphires, 207);
  assert.equal(s.xp, 0);
  assert.equal(s.daily.streak, 2);
  const missed = resume(s, memory(), s.now + 2 * day);
  assert.equal(missed.sapphires, 207);
  assert.equal(missed.daily.streak, 0);
  assert.equal(dailyStatus(missed).reward, 3);
  s = play(missed, 'DAILY');
  assert.equal(s.sapphires, 210);
  assert.equal(s.daily.streak, 1);
  reject(s, 'DAILY', midnight);
  reject(s, 'TICK', s.now - 1);
  for (const n of [null, '1234', 1.25, Infinity, NaN, Number.MAX_SAFE_INTEGER]) reject(s, 'DAILY', n);
  const progress = firstBrew();
  const bonus = play(progress, 'DAILY', progress.now + 4 * day);
  const paid = advance(bonus, 'COLLECT', 'HEAL');
  assert.equal(paid.sapphires, 8);
  assert.equal(paid.coins, 20);
});

test('alpha saves are isolated; forged balances, duplicate ledger entries and unavailable storage are safe', () => {
  assert.equal(SAVE_KEY, 'koldovstvo.economy.alpha.v1');
  const store = memory();
  const s = play(firstBrew(), 'DAILY');
  assert.deepEqual(loadState(store, epoch), initialState(epoch));
  resume(s, store);
  store.values.set(SAVE_KEY, JSON.stringify({ ...s, inventory: { rare: 100 }, coins: 9999, xp: 9999,
    sapphires: 999, stage: 'done', brewing: null, orders: 11, magic: { telekinesis: 5 } }));
  assert.deepEqual(loadState(store, s.now), s);
  for (const bad of [null, {}, { ...s, version: 3 }, { ...s, now: -1 }, { ...s, history: 'untrusted' },
    { ...s, history: [...s.history, s.history.at(-1)] },
    { ...s, history: [...s.history, { type: 'SELL', now: s.now }] },
    { ...s, history: [...s.history, { type: 'TICK', now: s.now }] },
    { ...s, history: [null] }, { ...s, history: [{ type: 'SELECT', hero: 'witch', now: s.now + 1 }] }]) {
    store.values.set(SAVE_KEY, JSON.stringify(bad));
    assert.deepEqual(loadState(store, epoch), initialState(epoch));
    assert.equal(saveState(bad, store), false);
  }
  store.values.set(SAVE_KEY, 'not json');
  assert.deepEqual(loadState(store, epoch), initialState(epoch));
  assert.deepEqual(resetState(store, epoch), initialState(epoch));
  assert.deepEqual([...store.values], otherStores);
  assert.deepEqual([...store.touched], [SAVE_KEY]);
  const blocked = new Proxy({}, { get() { throw new Error('Storage disabled'); } });
  assert.equal(saveState(s, blocked), false);
  assert.deepEqual(loadState(blocked, epoch), initialState(epoch));
  assert.deepEqual(resetState(blocked, epoch), initialState(epoch));
});

// No privileged state: follow the one visible goal, using synthetic clocks.
// Visits at a fixed seconds/action are scenarios, not measured player sessions.
function nextAction(s, hero, x, choice) {
  const { target } = getGoal(s);
  const r = getOrder(s);
  if (s.brewing) return 'COLLECT';
  if (/^(herb|wood|stone|mushroom|dust)\d+$/.test(target) || target === 'rare') return gather(target);
  if (target.startsWith('resin')) return cast('fire', target);
  if (target === 'log') return cast('telekinesis', target);
  if (target === 'bed') return s.crop ? 'HARVEST' : 'PLANT';
  if (target === 'trail' && s.trailOpen) return 'TICK';
  switch (s.stage) {
    case 'select': return select(hero);
    case 'expulsion': return 'INTRO';
    case 'cleanup': return clean(target);
    case 'repair': return target === 'hearth' && s.hearthRepaired ? cast('fire', 'hearth') : repair(target);
    case 'goran': return 'GORAN';
    case 'first':
    case 'order': {
      if (target !== 'cauldron') throw Error('Wrong station: ' + target);
      if (Object.entries(r.needs).some(([k, n]) => s.inventory[k] < n)) return 'TICK';
      const next = r.steps[s.brew.length];
      return next ? add(next) : r.kind === 'G' ? 'BREW' : r.kind === 'F' ? 'CRAFT' : 'BATCH';
    }
    case 'heal': return 'HEAL';
    case 'contract': return { type: 'CONTRACT', orderId: r.id };
    case 'sell': return { type: 'SELL', orderId: r.id };
    case 'veda': return 'VEDA';
    case 'place': return place(x);
    case 'bird': return 'BIRD';
    case 'upgrade': return { type: 'UPGRADE', spell: 'telekinesis' };
    case 'trail': return cast('telekinesis', 'trail');
    case 'lantern': return 'LANTERN';
    case 'mortar':
    case 'dryer': return { type: 'BUY', item: s.stage };
    case 'deliver': return cast('fire', 'lantern');
    case 'complaint': return { type: 'SETTLE', choice };
    default: throw Error('No action for ' + JSON.stringify(getGoal(s)));
  }
}

function journey({ hero, x, choice, seconds, reload }) {
  const store = memory();
  const payments = [];
  const contracts = [];
  const experience = [];
  const phases = {};
  let s = initialState(epoch);
  let idle = 0, batches = 0, heat = 0;
  let inputs = 0;
  for (let i = 0; i < 250 && s.stage !== 'done'; i++) {
    const target = getGoal(s).target;
    assert.ok(target, 'Missing goal at ' + s.stage);
    for (const bad of ['START_LINE', 'TEACH_ROBIN', 'AUTO_SELL', 'DELIVER', 'BUILD_NEST', 'DONATE']) reject(s, bad);
    const a = nextAction(s, hero, x, choice);
    const t = event(a, s.now).type;
    const r = getOrder(s);
    if (t === 'CONTRACT') contracts.push(r.id);
    if (t === 'CONTRACT' || t === 'SELL') reject(s, { type: t, orderId: 'stale' });
    if (t === 'UPGRADE') {
      assert.equal(s.coins, 100);
      assert.equal(s.inventory.dust, 1);
      assert.equal(TERMS.upgradeXP, 40);
      assert.equal(s.xp, 50);
    }
    if (s.stage === 'lantern' && s.inventory.rare === 0) reject(s, 'LANTERN');
    if (s.stage === 'deliver') {
      assert.equal(s.inventory.lantern, 1);
      reject(s, cast('telekinesis', 'lantern'));
      reject(s, 'SELL');
    }
    if (target.startsWith('resin')) reject(s, gather(target));
    let now = s.now + seconds * 1000;
    if (t === 'TICK') {
      const wake = Math.min(...Object.values(s.nodes).map(n => n.readyAt).filter(v => v > s.now));
      assert.ok(Number.isFinite(wake), 'Real-day gate at ' + s.stage);
      now = Math.max(now, wake);
    } else {
      inputs++;
      if (t === 'COLLECT') {
        reject(s, t, s.brewing.readyAt - 1);
        now = Math.max(now, s.brewing.readyAt);
      }
      if (t === 'HARVEST') now = Math.max(now, s.crop.readyAt);
    }
    idle += now - s.now - seconds * 1000;
    const before = s;
    s = play(s, a, now);
    if (reload) s = resume(s, store);
    if (t === 'SELL' || t === 'HEAL' || before.stage === 'deliver') {
      assert.equal(s.xp - before.xp, r.xp, 'award exactly the XP displayed on the request');
    }
    if (s.xp !== before.xp) {
      assert.ok(['CAST', 'HEAL', 'SELL', 'SETTLE'].includes(t), 'no XP for idle time, crafting timers or replay');
      experience.push(s.xp);
    }
    if (['BREW', 'BATCH', 'CRAFT'].includes(t)) {
      heat += s.brewing.readyAt - s.now;
      batches++;
      for (const [k, n] of Object.entries(r.needs)) assert.equal(s.inventory[k], before.inventory[k] - n);
      assert.equal(s.coins, before.coins - r.fee);
      assert.equal(s.brewing.readyAt, s.now + r.ms);
      assert.equal(s.brewing.product, r.product);
      assert.equal(s.brewing.count, r.count);
      assert.equal(s.inventory[r.product], 0);
      if (r.id === 's1') assert.equal(r.ms, 90000);
      if (r.id === 's2') assert.equal(r.ms, 65000);
    }
    assert.ok([s.coins, s.sapphires, ...Object.values(s.inventory)].every(n => Number.isSafeInteger(n) && n >= 0));
    if (s.coins !== before.coins) payments.push(s.coins);
    if (s.stage === 'trail') {
      phases.day1 = s.now - epoch;
      assert.equal(s.magic.telekinesis, 2);
      assert.equal(s.coins, 40);
      assert.equal(s.sapphires, 5);
      assert.equal(s.xp, 50);
    }
    if (s.orders === 6 && before.orders === 5) {
      phases.day2 = s.now - epoch;
      assert.equal(s.coins, 70);
      assert.equal(s.xp, 71);
      assert.equal(s.sapphires, 7);
      assert.equal(s.inventory.rare, 1);
      assert.ok(s.dryer && s.mortar);
    }
    if (s.stage === 'complaint') {
      phases.day3 = s.now - epoch;
      assert.equal(s.inventory.rare, 0);
      assert.equal(s.lanternLit, true);
      assert.equal(s.coins, 410);
      assert.equal(s.xp, 112);
    }
  }
  assert.deepEqual(contracts, ['p1', 'p2', 'p3', 'p4', 's1', 's2', 'p5', 's3', 's4', 's5', 'f']);
  assert.deepEqual(experience, [10, 20, 30, 40, 45, 50, 55, 63, 71, 76, 84, 92, 100, 112, 117]);
  const finalWallet = choice === 'repair' ? 480 : 465;
  assert.deepEqual(payments, [20, 60, 20, 60, 100, 40, 80, 30, 100, 0, 70, 110, 180, 250, 320, 310, 410, finalWallet]);
  assert.equal(s.coins, finalWallet);
  assert.equal(s.sapphires, 12);
  assert.equal(s.xp, 117);
  assert.equal(s.stage, 'done');
  assert.equal(s.orders, 11);
  assert.equal(s.hero, hero);
  assert.equal(s.lanternShade, choice === 'repair');
  assert.equal(s.inventory.lantern + s.inventory.potion + s.inventory.coating, 0);
  assert.equal(s.bed.x, x);
  assert.ok(phases.day1 < phases.day2 && phases.day2 < phases.day3);
  assert.ok(s.now - epoch < day, 'No forced calendar day');
  assert.equal(batches, 12);
  assert.equal(heat, 758000);
  for (const a of [cast('fire', 'lantern'), 'SELL', 'HEAL', gather('rare'), 'CONTRACT', 'CRAFT',
    { type: 'SETTLE', choice: 'repair' }, { type: 'SETTLE', choice: 'shore' }]) reject(s, a);
  const later = resume(s, store, s.now + 10 * day);
  assert.equal(later.coins, s.coins);
  assert.equal(later.sapphires, s.sapphires);
  assert.equal(later.xp, 117);
  assert.equal(later.orders, 11);
  return { seconds, inputs, elapsed: (s.now - epoch) / 1000, idle: idle / 1000,
    checkpoints: Object.values(phases).map(n => Math.round(n / 1000)) };
}

test('complete guided manual route, both heroes, every plot, both fair outcomes, simulated time only', t => {
  for (const hero of ['witch', 'warlock']) {
    for (const [i, x] of [1050, 1185, 1320].entries()) {
      const seconds = [0, 15, 30][i];
      const result = journey({ hero, x, choice: hero === 'witch' ? 'repair' : 'shore', seconds, reload: true });
      if (hero === 'witch') t.diagnostic(JSON.stringify(result));
    }
  }
});

function follow(s, reached) {
  for (let i = 0; i < 180; i++) {
    if (reached(s)) return s;
    const a = nextAction(s, 'witch', 1185, 'shore');
    let now = s.now + 30000;
    if (a === 'COLLECT') now = Math.max(now, s.brewing.readyAt);
    if (a === 'HARVEST') now = Math.max(now, s.crop.readyAt);
    s = play(s, a, now);
  }
  assert.fail('Manual route stalled at ' + s.stage);
}

test('pot upgrade is optional, paid once, protects accepted orders, and makes S, F and P faster', () => {
  let s = follow(initialState(epoch), s => s.orders === 6);
  assert.equal(s.potLevel, 1);
  assert.equal(s.dryer, true);
  reject(s, 'POT_UPGRADE');
  reject(s, { type: 'EXTRA', kind: 'P' });
  s = follow(s, s => s.orders === 7);
  assert.equal(s.coins, 110);
  assert.equal(getOrder(s).ms, 65000);
  assert.equal(s.inventory.resin, 0);
  reject(s, 'POT_UPGRADE');
  s = play(s, cast('fire', 'resin1'), s.now + 180000);
  assert.ok(potUpgradeStatus(s).available);
  reject({ ...s, coins: 89 }, 'POT_UPGRADE'); // preserve 10 for the beacon
  const accepted = play(s, 'CONTRACT');
  assert.equal(accepted.inventory.resin, 2);
  reject(accepted, 'POT_UPGRADE'); // don't spend the two resin already pledged
  const stocked = play(accepted, cast('fire', 'resin2'));
  assert.ok(potUpgradeStatus(stocked).available);
  const busy = follow(stocked, s => !!s.brewing);
  reject(busy, 'POT_UPGRADE');
  assert.equal(busy.brewing.readyAt - busy.brewing.startedAt, 65000);
  s = resume(play(stocked, 'POT_UPGRADE'));
  assert.equal(s.potLevel, 2);
  assert.equal(s.coins, 30);
  assert.equal(s.inventory.resin, 3);
  assert.equal(s.sapphires, 7);
  reject(s, 'POT_UPGRADE');
  s = follow(s, s => !!s.brewing);
  assert.equal(s.brewing.readyAt - s.brewing.startedAt, 52000);
  s = follow(s, s => s.brewing?.product === 'lantern');
  assert.equal(getOrder(s).ms, 70000);
  assert.equal(s.brewing.readyAt - s.brewing.startedAt, 70000);
  s = follow(resume(s), s => s.stage === 'done');
  assert.equal(s.coins, 465 - 80);
  assert.equal(s.orders, 11);
  assert.equal(s.sapphires, 12);
  assert.equal(s.potLevel, 2);
  s = play(s, { type: 'EXTRA', kind: 'P' });
  assert.equal(getOrder(s).ms, 45000);
  s = follow(s, s => !!s.brewing);
  assert.equal(s.brewing.readyAt - s.brewing.startedAt, 45000);
  s = follow(s, s => s.stage === 'done');
  assert.equal(s.coins, 425);
  assert.equal(s.extraSold, 1);
  assert.equal(s.orders, 11);
  reject(s, 'POT_UPGRADE');
});

test('post-story clients buy only by hand, once each per UTC+05 sale day, even across a reload', () => {
  let s = follow(initialState(epoch), s => s.stage === 'done');
  const choose = kind => ({ type: 'EXTRA', kind });
  const midnight = dailyStatus(s).resetAt;
  assert.equal(s.coins, 465);
  assert.equal(s.xp, 117);
  assert.deepEqual(extraOrders(s).map(o => o.xp), [2, 2]);
  assert.deepEqual(extraOrders(s).map(o => [o.kind, o.pay, o.target, o.ms, o.available]),
    [['P', 40, 'cart', 60000, true], ['S', 70, 'veda', 65000, true]]);
  reject(s, choose('F'));
  const first = extraOrders(s)[0];
  s = play(s, { ...choose('P'), orderId: first.id });
  reject(s, choose('S'));
  assert.equal(getOrder(s).id, first.id);
  assert.equal(s.stage, 'order');
  s = follow(s, s => Object.entries(getOrder(s).needs).every(([k, n]) => s.inventory[k] >= n));
  s = play(s, 'BATCH', midnight - 1);
  s = resume(s, memory(), midnight + 61000);
  assert.ok(s.brewing);
  assert.equal(s.coins, 465);
  assert.equal(s.xp, 117);
  reject(s, 'SELL');
  s = play(s, 'COLLECT');
  assert.equal(s.xp, 117);
  s = resume(play(s, 'SELL'));
  assert.equal(s.coins, 505);
  assert.equal(s.xp, 119);
  assert.equal(s.extraSold, 1);
  assert.equal(s.extra, null);
  assert.equal(getOrder(s), null);
  assert.deepEqual(extraOrders(s).map(o => o.available), [false, true]);
  reject(s, choose('P'));
  s = follow(play(s, choose('S')), s => s.stage === 'done');
  assert.equal(s.coins, 575);
  assert.equal(s.extraSold, 2);
  assert.equal(s.sapphires, 12);
  assert.equal(s.xp, 121);
  assert.deepEqual(extraOrders(s).map(o => o.available), [false, false]);
  reject(s, choose('S'));
  reject(s, choose('P'), midnight + day - 1);
  s = resume(s, memory(), midnight + day);
  assert.equal(s.xp, 121);
  assert.deepEqual(extraOrders(s).map(o => o.available), [true, true]);
  reject(s, { ...choose('P'), orderId: first.id });
  s = play(s, choose('P'));
  assert.notEqual(getOrder(s).id, first.id);
  assert.equal(s.coins, 575);
});
