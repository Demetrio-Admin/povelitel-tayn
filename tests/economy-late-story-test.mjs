// Real trial7 ledger at the end of day three, without a test-currency grant.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { loadState, reduce, saveState } from '../src/economy/state.js';
import { expansionStatus, expansionSource, walkReason } from '../src/economy/expansionProgress.js';
import { expansionPetStatus } from '../src/economy/expansionFamiliars.js';
import { lateState } from '../src/economy/lateProgress.js';

const fixture = JSON.parse(await readFile(new URL('./fixtures/economy-estate-6a6898e.json', import.meta.url), 'utf8'));
const owl = JSON.parse(await readFile(new URL('./fixtures/economy-owl-7d7a535.json', import.meta.url), 'utf8'));
const load = raw => loadState({ getItem: () => JSON.stringify(raw) }, raw.now);
const replay = s => {
  let payload;
  assert.ok(saveState(s, { setItem: (_, value) => { payload = JSON.parse(value); } }));
  const restored = load(payload);
  assert.deepEqual(restored, s, 'Replaying the ledger changed game state');
  return restored;
};
const exp = s => s.free.expansion;
const view = s => expansionStatus(s);
const cash = s => [s.coins, s.sapphires, s.xp];
const walk = (id, target) => ({ type: 'EXP_WALK', id, target });
const pet = id => ({ type: 'EXP_FAMILIAR', id });
const gather = (target, id) => ({ type: 'EXP_GATHER', target, id });
const puzzle = target => (id, choice = 'inspect') => ({ type: 'EXP_PUZZLE', target, id, choice });
const road = puzzle('road'), station = puzzle('station'), town = puzzle('town');
const ability = (id, step) => ({ type: 'PET_ABILITY', target: 'kryazh', id, step });
const upgrade = id => ({ type: 'PET_UPGRADE', target: 'kryazh', id, step: '2' });
const use = (start, ...actions) => {
  let s = start;
  for (const a of actions) {
    const before = JSON.stringify(s);
    const r = reduce(s, a);
    assert.ok(r.ok, JSON.stringify(a) + ': ' + r.message);
    assert.equal(JSON.stringify(s), before, 'Modified pre-action state: ' + a.id);
    s = r.state;
    const v = view(s);
    if (['road', 'station', 'town'].includes(v.scene)) {
      const current = v.scenes[v.scene];
      assert.ok(current.focus && current.detail && current.hint && current.clue);
      assert.ok(current.controls.some(c => c.id === current.focus) || ['scene-exit', 'passage-station', 'passage-town'].includes(current.focus),
        'Guide points at missing object: ' + current.focus);
    }
  }
  return s;
};
const reject = (s, ...actions) => {
  for (const a of actions) {
    const before = JSON.stringify(s);
    const r = reduce(s, a);
    assert.equal(r.ok, false, JSON.stringify(a));
    assert.ok(r.message);
    assert.equal(r.state, s);
    assert.equal(JSON.stringify(s), before);
  }
};
const gate = walk('village', 'road'), toStation = walk('road', 'station'), toTown = walk('road', 'town');
const roots = road('bridge-roots', 'life'), track = road('wheel-track', 'astral');
const turn = name => road('waystone-' + name, 'turn');
const points = [turn('bridge'), turn('pine'), turn('pine'), turn('pine'), turn('inn'), turn('inn')];
const seal = road('road-seal', 'astral');
const first = [road('innkeeper', 'talk'), pet('veresk'), roots, pet('owl'), track];
const crossing = [...first, ...points, road('driver', 'talk'), seal];
const sides = ['west', 'center', 'east'];
const samples = sides.map(k => station('sample-' + k, 'life'));
const valves = sides.map(k => station('valve-' + k, 'turn'));
const mechanic = station('workshop', 'talk');
const repairs = [station('keeper', 'talk'), ...samples, ...valves, station('dispatch'), mechanic];
const trial = station('kryazh', 'ritual'), lever = station('kryazh-lock', 'turn');
const meet = [town('fair-driver', 'talk'), town('vial', 'astral'), town('fair-stall', 'place')];
const cart = town('fair-cart', 'place'), brake = town('balance-lock', 'turn');
const finale = [town('fair-lantern', 'place'), town('apothecary', 'talk'), town('council')];

