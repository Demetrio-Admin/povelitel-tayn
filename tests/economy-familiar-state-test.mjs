import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialState, reduce, saveState, loadState } from '../src/economy/state.js';
import { freeBoard, freeItems, freeRecipes, freeSource } from '../src/economy/freeEconomy.js';
import { familiarStatus, WATER_REFRESH_MS, WATER_SELL, WATER_TARGET, CACHE2_TARGET } from '../src/economy/familiarProgress.js';
import { BRAZIERS, RUNES } from '../src/economy/springAdventure.js';

const startAt = Date.UTC(2026, 11, 15, 8);
const gather = id => ({ type: 'GATHER', id });
const cast = (spell, target) => ({ type: 'CAST', spell, target });
const dust = id => cast('telekinesis', id);
const tier = id => ({ type: 'FOX_UPGRADE', id });
const discover = { type: 'FOX_SENSE2' };
const cache = { type: 'FOX_CACHE2', target: CACHE2_TARGET };
const water = choice => ({ type: 'FOX_WATER', choice, target: WATER_TARGET });
const waterPick = { type: 'FOX_WATER_HARVEST', target: WATER_TARGET };
const bless = (s, now) => ({ type: 'FOX_BLESS', target: 'bed', step: s.crop ? String(s.crop.plantedAt) : undefined, now });
const sell = item => ({ type: 'FREE_RAW', item });
const buy = item => ({ type: 'FREE_RESTOCK', item });
const tick = (s, now) => now > s.now ? play(s, { type: 'TICK', now }) : s;
const place = { type: 'PLACE', valid: true, position: { x: 1185, y: 4714 } };
const wallet = s => [s.coins, s.sapphires, s.xp, s.orders];

function play(s, ...actions) {
  for (const action of actions) {
    const snapshot = JSON.stringify(s);
    const r = reduce(s, typeof action === 'string' ? { type: action } : action);
    assert.ok(r.ok, JSON.stringify(action) + ': ' + r.message);
    assert.equal(JSON.stringify(s), snapshot, 'Previous state was mutated');
    s = r.state;
  }
  return s;
}

function rejects(s, ...actions) {
  const snapshot = JSON.stringify(s);
  for (const action of actions) {
    const r = reduce(s, action);
    assert.equal(r.ok, false, JSON.stringify(action));
    assert.equal(r.state, s);
    assert.ok(r.message);
    assert.equal(JSON.stringify(s), snapshot, 'A rejected action changed state');
  }
}

function replay(s) {
  const data = new Map(), storage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) };
  assert.ok(saveState(s, storage));
  const r = loadState(storage, s.now);
  assert.deepEqual(r, s);
  return r;
}

function rescue(profile = 'trial7', hero = 'witch') {
  const hot = play(initialState(startAt), { type: 'SELECT', hero }, 'INTRO',
    ...['cobweb', 'rubbish', 'broom'].map(id => ({ type: 'CLEAN', id })),
    gather('wood1'), gather('stone1'), gather('stone2'), { type: 'REPAIR', target: 'hearth' },
    cast('fire', 'hearth'), gather('wood2'), { type: 'REPAIR', target: 'cauldron' },
    'GORAN', gather('herb1'), cast('telekinesis', 'log'), gather('mushroom1'),
    { type: 'ADD', item: 'herb' }, { type: 'ADD', item: 'mushroom' }, 'BREW');
  return play(hot, { type: 'COLLECT', now: hot.brewing.readyAt }, 'HEAL',
    { type: 'FREE_START', id: profile || undefined });
}

function earn(s, n = 2) {
  const { id, target } = freeBoard(s).find(j => j.slot === 'P');
  const nodes = ['herb' + n, 'herb' + (n + 1), 'mushroom' + n, 'mushroom' + (n + 1)];
  const at = Math.max(s.now, ...nodes.map(node => s.nodes[node]?.readyAt ?? 0));
  const hot = play(tick(s, at), { type: 'FREE_ACCEPT', target, orderId: id }, ...nodes.map(gather),
    { type: 'FREE_BREW', kind: 'P' });
  return play(hot, { type: 'COLLECT', now: hot.brewing.readyAt, orderId: hot.brewing.orderId },
    { type: 'FREE_SELL', target, orderId: id });
}

