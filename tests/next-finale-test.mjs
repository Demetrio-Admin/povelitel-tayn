#!/usr/bin/env node
/**
 * tests/next-finale-test.mjs — новая версия, этап 11: поляны 2–4 и финал главы 1 «Иней» (дизайн, разделы 3, 5, 7).
 * Дела 2–4 открывают жители по порядку (или первая улика); Телекинез даёт Смоляной Медведь: камень у Сердца тропы и
 * плита на опушке; Лёд — Хозяйка пруда, Вихрь — Мельник; дух мельницы; письмо Ясны — после ритуала Поляны 4; дело №4
 * закрывается у колодца; свиток Мирры завершает главу. Весь путь — через act(), журнал и наведение — на каждый шаг,
 * сохранение этапов 7–10 досчитывает новые флаги, формы {ведьма|колдун} — во всех строках финала.
 *   node tests/next-finale-test.mjs
 */
import assert from 'node:assert/strict';
import storyConfig from '../config/chapter1/story.json' with { type: 'json' };
import { GameStateStore } from '../src/next/game/GameState.js';
import { GameState } from '../src/next/state/GameState.js';
import { migrateSave } from '../src/next/game/save.js';
import { createInitialState } from '../src/next/game/initialState.js';
import { lineFor, STORY_SLABS } from '../src/next/game/systems/story.js';
import { availableDetours, CHAPTER_ROUTE, EVIDENCE } from '../src/next/config/chapter1.trail.js';
import { chapterGoal, chapterNotes } from '../src/next/game/journal.js';
import { tryMagic } from '../src/next/objects/tryMagic.js';
import { MAGIC, HEARTS } from '../src/next/config/chapter1.magic.js';
import { ACTIONS } from '../src/next/game/actions.js';
import { linkChapterGame } from '../src/next/game/chapterLink.js';
import {
  GLADE_STORY_OBJECTS, GLADE_STORY_TARGETS, GLADE_STEP_HINTS, GLADE_STEP_LINES, CASE_OPENERS, CASE_THANKS, SLAB_LINES,
  WELL_LINES, YASNA_LETTER, MIRRA_SCROLL, CHAPTER_END, POWER_LINES, gladeStoryView, caseTalk, openerOfCase,
} from '../src/next/config/chapter1.finale.js';
import { INTERACTIVES, ENEMY_SPAWNS } from '../src/next/config/world.layout.js';
import { PACK_IMAGES } from '../src/next/config/assets.packs.js';
import { QUEST_STEPS, CHAPTER_1_FINAL } from '../src/next/config/events.js';
import { STEP_GUIDE } from '../src/next/config/guidance.js';
import { STEP_WHY } from '../src/next/config/story.js';
import { MIRRA_AFTER } from '../src/next/config/prologue.js';
import { locationById } from '../src/next/config/locations.js';
import artManifest from '../config/assets.manifest.json' with { type: 'json' };
import { ASSET_FILES as WORLD_ART } from '../src/next/config/assets.manifest.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };
const memStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const fresh = () => { const gs = new GameStateStore(); gs.init(null, { reset: true }); return gs; };
const byId = new Map([...INTERACTIVES, ...ENEMY_SPAWNS].map((o) => [o.id, o]));   // стражи — в ENEMY_SPAWNS
const G1_END = CHAPTER_ROUTE.findIndex((st) => st.id === 'g1_oven') + 1;
const GLADE_STEPS = CHAPTER_ROUTE.slice(G1_END).map((st) => st.id);
const win = (gs, gladeId, guardId) => gs.act('combat_result', { meta: { mode: 'glade', gladeId, guardId }, result: { victory: true, enemiesDefeated: 1 } });
const events = (gs) => { const list = []; gs.subscribe((_, ev, p) => list.push([ev, p])); return list; };
const step = (gs) => gs.storyStep?.id ?? null;

