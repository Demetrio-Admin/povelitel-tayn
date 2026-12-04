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

test('«Что дальше»: обустройство → дело очага → поляна → Башня', () => {
  const gs = fresh('after_prologue');
  let g = gs.nextGoal;
  assert.equal(g.id, 'setup:first_summon');
  assert.deepEqual(g.progress, { done: 2, total: 5 });
  Object.assign(gs.data.habitChecklist, { firstSummon: true, firstCauldron: true, firstHeroAtk: true });
  gs.data.coins = 0;
  assert.equal(gs.nextGoal.id, 'case_hearth');
  assert.equal(gs.nextGoal.act.loc, 'glade_1');
  gs.data.casesCompleted.push('case_hearth_ember');
  assert.equal(gs.nextGoal.id, 'glade:glade_1');
  const end = fresh('chapter_end');
  Object.assign(end.data.habitChecklist, { firstSummon: true, firstCauldron: true, firstHeroAtk: true });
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