function awaken(s) {
  return play(s, 'SPRING_START', ...RUNES.map(id => ({ type: 'SPRING_MOVE', id, choice: id })),
    ...BRAZIERS.map(b => ({ type: 'SPRING_HEAT', id: b.id, choice: String(b.min) })), 'SPRING_AWAKEN');
}
const firstCache = s => play(s, 'FOX_SENSE', 'FOX_CACHE');
const meet = (hero = 'witch') => firstCache(awaken(earn(rescue('trial7', hero))));
const connect = s => play(s, dust('dust1'));

test('Old free profiles and trial7 before the fox get no familiar action, purchase, or water inventory', () => {
  const newEvents = [tier('sense'), tier('water'), tier('garden'), discover, cache, water('free-reeds'),
    waterPick, { type: 'FOX_BLESS' }, buy('waterlily'), sell('waterlily'), gather(WATER_TARGET)];
  for (const profile of [null, 'trial', 'trial5', 'trial6', 'trial7']) {
    const before = rescue(profile);
    const wealthy = replay(earn(earn(before), 4));
    const f = familiarStatus(wealthy);
    assert.equal(f.present, false);
    assert.equal(f.xp, 0);
    assert.equal(f.rank, 0);
    assert.equal(f.nextXP, 15);
    assert.equal(Object.hasOwn(wealthy.inventory, 'waterlily'), false);
    if (profile !== 'trial7') assert.equal(freeSource(wealthy, WATER_TARGET), null);
    rejects(wealthy, ...newEvents);
  }
});

test('A genuine existing trial7 ledger gets 10 from first cache and +5 per new rune stone after meeting the fox', () => {
  for (const hero of ['witch', 'warlock']) {
    const paid = earn(rescue('trial7', hero));
    const oldStone = play(paid, dust('dust2'));
    const friend = awaken(oldStone);
    assert.ok(familiarStatus(friend).present);
    assert.equal(familiarStatus(friend).xp, 0);
    const found = replay(firstCache(friend));
    assert.equal(familiarStatus(found).xp, 10);
    assert.equal(familiarStatus(found).rank, 1);
    assert.equal(familiarStatus(found).nextXP, 15);
    assert.ok(!found.free.adventure.familiar);
    assert.equal(Object.hasOwn(found.inventory, 'waterlily'), false);
    assert.equal(found.inventory.dust, paid.inventory.dust + 1);
    assert.equal(found.inventory.rare, 1);
    assert.deepEqual(wallet(found), [60, 5, 45, 1]);
    const ready = replay(connect(found));
    assert.equal(familiarStatus(ready).xp, 15);
    assert.deepEqual(familiarStatus(ready).xpDust, ['dust1']);
    assert.equal(familiarStatus(ready).rank, 2);
    assert.equal(familiarStatus(ready).nextXP, 75);
    assert.deepEqual(wallet(ready), wallet(found));
    const elapsed = tick(ready, ready.nodes.dust1.readyAt);
    const repeat = replay(play(elapsed, dust('dust1'), sell('dust')));
    assert.equal(familiarStatus(repeat).xp, 15);
    assert.deepEqual(familiarStatus(repeat).xpDust, ['dust1']);
    const second = replay(play(repeat, dust('dust2')));
    assert.equal(familiarStatus(second).xp, 20);
    assert.deepEqual(familiarStatus(second).xpDust, ['dust1', 'dust2']);
  }
});

