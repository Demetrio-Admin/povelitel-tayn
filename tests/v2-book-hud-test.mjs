#!/usr/bin/env node
/**
 * tests/v2-book-hud-test.mjs — этап 1: что видно игроку, закладки Книги, красная точка, «Что дальше», кот.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { GameStateStore } from '../src/v2/state/GameState.js';
import { applyPreset } from '../src/v2/dev/devLinks.js';

let passed = 0;
function test(name, fn) { fn(); passed += 1; console.log(`  ✓ ${name}`); }
function fresh(preset) {
  const gs = new GameStateStore();
  gs.init({ id: 'u' }, { reset: true });
  if (preset) applyPreset(gs, preset);
  return gs;
}

console.log('=== Этап 1: Книга Ясны и HUD ===');

test('Спрятаны амулеты, Звёздный алтарь, Магазин, акции и лишние рейтинги', () => {
  const f = fresh('chapter_end').features;
  assert.equal(f.amulets, false);
  assert.equal(f.starAltar, false);
  assert.equal(f.shop, false);
  assert.equal(f.triggerOffers, false);
  assert.deepEqual(f.ratings, ['arena']);
  assert.equal(f.arena, true, 'Круг ведьм — после главы');
  assert.equal(fresh('after_glade_1').features.arena, false);
});

test('Данные спрятанных систем остаются в сохранении', () => {
  const gs = fresh('after_prologue');
  gs.grantAmulet('amu_ember', 'rare');
  assert.equal(gs.data.amulets.length, 1);
  assert.ok(gs.data.altars.starPulls === 0 && gs.data.shop.orders);
});

test('Закладки появляются вместе с содержимым', () => {
  const before = fresh().bookTabs;
  assert.ok(!before.includes('bestiary'), 'до первого боя бестиарий пуст');
  const after = fresh('after_prologue').bookTabs;
  for (const t of ['story', 'familiars', 'cases', 'herbal', 'bestiary', 'hero', 'settings']) assert.ok(after.includes(t), t);
  assert.ok(!after.includes('tasks'), 'задания появятся на этапе 6');
});

test('Красная точка: хватает осколков на звезду', () => {
  const gs = fresh('after_prologue');
  gs.data.coins = 0;
  assert.equal(gs.bookAlerts.familiars, undefined);
  gs.addFamiliarShards('fam_badger', 30);
  assert.equal(gs.bookAlerts.familiars, true);
  assert.equal(gs.hasBookAlert, true);
});

test('«Что дальше»: шаги сюжета → поляна → Башня', () => {
  const gs = fresh('after_prologue');
  assert.equal(gs.nextGoal.id, 'story:v1_village');
  assert.equal(gs.nextGoal.act.loc, 'village');
  const v = fresh('in_village');
  assert.equal(v.nextGoal.id, 'story:g1_cocoon');
  assert.equal(v.nextGoal.act.loc, 'zone:glade_1_a');
  const g1 = fresh('after_glade_1');
  // Этап 8: после Поляны 1 сюжет ведёт на Грибную тропу
  assert.equal(g1.storyStep.id, 'g2_enter');
  assert.equal(g1.nextGoal.id, 'story:g2_enter');
  assert.equal(g1.nextGoal.act.loc, 'zone:glade_2_a');
  const end = fresh('chapter_end');
  end.data.casesCompleted = ['case_hearth_ember', 'case_invisible_thief', 'case_lying_miller_hand', 'case_poisoned_well'];
  end.data.coins = 0;
  assert.equal(end.nextGoal.id, 'tower');
});

test('Кот: подсказка к текущей цели и шутки по кругу', () => {
  const gs = fresh('after_prologue');
  const a = gs.catIdleLine(0);
  const b = gs.catIdleLine(1);
  assert.ok(a.text && b.text && a.text !== b.text);
});

test('Заглушки арта этапа 1 записаны в манифест', () => {
  const out = execFileSync('python3', ['tools/art/brief-placeholders.py', '--check'], { encoding: 'utf8' });
  assert.match(out, /✓/);
});

console.log(`\n✓ Книга Ясны и HUD: ${passed} проверок пройдено.`);