/** Пролог через act(), Поляна 1 и лестница открытий — состоянием (их проверяют тесты этапов 7–10). */
function afterLadder(gs) {
  gs.act('story_begin', { gender: 'witch' });
  gs.act('rescue_badger');
  gs.completeTutorialCombat();
  gs.act('inspect_seal');
  for (const s of ['book_opened', 'brew_herb_1', 'brew_herb_2', 'brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done']) gs.act('story_brew_step', { step: s });
  assert.ok(gs.act('power_upgrade', { power: 'fire' }).ok);
  gs.act('story_answer_gate');
  gs.act('collect_clue', { clueId: 'clue_frost_in_oven' });
  gs.act('story_reveal_well');
  gs.act('story_well_choose', { familiarId: 'fam_stone_turtle' });
  gs.data.units.fam_hedgehog = { ...(gs.data.units.fam_hedgehog || {}), unlocked: true };
  gs.data.story.clues.push('clue_seal_stone', 'clue_thorns_soot');
  gs.data.worldState.defeatedGuards = { glade_1: { guard_1: true } };
  if (!gs.data.worldState.masteredGlades.includes('glade_1')) gs.data.worldState.masteredGlades.push('glade_1');
  (gs.data.worldState.awakenedGlades ||= []).push('glade_1');
  gs.data.story.flags.ritual_done = true;
  gs.data.story.flags.verdict_done = true;
  gs.data.casesCompleted.push('case_hearth_ember');
  for (const id of ['powers', 'hunt', 'garden', 'frol', 'requests', 'tower', 'depth']) { gs.ladder.seen[id] = true; gs.ladder.first[id] = true; }
  gs.data.coins = 50000;
  gs.data.heroLevel = 12;
  return gs;
}
/** Зелье дела в Котле (craftSec 0 — сразу в сумку): нужные травы кладём заранее. */
function brew(gs, potionId) {
  for (const [k, v] of Object.entries(gs.cfg.potions[potionId].ingredients)) gs.addItem(k, v);
  const r = gs.act('queue_potion', { potionId });
  assert.ok(r.ok, `${potionId}: ${r.reason}`);
}

console.log('=== Новая версия, этап 11: поляны 2–4 и финал главы ===');

test('Шаги полян 2–4: сразу после дела пекаря, у каждого — цель в мире, совет, «зачем» и строка журнала', () => {
  assert.deepEqual(GLADE_STEPS, ['g2_open', 'g2_enter', 'g2_free', 'g2_spores', 'g2_seal', 'g2_guard', 'g2_lift', 'g2_ritual', 'g2_verdict', 'g2_close',
    'g3_open', 'g3_enter', 'g3_free', 'g3_boat', 'g3_flour', 'g3_guard', 'g3_ritual', 'g3_verdict', 'g3_close',
    'g4_open', 'g4_enter', 'g4_free', 'g4_ledger', 'g4_seal', 'g4_guard', 'g4_choice', 'g4_ritual', 'g4_letter', 'g4_verdict', 'g4_close', 'ch1_scroll']);
  const ids = QUEST_STEPS.map((s) => s.id);
  assert.deepEqual(ids.slice(ids.indexOf('g1_oven') + 1, ids.indexOf('end') + 1), [...GLADE_STEPS, 'end'], 'журнал: после дела пекаря — поляны и финал');
  assert.ok(!ids.some((id) => /^l\d_/.test(id)), 'ступеней лестницы в главной цели нет');
  for (const id of GLADE_STEPS) {
    assert.ok(GLADE_STORY_TARGETS[id], `${id}: цели`);
    for (const t of GLADE_STORY_TARGETS[id]) assert.ok(byId.has(t), `${id}: ${t} есть в мире`);
    assert.ok(GLADE_STEP_HINTS[id], `${id}: совет`);
    assert.ok(STEP_GUIDE[id], `${id}: наведение`);
    assert.ok(STEP_WHY[id], `${id}: «зачем»`);
    assert.ok(QUEST_STEPS.find((s) => s.id === id).text, `${id}: строка журнала`);
  }
  for (const [id, l] of Object.entries(GLADE_STEP_LINES)) {
    assert.ok(GLADE_STEPS.includes(id), `${id}: строка кота — к шагу`);
    assert.ok(l.text, `${id}: у строки кота есть текст`);
    if (l.pulse) assert.ok(byId.has(l.pulse), `${id}: кольцо у ${l.pulse}`);
  }
  for (const f of ['case_2_opened', 'case_3_opened', 'case_4_opened', 'g2_stone_lifted', 'slab_glade_1', 'yasna_letter', 'chapter_done']) {
    assert.ok(storyConfig.flags.includes(f), `флаг ${f} — в story.json`);
  }
  assert.ok(STEP_GUIDE.end && !STEP_GUIDE.end.targets?.length, 'финальная цель — без наведения');
  assert.match(CHAPTER_1_FINAL, /Ведьмин Град/);
});