test('Three tier II upgrades use XP as a threshold, spend indicated ingredients and never charge for a future tier', () => {
  const met = meet();
  for (const id of ['sense', 'water', 'garden']) {
    const branch = familiarStatus(met).branches[id];
    assert.deepEqual(branch.tiers.map(row => [row.xp, row.price, row.future]), [
      [0, 0, false], [15, 50, false], [75, 250, true], [250, 850, true], [700, 2500, true],
    ]);
    assert.ok(branch.tiers.slice(2).every(t => !t.available && t.reason.includes('обновлениях')));
    rejects(met, tier(id));
  }
  const ready = connect(earn(earn(earn(met, 4))));
  const walletBefore = wallet(ready);
  const enough = play(tick(ready, Math.max(ready.nodes.herb2.readyAt, ready.nodes.herb3.readyAt,
    ready.nodes.mushroom2.readyAt)), gather('herb2'), gather('herb3'), gather('herb4'), gather('herb5'), gather('mushroom2'));
  const costs = { sense: { herb: 2 }, water: { mushroom: 1 }, garden: { herb: 2 } };
  let upgraded = enough;
  for (const [id, needs] of Object.entries(costs)) {
    assert.deepEqual(familiarStatus(upgraded).branches[id].next.materials, needs);
    rejects(upgraded, { ...tier(id), step: '3' });
    const before = upgraded;
    upgraded = replay(play(before, tier(id)));
    assert.equal(upgraded.coins, before.coins - 50);
    for (const [key, count] of Object.entries(needs)) assert.equal(upgraded.inventory[key], before.inventory[key] - count);
    assert.equal(familiarStatus(upgraded).branches[id].level, 2);
    assert.equal(familiarStatus(upgraded).branches[id].next.level, 3);
    rejects(upgraded, tier(id), { ...tier(id), step: '3' });
  }
  assert.equal(familiarStatus(upgraded).xp, 15);
  assert.deepEqual(wallet(upgraded), [walletBefore[0] - 150, ...walletBefore.slice(1)]);
  assert.equal(upgraded.trailOpen, false);
  assert.equal(upgraded.springOpen, false);
  rejects(upgraded, tier('invalid'), tier('__proto__'));
});

test('Scent II reveals and opens a different cache, once each, without granting currency or resetting the first cache', () => {
  const met = connect(meet());
  rejects(met, discover, cache);
  const eligible = play(met, gather('herb4'), gather('herb5'));
  const upgraded = play(eligible, tier('sense'));
  assert.equal(familiarStatus(upgraded).cache2.canSense, true);
  rejects(upgraded, cache, { ...discover, target: 'fox-cache' });
  const revealed = replay(play(upgraded, discover));
  assert.equal(familiarStatus(revealed).cache2.sensed, true);
  assert.equal(familiarStatus(revealed).cache2.claimed, false);
  assert.deepEqual(revealed.inventory, upgraded.inventory);
  rejects(revealed, discover, { ...cache, target: 'fox-cache' });
  const claimed = replay(play(revealed, cache));
  assert.equal(familiarStatus(claimed).cache2.claimed, true);
  assert.equal(familiarStatus(claimed).xp, 15);
  assert.ok(claimed.free.adventure.claimed && claimed.free.adventure.fox);
  assert.deepEqual(wallet(claimed), wallet(upgraded));
  assert.deepEqual(claimed.inventory, { ...upgraded.inventory, dust: upgraded.inventory.dust + 1,
    resin: upgraded.inventory.resin + 1 });
  rejects(tick(claimed, claimed.now + 86400000), discover, cache, { type: 'FOX_CACHE' });
});

