#!/usr/bin/env node
/**
 * tests/v2-story-test.mjs — этап 5 «Пролог и Поляна 1 по сюжету»: движок сцен, П6–П9 (Колодец, первая
 * варка в 6 шагов, стук Тихона), дело пекаря (3 улики, выбор виновника, уголёк Терновницы), Спорик
 * из кокона, ритуал у Сердца поляны, реплики в двух формах.
 */

import assert from 'node:assert/strict';
import { GameStateStore } from '../src/v2/state/GameState.js';
import { STORY, lineFor } from '../src/v2/state/systems/story.js';
import { applyPreset } from '../src/v2/dev/devLinks.js';
import { buildGladeWaves } from '../engine/combatSim.js';
import { ZONES } from '../src/v2/state/systems/zones.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}
const fresh = (preset = null) => {
  const gs = new GameStateStore();
  gs.init({ id: 's5', nickname: 'Тест', isGuest: true }, { reset: true });
  if (preset) applyPreset(gs, preset);
  return gs;
};
const toPorchEnd = (gs) => {
  gs.act('rescue_badger');
  gs.completeTutorialCombat();
  gs.act('inspect_seal');
};

console.log('=== Этап 5: пролог и Поляна 1 по сюжету ===');

test('Реплики в двух формах: объект и «{ведьма|колдун}»', () => {
  assert.equal(lineFor({ witch: 'ведунья', warlock: 'ведун' }, 'warlock'), 'ведун');
  assert.equal(lineFor('Помоги, {ведунья|ведун}!', 'witch'), 'Помоги, ведунья!');
  assert.equal(lineFor('Помоги, {ведунья|ведун}!', 'warlock'), 'Помоги, ведун!');
  const gs = fresh();
  gs.data.heroGender = 'warlock';
  assert.match(gs.storyLine(STORY.steps.find((s) => s.id === 'p9_tikhon').lines[0]).text, /ведун!/);
});

test('Пролог идёт строго по шагам П3–П9, «Что дальше» ведёт к каждому', () => {
  const gs = fresh();
  assert.equal(gs.storyStep.id, 'p3_badger');
  toPorchEnd(gs);
  assert.equal(gs.storyStep.id, 'p6_hero');
  assert.equal(gs.act('story_reveal_well').reason, 'order', 'колодец под снегом до выбора героя');
  gs.act('story_pick_hero', { gender: 'warlock' });
  assert.equal(gs.data.heroGender, 'warlock');
  assert.equal(gs.data.onboardingStep, 4);
  assert.equal(gs.storyStep.id, 'p7_well');
  assert.equal(gs.nextGoal.id, 'story:p7_well');
  assert.deepEqual(gs.nextGoal.progress, { done: 6, total: 9 });
  assert.equal(gs.features.book, false, 'Книги ещё нет на дворе');
});

test('П7: Колодец — только один из трёх редких, второй раз нельзя', () => {
  const gs = fresh();
  toPorchEnd(gs);
  gs.act('story_pick_hero', { gender: 'witch' });
  assert.equal(gs.act('story_well_choose', { familiarId: 'fam_stone_turtle' }).reason, 'well_hidden');
  gs.act('story_reveal_well');
  assert.equal(gs.act('story_well_choose', { familiarId: 'fam_ash_wolf' }).reason, 'bad_choice');
  for (const fid of STORY.well.choices) assert.equal(gs.cfg.familiars.units[fid].rarity, 'rare');
  assert.equal(gs.act('story_well_choose', { familiarId: 'fam_snow_ermine' }).ok, true);
  assert.equal(gs.data.units.fam_snow_ermine.unlocked, true);
  assert.ok(gs.data.squadSlots.includes('fam_snow_ermine'));
  assert.equal(gs.act('story_well_choose', { familiarId: 'fam_stone_turtle' }).reason, 'already');
  // К концу пролога 2 фамильяра (8.0)
  assert.equal(gs.cfg.familiars.order.filter((id) => gs.data.units[id].unlocked).length, 2);
});

