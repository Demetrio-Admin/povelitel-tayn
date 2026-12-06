#!/usr/bin/env node
/**
 * tests/next-daily-test.mjs — новая версия, этап 9: каждый день и лестница открытий 1–5 (дизайн, раздел 10.3).
 * Без браузера: ступени по одной («Силы» → Охота → огород → Лавка Фрола → просьбы), первая охота и первая покупка даром,
 * семя Спорика, первая просьба по силам, пыль Терновницы, каравай, сонный тайник на поляне из сна, журнал и места во
 * дворе, прошедшие главу 1 в старом лесу, сохранение.
 *   node tests/next-daily-test.mjs
 */
import assert from 'node:assert/strict';
import { GameStateStore } from '../src/next/game/GameState.js';
import { migrateSave } from '../src/next/game/save.js';
import { createInitialState } from '../src/next/game/initialState.js';
import { GameState } from '../src/next/state/GameState.js';
import { linkChapterGame } from '../src/next/game/chapterLink.js';
import { DAILY } from '../src/next/game/systems/daily.js';
import {
  LADDER, LADDER_IDS, DAILY_OBJECTS, DAILY_ART, THORN_DUST, GARDEN_STARTER_SEED, STARTER_REQUEST, LADDER_SPEAKERS,
} from '../src/next/config/ladder.js';
import { INTERACTIVES } from '../src/next/config/world.layout.js';
import { QUEST_STEPS, ladderStepId } from '../src/next/config/events.js';
import { STEP_GUIDE } from '../src/next/config/guidance.js';
import { STEP_WHY } from '../src/next/config/story.js';
import { PACK_IMAGES } from '../src/next/config/assets.packs.js';
import { protoPoint, areaOf } from '../src/next/config/chapter1.plan.js';
import { ACTIONS } from '../src/next/game/actions.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };
const fresh = () => { const gs = new GameStateStore(); gs.init(null, { reset: true }); return gs; };
function memStorage() { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
const byId = new Map(INTERACTIVES.map((o) => [o.id, o]));
const H = 3600 * 1000;

/** Поляна 1 пройдена: страж пал, Сердце бьётся, уголёк в печи (дело пекаря закрыто). Героиня 5-го уровня. */
function afterGlade1(gs) {
  gs.data.worldState.masteredGlades.push('glade_1');
  (gs.data.worldState.awakenedGlades ||= []).push('glade_1');
  gs.data.casesCompleted.push('case_hearth_ember');
  gs.data.heroLevel = 5;
  gs.data.coins = 1000;
  gs.addItem('rune_dust', THORN_DUST);
  return gs;
}
const rungs = (gs) => LADDER_IDS.filter((id) => gs.ladderOpen(id));

console.log('=== Новая версия, этап 9: каждый день и лестница открытий ===');

test('До дела пекаря лестница закрыта: ни Охоты, ни огорода, ни Лавки, ни просьб; действия отвечают locked', () => {
  const gs = fresh();
  gs.data.worldState.masteredGlades.push('glade_1');   // страж пал, но уголёк ещё не в печи
  assert.deepEqual(rungs(gs), []);
  assert.equal(gs.ladderFresh, null);
  assert.equal(gs.canHunt('glade_1', 'herbs').reason, 'locked');
  assert.equal(gs.act('garden_plant', { bed: 0, herb: 'lunar_herb' }).reason, 'locked');
  assert.equal(gs.act('frol_buy', { offerId: 'forest_0' }).reason, 'locked');
  assert.equal(gs.act('fulfill_request', { requestId: STARTER_REQUEST.id }).reason, 'locked');
  assert.equal(gs.act('claim_daily_chest').reason, 'locked');
  assert.ok(!gs.bookTabs.includes('tasks'), 'закладки «Задания» ещё нет');
  assert.equal(gs.karavaiReady, false);
});

test('Пыль Терновницы: первая победа над стражем Поляны 1 даёт не меньше рунной пыли, чем нужно на Огонь 2', () => {
  const gs = fresh();
  gs.data.heroLevel = 5;
  const before = gs.itemQty('rune_dust');
  const r = gs.applyCombatOutcome({ mode: 'glade', gladeId: 'glade_1', guardId: 'guard_1' }, { victory: true, enemiesDefeated: 1 });
  assert.ok(r.rune_dust >= THORN_DUST, 'в награде — пыль');
  assert.ok(gs.itemQty('rune_dust') - before >= THORN_DUST);
  assert.ok(THORN_DUST >= 4, 'хватает на Огонь 2 (4 пыли)');
});

test('Одно новое за раз: «Силы» (Огонь 2) → Охота (одна охота) → огород (семя) → Лавка (покупка) → просьбы (одна просьба)', () => {
  const gs = afterGlade1(fresh());
  assert.deepEqual(rungs(gs), ['powers']);
  assert.equal(gs.ladderFresh.id, 'powers', 'строка «Сил» ещё не сказана');
  assert.ok(gs.act('ladder_seen', { id: 'powers' }).ok);
  assert.equal(gs.act('ladder_seen', { id: 'powers' }).reason, 'already', 'строка — один раз');
  assert.equal(gs.act('ladder_seen', { id: 'hunt' }).reason, 'locked', 'закрытую ступень не объявить');
  assert.equal(gs.ladderFresh, null);
  // 1 → 2: Огонь до 2-го уровня
  assert.ok(gs.act('power_upgrade', { power: 'fire' }).ok);
  assert.deepEqual(rungs(gs), ['powers', 'hunt']);
  assert.equal(gs.ladderFresh.id, 'hunt');
  assert.equal(gs.ladderFresh.who, 'goran');
  // 2 → 3: одна охота
  assert.ok(gs.resolveHunt('glade_1', 'herbs').ok, 'победа на Охоте');
  assert.deepEqual(rungs(gs), ['powers', 'hunt', 'garden']);
  // 3 → 4: Спорик нашёл семя — первое семя в грядку
  assert.ok(gs.act('ladder_seen', { id: 'garden' }).ok);
  assert.ok(gs.garden.seeds.includes(GARDEN_STARTER_SEED), 'семечко Спорика');
  assert.ok(gs.act('garden_plant', { bed: 0, herb: GARDEN_STARTER_SEED }).ok);
  assert.deepEqual(rungs(gs), ['powers', 'hunt', 'garden', 'frol']);
  // 4 → 5: покупка у Фрола
  assert.ok(gs.act('frol_buy', { offerId: gs.frolShelf[0].id }).ok);
  assert.deepEqual(rungs(gs), LADDER_IDS.slice(0, 5));
  assert.ok(gs.bookTabs.includes('tasks'), 'закладка «Задания» — с пятой ступенью');
  // 5: одна просьба
  assert.equal(gs.ladderDone('requests'), false);
  gs.addItem('lunar_herb', 3);
  assert.ok(gs.act('fulfill_request', { requestId: STARTER_REQUEST.id }).ok);
  assert.equal(gs.ladderDone('requests'), true);
  assert.deepEqual(gs.ladderRungs.map((r) => r.done), [true, true, true, true, true, false, false]);
  assert.equal(gs.ladderOpen('tower'), true, 'этап 10: шестая ступень — Башня снов');
});

test('Первая охота — даром (лунная энергия не тратится), дальше — 6 капель; бой Охоты возвращает в мир', () => {
  const gs = afterGlade1(fresh());
  gs.act('power_upgrade', { power: 'fire' });
  gs.data.moonEnergy = 0;
  assert.equal(gs.ladderFree('hunt'), true);
  assert.equal(gs.huntInfo('glade_1').cost, 0);
  assert.ok(gs.canHunt('glade_1', 'herbs').ok, 'без энергии — можно: первая за счёт Горана');
  const meta = gs.huntMeta('glade_1', 'herbs');
  assert.equal(meta.mode, 'hunt');
  assert.equal(meta.returnScene, 'ExplorationScene', 'после боя — в мир, на то же место');
  assert.equal(meta.spawnId, 'daily_hunt');
  const rewards = gs.applyCombatOutcome(meta, { victory: true, enemiesDefeated: 3 });
  assert.ok(rewards.lunar_herb > 0, 'добыча Охоты на травы');
  assert.equal(gs.data.moonEnergy, 0, 'энергия не тронута');
  assert.equal(gs.ladderFree('hunt'), false);
  assert.equal(gs.huntInfo('glade_1').cost, DAILY.hunt.energyCost);
  assert.equal(gs.canHunt('glade_1', 'herbs').reason, 'moon_energy');
  gs.data.moonEnergy = 10;
  assert.ok(gs.resolveHunt('glade_1', 'items').ok);
  assert.equal(gs.data.moonEnergy, 10 - DAILY.hunt.energyCost);
});

test('Первая покупка у Фрола — даром, вторая — за монеты; новая полка — с открытой Лавкой', () => {
  const gs = afterGlade1(fresh());
  gs.ladder.first = { powers: true, hunt: true, garden: true };
  assert.ok(gs.ladderOpen('frol'));
  gs.data.coins = 0;
  gs.data.sapphires = 0;
  const [a, b] = gs.frolShelf;
  assert.equal(a.free, true);
  const r = gs.act('frol_buy', { offerId: a.id });
  assert.ok(r.ok && r.free, 'даром, хоть монет и нет');
  assert.equal(gs.data.coins, 0);
  assert.equal(gs.frolShelf[0].free, false);
  assert.equal(gs.act('frol_buy', { offerId: b.id }).ok, false, 'дальше — за монеты');
  gs.data.coins = 5000;
  assert.ok(gs.act('frol_buy', { offerId: b.id }).ok);
  assert.ok(gs.data.coins < 5000);
  assert.equal(gs.act('frol_refresh').reason, 'sapphires', 'новая полка — за сапфиры');
});

test('Огород: семя Спорика растёт часы и даёт травы; первая просьба (3 лунные травы) — всем по силам и уходит после первой', () => {
  const gs = afterGlade1(fresh());
  gs.ladder.first = { powers: true, hunt: true };
  gs.act('ladder_seen', { id: 'garden' });
  const t0 = Date.now();
  assert.ok(gs.plantSeed(1, GARDEN_STARTER_SEED, t0).ok);
  assert.equal(gs.harvestBed(1, t0 + H).reason, 'growing');
  const herbsBefore = gs.itemQty('lunar_herb');
  assert.ok(gs.harvestBed(1, t0 + DAILY.garden.seeds[GARDEN_STARTER_SEED].hours * H + 1).ok);
  assert.equal(gs.itemQty('lunar_herb') - herbsBefore, DAILY.garden.seeds[GARDEN_STARTER_SEED].yield);
  // доска
  gs.ladder.first.frol = true;
  const reqs = gs.dailyRequests;
  assert.equal(reqs[0].id, STARTER_REQUEST.id, 'первой на доске — просьба по силам');
  assert.deepEqual(STARTER_REQUEST.need, { lunar_herb: 3 });
  assert.equal(reqs[0].can, gs.itemQty('lunar_herb') >= 3);
  gs.addItem('lunar_herb', 3);
  assert.ok(gs.act('fulfill_request', { requestId: STARTER_REQUEST.id }).ok);
  assert.ok(!gs.dailyRequests.some((r) => r.id === STARTER_REQUEST.id), 'дальше доска живёт по дням');
});

test('Каравай Тихона: на крыльце с первой ступени (Огонь 2), раз в день', () => {
  const gs = afterGlade1(fresh());
  assert.equal(gs.karavaiReady, false, 'одно новое за раз: сначала «Силы»');
  gs.act('power_upgrade', { power: 'fire' });
  assert.equal(gs.karavaiReady, true);
  const r = gs.act('claim_karavai');
  assert.ok(r.ok);
  assert.deepEqual(r.reward, DAILY.karavai.reward);
  assert.equal(gs.karavaiReady, false);
  assert.equal(gs.act('claim_karavai').ok, false, 'завтра — новый');
});

test('Сонный тайник дня: после утреннего сна стоит на поляне из сна (точка мира внутри участка), берётся один раз', () => {
  const gs = afterGlade1(fresh());
  gs.act('story_flag', { flag: 'session_end_line' });
  assert.equal(gs.dreamCache, null);
  assert.ok(gs.act('watch_dream').ok);
  const c = gs.dreamCache;
  assert.ok(c && c.zoneId.startsWith(c.glade));
  const p = protoPoint(c.zoneId, c.x, c.y);
  const a = areaOf(c.zoneId);
  assert.ok(p.x >= a.x && p.x <= a.x + a.w && p.y >= a.y && p.y <= a.y + a.h, 'тайник — на участке из сна');
  const r = gs.act('take_dream_cache');
  assert.ok(r.ok);
  assert.equal(gs.dreamCache, null);
  assert.equal(gs.act('take_dream_cache').ok, false);
});

test('Журнал: после печи Тихона — ступени l1–l5, у каждой цель в мире, подсказка и «зачем»; дальше — Грибная тропа', () => {
  const gs = afterGlade1(fresh());
  linkChapterGame(gs);
  const world = new GameState(memStorage());
  const ids = QUEST_STEPS.map((s) => s.id);
  const i = ids.indexOf('g1_oven');
  assert.deepEqual(ids.slice(i + 1, i + 2 + LADDER.length), [...LADDER.map(ladderStepId), 'g2_guard']);
  for (const r of LADDER) {
    const id = ladderStepId(r);
    assert.deepEqual(STEP_GUIDE[id].targets, [r.target]);
    assert.ok(byId.has(r.target), `${id}: ${r.target} есть в мире`);
    assert.ok(STEP_GUIDE[id].hints[0] && STEP_WHY[id] && r.line && r.goal, `${id}: подсказка, «зачем», строка`);
    assert.ok(LADDER_SPEAKERS[r.who], `${id}: говорит ${r.who}`);
  }
  const step = QUEST_STEPS.find((s) => s.id === 'l1_powers');
  assert.equal(step.done(world), false);
  gs.act('power_upgrade', { power: 'fire' });
  assert.equal(step.done(world), true);
  linkChapterGame(null);
});

test('Места каждого дня — во дворе, с картинками в пакете Поляны 1; действия — под постоянными именами', () => {
  for (const o of DAILY_OBJECTS) {
    assert.equal(byId.get(o.id), o, `${o.id} в мире`);
    assert.equal(o.kind, 'ch1_daily');
    assert.ok(PACK_IMAGES.chapter1[o.texture], `${o.texture} грузится с Поляной 1`);
    if (o.role !== 'dream_cache') assert.ok(o.x > 100 && o.x < 1750 && o.y > 4100 && o.y < 4950, `${o.id} — во дворе Хижины`);
  }
  for (const k of DAILY_ART) assert.ok(PACK_IMAGES.chapter1[k], k);
  for (const a of ['ladder_seen', 'ladder_legacy', 'quick_hunt', 'frol_buy', 'garden_plant', 'garden_harvest', 'fulfill_request', 'claim_karavai', 'take_dream_cache']) assert.ok(ACTIONS[a], a);
});

test('Прошедшим главу 1 в старом лесу лестница не нужна: всё открыто, без первой просьбы и без строк', () => {
  const gs = fresh();
  gs.data.worldState.masteredGlades.push('glade_1');
  assert.ok(gs.act('ladder_legacy').ok);
  assert.equal(gs.act('ladder_legacy').ok, false);
  assert.deepEqual(rungs(gs), LADDER_IDS);
  assert.equal(gs.ladderFresh, null, 'строки ступеней не звучат');
  assert.ok(!gs.dailyRequests.some((r) => r.id === STARTER_REQUEST.id));
  linkChapterGame(gs);
  const world = new GameState(memStorage());
  for (const r of LADDER) assert.equal(QUEST_STEPS.find((s) => s.id === ladderStepId(r)).done(world), true);
  linkChapterGame(null);
});

test('Сохранение: лестница пишется в сохранение; старое сохранение (версия 4 без лестницы) получает пустую', () => {
  const gs = afterGlade1(fresh());
  gs.act('ladder_seen', { id: 'powers' });
  const saved = JSON.parse(JSON.stringify(gs.data));
  const base = createInitialState();
  const d = migrateSave(saved, base);
  assert.equal(d.ladder.seen.powers, true);
  const old = { ...base, saveVersion: 4 };
  delete old.ladder;
  const d2 = migrateSave(JSON.parse(JSON.stringify(old)), base);
  assert.deepEqual(d2.ladder, { seen: {}, first: {}, legacy: false });
  assert.equal(d2.coins, base.coins, 'кошелёк не тронут');
});

console.log(`\n✓ Этап 9: ${passed} проверок`);
