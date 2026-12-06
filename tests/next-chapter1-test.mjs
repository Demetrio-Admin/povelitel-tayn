#!/usr/bin/env node
/**
 * tests/next-chapter1-test.mjs — новая версия, этап 7: карта главы 1 «Иней» в формате мира первой версии.
 * Заречье на месте леса Мирры: Хижина, Светлый Брод, четыре поляны по три участка; наполнение участков — из прототипа
 * (config/chapter1/zones.json) с прежними id. Весь край проходим, пока корни и иней не держат тропы; за ними — стражи
 * и Сердца. Шаги главы ведут от корней через стражей и Сердца к финалу; старое сохранение из леса переезжает во двор.
 *   node tests/next-chapter1-test.mjs
 */
import assert from 'node:assert/strict';
import zonesConfig from '../config/chapter1/zones.json' with { type: 'json' };
import { LOCATIONS, locationById } from '../src/next/config/locations.js';
import { INTERACTIVES, ENEMY_SPAWNS, ZONES } from '../src/next/config/world.layout.js';
import { PACK_IMAGES, packsForLocation } from '../src/next/config/assets.packs.js';
import {
  CH1_RECT, CH1_AREAS, CH1_ARRIVAL, GLADE_IDS, areaAt, legacyForestPoint, chapter1MapData,
} from '../src/next/config/chapter1.plan.js';
import {
  CH1_INTERACTIVES, CH1_ENEMY_SPAWNS, CH1_ZONES, ch1Flag, frostOpen, gladeStatus, awakeCount,
} from '../src/next/config/chapter1.content.js';
import { resolveMap, applyPos } from '../src/next/world/mapData.js';
import { buildTerrain } from '../src/next/world/terrain.js';
import { checkWalkability, BEHIND_GATES } from '../src/next/world/check.js';
import { migrateChapter1Save } from '../src/next/world/chapter1Migration.js';
import { QUEST_STEPS } from '../src/next/config/events.js';
import { STEP_GUIDE } from '../src/next/config/guidance.js';
import { STEP_WHY } from '../src/next/config/story.js';
import { linkChapterGame } from '../src/next/game/chapterLink.js';
import { GameStateStore } from '../src/next/game/GameState.js';
import { GameState } from '../src/next/state/GameState.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };
const memStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const fresh = () => { const gs = new GameStateStore(); gs.init(null, { reset: true }); return gs; };
const inRect = (p, r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
const ALL = [...INTERACTIVES, ...ENEMY_SPAWNS];
const byId = new Map(ALL.map((o) => [o.id, o]));

console.log('=== Новая версия, этап 7: карта главы 1 ===');

test('Заречье — локация главы 1 на холсте леса Мирры (x 0–3600), не задевает другие локации', () => {
  const loc = locationById('forest');
  assert.equal(loc.name, 'Заречье');
  assert.match(loc.subtitle, /Иней/);
  assert.deepEqual(loc.rect, CH1_RECT);
  for (const other of LOCATIONS.filter((l) => l.id !== 'forest' && !l.interior)) {
    const r = other.rect;
    const overlap = r.x < CH1_RECT.x + CH1_RECT.w && r.x + r.w > CH1_RECT.x && r.y < CH1_RECT.y + CH1_RECT.h && r.y + r.h > CH1_RECT.y;
    assert.equal(overlap, false, `${other.id} пересекает Заречье`);
  }
  assert.ok(inRect(CH1_ARRIVAL, CH1_RECT) && inRect(loc.arrival, CH1_RECT), 'прибытие — во дворе Хижины');
  assert.deepEqual(packsForLocation(loc), ['core', 'chapter1'], 'деревня и поляны 2–4 подкачиваются в фоне');
});

test('Четыре поляны по три участка; каждый участок — своя зона мира с поляной в подписи', () => {
  assert.equal(Object.keys(CH1_AREAS).length, 12);
  for (const g of GLADE_IDS) assert.equal(Object.values(CH1_AREAS).filter((a) => a.glade === g).length, 3, g);
  for (const a of Object.values(CH1_AREAS)) {
    const z = ZONES.find((x) => x.id === a.id);
    assert.ok(z && z.area && z.sub, `зона ${a.id}`);
    assert.ok(inRect(z.safePoint, a), `${a.id}: безопасная точка внутри участка`);
  }
  assert.ok(ZONES.some((z) => z.id === 'village' && z.name === 'Светлый Брод'));
});

test('Наполнение участков из прототипа: травы, тайные травы, сундуки, загадки, находки, группы, матёрые, сюжет — с прежними id', () => {
  let n = 0;
  for (const [zid, z] of Object.entries(zonesConfig.zones)) {
    const ids = [
      ...z.nodes.map((x) => x.id), ...z.hidden.map((x) => x.id), ...z.chests.map((x) => x.id), ...z.puzzles.map((x) => x.id),
      ...z.finds.map((x) => x.id), ...z.groups.map((x) => x.id), ...(z.veteran ? [z.veteran.id] : []), ...(z.story && z.story.kind !== 'none' ? [z.story.id] : []),
    ];
    for (const id of ids) {
      const o = byId.get(id);
      assert.ok(o, `${zid}: нет ${id}`);
      assert.ok(inRect(o, CH1_AREAS[zid]), `${id} вне участка ${zid}`);
      n++;
    }
  }
  assert.ok(n > 250, `предметов и кошмаров на участках: ${n}`);
  for (const g of GLADE_IDS) assert.ok(byId.get(`guard_${g.slice(-1)}`)?.kind === 'zone_guard', `страж ${g}`);
});

test('Id мира уникальны; у каждого предмета края есть картинка в пакетах', () => {
  const seen = new Set();
  for (const o of ALL) { assert.ok(!seen.has(o.id), `повтор id ${o.id}`); seen.add(o.id); }
  const has = (k) => ['core', 'chapter1', 'chapter1_far'].some((id) => PACK_IMAGES[id][k]);
  const missing = new Set();
  for (const o of [...CH1_INTERACTIVES, ...CH1_ENEMY_SPAWNS]) if (o.texture && !has(o.texture)) missing.add(`${o.id}:${o.texture}`);
  for (const p of chapter1MapData().props) if (!has(p.k)) missing.add(`${p.id}:${p.k}`);
  assert.deepEqual([...missing], []);
});

test('Старого леса нет: алтарь, круг Огня, Древние ворота, стражи и их декор ушли; двор и Хижина на месте', () => {
  for (const id of ['lunar_altar', 'fire_circle', 'ancient_gate', 'heavy_boulder', 'forest_guardian_01', 'node_trial', 'forest_node', 'npc_selena', 'scavenger_01']) {
    assert.equal(byId.has(id), false, `${id} остался`);
  }
  for (const id of ['magic_book', 'house_cauldron', 'hub_stove', 'hub_well', 'npc_mirra', 'corrupted_roots', 'exit_forest', 'npc_goran', 'scavenger_02']) {
    assert.ok(byId.has(id), `${id} пропал`);
  }
  const m = resolveMap();
  const stray = m.props.filter((p) => !String(p.id).startsWith('ch1_') && legacyForestPoint(p));
  assert.deepEqual(stray.map((p) => p.id).slice(0, 5), [], 'декор старого леса на месте полян');
  assert.ok(areaAt(byId.get('scavenger_02').x, byId.get('scavenger_02').y)?.id === 'glade_1_a', 'Горанов падальщик — на опушке');
});

test('Весь край проходим с открытыми корнями и инеем; стражи и Сердца — только за ними', () => {
  const m = resolveMap();
  const terrain = buildTerrain({ ROADS: m.roads, WATERS: m.waters });
  const here = (o) => inRect(o, CH1_RECT);
  const problems = checkWalkability({
    colliders: m.colliders, props: m.props, terrain,
    interactives: applyPos(INTERACTIVES, m.pos).filter(here), enemies: applyPos(ENEMY_SPAWNS, m.pos).filter(here),
  });
  assert.deepEqual(problems.map((p) => p.text), []);
  assert.deepEqual(BEHIND_GATES, ['guard_1', 'g1b_heart', 'guard_2', 'g2c_heart', 'guard_3', 'g3c_heart', 'guard_4', 'g4c_heart']);
});

test('Поляны: закрыта → спит (серебро) → пробуждена (золото); иней тает после предыдущего Сердца', () => {
  const gs = fresh();
  const world = new GameState(memStorage());
  assert.equal(gladeStatus(gs, world, 'glade_1'), 'locked', 'корни держат опушку');
  world.markEvent('fire_gate_open');
  assert.equal(gladeStatus(gs, world, 'glade_1'), 'sleep');
  assert.equal(gladeStatus(gs, world, 'glade_2'), 'locked');
  assert.equal(frostOpen(gs, 'glade_2'), false);
  gs.data.worldState.awakenedGlades = ['glade_1'];
  assert.equal(gladeStatus(gs, world, 'glade_1'), 'awake');
  assert.equal(frostOpen(gs, 'glade_2'), true);
  assert.equal(gladeStatus(gs, world, 'glade_2'), 'sleep');
  assert.equal(ch1Flag(gs, 'ch1_glade_1_awake'), true, 'иней поляны 1 сходит');
  assert.equal(ch1Flag(gs, 'ch1_glade_2_awake'), false);
  assert.equal(awakeCount(gs), 1);
  assert.ok(CH1_ZONES.every((z) => z.id === 'village' || z.glade), 'у каждого участка — своя поляна');
});

test('Шаги главы: пролог → деревня → корни → Поляна 1 (дело пекаря) → лестница → поляны 2–4 (этап 11) → финал; у каждого шага есть цель, подсказка и «зачем»', () => {
  const gs = fresh();
  linkChapterGame(gs);
  const world = new GameState(memStorage());
  const cur = () => QUEST_STEPS.find((s) => !s.done(world)).id;
  const ids = QUEST_STEPS.slice(0, QUEST_STEPS.findIndex((s) => s.id === 'end') + 1).map((s) => s.id);
  assert.deepEqual(ids, ['p3_badger', 'p4_fight', 'p5_seal', 'p7_well', 'p8_book', 'p8_herbs', 'p8_brew', 'p9_tikhon', 'v1_village', 'roots',
    'g1_cocoon', 'g1_seal', 'g1_tracks', 'g1_guard', 'g1_ritual', 'g1_verdict', 'g1_oven',
    'l1_powers', 'l2_hunt', 'l3_garden', 'l4_frol', 'l5_requests',   // этап 9: лестница открытий
    'l6_tower', 'l7_depth',   // этап 10: Башня снов и глубина сна
    // этап 11: поляны 2–4 и финал — шаги движка сцен (весь путь проверяет next-finale-test.mjs)
    'g2_open', 'g2_enter', 'g2_free', 'g2_spores', 'g2_seal', 'g2_guard', 'g2_lift', 'g2_ritual', 'g2_slab', 'g2_verdict', 'g2_close',
    'g3_open', 'g3_enter', 'g3_free', 'g3_boat', 'g3_flour', 'g3_guard', 'g3_ritual', 'g3_ice', 'g3_verdict', 'g3_close',
    'g4_open', 'g4_enter', 'g4_free', 'g4_ledger', 'g4_seal', 'g4_guard', 'g4_choice', 'g4_ritual', 'g4_letter', 'g4_verdict', 'g4_close',
    'ch1_scroll', 'end']);
  // пролог (этап 8): крыльцо, колодец, Книга, варка, калитка, печь Тихона
  assert.equal(cur(), 'p3_badger');
  gs.act('story_begin', { gender: 'witch' });
  gs.act('rescue_badger');
  assert.equal(cur(), 'p4_fight');
  gs.completeTutorialCombat();
  gs.act('inspect_seal');
  assert.equal(cur(), 'p7_well');
  gs.act('story_reveal_well');
  gs.act('story_well_choose', { familiarId: 'fam_stone_turtle' });
  for (const step of ['book_opened', 'brew_herb_1', 'brew_herb_2', 'brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done']) gs.act('story_brew_step', { step });
  assert.equal(cur(), 'p9_tikhon');
  gs.act('story_answer_gate');
  assert.equal(cur(), 'v1_village');
  gs.act('collect_clue', { clueId: 'clue_frost_in_oven' });
  assert.equal(cur(), 'roots');
  world.markEvent('fire_gate_open');
  assert.equal(cur(), 'g1_cocoon');
  // Поляна 1 закрыта делом пекаря — дальше поляны 2–4: страж и Сердце
  gs.data.casesCompleted.push('case_hearth_ember');
  gs.data.units.fam_hedgehog = { ...(gs.data.units.fam_hedgehog || {}), unlocked: true };
  gs.data.story.clues.push('clue_seal_stone', 'clue_thorns_soot');
  gs.data.worldState.defeatedGuards = { glade_1: { guard_1: true } };
  gs.data.story.flags.ritual_done = true;
  gs.data.story.flags.verdict_done = true;
  // этап 9: дело пекаря закрыто — лестница открытий по одной ступени, дальше поляны 2–4
  const ladder = [];
  for (const id of ['powers', 'hunt', 'garden', 'frol', 'requests', 'tower', 'depth']) { ladder.push(cur()); gs.data.ladder.first[id] = true; }
  assert.deepEqual(ladder, ['l1_powers', 'l2_hunt', 'l3_garden', 'l4_frol', 'l5_requests', 'l6_tower', 'l7_depth']);
  // этап 11: дальше — дело №2 у Агафьи; глава пройдена (свиток Мирры → событие мира) — остаётся финальная цель
  assert.equal(cur(), 'g2_open');
  world.markEvent('chapter_1_complete');
  assert.equal(cur(), 'end');
  for (const id of ids) {
    assert.ok(STEP_GUIDE[id]?.targets?.every((t) => byId.has(t)), `${id}: цели наведения есть в мире`);
    assert.ok(STEP_WHY[id], `${id}: «зачем»`);
  }
  // прошедшие главу 1 в старом лесу не возвращаются на поляны
  const gs2 = fresh(); linkChapterGame(gs2);
  const old = new GameState(memStorage());
  for (const e of ['unlock_telekinesis_1', 'first_world_interaction', 'chapter_1_complete']) old.markEvent(e);
  assert.equal(QUEST_STEPS.find((s) => !s.done(old)).id, 'end');
  linkChapterGame(null);
});

test('Старое сохранение: героиня из исчезнувшего леса — во двор, бои с ушедшими врагами сняты; повтор ничего не меняет', () => {
  const st = new GameState(memStorage());
  st.data.player = { x: 900, y: 1200 };          // у бывшего алтаря
  st.data.safePoint = { x: 1500, y: 4300 };      // двор — остаётся
  st.setObject('enc:scavenger_01', { state: 'lost', x: 900, y: 1300 });
  st.setObject('enc:g1a_group_1', { state: 'lost', x: 600, y: 3800 });
  st.data.coins = 77;
  const live = new Set(ENEMY_SPAWNS.map((e) => e.id));
  assert.equal(migrateChapter1Save(st, live), true);
  assert.deepEqual(st.data.player, CH1_ARRIVAL);
  assert.deepEqual(st.data.safePoint, { x: 1500, y: 4300 });
  assert.equal(st.getObject('enc:scavenger_01'), null);
  assert.ok(st.getObject('enc:g1a_group_1'), 'бой с живым кошмаром края не трогаем');
  assert.equal(st.data.coins, 77);
  st.data.player = { x: 600, y: 3800 };
  assert.equal(migrateChapter1Save(st, live), false, 'второй раз — ничего');
  assert.deepEqual(st.data.player, { x: 600, y: 3800 });
});

console.log(`\n✓ Этап 7: ${passed} проверок`);