test('П8: первая варка в 6 шагов по порядку даёт Отвар тепла, П9 открывает деревню', () => {
  const gs = fresh();
  toPorchEnd(gs);
  gs.act('story_pick_hero', { gender: 'witch' });
  gs.act('story_reveal_well');
  gs.act('story_well_choose', { familiarId: 'fam_stone_turtle' });
  assert.equal(gs.act('story_brew_step', { step: 'brew_herb_1' }).reason, 'order', 'сначала Книга');
  assert.equal(gs.act('story_brew_step', { step: 'book_opened' }).ok, true);
  assert.equal(gs.features.book, true);
  const herbs = gs.itemQty('lunar_herb');
  gs.act('story_brew_step', { step: 'brew_herb_1' });
  gs.act('story_brew_step', { step: 'brew_herb_2' });
  assert.equal(gs.itemQty('lunar_herb'), herbs + 2);
  assert.equal(gs.act('story_brew_step', { step: 'brew_stirred' }).reason, 'order');
  for (const st of ['brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done']) assert.equal(gs.act('story_brew_step', { step: st }).ok, true, st);
  assert.equal(gs.itemQty('lunar_herb'), herbs);
  assert.equal(gs.itemQty('det_warmth'), 1);
  assert.equal(gs.prologueDone, false);
  assert.equal(gs.act('story_answer_gate').ok, true);
  assert.equal(gs.prologueDone, true);
  assert.equal(gs.storyStep.id, 'v1_village');
  assert.equal(gs.nextGoal.act.loc, 'village');
});

test('Флаги сюжета: чужие отклоняются', () => {
  const gs = fresh();
  assert.equal(gs.act('story_flag', { flag: 'chapter_done_cheat' }).reason, 'unknown_flag');
});

test('Дело пекаря: 3 улики → виновник (Митя — неверно) → уголёк Терновницы → печь', () => {
  const gs = fresh('after_prologue');
  assert.equal(gs.act('choose_suspect', { suspectId: 'shadow' }).reason, 'clues');
  for (const c of STORY.case.clues) assert.equal(gs.act('collect_clue', { clueId: c }).ok, true);
  assert.ok(gs.data.worldState.alienSealsFound.includes('seal_glade_1'), 'печать на камне записана');
  const wrong = gs.act('choose_suspect', { suspectId: 'mitya' });
  assert.equal(wrong.correct, false);
  assert.match(wrong.line, /Мальчишки печей не морозят/);
  assert.equal(gs.act('light_baker_oven').reason, 'verdict');
  assert.equal(gs.act('choose_suspect', { suspectId: 'shadow' }).correct, true);
  assert.equal(gs.act('light_baker_oven').reason, 'ember');
  gs.applyCombatOutcome({ mode: 'glade', gladeId: 'glade_1', guardId: 'guard_1' }, { victory: true, actionsLog: [], stats: {} });
  assert.equal(gs.itemQty('baker_ember'), 1);
  assert.equal(gs.itemQty('trophy_thorn'), 1);
  assert.equal(gs.act('light_baker_oven').ok, true);
  assert.ok(gs.data.casesCompleted.includes('case_hearth_ember'));
  assert.equal(gs.itemQty('baker_ember'), 0);
});

test('Кокон в 1А: без Отвара тепла не открыть, с ним — Спорик в отряде', () => {
  const gs = fresh('after_prologue');
  gs.addItem('det_warmth', -gs.itemQty('det_warmth'));
  assert.equal(gs.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_hedgehog' }).reason, 'need_potion');
  gs.addItem('det_warmth', 1);
  assert.equal(gs.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_hedgehog' }).ok, true);
  assert.equal(gs.data.units.fam_hedgehog.unlocked, true);
  assert.ok(gs.data.squadSlots.includes('fam_hedgehog'), 'третий фамильяр через 15 минут на Поляне 1');
  assert.equal(gs.itemQty('det_warmth'), 0);
});

test('Сюжет Поляны 1 целиком: шаги закрываются, двор становится дневным', () => {
  const gs = fresh('after_glade_1');
  assert.equal(gs.storyStep.id, 'g2_enter', 'после Поляны 1 — Грибная тропа (этап 8)');
  assert.ok(gs.data.worldState.awakenedGlades.includes('glade_1'));
  assert.equal(gs.storyFlag('ritual_done'), true);
  assert.equal(gs.features.tower, true, 'Башня снов проступила в Колодце');
});

test('Страж Поляны 1 — Матушка-Терновница вожаком; в группах зон Б и В есть Сонная моль', () => {
  const gs = fresh();
  const waves = buildGladeWaves(gs.cfg, 'glade_1', { level: 5, guardLevel: 7 });
  assert.equal(waves[1][0].id, 'guardian_thornmother');
  const old = buildGladeWaves(gs.cfg, 'glade_1', {});
  assert.ok(old.flat().every((e) => e.id === 'enemy_briar'), 'бой без уровней не изменился (digest)');
  const moths = ['glade_1_b', 'glade_1_c'].flatMap((z) => ZONES.zones[z].groups).filter((g) => g.enemies.includes('enemy_dream_moth'));
  assert.ok(moths.length >= 2);
});

console.log(`\n✓ Сюжет этапа 5: ${passed} проверок пройдено.`);