test('The north road is a physical, free route after the owl, with or without the optional echo', () => {
  const events = fixture.history;
  const before = load({ ...fixture, history: events.slice(0, events.findIndex(e => e.id === 'owl' && e.choice === 'rescue')) });
  assert.equal(view(before).scenes.road.available, false);
  const village = use(before, walk('swamp', 'forest'), walk('forest', 'village'));
  assert.match(walkReason(village, 'road'), /сову/);
  reject(village, gate);
  const withoutEcho = load({ ...fixture, history: events.filter(a => a.id !== 'astral-echo') });
  assert.ok(exp(withoutEcho).swamp.owl && !exp(withoutEcho).swamp.echo);
  for (const s of [withoutEcho, load(fixture)]) {
    assert.equal(exp(s).late, undefined);
    assert.equal(view(s).lead.target, 'late-shop');
    assert.equal(view(s).scenes.road.available, true);
    reject(s, { type: 'EXP_ENTER', target: 'road' }, walk('village', 'station'), walk('village', 'town'), pet('kryazh'), pet('trill'));
    const at = use(s, gate);
    assert.equal(view(at).day, 4);
    assert.equal(view(at).scenes.road.focus, 'innkeeper');
    assert.deepEqual(cash(at), cash(s));
    reject(at, toTown, toStation, gate, { type:'EXP_EXIT' }, track, station('keeper', 'talk'), roots);
    const back = replay(use(at, walk('road', 'village')));
    assert.equal(view(back).lead.target, 'trade-road');
    assert.deepEqual(cash(back), cash(s));
  }
});

test('Road binds the right familiars, the reversible three lanterns and Astral II to a single rescue', () => {
  let s = use(load(fixture), gate, first[0]);
  reject(s, roots, pet('trill'), turn('inn'), seal);
  s = use(s, pet('veresk'), roots);
  reject(s, track, roots, turn('bridge'), road('driver', 'talk'));
  s = use(s, pet('owl'), track);
  reject(s, road('waystone-pine', '3'), seal, toStation, road('waystone-bridge', 'inspect'));
  const turnBack = use(s, ...Array(4).fill(turn('pine')));
  assert.deepEqual(lateState(turnBack), lateState(s));
  assert.deepEqual(cash(turnBack), cash(s));
  const lit = replay(use(turnBack, ...points));
  assert.ok(lateState(lit).road.lit);
  assert.equal(lit.magic.astral, 1);
  reject(lit, seal, toStation, ...points);
  const found = use(lit, road('driver', 'talk'));
  reject({ ...found, xp: 179 }, seal);
  const solved = replay(use(found, seal));
  assert.equal(solved.magic.astral, 2);
  assert.equal(view(solved).day, 5);
  assert.equal(view(solved).scenes.road.focus, 'passage-station');
  assert.equal(solved.coins - fixture.coins, 145);
  reject(solved, seal, toTown, road('driver', 'talk'));
  const niche = puzzle('chamber')('astral-niche', 'astral');
  const room = [walk('village', 'mill'), walk('mill', 'chamber')];
  reject(use(load(fixture), ...room), niche);
  const visited = replay(use(solved, walk('road', 'village'), ...room, niche));
  assert.equal(visited.inventory.astraldust, solved.inventory.astraldust + 1);
  reject(visited, niche);
});

test('Station tests three distinct flows, reversible mistakes and a fresh order before the blueprint', () => {
  const s = use(load(fixture), gate, ...crossing, toStation);
  reject(s, ...samples, ...valves, station('dispatch'), mechanic, trial, walk('station', 'town'), walk('station', 'village'));
  const t = use(s, repairs[0], samples[1], samples[0]);
  reject(t, samples[0], ...valves);
  const ready = replay(use(t, samples[2]));
  assert.deepEqual(lateState(ready).station.samples, { west: 'feed', center: 'clear', east: 'drain' });
  const wrong = use(ready, valves[1], valves[1]);
  assert.deepEqual(cash(wrong), cash(ready));
  assert.deepEqual(lateState(wrong), lateState(ready));
  const stopped = use(wrong, valves[2], valves[1], valves[0]);
  assert.equal(view(stopped).day, 6);
  assert.ok(lateState(stopped).station.stopped);
  reject(stopped, ...valves, mechanic, trial);
  const decoded = use(stopped, station('dispatch'));
  assert.ok(view(decoded).memories.at(-1).text.includes('Только я ей запирал'));
  const end = replay(use(decoded, mechanic));
  assert.equal(view(end).day, 7);
  assert.ok(view(end).scenes.town.available && !view(end).familiar.owned.kryazh);
  reject(end, station('dispatch'), mechanic, lever, pet('kryazh'));
});

