import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyExpansion, expansionFamiliars, expansionSource, expansionStatus, isExpansionAction, newExpansion,
} from '../src/economy/expansionProgress.js';

// Reducer contract tests. Full routes from a real tutorial/save are covered
// separately by the shared state and browser suites.
const EPOCH = Date.UTC(2026, 11, 15, 8);
const enter = (target, choice) => ({ type: 'EXP_ENTER', target, choice });
const exit = target => ({ type: 'EXP_EXIT', target });
const use = (target, id, choice) => ({ type: 'EXP_PUZZLE', target, id, choice });
const gather = (target, id, now) => ({ type: 'EXP_GATHER', target, id, now });
const call = id => ({ type: 'EXP_FAMILIAR', id });
const lens = choice => ({ type: 'EXP_EQUIP', id: 'lunar-lens', choice });
const world = s => s.free.expansion;
const status = s => expansionStatus(s);
const purse = s => [s.coins, s.sapphires, s.xp, s.orders];

function fixture({ fox = true, orders = 1, fire = 1, telekinesis = 1, entered = true, legacy = false } = {}) {
  const s = {
    stage: 'free', now: EPOCH, coins: 60, sapphires: 5, xp: 45, orders,
    magic: { fire, telekinesis }, inventory: { herb: 2, dust: 1, rare: 1 }, nodes: { herb1: { readyAt: EPOCH + 9999 } },
    crop: { plantedAt: EPOCH, readyAt: EPOCH + 70000 },
    brewing: { orderId: 'pot-1', readyAt: EPOCH + 29000 },
    free: { tracked: 'job-P-0', accepted: ['job-P-0'], chapter: { rune: 2, done: ['agafya'] },
      ...(legacy ? {} : { adventure: { fox, claimed: fox, familiar: { levels: { water: 2 } } } }) },
  };
  if (entered && !legacy) s.free.expansion = { ...newExpansion(s), economy: { orders: [1] }, storage: { chest: { rare: 1 } },
    artifacts: { spare: true }, pets: { licensed: {}, bond: { kapel: 15 } } };
  return s;
}

function act(s, e) {
  const state = { ...s, now: e.now ?? s.now };
  const ok = (stage, message, patch) => ({ ok: true, message, state: { ...state, ...patch, stage } });
  const fail = message => ({ ok: false, message, state: s });
  return applyExpansion(state, e, ok, fail);
}
function play(s, ...events) {
  for (const e of events) {
    const snapshot = JSON.stringify(s), r = act(s, e);
    assert.ok(r.ok, JSON.stringify(e) + ' · ' + (s.free?.expansion?.scene ?? 'surface') + ': ' + r.message);
    assert.equal(JSON.stringify(s), snapshot, 'A successful action mutated its input');
    s = r.state;
  }
  return s;
}
function reject(s, ...events) {
  for (const e of events) {
    const snapshot = JSON.stringify(s), r = act(s, e);
    assert.equal(r.ok, false, JSON.stringify(e));
    assert.equal(r.state, s);
    assert.ok(r.message);
    assert.equal(JSON.stringify(s), snapshot, 'A rejected action changed state');
  }
}
const mirror = (id, value) => use('garden', 'mirror-' + id, value);
const stone = (id, value = 'bank') => use('mill', 'stone-' + id, value);
const gate = (id, value) => use('mill', 'gate-' + id, value);
const room = id => use('chamber', id, ['mural', 'record'].includes(id) ? 'inspect' : 'fire');
const forest = (id, spell = 'inspect') => use('forest', id, spell);
const swamp = (id, spell = 'inspect') => use('swamp', id, spell);
const gardenDone = s => play(s, enter('garden'), mirror('west', '1'), mirror('east', '3'));
const millDone = s => play(s, enter('mill'), stone('west'), stone('east'), gate('west', 'open'),
  gate('center', 'closed'), gate('east', 'open'));
const chamberDone = s => play(s, enter('chamber'), room('mural'), room('record'),
  room('ember-roots'), room('ember-moon'), room('ember-tide'));
