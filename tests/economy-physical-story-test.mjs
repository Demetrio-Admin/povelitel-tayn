import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { loadState, reduce, SAVE_KEY, saveState } from '../src/economy/state.js';
import { expansionStatus, walkReason } from '../src/economy/expansionProgress.js';
import { sceneTargets } from '../src/economy/expansionWorld.js';
import { storyGreeting } from '../src/economy/firstOrders.js';
import { villageStatus } from '../src/economy/village.js';
import { freeTrial } from '../src/economy/freeEconomy.js';

const fixture = JSON.parse(await readFile(new URL('./fixtures/economy-v06-baseline-49f7b19.json', import.meta.url), 'utf8'));
const starting = JSON.parse(fixture.routes.witch[SAVE_KEY + '.trial7']);
const load = raw => loadState({ getItem: () => JSON.stringify(raw) }, raw.now);
const view = s => expansionStatus(s);
const xp = s => [s.coins, s.xp, s.sapphires, s.orders];
const puzzle = (target, id, choice = 'inspect') => ({ type: 'EXP_PUZZLE', target, id, choice });
const walk = (id, target, choice) => ({ type: 'EXP_WALK', id, target, choice });
const equip = choice => ({ type: 'EXP_EQUIP', id: 'lunar-lens', choice });
const companion = id => ({ type: 'EXP_FAMILIAR', id });

function checkStep(s) {
  const v = view(s);
  if (!v.scene) return;
  const { focus, detail, hint, clue } = v.scenes[v.scene];
  assert.ok(detail && hint && clue);
  if (focus) {
    // A hint must point to a real, visible object on this map, not a walk
    // target that has disappeared or a button in a secondary menu.
    const targets = sceneTargets(v.scene, s, v);
    assert.ok(targets.some(p => p.id === focus), v.scene + ': missing ' + focus);
  }
}
function go(s, ...events) {
  for (const event of events) {
    const r = reduce(s, event);
    assert.ok(r.ok, JSON.stringify(event) + ': ' + r.message);
    s = r.state;
    checkStep(s);
  }
  return s;
}
function no(s, ...events) {
  for (const event of events) {
    const r = reduce(s, event);
    assert.equal(r.ok, false, JSON.stringify(event));
    assert.equal(r.state, s);
    assert.ok(r.message);
  }
}
function resume(s) {
  let saved;
  assert.ok(saveState(s, { setItem: (_, record) => { saved = JSON.parse(record); } }));
  const restored = load(saved);
  assert.deepEqual(restored, s);
  return restored;
}
const open = (where = starting.history.length) => go(load({ ...starting, history: starting.history.slice(0, where) }),
  { type: 'EXPANSION_START' });
const flower = [puzzle('garden', 'mirror-west', '1'), puzzle('garden', 'mirror-east', '3')];
const wheel = [puzzle('mill', 'stone-west', 'bank'), puzzle('mill', 'stone-east', 'bank'),
  puzzle('mill', 'gate-west', 'open'), puzzle('mill', 'gate-center', 'closed'), puzzle('mill', 'gate-east', 'open')];
const lens = [puzzle('chamber', 'mural'), puzzle('chamber', 'record'),
  ...['ember-roots', 'ember-moon', 'ember-tide'].map(id => puzzle('chamber', id, 'fire'))];
const grove = [puzzle('forest', 'root-trace'), puzzle('forest', 'fawn', 'life'), puzzle('forest', 'tree-bramble', 'fire'),
  puzzle('forest', 'tree-stones', 'telekinesis'), puzzle('forest', 'tree-roots', 'veresk'),
  puzzle('forest', 'tree-heart', 'life'), puzzle('forest', 'swamp-trace')];

function school(s, id = 'tk') {
  const spell = id === 'tk' ? 'telekinesis' : 'fire';
  while (freeTrial(s, id).available) {
    s = go(s, { type: 'FREE_TRIAL', spell, choice: freeTrial(s, id).choices.find(a => !a.id.startsWith('miss-')).id });
  }
  return go(s, { type: 'FREE_BUY', id });
}

