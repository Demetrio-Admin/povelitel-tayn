#!/usr/bin/env node
/**
 * tests/v2-chapter-test.mjs — этап 8 «Поляны 2–4 и деревня»: 9 новых зон по норме 9.2 (Поляна 1 не
 * сдвинулась), 4 новых семейства и 2 стража, сюжет полян 2–4 (улики, фамильяры, стражи, ритуалы,
 * выбор Мельника), дела 2–4 в деревне, тайники с возвратом, золотеющая карта, обучение Льду,
 * баланс главы на 7–10 дней.
 */

import assert from 'node:assert/strict';
import balanceConfig from '../config/balance.config.json' with { type: 'json' };
import chapter from '../config/chapter1/chapter.json' with { type: 'json' };
import { GameStateStore } from '../src/v2/state/GameState.js';
import { STORY, STORY_CASES } from '../src/v2/state/systems/story.js';
import { ZONES } from '../src/v2/state/systems/zones.js';
import { applyPreset } from '../src/v2/dev/devLinks.js';
import { buildGladeWaves } from '../engine/combatSim.js';
import { runEconomyModel } from '../tools/balance/v2-economy-model.mjs';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}
const fresh = (preset = 'after_glade_1') => {
  const gs = new GameStateStore();
  gs.init({ id: 's8', nickname: 'Тест', isGuest: true }, { reset: true });
  if (preset) applyPreset(gs, preset);
  return gs;
};
const win = (gs, meta) => gs.applyCombatOutcome(meta, { victory: true, actionsLog: [], stats: {}, enemiesDefeated: 3 });
const cfg = balanceConfig;

console.log('=== Этап 8: Поляны 2–4 и деревня ===');

test('12 зон главы: по 3 на поляну, норма 9.2, Поляна 1 на месте', () => {
  assert.equal(Object.keys(ZONES.zones).length, 12);
  for (const g of ['glade_1', 'glade_2', 'glade_3', 'glade_4']) assert.equal(ZONES.glades[g].length, 3);
  const g1a = ZONES.zones.glade_1_a.nodes[0];
  assert.deepEqual([g1a.id, g1a.x, g1a.y], ['g1a_herb_1', 644, 2066], 'зоны Поляны 1 не сдвинулись (сохранения)');
  const ids = new Set();
  for (const z of Object.values(ZONES.zones)) {
    assert.ok(z.nodes.length >= 8 && z.nodes.length <= 10, z.id);
    assert.equal(z.hidden.length, 2);
    assert.ok(z.groups.length >= 3 && z.groups.length <= 4);
    assert.ok(z.veteran);
    assert.equal(z.chests.filter((c) => c.kind !== 'stash').length, 2, `${z.id}: 2 сундука (+ тайник за замком v3.4)`);
    assert.equal(z.finds.length, 2);
    for (const x of [...z.nodes, ...z.hidden, ...z.groups, z.veteran, ...z.chests, ...z.puzzles, ...z.finds]) {
      assert.ok(!ids.has(x.id), `ID ${x.id} уникален`);
      ids.add(x.id);
    }
    const ch = chapter.glades.find((g) => g.id === z.glade);
    for (const gr of z.groups) assert.ok(gr.level >= ch.levels[0] && gr.level <= ch.levels[1], `${gr.id} ур. ${gr.level}`);
  }
});

test('4 новых семейства по полянам и 2 новых стража со свойствами', () => {
  const fam = (g) => new Set(ZONES.glades[g].flatMap((z) => ZONES.zones[z].groups.flatMap((x) => x.enemies)));
  assert.ok(fam('glade_1').has('enemy_dream_moth'));
  assert.ok(fam('glade_2').has('enemy_sporeling'));
  assert.ok(fam('glade_3').has('enemy_mirrorling'));
  assert.ok(fam('glade_4').has('enemy_flour_ghost'));
  for (const [g, id, lvl] of [['glade_2', 'guardian_resin_bear', 13], ['glade_3', 'guardian_pond_mistress', 19]]) {
    const w = buildGladeWaves(cfg, g, { level: 12, guardLevel: lvl });
    const guard = w[1][0];
    assert.equal(guard.id, id);
    assert.equal(guard.level, lvl);
    assert.ok(guard.traits.length >= 2, 'вожак со свойствами');
  }
  assert.equal(cfg.enemies.enemy_sporeling && cfg.monsters.familyTraits.enemy_sporeling[0], 'invisible');
});