test('Дела открываются по порядку: житель с «!» рассказывает о беде, первая улика открывает дело сама', () => {
  const gs = fresh();
  gs.act('story_begin', { gender: 'witch' });
  assert.equal(gs.act('open_story_case', { caseId: 'case_invisible_thief' }).reason, 'order', 'до дела пекаря — рано');
  assert.equal(caseTalk(gs, 'agafya'), null, 'Агафье пока нечего сказать о деле');
  const g = afterLadder(fresh());
  assert.equal(step(g), 'g2_open');
  assert.equal(caseTalk(g, 'agafya'), 'open');
  assert.equal(caseTalk(g, 'savva'), null, 'Савва — после дела Агафьи');
  assert.equal(g.act('open_story_case', { caseId: 'case_lying_miller_hand' }).reason, 'order');
  assert.equal(g.act('open_story_case', { caseId: 'case_hearth_ember' }).reason, 'unknown', 'дело пекаря открывает пролог');
  assert.ok(g.act('open_story_case', { caseId: 'case_invisible_thief' }).ok);
  assert.equal(g.caseOpened('case_invisible_thief'), true);
  assert.equal(caseTalk(g, 'agafya'), 'wait');
  assert.equal(step(g), 'g2_enter');
  // игрок дошёл до пруда раньше, чем до Саввы: улика открывает дело №3
  const g2 = afterLadder(fresh());
  assert.ok(g2.act('collect_clue', { clueId: 'clue_boat_knot' }).ok);
  assert.equal(g2.storyFlag('case_3_opened'), true);
  assert.equal(g2.storyFlag('case_2_opened'), false);
  assert.deepEqual(Object.keys(CASE_OPENERS).map((w) => openerOfCase(CASE_OPENERS[w].caseId)), ['agafya', 'savva', 'gordey']);
  for (const who of Object.keys(CASE_OPENERS)) assert.ok(byId.has(`ch1_${who}`), `${who} живёт в деревне`);
});

