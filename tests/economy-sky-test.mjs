import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSkyClock, skyAt } from '../src/economy/sky.js';

const minute = 60_000;
const day = 24 * minute;

test('The four labels, sun and moon follow the existing game clock, including exact boundaries', () => {
  for (const [at, phase, label] of [[0,'morning','Утро'], [4,'day','День'], [14,'evening','Вечер'], [18,'night','Ночь']]) {
    const sky = skyAt(at * minute);
    assert.equal(sky.phase, phase);
    assert.equal(sky.label, label);
    assert.equal(sky.moon, phase === 'night');
    assert.notEqual(skyAt(day + at * minute - 1).phase, phase);
    assert.deepEqual(skyAt(500 * day + at * minute), sky);
  }
  assert.deepEqual(skyAt(-1), skyAt(0));
});

test('Each orb goes left to right with its highest point at mid-course and no backwards leg', () => {
  for (const [begin, end] of [[0,18],[18,24]]) {
    let last = -1;
    for (let t = begin * minute; t < end * minute; t += 1_000) {
      const {x,y} = skyAt(t);
      assert.ok(x > last && x <= 1);
      assert.ok(y >= .41 && y <= .59);
      last = x;
    }
    assert.equal(skyAt(begin * minute).x, 0);
    assert.ok(last > .995);
    const apex = skyAt((begin + end) / 2 * minute);
    assert.equal(apex.x, .5);
    assert.ok(apex.y < skyAt(begin * minute).y);
  }
});

test('Midday keeps the original art, night is gentler indoors, and brightening crosses dawn smoothly', () => {
  assert.equal(skyAt(9 * minute).tone, null);
  const alpha = rgba => Number(rgba.split(',').at(-1).slice(0,-1));
  const { indoor, outdoor } = skyAt(21 * minute).tone;
  assert.ok(alpha(outdoor) > alpha(indoor) && alpha(indoor) > 0);
  assert.deepEqual(skyAt(day-1).tone, skyAt(0).tone);
});

test('Pre-rescue dawn, resuming from the ledger and a new playthrough do not mutate a save', async () => {
  const state = JSON.parse(await readFile(new URL('./fixtures/economy-estate-6a6898e.json', import.meta.url), 'utf8'));
  const original = JSON.stringify(state);
  const epoch = state.history.find(e => e.type === 'EXPANSION_START').now;
  const orb = () => ({classList:{toggle(){}},style:{}});
  const ribbon = { dataset:{}, querySelector:orb };
  const read = createSkyClock(ribbon);
  assert.equal(read({}, epoch + 19 * minute).label, 'Утро');
  assert.equal(read(state, epoch + 19 * minute).label, 'Ночь');
  assert.equal(ribbon.dataset.phase, 'night');
  assert.deepEqual(createSkyClock(ribbon)(state, state.now), skyAt(state.now - epoch));
  assert.equal(read({}, epoch + 20 * minute).x, 0);
  const later = {free:state.free,history:[{type:'EXPANSION_START', now:epoch + 20 * minute}]};
  assert.equal(read(later, epoch + 20 * minute).x, 0);
  assert.equal(JSON.stringify(state), original);
});