const baseDone = s => chamberDone(millDone(gardenDone(s)));
const forestEntry = s => enter('forest', s.magic.fire >= 2 ? 'fire' : 'telekinesis');
const beforeTree = s => play(s, forestEntry(s), forest('root-trace'), forest('fawn', 'life'));
const woodDone = s => play(s, forest('tree-stones', 'telekinesis'), forest('tree-bramble', 'fire'), call('veresk'),
  forest('tree-roots', 'veresk'), forest('tree-heart', 'life'), forest('swamp-trace'));

test('Expansion is isolated, starts without changing storage or currency, and navigation alone pays nothing', () => {
  assert.ok(isExpansionAction('EXP_PUZZLE') && !isExpansionAction('FOX_UPGRADE') && !isExpansionAction('ECON_BUY'));
  for (const opts of [{ legacy: true }, { entered: false }]) {
    const p = fixture(opts);
    assert.equal(status(p).enabled, false);
    assert.equal(status(p).day, 0);
    reject(p, enter('garden'), use('garden', 'mirror-west', '1'), call('kapel'), gather('forest', 'forestroot'));
    assert.equal(p.free.expansion, undefined);
  }
  const blocked = fixture({ orders: 0, fox: false });
  assert.ok(!status(blocked).scenes.garden.available);
  assert.equal(expansionFamiliars(blocked).active, null);
  const foxArrived = { ...blocked, free: { ...blocked.free, adventure: { fox: true, claimed: false } } };
  assert.equal(expansionFamiliars(foxArrived).active, 'kapel', 'First fox is active in an already opened expansion');
  reject(blocked, enter('garden'));
  const p = fixture();
  reject(p, enter('swamp'), enter('mill'), enter('bog'), exit(), enter('__proto__'));
  const scene = play(p, enter('garden'));
  assert.equal(status(scene).scene, 'garden');
  reject(scene, enter('garden'), exit('mill'), call('veresk'), call('salamander'));
  const out = play(scene, exit('garden'));
  assert.equal(status(out).scene, null);
  assert.deepEqual(purse(out), purse(p));
  assert.deepEqual(out.inventory, p.inventory);
  for (const key of ['crop', 'brewing', 'nodes']) assert.deepEqual(out[key], p[key]);
  for (const key of ['economy', 'storage', 'pets', 'artifacts']) assert.deepEqual(world(out)[key], world(p)[key]);
  for (const key of ['adventure', 'accepted', 'tracked', 'chapter']) assert.deepEqual(out.free[key], p.free[key]);
});

test('Garden has two independently adjustable mirrors; only the correct pair revives the flower', () => {
  const p = fixture(), scene = play(p, enter('garden'));
  reject(p, mirror('west', '1'));
  reject(scene, mirror('west', '0'), mirror('west', '9'), mirror('north', '1'), enter('mill'));
  const turned = play(scene, mirror('west', '1'), mirror('west', 'turn'), mirror('east', '3'));
  assert.deepEqual(world(turned).garden.mirrors, { west: 2, east: 3 });
  assert.deepEqual(purse(turned), purse(scene));
  assert.ok(!status(turned).scenes.mill.available);
  const solved = play(turned, mirror('west', '1'));
  assert.ok(status(solved).scenes.garden.done && status(solved).scenes.mill.available);
  assert.deepEqual(purse(solved), [85, 5, 55, 1]);
  assert.equal(solved.inventory.seedLunarflower, 1);
  assert.equal(status(solved).scenes.garden.controls.find(t => t.id === 'mirror-east').value, '3');
  reject(solved, mirror('east', 'turn'), mirror('west', 'turn'));
});

test('Mill restores two side channels, with reversible stones and middle bypass shut', () => {
  const p = gardenDone(fixture());
  const scene = play(p, enter('mill'));
  const work = play(scene, stone('west'), stone('west', 'channel'), gate('east', 'turn'),
    gate('west', 'open'), stone('east'), stone('west'));
  assert.deepEqual(world(work).mill.stones, { west: 'bank', east: 'bank' });
  assert.equal(world(work).mill.gates.center, 'open');
  assert.deepEqual(purse(work), purse(scene));
  reject(work, enter('chamber'), stone('east', 'far'), gate('east', 'open'));
  const solved = play(work, gate('center', 'closed'));
  assert.deepEqual(purse(solved), [130, 5, 70, 1]);
  assert.ok(status(solved).scenes.mill.done && status(solved).scenes.chamber.available);
  assert.deepEqual(solved.inventory, work.inventory);
  reject(solved, gate('center', 'turn'), stone('west', 'channel'));
});