test('Поляна 2 по сюжету: корзина → Лиса из янтаря → споры → печать → Медведь → ритуал → дело Агафьи', () => {
  const gs = fresh();
  assert.equal(gs.storyStep.id, 'g2_enter');
  assert.equal(gs.act('collect_clue', { clueId: 'clue_basket_tracks' }).total, 3);
  assert.equal(gs.storyStep.id, 'g2_free');
  assert.equal(gs.act('free_zone_familiar', { zoneId: 'glade_2_b' }).ok, true, 'Огонь есть с пролога');
  assert.equal(gs.data.units.fam_fox.unlocked, true);
  gs.act('collect_clue', { clueId: 'clue_spore_trail' });
  gs.act('collect_clue', { clueId: 'clue_seal_mushroom' });
  assert.ok(gs.data.worldState.alienSealsFound.includes('seal_glade_2'));
  assert.equal(gs.storyStep.id, 'g2_guard');
  win(gs, { mode: 'glade', gladeId: 'glade_2', guardId: 'guard_2' });
  assert.equal(gs.storyStep.id, 'g2_ritual');
  assert.equal(gs.zoneAwake('glade_2_a'), false, 'зоны спят до ритуала');
  gs.act('awaken_glade', { gladeId: 'glade_2' });
  assert.equal(gs.zoneAwake('glade_2_a'), true);
  assert.equal(gs.storyStep.id, 'g2_verdict');
  const wrong = gs.act('choose_suspect', { caseId: 'case_invisible_thief', suspectId: 'squirrels' });
  assert.equal(wrong.correct, false);
  assert.equal(gs.act('choose_suspect', { caseId: 'case_invisible_thief', suspectId: 'sporelings' }).correct, true);
  assert.equal(gs.storyStep.id, 'g2_close');
  assert.equal(gs.act('close_story_case', { caseId: 'case_invisible_thief' }).reason, 'potion');
  gs.addItem('det_insight', 1);
  const coins = gs.data.coins;
  const r = gs.act('close_story_case', { caseId: 'case_invisible_thief' });
  assert.equal(r.ok, true);
  assert.ok(gs.data.coins > coins);
  assert.equal(gs.itemQty('det_insight'), 0);
  assert.equal(gs.storyStep.id, 'g3_enter');
  assert.equal(gs.nextGoal.act.loc, 'zone:glade_3_a');
});

test('Поляна 3: Сова в отражении, Хозяйка пруда даёт Лёд, «Что дальше» ведёт к горячему ключу на опушке', () => {
  const gs = fresh();
  for (const n of [2]) {
    const c = STORY_CASES.find((x) => x.glade === `glade_${n}`);
    for (const id of c.clues) gs.act('collect_clue', { clueId: id });
  }
  gs.act('free_zone_familiar', { zoneId: 'glade_2_b' });
  win(gs, { mode: 'glade', gladeId: 'glade_2', guardId: 'guard_2' });
  gs.act('awaken_glade', { gladeId: 'glade_2' });
  gs.act('choose_suspect', { caseId: 'case_invisible_thief', suspectId: 'sporelings' });
  gs.addItem('det_insight', 1);
  gs.act('close_story_case', { caseId: 'case_invisible_thief' });
  assert.equal(gs.act('free_zone_familiar', { zoneId: 'glade_4_b' }).reason, 'requires', 'Ворона без Льда не освободить');
  gs.act('collect_clue', { clueId: 'clue_boat_knot' });
  assert.equal(gs.act('free_zone_familiar', { zoneId: 'glade_3_b' }).ok, true);
  gs.act('collect_clue', { clueId: 'clue_night_boat' });
  gs.act('collect_clue', { clueId: 'clue_golden_flour' });
  win(gs, { mode: 'glade', gladeId: 'glade_3', guardId: 'guard_3' });
  assert.ok(gs.data.unlockedSpells.includes('spell_ice'), 'Лёд — из ледяного сердца Хозяйки пруда');
  gs.act('awaken_glade', { gladeId: 'glade_3' });
  assert.equal(gs.storyStep.id, 'g3_ice');
  assert.equal(gs.nextGoal.act.loc, 'zone:glade_1_b');
  assert.equal(gs.openGladeSecret('glade_1').ok, true);
  assert.equal(gs.storyStep.id, 'g3_verdict');
});

