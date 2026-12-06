#!/usr/bin/env node
/**
 * tests/next-combat-test.mjs — новая версия, этап 1: бой прототипа в мире основной игры.
 * Каждый враг мира ведёт в бой группой кошмаров прототипа; бой доигрывается движком; итог записывается в мир
 * (враг побеждён, событие, путь) и в отряд (монеты, пыль, опыт). Сохранение этапа 0 становится полем world.
 */
import assert from 'node:assert/strict';
import { GameStateStore } from '../src/next/game/GameState.js';
import { migrateSave, SAVE_KEY } from '../src/next/game/save.js';
import { createInitialState } from '../src/next/game/initialState.js';
import { GameState } from '../src/next/state/GameState.js';
import { ENEMIES } from '../src/next/config/balance.enemies.js';
import { ENEMY_SPAWNS } from '../src/next/config/world.layout.js';
import { ENEMY_GROUPS, encounterMeta, applyWorldVictory } from '../src/next/combat/worldCombat.js';
import { simulateCombat } from '../engine/combatSim.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };
function memStorage() { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }
// этап 8: новая игра начинается с пустым отрядом — Барсук встаёт в него у крыльца (rescue_badger), до первого боя
const fresh = () => { const gs = new GameStateStore(); gs.init(null, { reset: true }); gs.act('rescue_badger'); return gs; };

console.log('=== Новая версия, этап 1: бой прототипа ===');

test('Каждый вид врага первой версии ведёт в бой группой кошмаров прототипа', () => {
  const gs = fresh();
  for (const type of Object.keys(ENEMIES)) {
    assert.ok(ENEMY_GROUPS[type], `нет группы для ${type}`);
    for (const id of ENEMY_GROUPS[type].enemies) assert.ok(gs.cfg.enemies[id], `${type}: неизвестный кошмар ${id}`);
    const meta = encounterMeta(type, 'spawn_x');
    assert.equal(meta.mode, 'world');
    assert.equal(meta.enemyLevel, ENEMIES[type].level);
    assert.ok(gs.usesDecisions(meta), 'бой с решениями: «Сборы», карты паузы, «Чары»');
    const info = gs.prepInfo(meta);
    assert.ok(info.enemies.length >= 1 && info.recommended > 0, `${type}: «Сборы» показывают врагов и силу`);
  }
});

test('Все враги, расставленные в мире, известны таблице (кошмары края главы 1 идут боем участка — этап 7)', () => {
  for (const s of ENEMY_SPAWNS.filter((e) => !/^zone_/.test(e.kind || ''))) assert.ok(ENEMY_GROUPS[s.enemy], `${s.id}: ${s.enemy}`);
});

test('Барсук рядом с героиней с первого боя: спасён у крыльца до учебного боя', () => {
  const start = new GameStateStore(); start.init(null, { reset: true });
  assert.deepEqual(start.data.squadSlots, [], 'новая игра: отряд пуст, Барсук ещё в терне');
  assert.equal(start.data.units.fam_badger.unlocked, false);
  const gs = fresh();
  assert.deepEqual(gs.data.squadSlots, ['fam_badger']);
  assert.equal(gs.data.units.fam_badger.unlocked, true);
  assert.equal(gs.squadSpec.familiars[0].id, 'fam_badger');
});

test('Бой доигрывается движком: первый враг леса побеждается отрядом на старте', () => {
  const gs = fresh();
  const meta = encounterMeta('forest_scavenger', 'scavenger_01');
  const r = simulateCombat(gs.cfg, gs.engineSpecFor(meta, { seed: 7, controlMode: 'auto' }));
  assert.equal(r.victory, true, 'Падальщик 2-го уровня по силам героине с Барсуком');
});

test('Победа: монеты, рунная пыль и опыт отряду; вожак — вдвое и в «Лучшую победу»', () => {
  const gs = fresh();
  const coins = gs.data.coins;
  const rewards = gs.applyCombatOutcome(encounterMeta('forest_scavenger', 'scavenger_01'), { victory: true, enemiesDefeated: 2, actionsLog: [] });
  assert.ok(rewards.coins > 0 && rewards.rune_dust >= 1 && rewards.xp > 0);
  assert.equal(gs.data.coins, coins + rewards.coins);
  assert.ok(gs.data.heroXp > 0 || gs.data.heroLevel > 1);
  const boss = gs.applyCombatOutcome(encounterMeta('forest_guardian', 'forest_guardian_01'), { victory: true, enemiesDefeated: 2, actionsLog: [] });
  assert.equal(boss.sapphires, 5);
  assert.equal(gs.growth.bestVictory.level, ENEMIES.forest_guardian.level);
});

test('Поражение ничего не отнимает', () => {
  const gs = fresh();
  const before = JSON.stringify({ c: gs.data.coins, x: gs.data.heroXp, i: gs.data.inventory });
  assert.equal(gs.applyCombatOutcome(encounterMeta('forest_guardian', 'g'), { victory: false, actionsLog: [] }), null);
  assert.equal(JSON.stringify({ c: gs.data.coins, x: gs.data.heroXp, i: gs.data.inventory }), before);
});

test('Мир помнит победу: враг побеждён, событие и путь — один раз, повторяемым — отметка возвращения', () => {
  const st = new GameState(memStorage());
  const guard = ENEMY_SPAWNS.find((s) => s.defeatEvent);
  const events = applyWorldVictory(st, guard);
  assert.ok(st.isEnemyDefeated(guard.id));
  assert.deepEqual(events, [guard.defeatEvent]);
  assert.ok(st.hasEvent(guard.defeatEvent));
  if (guard.opensPath) assert.ok(st.data.openedPaths.includes(guard.opensPath));
  assert.deepEqual(applyWorldVictory(st, guard), [], 'повторная победа событий не даёт');
  const rep = { id: 'rep_spawn', repeatSec: 600 };
  applyWorldVictory(st, rep);
  applyWorldVictory(st, rep);
  assert.equal(st.getObject('rep:rep_spawn').wins, 2);
});

test('Одно сохранение: мир — поле world; сохранение этапа 0 переносится туда', () => {
  assert.equal(SAVE_KEY, 'koldovstvo_next_save_v1');
  const base = createInitialState();
  const stage0 = { version: 1, heroId: 'warlock', completedEvents: ['x'], inventory: { coins: 5 }, worldObjects: {} };
  const m = migrateSave(stage0, base);
  assert.equal(m.world.heroId, 'warlock');
  assert.deepEqual(m.world.completedEvents, ['x']);
  assert.ok(m.units.fam_badger.unlocked);
  assert.equal(m.saveVersion, base.saveVersion);
});

console.log(`\n✓ Этап 1: ${passed} проверок`);