test('Телекинез — с Поляны 2: Медведь даёт силу, камень открывает путь к Сердцу, плита на опушке прячет тайник', () => {
  const gs = afterLadder(fresh());
  const ev = events(gs);
  assert.equal(gs.powerLevel('telekinesis'), 0, 'до Медведя Телекинеза нет');
  assert.equal(gs.act('lift_story_slab', { slabId: 'g1_slab' }).reason, 'power', 'плита видна с первой сессии, но не поднимается');
  assert.equal(gs.act('lift_story_slab', { slabId: 'g2c_stone' }).reason, 'power');
  assert.equal(gs.act('lift_story_slab', { slabId: 'nope' }).reason, 'unknown');
  win(gs, 'glade_2', 'guard_2');
  assert.ok(gs.powerLevel('telekinesis') >= 1, 'Смоляной Медведь отдаёт украденную силу');
  assert.ok(gs.data.unlockedSpells.includes('spell_telekinesis'));
  assert.ok(ev.some(([e, p]) => e === 'power_unlocked' && p.power === 'telekinesis'), 'окно «Новая сила»');
  assert.equal(gs.act('awaken_glade', { gladeId: 'glade_2' }).reason, 'stone', 'к Сердцу не подойти, пока лежит камень');
  assert.ok(gs.act('lift_story_slab', { slabId: 'g2c_stone' }).ok);
  assert.equal(gs.act('lift_story_slab', { slabId: 'g2c_stone' }).reason, 'already');
  assert.ok(gs.act('awaken_glade', { gladeId: 'glade_2' }).ok);
  const before = { dust: gs.itemQty('rune_dust'), sap: gs.data.sapphires, resin: gs.itemQty('amber_resin') };
  const r = gs.act('lift_story_slab', { slabId: 'g1_slab' });
  assert.ok(r.ok);
  assert.deepEqual(r.rewards, STORY_SLABS.g1_slab.reward);
  assert.equal(gs.itemQty('rune_dust'), before.dust + 8);
  assert.equal(gs.data.sapphires, before.sap + 15);
  assert.equal(gs.itemQty('amber_resin'), before.resin + 2);
  // камень у Сердца — только после Медведя, даже если Телекинез есть (например, из старой версии)
  const g2 = afterLadder(fresh());
  g2.data.powers = { ...(g2.data.powers || {}), telekinesis: 1 };
  assert.equal(g2.act('lift_story_slab', { slabId: 'g2c_stone' }).reason, 'guard');
  assert.ok(g2.act('lift_story_slab', { slabId: 'g1_slab' }).ok, 'плите страж не нужен');
});