test('Water II needs two valid choices; harvest expires after eight minutes, trade is gated, no recipe bypass', () => {
  const met = connect(earn(earn(meet(), 4)));
  rejects(met, water('free-reeds'), waterPick, buy('waterlily'));
  const upgraded = play(tick(met, met.nodes.mushroom2.readyAt), gather('mushroom2'), tier('water'));
  assert.equal(upgraded.coins, 90);
  const w = familiarStatus(upgraded).water;
  assert.equal(w.step, 0);
  assert.equal(w.canTrial, true);
  assert.equal(w.canHarvest, false);
  assert.equal(freeItems.waterlily.sell, 22);
  rejects(upgraded, water('follow-ripple'), water('stir-silt'), { ...water('free-reeds'), target: 'spring' },
    waterPick, buy('waterlily'), gather(WATER_TARGET), cast('fire', WATER_TARGET));
  const second = replay(play(upgraded, water('free-reeds')));
  assert.equal(familiarStatus(second).water.step, 1);
  rejects(second, water('free-reeds'), water('grab-bud'), waterPick, buy('waterlily'));
  const unlocked = replay(play(second, water('follow-ripple')));
  assert.equal(familiarStatus(unlocked).water.step, 2);
  assert.equal(familiarStatus(unlocked).water.canHarvest, true);
  rejects(unlocked, water('follow-ripple'), gather(WATER_TARGET), { ...waterPick, target: 'fox-cache2' });
  assert.deepEqual(unlocked.inventory, upgraded.inventory);
  assert.deepEqual(wallet(unlocked), wallet(upgraded));
  assert.equal(freeRecipes(unlocked).find(r => r.kind === 'F').unlocked, false);
  assert.equal(freeSource(unlocked, 'frost').locked, true);
  const picked = replay(play(unlocked, waterPick));
  assert.equal(picked.inventory.waterlily, 1);
  assert.ok(picked.gathered.includes(WATER_TARGET));
  assert.equal(familiarStatus(picked).water.nextAt, picked.now + WATER_REFRESH_MS);
  assert.equal(familiarStatus(picked).water.canHarvest, false);
  assert.equal(freeSource(picked, WATER_TARGET).remainingMs, WATER_REFRESH_MS);
  rejects(picked, waterPick, { ...waterPick, now: picked.now + WATER_REFRESH_MS - 1 });
  const sold = replay(play(picked, sell('waterlily')));
  assert.equal(sold.inventory.waterlily, 0);
  assert.equal(sold.coins, picked.coins + WATER_SELL);
  rejects(sold, sell('waterlily'));
  const bought = replay(play(sold, buy('waterlily')));
  assert.equal(bought.coins, sold.coins - 64);
  assert.equal(bought.nodes[WATER_TARGET].readyAt, picked.nodes[WATER_TARGET].readyAt);
  const exact = play(sold, { ...waterPick, now: picked.now + WATER_REFRESH_MS });
  assert.equal(exact.inventory.waterlily, 1);
  const later = replay(play(exact, { ...waterPick, now: exact.now + 86400000 }));
  assert.equal(later.inventory.waterlily, 2, 'Offline time did not farm several flowers');
  assert.equal(familiarStatus(later).xp, 15);
});

test('Garden II shortens the remaining grow time once, honors planting id, and composes with compost without resetting', () => {
  const ready = connect(earn(earn(meet(), 4)));
  const eligible = play(tick(ready, ready.nodes.herb2.readyAt), gather('herb1'), gather('herb2'));
  const upgraded = play(eligible, tier('garden'));
  rejects(upgraded, bless(upgraded));
  const planted = play(upgraded, place, 'PLANT');
  const elapsed = tick(planted, planted.now + 30007);
  const before = familiarStatus(elapsed).garden;
  assert.equal(before.remainingMs, 59993);
  assert.equal(before.savedMs, 11998);
  rejects(elapsed, { ...bless(elapsed), step: String(elapsed.crop.plantedAt + 1) },
    { ...bless(elapsed), target: 'water-pool' });
  const shorter = replay(play(elapsed, bless(elapsed)));
  assert.equal(shorter.crop.readyAt, planted.crop.readyAt - Math.floor(before.remainingMs / 5));
  assert.equal(shorter.crop.plantedAt, planted.crop.plantedAt);
  assert.equal(shorter.crop.blessed, true);
  assert.deepEqual(wallet(shorter), wallet(planted));
  rejects(shorter, bless(shorter), { type: 'FOX_BLESS' }, { ...bless(shorter), now: shorter.now + 1000 });
  const harvested = play(tick(shorter, shorter.crop.readyAt), 'HARVEST');
  assert.equal(harvested.inventory.herb, shorter.inventory.herb + 2);
  const again = play(harvested, 'PLANT');
  assert.ok(!again.crop.blessed);
  rejects(again, bless(shorter));
  const dew = replay(play(again, bless(again)));
  const compost = replay(play(dew, { type: 'GARDEN_UPGRADE', step: '1' }));
  assert.equal(compost.crop.plantedAt, dew.crop.plantedAt);
  assert.equal(compost.crop.blessed, true);
  assert.equal(compost.crop.readyAt, dew.now + Math.ceil((dew.crop.readyAt - dew.now) * 2 / 3));
  rejects(compost, bless(compost));
  const next = play(tick(compost, compost.crop.readyAt), 'HARVEST', 'PLANT');
  assert.equal(next.crop.readyAt - next.now, 60000);
  assert.equal(replay(play(next, bless(next))).crop.readyAt - next.now, 48000);
});
