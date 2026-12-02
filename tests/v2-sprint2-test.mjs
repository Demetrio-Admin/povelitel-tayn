#!/usr/bin/env node
/**
 * tests/v2-sprint2-test.mjs — проверки Спринта 2: A* обход препятствий и полный цикл первых 60 с + 1–3 мин.
 */

import assert from 'node:assert/strict';
import { findPath } from '../src/v2/world/pathfinding.js';
import { GameStateStore } from '../src/v2/state/GameState.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log('Тесты Спринта 2 (pathfinding + GameState первые 60 с и 1–3 мин):');

test('A* находит путь вокруг препятствия по компактному хитбоксу основания', () => {
  const obstacles = [{ x: 270, y: 500, w: 90, h: 40, offsetY: 0 }];
  const path = findPath({ x: 270, y: 620 }, { x: 270, y: 380 }, obstacles);
  assert.ok(path.length >= 2, 'Путь в обход препятствия должен иметь обходные точки');
  // Проверяем, что ни одна точка пути не лежит внутри хитбокса основания
  for (const p of path) {
    const inside = Math.abs(p.x - 270) < 40 && p.y <= 500 && p.y >= 460;
    assert.equal(inside, false, `Точка (${p.x},${p.y}) не должна попадать в препятствие`);
  }
});

test('A* подводит героя к ближайшей свободной клетке при тапе прямо в станцию', () => {
  const obstacles = [{ x: 130, y: 445, w: 60, h: 30, offsetY: 0 }];
  const path = findPath({ x: 270, y: 650 }, { x: 130, y: 435 }, obstacles);
  assert.ok(path.length >= 1, 'Должен строиться путь до границы станции');
  const end = path[path.length - 1];
  assert.ok(Math.hypot(end.x - 130, end.y - 435) < 75, 'Конечная точка рядом со станцией');
});

test('Полный цикл первых 60 секунд и 1:00–3:00 (Барсук -> Бой -> Печать -> Спорик -> Котёл -> Атака Ст.2)', () => {
  const gs = new GameStateStore();
  gs.init({ id: 'guest_test_1', nickname: 'Тест' }, { reset: true });

  // 0–15 с: спасение Мохового Барсука
  assert.equal(gs.data.onboardingStep, 0);
  assert.equal(gs.completeRescueBadger(), true);
  assert.equal(gs.data.units.fam_badger.unlocked, true);
  assert.deepEqual(gs.data.squadSlots, ['fam_badger']);

  // 15–35 с: победа в учебном бою
  const loot = gs.completeTutorialCombat();
  assert.equal(gs.data.onboardingStep, 2);
  assert.ok(loot.coins >= 55 && loot.lunar_herb >= 2 && loot.rune_dust >= 1);

  // 35–60 с: «Взгляд сквозь морок» -> «Чужая печать» -> вход в Хижину
  assert.equal(gs.completeInspectAlienSeal(), true);
  assert.ok(gs.data.worldState.alienSealsFound.includes('seal_porch_01'));
  gs.enterHubInterior();
  assert.equal(gs.data.onboardingStep, 4);

  // 1:00–3:00: 1-й призыв Алтаря -> гарантированный Спорик
  const sum = gs.summonLunar();
  assert.equal(sum.ok, true);
  assert.equal(sum.drop.unitId, 'fam_hedgehog');
  assert.equal(gs.data.units.fam_hedgehog.unlocked, true);
  assert.equal(gs.data.habitChecklist.firstSummon, true);

  // 1:00–3:00: варка 1-го постоянного отвара в Котле (Слот 0 Белый -> Зелёный)
  const brew = gs.brewCauldronSlot('hero', 0);
  assert.equal(brew.ok, true, 'Первый отвар должен вариться из стартового лута без Поляны 2');
  assert.equal(gs.data.units.hero.cauldronSlots[0], true);
  assert.equal(gs.data.habitChecklist.firstCauldron, true);

  // 1:00–3:00: прокачка базовой атаки героя Ст.1 -> Ст.2
  const upg = gs.upgradeHeroAtk();
  assert.equal(upg.ok, true);
  assert.equal(gs.data.heroAtkStage, 2);
  assert.equal(gs.data.habitChecklist.firstHeroAtk, true);
});

console.log(`\n✓ Все ${passed} тестов Спринта 2 пройдены успешно.`);