test('Two chamber clues precede an ordered fire puzzle: mistakes reset fire, not the player or the reward', () => {
  const p = millDone(gardenDone(fixture()));
  const scene = play(p, enter('chamber'));
  reject(scene, room('ember-roots'), lens('equip'), enter('forest'));
  const read = play(scene, room('record'));
  reject(read, room('ember-roots'), room('record'));
  const both = play(read, room('mural'));
  reject(both, room('ember-moon'));
  const wrong = play(both, room('ember-roots'), room('ember-tide'));
  assert.deepEqual(world(wrong).chamber.braziers, []);
  assert.deepEqual(purse(wrong), purse(both));
  assert.equal(status(wrong).lens.owned, false);
  const found = play(wrong, room('ember-roots'), room('ember-moon'), room('ember-tide'));
  assert.deepEqual(status(found).lens, { owned: true, equipped: true });
  assert.deepEqual(purse(found), [160, 5, 90, 1]);
  assert.equal(status(found).day, 1);
  reject(found, enter('forest'), room('ember-tide'), lens('equip'));
  for (const strong of [{ fire: 2, telekinesis: 1 }, { fire: 1, telekinesis: 2 }]) {
    const qualified = { ...found, magic: strong };
    reject(qualified, enter('forest'), enter('forest', strong.fire >= 2 ? 'telekinesis' : 'fire'));
    const next = play(qualified, forestEntry(qualified));
    assert.equal(status(next).day, 2);
    assert.equal(status(next).scene, 'forest');
    assert.ok(world(next).forest.entered);
    assert.equal(status(next).scenes.forest.route, strong.fire >= 2 ? 'fire' : 'telekinesis');
    assert.equal(status(play(next, exit('forest'), enter('forest'))).scene, 'forest');
  }
});

test('Lens and the newly introduced magic are actually used; Veresk and Life I are once-only, not auto-work', () => {
  const p = baseDone(fixture({ fire: 2 }));
  const scene = play(p, forestEntry(p), lens('remove'));
  reject(scene, forest('root-trace'), forest('fawn', 'life'), call('veresk'));
  const clearedFirst = play(scene, forest('tree-stones', 'telekinesis'), forest('tree-bramble', 'fire'));
  assert.equal(clearedFirst.free.expansion.forest.veresk, false);
  assert.ok(clearedFirst.free.expansion.forest.stones && clearedFirst.free.expansion.forest.bramble);
  const clue = play(scene, lens('equip'), forest('root-trace'));
  assert.equal(status(clue).magic.life, 0);
  assert.equal(status(clue).familiar.owned.veresk, false);
  const rescued = play(clue, forest('fawn', 'life'));
  assert.equal(rescued.magic.life, 1);
  assert.equal(status(rescued).magic.astral, 0);
  assert.ok(status(rescued).familiar.owned.veresk);
  assert.equal(status(rescued).familiar.active, 'kapel');
  reject(rescued, forest('fawn', 'life'), forest('tree-heart', 'life'), forest('swamp-trace'),
    forest('tree-roots', 'veresk'), enter('swamp'), gather('forest', 'pollen'));
  const cut = play(rescued, forest('tree-bramble', 'fire'), forest('tree-stones', 'telekinesis'));
  reject(cut, forest('tree-roots', 'veresk'));
  const withDeer = play(cut, call('veresk'), forest('tree-roots', 'veresk'), forest('tree-heart', 'life'));
  assert.equal(status(withDeer).familiar.active, 'veresk');
  assert.ok(world(withDeer).forest.restored);
  assert.ok(expansionSource(withDeer, 'treesap').ready);
  assert.ok(!status(withDeer).scenes.swamp.available);
  reject(withDeer, forest('tree-heart', 'life'), forest('tree-roots', 'veresk'));
  const done = play(withDeer, forest('swamp-trace'));
  assert.ok(status(done).scenes.forest.done && status(done).scenes.swamp.available);
  assert.equal(status(done).day, 3);
  assert.deepEqual(purse(done), [260, 5, 140, 1]);
  reject(done, forest('swamp-trace'));
});