test('Вся глава через act(): дела Агафьи, Саввы и Гордея, три силы, дух мельницы, письмо Ясны, свиток Мирры', () => {
  const gs = afterLadder(fresh());
  const ev = events(gs);
  const world = new GameState(memStorage());
  world.markEvent('fire_gate_open');   // корни у калитки сожжены (шаг «roots» журнала, этап 7)
  linkChapterGame(gs);
  const cur = () => QUEST_STEPS.find((s) => !s.done(world)).id;
  const go = (name, p, want) => { const r = gs.act(name, p); assert.ok(r.ok, `${name} ${JSON.stringify(p || {})}: ${r.reason}`); if (want) { assert.equal(step(gs), want); assert.equal(cur(), want, `журнал: ${want}`); } return r; };
  try {
    assert.equal(cur(), 'g2_open');
    // --- Поляна 2: невидимый вор
    go('open_story_case', { caseId: 'case_invisible_thief' }, 'g2_enter');
    go('collect_clue', { clueId: 'clue_basket_tracks' }, 'g2_free');
    go('free_zone_familiar', { zoneId: 'glade_2_b' }, 'g2_spores');
    go('collect_clue', { clueId: 'clue_spore_trail' }, 'g2_seal');
    go('collect_clue', { clueId: 'clue_seal_mushroom' }, 'g2_guard');
    win(gs, 'glade_2', 'guard_2');
    assert.equal(step(gs), 'g2_lift');
    go('lift_story_slab', { slabId: 'g2c_stone' }, 'g2_ritual');
    go('awaken_glade', { gladeId: 'glade_2' }, 'g2_verdict');
    assert.deepEqual(availableDetours(gs).map(d => d.target), ['g1_slab']);
    assert.equal(gs.storyFlag('slab_glade_1'), false, 'тайник не обязателен для дела');
    assert.equal(chapterNotes(gs).at(-1).lines.length, 2);
    go('lift_story_slab', { slabId: 'g1_slab' }, 'g2_verdict');
    assert.equal(gs.act('choose_suspect', { caseId: 'case_invisible_thief', suspectId: 'agafya' }).correct, false, 'неверный ответ — реплика, можно ещё раз');
    go('choose_suspect', { caseId: 'case_invisible_thief', suspectId: 'sporelings' }, 'g2_close');
    assert.equal(caseTalk(gs, 'agafya'), 'wait', 'без Настоя прозрения — ждёт');
    assert.equal(gs.act('close_story_case', { caseId: 'case_invisible_thief' }).reason, 'potion');
    const recipe = chapterGoal({ stepId: 'g2_close', title: 'Агафья' }, gs);
    assert.equal(recipe.needs.length, 2);
    assert.equal(recipe.pathId, 'grow:house_cauldron');
    brew(gs, 'det_insight');
    assert.equal(chapterGoal({ stepId: 'g2_close' }, gs).pathId, undefined);
    assert.equal(caseTalk(gs, 'agafya'), 'close');
    go('close_story_case', { caseId: 'case_invisible_thief' }, 'g3_open');
    assert.equal(caseTalk(gs, 'agafya'), 'done');
    assert.ok(CASE_THANKS.agafya);
    // --- Поляна 3: сбивчивый свидетель
    assert.equal(caseTalk(gs, 'savva'), 'open');
    go('open_story_case', { caseId: 'case_lying_miller_hand' }, 'g3_enter');
    go('collect_clue', { clueId: 'clue_boat_knot' }, 'g3_free');
    go('free_zone_familiar', { zoneId: 'glade_3_b' }, 'g3_boat');
    go('collect_clue', { clueId: 'clue_night_boat' }, 'g3_flour');
    go('collect_clue', { clueId: 'clue_golden_flour' }, 'g3_guard');
    assert.equal(gs.act('open_secret', { gladeId: 'glade_1' }).reason, 'spell:spell_ice', 'горячий ключ ждёт Лёд');
    win(gs, 'glade_3', 'guard_3');
    assert.ok(gs.data.unlockedSpells.includes('spell_ice'), 'Хозяйка пруда отдаёт Лёд');
    assert.equal(step(gs), 'g3_ritual');
    go('awaken_glade', { gladeId: 'glade_3' }, 'g3_verdict');
    assert.deepEqual(availableDetours(gs).map(d => d.target), ['hot_spring_1']);
    go('open_secret', { gladeId: 'glade_1' }, 'g3_verdict');
    go('choose_suspect', { caseId: 'case_lying_miller_hand', suspectId: 'slept' }, 'g3_close');
    brew(gs, 'det_truth');
    assert.equal(caseTalk(gs, 'savva'), 'close');
    go('close_story_case', { caseId: 'case_lying_miller_hand' }, 'g4_open');
    // --- Поляна 4: порча в колодце
    assert.equal(caseTalk(gs, 'gordey'), 'open');
    go('open_story_case', { caseId: 'case_poisoned_well' }, 'g4_enter');
    go('collect_clue', { clueId: 'clue_torn_sacks' }, 'g4_free');
    go('free_zone_familiar', { zoneId: 'glade_4_b' }, 'g4_ledger');
    go('collect_clue', { clueId: 'clue_miller_ledger' }, 'g4_seal');
    go('collect_clue', { clueId: 'clue_seal_wheel' }, 'g4_guard');
    win(gs, 'glade_4', 'guard_4');
    assert.ok(gs.data.unlockedSpells.includes('spell_whirlwind'), 'Мельник отдаёт Вихрь');
    assert.ok(POWER_LINES.whirlwind.pulse && byId.has(POWER_LINES.whirlwind.pulse), 'кот показывает облако спор');
    assert.equal(step(gs), 'g4_choice');
    assert.equal(gs.act('awaken_glade', { gladeId: 'glade_4' }).reason, 'choice');
    go('mill_moral_choice', { choice: 'exile' }, 'g4_ritual');
    assert.equal(gs.act('mill_moral_choice', { choice: 'pact' }).reason, 'already_chosen');
    assert.equal(gs.act('read_yasna_letter').reason, 'order', 'письмо появляется после ритуала');
    assert.equal(gladeStoryView(gs, 'yasna_letter').show, false);
    go('awaken_glade', { gladeId: 'glade_4' }, 'g4_letter');
    assert.equal(gladeStoryView(gs, 'yasna_letter').show, true);
    assert.equal(gs.act('read_mirra_scroll').reason, 'order', 'свиток — в самом конце');
    go('read_yasna_letter', null, 'g4_verdict');
    assert.equal(gladeStoryView(gs, 'yasna_letter').show, false, 'прочитанное письмо уходит в Журнал');
    go('choose_suspect', { caseId: 'case_poisoned_well', suspectId: 'greed' }, 'g4_close');
    assert.equal(caseTalk(gs, 'gordey'), 'wait', 'дело №4 закрывается у колодца, не у Гордея');
    assert.equal(gladeStoryView(gs, 'mirra_scroll').show, false);
    brew(gs, 'det_cleanse');
    const pot = gs.itemQty('det_cleanse');
    go('close_story_case', { caseId: 'case_poisoned_well' }, 'ch1_scroll');
    assert.equal(gs.itemQty('det_cleanse'), pot - 1, 'отвар вылит в колодец');
    assert.equal(gladeStoryView(gs, 'village_well').done, true);
    assert.equal(gladeStoryView(gs, 'mirra_scroll').show, true, 'бумажная птица прилетает к колодцу');
    // --- Финал
    assert.equal(gs.chapterOneDone, false);
    go('read_mirra_scroll');
    assert.equal(gs.chapterOneDone, true);
    const notes = chapterNotes(gs);
    assert.deepEqual(notes.map(n => n.title), [MIRRA_SCROLL.title, YASNA_LETTER.title, 'По следу мотылька']);
    assert.match(notes[1].lines[0], /Печать изнутри/);
    assert.match(notes[2].lines.at(-1), /только свою тень/);
    assert.equal(step(gs), null, 'все шаги главы пройдены');
    assert.equal(cur(), 'end');
    assert.ok(ev.some(([e, p]) => e === 'chapter_done' && p.chapter === 'chapter_1'));
    assert.equal(gs.act('read_mirra_scroll').reason, 'already');
    assert.equal(gladeStoryView(gs, 'mirra_scroll').show, false);
    assert.deepEqual(['case_hearth_ember', 'case_invisible_thief', 'case_lying_miller_hand', 'case_poisoned_well'].filter((c) => gs.data.casesCompleted.includes(c)).length, 4);
    for (const fam of ['fam_fox', 'fam_owl', 'fam_raven']) assert.ok(gs.data.units[fam]?.unlocked, `${fam} в отряде`);
    assert.deepEqual([...gs.data.worldState.awakenedGlades].sort(), ['glade_1', 'glade_2', 'glade_3', 'glade_4']);
  } finally {
    linkChapterGame(null);
  }
});

