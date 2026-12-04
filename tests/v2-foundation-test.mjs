#!/usr/bin/env node
/**
 * tests/v2-foundation-test.mjs — основа v2 (этап 0): модули GameState, версия сохранения,
 * миграция старых сохранений, слой действий и ссылки проверки.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameStateStore, SYSTEMS, mixinSystems } from '../src/v2/state/GameState.js';
import { MIGRATIONS, SAVE_KEY, SAVE_VERSION, migrateSave } from '../src/v2/state/save.js';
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

test('Миграции 0 → 2 сохраняют прогресс и ID', () => {
  const old = createInitialState();
  delete old.saveVersion;
  old.coins = 777;
  old.units.fam_badger.rank = 'green';
  for (const u of Object.values(old.units)) { delete u.level; delete u.xp; }
  let d = JSON.parse(JSON.stringify(old));
  for (const v of [1, 2]) d = MIGRATIONS[v](d, createInitialState()) || d;
  assert.equal(d.coins, 777);
  assert.equal(d.units.fam_badger.rank, 'green');
  assert.equal(d.units.fam_badger.level, 1);
});

test('Этап 5: старое сохранение тестовой v2 сбрасывается, имя и герой остаются, кот скажет строку', () => {
  globalThis.localStorage = memoryStorage();
  const old = createInitialState();
  delete old.saveVersion;
  old.coins = 777;
  old.onboardingStep = 4;
  old.nickname = 'Марфа';
  old.isGuest = false;
  old.heroGender = 'warlock';
  old.units.fam_badger.unlocked = true;
  old.casesCompleted = ['case_hearth_ember'];
  localStorage.setItem(SAVE_KEY, JSON.stringify(old));
  const gs = new GameStateStore();
  gs.init({ id: 'u1', nickname: 'Т', isGuest: true });
  assert.equal(gs.data.saveVersion, SAVE_VERSION);
  assert.equal(gs.data.coins, createInitialState().coins);
  assert.equal(gs.data.onboardingStep, 0);
  assert.deepEqual(gs.data.casesCompleted, []);
  assert.equal(gs.data.nickname, 'Марфа');
  assert.equal(gs.data.heroGender, 'warlock');
  assert.equal(gs.data.story.resetNotice, true);
  assert.equal(SAVE_KEY, 'koldovstvo_v2_save_v1', 'ключ сохранения прежний');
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