test('Manual regional gathering preserves ordinary nodes and has a replayable respawn, not offline farming', () => {
  const p = beforeTree(baseDone(fixture({ telekinesis: 2 })));
  const before = expansionSource(p, 'forestroot');
  assert.ok(before.ready);
  reject(p, gather('forest', 'treesap'), gather('forest', 'astraldust'), gather('swamp', 'marshreed'));
  const picked = play(p, gather('forest', 'forestroot'));
  assert.equal(picked.inventory.forestroot, 1);
  assert.equal(expansionSource(picked, 'forestroot').remainingMs, before.interval);
  assert.deepEqual(picked.nodes, p.nodes);
  assert.deepEqual(purse(picked), purse(p));
  reject(picked, gather('forest', 'forestroot'), gather('forest', 'forestroot', p.now + before.interval - 1));
  const out = play(picked, exit('forest'));
  reject(out, gather('forest', 'forestroot', p.now + before.interval));
  const again = play(out, enter('forest'), gather('forest', 'forestroot', p.now + 86400000));
  assert.equal(again.inventory.forestroot, 2);
  assert.equal(world(again).nodes.forestroot, again.now + before.interval);
});

test('Swamp combines one active companion at a time; the final owl rescues and grants Astral I only once', () => {
  const p = woodDone(beforeTree(baseDone(fixture({ fire: 2 }))));
  const s = play(p, enter('swamp'));
  reject(s, swamp('swamp-water', 'kapel'), swamp('swamp-roots', 'veresk'), swamp('owl', 'rescue'),
    gather('swamp', 'astraldust'), call('owl'), call('dragon'));
  const water = play(s, call('kapel'), swamp('swamp-water', 'kapel'));
  reject(water, swamp('swamp-roots', 'veresk'), swamp('reflect-leaf'));
  assert.ok(expansionSource(water, 'marshreed').ready && !expansionSource(water, 'mistflower').ready);
  const bridge = play(water, call('veresk'), swamp('swamp-roots', 'veresk'), swamp('herbalist', 'talk'));
  assert.ok(expansionSource(bridge, 'mistflower').ready);
  assert.equal(status(bridge).magic.astral, 0);
  reject(bridge, swamp('reflect-moon'), swamp('owl', 'rescue'), swamp('astral-echo', 'astral'));
  const loose = play(bridge, swamp('reflect-leaf'), swamp('reflect-moon'));
  assert.deepEqual(world(loose).swamp.reflections, []);
  assert.deepEqual(purse(loose), purse(bridge));
  const reflected = play(loose, swamp('reflect-leaf'), swamp('reflect-eye'), swamp('reflect-moon'));
  assert.ok(world(reflected).swamp.reflected);
  assert.equal(status(reflected).magic.astral, 0);
  assert.equal(status(reflected).familiar.owned.owl, false);
  const end = play(reflected, swamp('owl', 'rescue'));
  assert.ok(status(end).complete && status(end).familiar.owned.owl);
  assert.equal(status(end).magic.astral, 1);
  assert.deepEqual(purse(end), [380, 5, 195, 1]);
  reject(end, swamp('owl', 'rescue'), swamp('swamp-water', 'kapel'), swamp('reflect-eye'));
  const echo = play(end, swamp('astral-echo', 'astral'));
  assert.ok(world(echo).swamp.echo);
  assert.deepEqual(purse(echo), purse(end));
  assert.deepEqual(echo.inventory, end.inventory);
  reject(echo, swamp('astral-echo', 'astral'));
  const toured = play(echo, call('owl'), gather('swamp', 'astraldust'), exit('swamp'), enter('garden'));
  assert.equal(status(toured).familiar.active, 'owl');
  assert.equal(toured.inventory.astraldust, 1);
  assert.deepEqual(purse(toured), purse(end));
});