test('The fair can be finished without a shop, premium, companion buy, or even one starting coin', () => {
  for (const coins of [0, fixture.coins]) {
    const s = { ...load(fixture), coins };
    const stationEnd = use(s, gate, ...crossing, toStation, ...repairs);
    const city = use(stationEnd, walk('station','road'), toTown);
    reject(city, ...finale, brake, cart, town('trill'), walk('town','station'));
    const clue = use(city, ...meet);
    assert.equal(view(clue).day, 8);
    reject(clue, brake, town('vial','astral'), ...finale);
    const mother = use(clue, cart, finale[0]);
    assert.equal(view(mother).day, 9);
    reject(mother, cart, brake, finale[0], finale[2], town('trill'));
    const done = use(mother, finale[1], finale[2], town('trill'));
    assert.equal(view(done).day, 10);
    assert.equal(done.coins - coins, 630);
    assert.equal(done.sapphires - s.sapphires, 100);
    assert.ok(view(done).lateComplete && lateState(done).town.trill);
    assert.ok(!view(done).familiar.owned.trill && !view(done).familiar.owned.kryazh);
    reject(done, ...meet, cart, brake, ...finale, town('trill'), pet('trill'), pet('kryazh'));
    const back = use(done, walk('town', 'road'), walk('road', 'village'), gate, toStation, walk('station','road'), toTown);
    assert.deepEqual(cash(back), cash(done));
    if (coins) {
      replay(back);
      // A stale local projection cannot rewind completed story flags and grant money twice.
      const edited = structuredClone(back);
      edited.coins += 999;
      edited.sapphires += 999;
      edited.free.expansion.late.town.done = false;
      assert.deepEqual(load(edited), back);
    }
  }
});

test('Road, station and fair clues identify evidence, not a required switch or sequence', () => {
  const atRoad = use(load(fixture), gate, ...first);
  const roadClue = view(atRoad).scenes.road;
  assert.equal(roadClue.focus, 'coachman');
  assert.doesNotMatch(roadClue.detail + roadClue.hint + roadClue.clue, /восток|запад|юг|поверни/i);
  const talked = use(atRoad, road('coachman', 'talk'));
  assert.match(view(talked).memories.find(m => m.id === 'coachman').text, /первую полоску/);
  const roadEnd = use(talked, ...points, road('driver', 'talk'), seal, toStation, repairs[0], ...samples.toReversed());
  const stationClue = view(roadEnd).scenes.station;
  assert.equal(stationClue.focus, 'sample-center');
  assert.doesNotMatch(stationClue.detail + stationClue.hint + stationClue.clue, /открой|закрой/i);
  assert.equal(view(roadEnd).memories.filter(m => m.id.startsWith('sample-')).length, 3);
  const fair = use(roadEnd, ...valves, station('dispatch'), mechanic, walk('station','road'), toTown, ...meet.slice(0, 2));
  assert.equal(view(fair).scenes.town.focus, 'neighbor');
  assert.doesNotMatch(view(fair).scenes.town.detail, /поставь|передвинь|разверни/i);
  const reversed = use(fair, cart, ...meet.slice(2));
  const ordered = use(fair, ...meet.slice(2), cart);
  assert.deepEqual(lateState(reversed).town, lateState(ordered).town);
  assert.deepEqual(cash(reversed), cash(ordered));
  reject(use(fair, cart), finale[0]);
  const done = replay(use(reversed, ...finale));
  assert.ok(view(done).lateComplete);
  assert.deepEqual(cash(done), cash(use(ordered, ...finale)));
});

test('Kryazh requires trial, coins and both plants. Signing does not displace the active companion; his brake is optional', () => {
  const mint = gather('road', 'mistmint'), root = gather('forest', 'forestroot');
  const prepared = use(load(fixture), walk('village','forest'), root, walk('forest','village'), gate, mint);
  reject(prepared, mint, root);
  assert.equal(expansionSource(prepared, 'mistmint').remainingMs, 300000);
  const ready = replay(use(prepared, ...crossing, toStation, ...repairs, trial, lever));
  assert.equal(lateState(ready).station.trial, 'ready');
  assert.equal(view(ready).familiar.owned.kryazh, false);
  reject(ready, lever, pet('kryazh'), {type:'PET_DEMO',id:'kryazh'});
  reject({ ...ready, coins: 219 }, trial);
  for (const key of ['mistmint','forestroot']) reject({ ...ready, inventory: { ...ready.inventory, [key]:0 } }, trial);
  const signed = replay(use(ready, trial));
  assert.equal(signed.coins, ready.coins - 220);
  assert.equal(view(signed).familiar.active, 'owl');
  for (const key of ['mistmint','forestroot']) assert.equal(signed.inventory[key],ready.inventory[key]-1);
  reject(signed, trial, lever, ability('cache','cache'));
  const helped = use(signed, pet('kryazh'), ability('cache','cache'));
  assert.equal(helped.inventory.dust, signed.inventory.dust + 1);
  reject(helped, ability('cache','cache'));
  const route = use(helped, walk('station','road'));
  const bond = expansionPetStatus(route, 'kryazh');
  assert.ok(bond.xp >= 15);
  assert.deepEqual(Object.keys(bond.branches), ['strength','patience','cache']);
  const day = use(route, toTown, ...meet, brake);
  assert.ok(lateState(day).town.brake && lateState(day).town.cart);
  reject(day, cart, brake);
  const final = replay(use(day,...finale, pet('owl'), pet('kryazh')));
  assert.equal(final.coins - fixture.coins, 630-220);
  assert.equal(final.sapphires - fixture.sapphires, 100);
  const mintAt = exp(final).nodes.mistmint;
  const again = use(final, walk('town','road'), { ...mint, now: mintAt }, upgrade('patience'));
  const until = exp(again).nodes.mistmint, time = ability('patience', String(until));
  assert.equal(until - again.now, 300000);
  const watered = replay(use(again, time));
  assert.equal(exp(watered).nodes.mistmint - watered.now, 180000);
  reject(watered, time, ability('patience',String(exp(watered).nodes.mistmint)));
});