test('Walking has a source, reward-free round trips and no direct village entrance to nested locations', () => {
  const old = open();
  assert.equal(view(old).lead.target, 'veda-garden');
  assert.match(walkReason(old, 'chamber'), /мельниц/);
  assert.match(walkReason(old, 'swamp'), /лес/);
  no(old, walk('village', 'mill'), walk('village', 'swamp'), walk('village', '__proto__'), walk('village', 'garden', 'fire'));
  let s = go(old, walk('village', 'garden'));
  no(s, walk('village', 'garden'), walk('garden', 'mill'), { type: 'EXP_EXIT' });
  assert.equal(view(s).scenes.garden.focus, 'mirror-west');
  s = go(s, flower[0]);
  assert.equal(view(resume(s)).scenes.garden.focus, 'mirror-west', 'Hint points at the incoming beam, not to the required next mirror');
  assert.doesNotMatch(view(s).scenes.garden.detail, /поверни|левое|правое/i);
  s = go(s, flower[1]);
  assert.equal(view(s).scenes.garden.focus, 'scene-exit');
  assert.equal(view(s).lead.target, 'mill');
  assert.match(storyGreeting(s, 'goran'), /мельниц/);
  no(s, { type: 'EXP_ENTER', target: 'mill' });
  s = go(s, walk('garden', 'village'), walk('village', 'mill'));
  no(s, walk('mill', 'chamber'));
  s = go(s, ...wheel);
  assert.equal(view(s).scenes.mill.focus, 'passage-chamber');
  assert.equal(view(s).lead.target, 'mill');
  assert.match(storyGreeting(s, 'miller'), /Слева от колеса открылась дверь/);
  const atWheel = s;
  s = go(s, walk('mill', 'chamber'), ...lens.slice(0, 3));
  assert.equal(view(s).scenes.chamber.focus, 'record');
  assert.match(view(s).scenes.chamber.controls.find(c => c.id === 'record').reason, /Отражение не может загореться раньше/);
  s = go(s, puzzle('chamber', 'ember-tide', 'fire'));
  assert.equal(view(s).scenes.chamber.focus, 'record', 'A failed riddle does not reveal the correct brazier');
  no(s, walk('chamber', 'village'));
  s = go(resume(s), ...lens.slice(2), walk('chamber', 'mill'), walk('mill', 'village'));
  assert.equal(view(s).lead.target, 'forest-gate');
  no(s, walk('village', 'chamber'), walk('village', 'forest', 'fire'));
  const round = go(s, walk('village', 'mill'), walk('mill', 'chamber'), walk('chamber', 'mill'), walk('mill', 'village'));
  assert.deepEqual(xp(resume(round)), xp(s));
  assert.equal(s.coins, atWheel.coins + 30);
  assert.equal(s.coins, old.coins + 100);
  assert.deepEqual(s.brewing, old.brewing);
  assert.deepEqual(s.crop, old.crop);
});

function throughMill(s) {
  return go(s, walk('village', 'garden'), ...flower, walk('garden', 'village'), walk('village', 'mill'),
    ...wheel, walk('mill', 'chamber'), ...lens, walk('chamber', 'mill'), walk('mill', 'village'));
}