test('Новые действия — в таблице act(): у каждого RPC и операция сервера этапа 13', () => {
  for (const [name, op] of [['open_story_case', 'open_case'], ['lift_story_slab', 'lift_slab'], ['read_yasna_letter', 'story_flag'], ['read_mirra_scroll', 'chapter_done']]) {
    assert.equal(ACTIONS[name]?.rpc, 'claim_world_and_case', name);
    assert.equal(ACTIONS[name].op, op, name);
  }
  // свиток не читается в обход: дела по порядку, письмо — после ритуала
  const gs = afterLadder(fresh());
  gs.data.casesCompleted.push('case_invisible_thief', 'case_lying_miller_hand', 'case_poisoned_well');
  assert.equal(gs.act('read_mirra_scroll').reason, 'order', 'без письма Ясны свиток не прилетает');
  assert.equal(gladeStoryView(gs, 'mirra_scroll').show, false);
});

test('Предметы сюжета в мире: видны по сюжету, стоят в своих участках, картинки — в пакетах', () => {
  const gs = afterLadder(fresh());
  assert.deepEqual(gladeStoryView(gs, 'g1_slab'), { show: true, active: true, done: false }, 'плита видна с первой сессии');
  assert.equal(gladeStoryView(gs, 'g2c_stone').active, true);
  assert.equal(gladeStoryView(gs, 'village_well').done, false);
  assert.equal(gladeStoryView(gs, 'yasna_letter').show, false);
  assert.equal(gladeStoryView(gs, 'mirra_scroll').show, false);
  const has = (k) => k === 'fx_dot' || ['core', 'chapter1', 'chapter1_far'].some((p) => PACK_IMAGES[p][k]);
  for (const o of GLADE_STORY_OBJECTS) {
    assert.ok(byId.get(o.id) === o, `${o.id} — в INTERACTIVES`);
    assert.ok(has(o.texture), `${o.id}: ${o.texture} грузится`);
    if (o.zoneId) assert.equal(o.zoneId.slice(0, 7), o.glade, `${o.id}: участок своей поляны`);
  }
  for (const k of ['prop_village_well', 'prop_mirra_scroll', 'prop_yasna_letter', 'icon_det_cleanse', 'world_stash_empty']) assert.ok(PACK_IMAGES.chapter1[k], `${k} — с деревней`);
  for (const k of ['portrait_mirra', 'bg_hut_yard_day', 'portrait_cat_keeper_proud']) assert.ok(artManifest.assets[k]?.path || WORLD_ART[k], `${k}: картинка окна финала`);
  // колодец и птица — в деревне, рядом друг с другом
  const well = byId.get('village_well');
  const bird = byId.get('mirra_scroll');
  assert.ok(Math.hypot(well.x - bird.x, well.y - bird.y) < 160, 'птица садится у колодца');
});