test('Поляна 4: Ворон из ледяной клетки, Мельник, выбор судьбы духа, ритуал; дело колодца', () => {
  const gs = fresh('after_glade_3');
  assert.equal(gs.storyStep.id, 'g4_enter');
  gs.act('collect_clue', { clueId: 'clue_torn_sacks' });
  assert.equal(gs.act('free_zone_familiar', { zoneId: 'glade_4_b' }).ok, true);
  gs.act('collect_clue', { clueId: 'clue_miller_ledger' });
  gs.act('collect_clue', { clueId: 'clue_seal_wheel' });
  win(gs, { mode: 'glade', gladeId: 'glade_4', guardId: 'guard_4' });
  assert.equal(gs.storyStep.id, 'g4_choice');
  const amulets = gs.data.amulets.length;
  assert.equal(gs.act('mill_moral_choice', { choice: 'exile' }).ok, true);
  assert.equal(gs.data.amulets.length, amulets, 'изгнание больше не даёт амулет');
  assert.equal(gs.storyStep.id, 'g4_ritual');
  gs.act('awaken_glade', { gladeId: 'glade_4' });
  gs.act('choose_suspect', { caseId: 'case_poisoned_well', suspectId: 'greed' });
  gs.addItem('det_cleanse', 1);
  assert.equal(gs.act('close_story_case', { caseId: 'case_poisoned_well' }).ok, true);
  assert.equal(gs.storyStep, null, 'глава 1 пройдена');
  assert.equal(gs.data.worldState.awakenedGlades.length, 4, 'край пробуждён: 4 из 4');
  assert.ok(gs.bestVictoryLevel >= 26, 'Мельник в «Лучшей победе»');
});

test('Тайники с возвратом: П2 — Вихрь, П3 — Астрал, П4 — ключ Ковена', () => {
  const gs = fresh('chapter_end');
  assert.ok(gs.data.unlockedSpells.includes('spell_whirlwind'));
  assert.equal(gs.openGladeSecret('glade_2').ok, true);
  assert.equal(gs.openGladeSecret('glade_3').reason, 'spell:spell_astral');
  gs.unlockSpell('spell_astral');
  assert.equal(gs.openGladeSecret('glade_3').ok, true);
  assert.equal(gs.openGladeSecret('glade_4').reason, 'item:coven_key');
  for (const id of ['glade_2_b', 'glade_3_c', 'glade_4_c']) assert.ok(ZONES.zones[id].barrier?.requires, id);
});

test('Уговор с духом мельницы: Ночной цвет за Охоту на травы у мельницы', () => {
  const gs = fresh('chapter_end');
  assert.equal(gs.data.worldState.chapterChoice, 'pact');
  gs.data.moonEnergy = 30;
  const before = gs.itemQty('night_bloom');
  gs.resolveHunt('glade_4', 'herbs');
  assert.equal(gs.itemQty('night_bloom'), before + 1);
});

test('Сюжет и деревня: каждому делу — житель и зелье, у каждого шага — место и цель', () => {
  for (const c of STORY_CASES.slice(1)) {
    assert.ok(STORY.village[c.closeAt], c.closeAt);
    assert.ok(cfg.potions[c.potion], c.potion);
    assert.equal(c.suspects.filter((x) => x.correct).length, 1);
    for (const id of c.clues) assert.ok(STORY.clues[id]);
  }
  const zoneIds = new Set(Object.keys(ZONES.zones));
  for (const st of STORY.steps) assert.ok(['porch', 'yard', 'village', 'book', 'hub'].includes(st.scene) || zoneIds.has(st.scene), `${st.id}: ${st.scene}`);
  const allClues = new Set(Object.values(ZONES.zones).flatMap((z) => (z.clues || []).map((c) => c.id)));
  for (const c of STORY_CASES.slice(1)) for (const id of c.clues) assert.ok(allClues.has(id), `улика ${id} лежит в зоне`);
});

test('Баланс главы (пересчёт модели): без покупок глава за 7–10 дней, Башня 18–19 на 7-й день', () => {
  const m = runEconomyModel(cfg, chapter, 'f2p', 10);
  assert.ok(m.chapterDay >= 7 && m.chapterDay <= 10, `глава за ${m.chapterDay} дн.`);
  assert.ok(m.towerDay7 >= 18 && m.towerDay7 <= 19, `Башня ${m.towerDay7}`);
});

console.log(`\n✓ Поляны 2–4 и деревня (этап 8): ${passed} проверок пройдено.`);