test('The lens is needed to discover the forest, not to walk home; owl rescue and the optional proof are distinct', () => {
  let s = go(school(throughMill(open())), equip('remove'));
  assert.equal(view(s).day, 2);
  assert.match(walkReason(s, 'forest'), /линзу/);
  no(s, walk('village', 'forest', 'telekinesis'));
  s = go(s, equip('equip'));
  assert.equal(walkReason(s, 'forest'), '');
  no(s, walk('village', 'forest', 'fire'), walk('village', 'forest'));
  s = go(s, walk('village', 'forest', 'telekinesis'), ...grove.slice(0, 4));
  assert.match(view(s).scenes.forest.detail, /дуб/i);
  assert.match(view(s).scenes.forest.clue, /Вереск/);
  no(s, grove[4], walk('forest', 'swamp'));
  s = go(s, companion('veresk'), ...grove.slice(4), equip('remove'));
  assert.equal(view(s).scenes.forest.focus, 'passage-swamp');
  assert.equal(view(s).lead.target, 'forest-gate');
  s = go(s, walk('forest', 'swamp'));
  assert.equal(view(s).scenes.swamp.focus, 'herbalist');
  no(s, walk('swamp', 'village'));
  s = go(resume(s), puzzle('swamp', 'herbalist', 'talk'), companion('kapel'),
    puzzle('swamp', 'swamp-water', 'kapel'), companion('veresk'), puzzle('swamp', 'swamp-roots', 'veresk'),
    puzzle('swamp', 'reflect-leaf'), puzzle('swamp', 'reflect-moon'));
  assert.equal(view(s).scenes.swamp.focus, 'herbalist');
  assert.doesNotMatch(view(s).scenes.swamp.clue, /лист.*глаз.*лун/i);
  s = go(s, ...['leaf', 'eye', 'moon'].map(id => puzzle('swamp', 'reflect-' + id)), puzzle('swamp', 'owl', 'rescue'));
  assert.ok(view(s).complete && s.magic.astral === 1);
  assert.equal(view(s).scenes.swamp.focus, 'astral-echo');
  assert.equal(view(s).lead.id, 'swamp');
  assert.ok(!view(s).memories.some(m => m.id === 'astral-echo'));
  const before = xp(s);
  s = go(s, walk('swamp', 'forest'), walk('forest', 'village'));
  no(s, walk('village', 'swamp'));
  s = go(s, walk('village', 'forest'), walk('forest', 'swamp'), puzzle('swamp', 'astral-echo', 'astral'));
  assert.equal(view(s).lead.id, 'north');
  assert.match(view(s).memories.at(-1).text, /Гильдии.*север/);
  no(s, puzzle('swamp', 'astral-echo', 'astral'), puzzle('swamp', 'owl', 'rescue'));
  s = go(s, walk('swamp', 'forest'), walk('forest', 'village'));
  assert.deepEqual(xp(resume(s)), before);
});

test('A player without the fox knows to go to the spring before the flooded crossing; old nested saves can still leave', () => {
  const latest = open(starting.history.findIndex(a => a.type === 'SPRING_START'));
  const e = (target, choice) => ({ type: 'EXP_ENTER', target, choice });
  const oldRoom = go(latest, e('garden'), ...flower, e('mill'), ...wheel, e('chamber'));
  const oldBog = go(school(go(oldRoom, ...lens, { type: 'EXP_EXIT' }), 'fire'), e('forest', 'fire'),
    ...grove, equip('remove'), e('swamp'), puzzle('swamp', 'herbalist', 'talk'));
  for (const [s, from, to] of [[oldRoom, 'chamber', 'mill'], [oldBog, 'swamp', 'forest']]) {
    const restored = load({ ...s, history: s.history.map(({ rules, ...event }) => event) });
    assert.equal(view(restored).scene, from);
    const parent = go(restored, walk(from, to));
    const village = resume(go(parent, walk(to, 'village')));
    assert.deepEqual(xp(village), xp(s));
    if (from === 'swamp') {
      assert.match(view(restored).scenes.swamp.hint, /родник/);
      assert.equal(view(parent).scenes.forest.focus, 'scene-exit');
      assert.equal(view(village).lead.target, 'shrine');
    }
  }
});

test('Miller personal errand cannot restart the waterwheel or prematurely reveal the hidden record', () => {
  const s = open();
  const favour = villageStatus(s, 'miller');
  assert.doesNotMatch(favour.thanks, /Застучало|колесо/);
  assert.match(favour.ask, /зерна/);
  assert.equal(storyGreeting(s, 'scribe'), '');
  const after = throughMill(s);
  assert.match(storyGreeting(after, 'scribe'), /Гильдии/);
  assert.match(storyGreeting(after, 'veda'), /лунный цветок/);
  assert.doesNotMatch(storyGreeting(after, 'miller'), /стоит колесо/);
});