test('Сохранение этапов 7–10: пробуждённая тропа засчитывает камень, улика или закрытое дело — открытое дело', () => {
  const base = createInitialState();
  const old = JSON.parse(JSON.stringify(afterLadder(fresh()).data));
  old.worldState.awakenedGlades.push('glade_2');
  old.casesCompleted.push('case_invisible_thief');
  old.story.clues.push('clue_boat_knot');
  const coins = old.coins;
  const m = migrateSave(old, base);
  assert.equal(m.story.flags.g2_stone_lifted, true);
  assert.equal(m.story.flags.ritual_glade_2, true, 'уже пробуждённое Сердце не блокирует маршрут');
  assert.equal(m.story.flags.case_2_opened, true);
  assert.equal(m.story.flags.case_3_opened, true);
  assert.equal(m.story.flags.case_4_opened, undefined);
  assert.equal(m.story.flags.slab_glade_1, undefined, 'тайник под плитой — игрок откроет сам');
  assert.equal(m.coins, coins, 'прогресс не тронут');
  assert.equal(m.saveVersion, base.saveVersion ?? m.saveVersion);
  const again = migrateSave(JSON.parse(JSON.stringify(m)), createInitialState());
  assert.deepEqual(again.story.flags, m.story.flags, 'повтор ничего не меняет');
  // свежий профиль — без новых флагов
  const clean = migrateSave(JSON.parse(JSON.stringify(fresh().data)), createInitialState());
  for (const f of ['g2_stone_lifted', 'case_2_opened', 'case_3_opened', 'case_4_opened']) assert.equal(clean.story.flags[f], undefined, f);
});

