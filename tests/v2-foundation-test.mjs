#!/usr/bin/env node
/**
 * tests/v2-foundation-test.mjs — основа v2 (этап 0): модули GameState, версия сохранения,
 * миграция старых сохранений, слой действий и ссылки проверки.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameStateStore, SYSTEMS, mixinSystems } from '../src/v2/state/GameState.js';
import { SAVE_KEY, SAVE_VERSION, migrateSave } from '../src/v2/state/save.js';
import { createInitialState } from '../src/v2/state/initialState.js';
import { ACTIONS } from '../src/v2/state/actions.js';
import { PRESETS, applyPreset, parseDevLink, resolveGo } from '../src/v2/dev/devLinks.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

console.log('=== Основа v2: модули, сохранение, действия ===');

test('Модули систем не пересекаются по именам методов', () => {
  class Probe {}
  mixinSystems(Probe, SYSTEMS);
  class Dup { tickClock() {} }
  assert.throws(() => mixinSystems(class X {}, [...SYSTEMS, Dup]), /tickClock/);
});

test('Новое сохранение получает текущую версию', () => {
  const s = createInitialState();
  assert.equal(s.saveVersion, SAVE_VERSION);
});

test('Сохранение прототипа без версии читается и сохраняет прогресс и ID', () => {
  globalThis.localStorage = memoryStorage();
  const old = createInitialState();
  delete old.saveVersion;
  old.coins = 777;
  old.units.fam_badger.unlocked = true;
  old.units.fam_badger.rank = 'green';
  old.worldState.harvestedNodes = { glade_1: { herb_1: true } };
  old.worldState.defeatedGuards = { glade_1: { guard_1: true } };
  old.casesCompleted = ['case_hearth_ember'];
  delete old.shop.traderBoughtToday; // поле, которого не было в ранних сборках
  localStorage.setItem(SAVE_KEY, JSON.stringify(old));
  const gs = new GameStateStore();
  gs.init({ id: 'u1', nickname: 'Т', isGuest: true });
  assert.equal(gs.data.saveVersion, SAVE_VERSION);
  assert.equal(gs.data.coins, 777);
  assert.equal(gs.data.units.fam_badger.rank, 'green');
  assert.deepEqual(gs.data.worldState.harvestedNodes, { glade_1: { herb_1: true } });
  assert.deepEqual(gs.data.worldState.defeatedGuards, { glade_1: { guard_1: true } });
  assert.deepEqual(gs.data.casesCompleted, ['case_hearth_ember']);
  assert.deepEqual(gs.data.shop.traderBoughtToday, {});
  assert.ok(gs.data.units.fam_mirror_lynx, 'новые фамильяры дописаны');
});

test('Сохранение из будущей версии не портится', () => {
  const base = createInitialState();
  assert.equal(migrateSave({ version: '9', saveVersion: SAVE_VERSION + 5 }, base), null);
  assert.equal(migrateSave(null, base), null);
  assert.equal(migrateSave({ foo: 1 }, base), null);
  globalThis.localStorage = memoryStorage();
  const future = JSON.stringify({ version: '9', saveVersion: SAVE_VERSION + 1, coins: 5 });
  localStorage.setItem(SAVE_KEY, future);
  const gs = new GameStateStore();
  gs.init({ id: 'u0' });
  gs.data.coins = 99;
  gs.save();
  assert.equal(localStorage.getItem(SAVE_KEY), future);
});

test('Каждое действие вызывает метод хранилища; RPC существует в схеме сервера', () => {
  const schema = readFileSync(new URL('../supabase/v2/schema.sql', import.meta.url), 'utf8');
  for (const [name, def] of Object.entries(ACTIONS)) {
    assert.equal(typeof def.run, 'function', name);
    if (def.rpc) assert.ok(schema.includes(`function v2.${def.rpc}(`), `${name}: нет v2.${def.rpc} в схеме`);
  }
  globalThis.localStorage = memoryStorage();
  const gs = new GameStateStore();
  gs.init({ id: 'u2' }, { reset: true });
  assert.equal(gs.act('rescue_badger'), true);
  assert.equal(gs.data.units.fam_badger.unlocked, true);
  assert.equal(gs.act('no_such_action').reason, 'unknown_action');
});

test('Пресеты проверки собирают согласованное состояние', () => {
  globalThis.localStorage = memoryStorage();
  for (const id of Object.keys(PRESETS)) {
    const gs = new GameStateStore();
    gs.init({ id: 'u3' }, { reset: true });
    assert.equal(applyPreset(gs, id), true, id);
    assert.equal(gs.data.saveVersion, SAVE_VERSION);
  }
  const gs = new GameStateStore();
  gs.init({ id: 'u4' }, { reset: true });
  applyPreset(gs, 'chapter_end');
  assert.deepEqual([...gs.data.worldState.masteredGlades].sort(), ['glade_1', 'glade_2', 'glade_3', 'glade_4']);
  assert.ok(gs.data.unlockedSpells.includes('spell_ice'));
});

test('Ссылки проверки: разбор адреса и сцены', () => {
  assert.equal(parseDevLink('?foo=1'), null);
  assert.deepEqual(parseDevLink('?preset=after_glade_1&go=glade_2'), { preset: 'after_glade_1', go: 'glade_2' });
  assert.equal(parseDevLink('?preset=nope').preset, null);
  assert.deepEqual(resolveGo('glade_3'), { scene: 'GladeScene', data: { gladeId: 'glade_3' } });
  assert.equal(resolveGo('combat:tower:15').data.floor, 15);
  assert.equal(resolveGo('combat:glade_1:guard_1').data.guardId, 'guard_1');
  assert.equal(resolveGo('mars'), null);
});

console.log(`\n✓ Основа v2: ${passed} проверок пройдено.`);