test('A full bag does not consume the mint or block the main story; lamps illuminate extra points without solving them', () => {
  const road = use(load(fixture), gate), mint = gather('road','mistmint');
  const full = { ...road, inventory: { ...road.inventory, herb:50 } };
  reject(full, mint);
  assert.ok(expansionSource(full,'mistmint').ready);
  const onSite = use(full, ...crossing, toStation, repairs[0]);
  const normal = view(onSite).scenes.station;
  assert.equal(normal.focus, 'sample-west');
  assert.deepEqual(normal.lights, []);
  for (const [lamp, count] of [['waylamp',1], ['moonlamp',2]]) {
    const trade = { slots: { research: lamp }, tiers: { [lamp]:1 } };
    const preview = view({ ...onSite, free: { ...onSite.free, expansion: { ...exp(onSite), trade } } });
    assert.equal(preview.scenes.station.lights.length, count);
    assert.equal(preview.scenes.station.focus, normal.focus);
    assert.deepEqual(preview.late, lateState(onSite));
  }
});

test('A second trial7 save keeps the shop, lamp, lens and cleared story gates in sync', () => {
  const opening = { type: 'TRADE_OPEN' };
  const buy = id => ({ type: 'TRADE_BUY', id });
  const lamp = { type: 'TRADE_EQUIP', id: 'waylamp', choice: 'equip' };
  const lens = { type: 'EXP_EQUIP', id: 'lunar-lens', choice: 'equip' };
  const base = load(owl);
  assert.equal(base.hero, 'witch');
  const start = use(base, opening);
  assert.equal(view(start).day, 4);
  assert.equal(view(start).lead.target, 'trade-road');
  assert.equal(base.coins, start.coins);
  reject(start, opening, buy('waylamp'), buy('mechanic'), buy('still'), buy('stall'));
  const back = replay(use(start, gate, ...crossing, walk('road','village')));
  assert.equal(view(back).day, 5);
  reject(back, buy('mechanic'), buy('still'), buy('stall'));
  const equipped = use(back, buy('waylamp'), lamp);
  assert.equal(equipped.coins, back.coins-120);
  assert.equal(exp(equipped).lens.equipped, false);
  assert.equal(exp(equipped).trade.slots.research, 'waylamp');
  const tested = replay(use(equipped, gate, toStation, repairs[0]));
  assert.equal(view(tested).scenes.station.lights.length, 1);
  const switched = replay(use(tested, lens));
  assert.equal(exp(switched).trade.slots.research, 'lunar-lens');
  assert.equal(exp(switched).lens.equipped, true);
  assert.deepEqual(view(switched).scenes.station.lights, []);
  const blueprint = replay(use(switched, ...repairs.slice(1), walk('station','road'), walk('road','village')));
  assert.equal(view(blueprint).day, 7);
  assert.equal(blueprint.coins-base.coins, 330-120);
  const hired = use(blueprint, buy('mechanic'));
  assert.equal(hired.coins, blueprint.coins-260);
  assert.equal(exp(hired).trade.owned.mechanic, true);
  reject(hired, buy('mechanic'), buy('stall'));
  const finaleRoute = use(hired, gate, toTown, ...meet, cart, ...finale, walk('town','road'), walk('road','village'));
  const closed = replay(use(finaleRoute, buy('stall')));
  assert.equal(closed.coins - base.coins, 630-120-260-210);
  assert.equal(closed.sapphires - base.sapphires, 100);
  assert.equal(view(closed).lateComplete, true);
});