test('Тексты финала: формы ведьмы и колдуна, Мирра лично — только во второй главе, город — Ведьмин Град', () => {
  const texts = [
    ...Object.values(GLADE_STEP_LINES).map((l) => l.text),
    ...Object.values(CASE_OPENERS).flatMap((o) => [...o.lines, o.wait, o.after].filter(Boolean)),
    ...Object.values(SLAB_LINES), ...Object.values(WELL_LINES), ...Object.values(CASE_THANKS),
    YASNA_LETTER.text, YASNA_LETTER.after, ...MIRRA_SCROLL.text, ...CHAPTER_END.lines, CHAPTER_END.cat,
    ...Object.values(storyConfig.gladeLines).flatMap((g) => Object.values(g)).map((l) => (typeof l === 'string' ? l : l?.text)).filter(Boolean),
  ];
  for (const t of texts) {
    for (const gender of ['witch', 'warlock']) {
      const s = lineFor(t, gender);
      assert.ok(!/[{}|]/.test(s), `без шаблона: ${s}`);
    }
  }
  assert.match(lineFor(MIRRA_SCROLL.text[0], 'warlock'), /^Колдун/);
  assert.match(lineFor(MIRRA_SCROLL.text[0], 'witch'), /^Ведьма/);
  assert.match(lineFor(CASE_OPENERS.agafya.wait, 'warlock'), /нашёл/);
  assert.equal(MIRRA_SCROLL.sign, '— Мирра');
  assert.equal(storyConfig.speakers.mirra?.portrait, 'portrait_mirra');
  assert.equal(storyConfig.speakers.matryona, undefined, 'Матрёны в главе 1 больше нет');
  assert.equal(MIRRA_AFTER, 'ch2_start', 'Мирра лично — во второй главе');
  const city = locationById('city');
  assert.equal(city.name, 'Ведьмин Град');
  assert.match(city.lockedText, /второй главе/);
});

test('У каждого спасения и Сердца есть обратимый опыт, выход и ручной выбор', () => {
  for (const [id, trial] of Object.entries({ ...MAGIC, ...HEARTS })) {
    assert.ok(byId.has(id) || id.startsWith('glade_'), id);
    let modal, result = 0, hint;
    const target = {
      cfg: { label: id }, sprite: { active: true }, isDone: () => false,
      react() {}, scene: { dialog: m => { modal = m; }, toast: text => { hint = text; } },
    };
    tryMagic(target, trial, 0xffc900, () => { result++; });
    assert.equal(result, 0, 'простой подход не колдует');
    assert.equal(modal.buttons.filter(b => b.cancel).length, 1);
    assert.equal(modal.buttons.some(b => b.primary), false, 'ответ не подсвечен');
    const bad = trial.choices.findIndex(x => x.miss);
    modal.buttons[bad].onClick();
    assert.equal(hint, trial.choices[bad].miss);
    assert.equal(result, 0, 'неудачная попытка не вызывает действие');
    modal.buttons[trial.choices.findIndex(x => !x.miss)].onClick();
    assert.equal(result, 1);
  }
  assert.equal(Object.keys(HEARTS).length, 4);
  assert.deepEqual(Object.keys(EVIDENCE).sort(), Object.keys(storyConfig.clues).sort());
});

test('Улики можно найти раньше жителя; чужое дело не списывает зелье, финал не выдаётся в обход', () => {
  const g = afterLadder(fresh());
  const caseId = 'case_lying_miller_hand';
  assert.equal(g.act('mill_moral_choice', { choice: 'exile' }).reason, 'guard');
  assert.equal(g.data.worldState.chapterChoice, null);
  assert.equal(g.act('complete_case', { caseId: 'case_invisible_thief' }).reason, 'verdict');
  for (const clueId of ['clue_golden_flour', 'clue_night_boat', 'clue_boat_knot']) g.act('collect_clue', { clueId });
  assert.equal(g.caseOpened(caseId), true);
  assert.equal(g.act('choose_suspect', { caseId, suspectId: 'slept' }).correct, true);
  brew(g, 'det_truth');
  const before = g.itemQty('det_truth');
  assert.equal(g.act('close_story_case', { caseId }).reason, 'order');
  assert.equal(g.itemQty('det_truth'), before);
  assert.equal(caseTalk(g, 'savva'), null);
  assert.equal(step(g), 'g2_open');
  g.data.casesCompleted.push('case_poisoned_well');
  g.data.story.flags.yasna_letter = true;
  assert.equal(g.act('read_mirra_scroll').reason, 'order');
  assert.equal(gladeStoryView(g, 'mirra_scroll').show, false);
  assert.equal(g.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_raven' }).reason, 'unknown');
});

console.log(`\n✓ Этап 11: ${passed} проверок`);
