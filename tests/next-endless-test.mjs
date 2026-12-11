#!/usr/bin/env node
/**
 * tests/next-endless-test.mjs — новая версия, этап 10: рост без сюжета (дизайн, разделы 4.4, 4.5, 6.1, 10.3).
 * Ступени 6–7 лестницы (Башня снов — первый этаж, глубина сна — глубина II), свободное плавание; Разломы и Оранжерея —
 * по «Лучшей победе» 15 после всей лестницы; Оранжерея: семя Агафьи, посадка, рост за время, ускорение, сбор дня,
 * прибавка к бою по стихии; семена из Башни, Разломов, вожаков и Лавки знаков; сохранение; движок без прибавки — прежний.
 */
import assert from 'node:assert/strict';
import { GameStateStore } from '../src/next/game/GameState.js';
import { migrateSave } from '../src/next/game/save.js';
import { createInitialState } from '../src/next/game/initialState.js';
import { calcUnitStats } from '../engine/combatSim.js';
import { LADDER_IDS, GROWTH_OPENS, rungById } from '../src/next/config/ladder.js';
import { FIRST_SEED, PLANTS, SEED_DROPS, plantUpgradeCost, plantGrowHours, GREENHOUSE_OBJECT, GREENHOUSE_ART } from '../src/next/config/greenhouse.js';
import { INTERACTIVES } from '../src/next/config/world.layout.js';
import { QUEST_STEPS, ladderStepId } from '../src/next/config/events.js';
import { STEP_GUIDE } from '../src/next/config/guidance.js';
import { PACK_IMAGES } from '../src/next/config/assets.packs.js';
import { ACTIONS } from '../src/next/game/actions.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };
const fresh = () => { const gs = new GameStateStore(); gs.init(null, { reset: true }); return gs; };
const H = 3600 * 1000;
const byId = new Map(INTERACTIVES.map((o) => [o.id, o]));

/** Поляна 1 пробуждена, дело пекаря закрыто, ступени до Башни пройдены и дело №2 взято. Барсук в отряде. */
function afterRequests(gs) {
  gs.act('rescue_badger');
  gs.data.worldState.masteredGlades.push('glade_1');
  (gs.data.worldState.awakenedGlades ||= []).push('glade_1');
  gs.data.casesCompleted.push('case_hearth_ember');
  gs.data.heroLevel = 10;
  gs.data.coins = 20000;
  gs.data.sapphires = 500;
  for (const id of ['powers', 'hunt', 'garden']) { gs.ladder.seen[id] = true; gs.ladder.first[id] = true; }
  gs.data.story.flags.case_2_opened = true;
  return gs;
}
/** Вся лестница: первый этаж Башни и глубина II. */
function afterLadder(gs) {
  afterRequests(gs);
  gs.data.casesCompleted.push('case_invisible_thief', 'case_lying_miller_hand');
  for (const id of ['tower', 'frol', 'requests']) { gs.ladder.seen[id] = true; gs.ladder.first[id] = true; }
  gs.claimTowerFloor(1);
  gs.data.story.flags.case_4_opened = true;
  gs.ladder.seen.depth = true;
  gs.resolveLeader({ gladeId: 'glade_1', depth: 1 });
  assert.ok(gs.act('set_depth', { gladeId: 'glade_1', depth: 2 }).ok);
  return gs;
}
const events = (gs) => { const list = []; gs.subscribe((_, ev, p) => list.push([ev, p])); return list; };

console.log('=== Новая версия, этап 10: рост без сюжета ===');

test('Ступень 4 — Башня снов: Селена у колодца, открывается после дела №2, закрывается первым этажом', () => {
  const gs = afterRequests(fresh());
  const r = rungById('tower');
  assert.equal(r.no, 4);
  assert.equal(r.who, 'selena');
  assert.equal(gs.ladderOpen('tower'), false, 'до дела №2 Башни нет');
  gs.data.casesCompleted.push('case_invisible_thief');
  assert.equal(gs.ladderOpen('tower'), true);
  assert.equal(gs.ladderFresh?.id, 'tower');
  assert.ok(gs.features.tower, 'Башня в профиле — со ступенью Башни');
  assert.ok(gs.act('ladder_seen', { id: 'tower' }).ok);
  gs.claimTowerFloor(1);
  assert.equal(gs.ladderDone('tower'), true);
  assert.equal(gs.ladderOpen('depth'), false, 'глубина — с делом №4, после Лавки и просьб');
});

test('Ступень 7 — глубина сна: у Сердца только с седьмой ступени; вожак I открывает II, «зайти на II» закрывает лестницу', () => {
  const gs = afterRequests(fresh());
  assert.equal(gs.depthOpen('glade_1'), false, 'до седьмой ступени глубины нет');
  gs.data.casesCompleted.push('case_invisible_thief', 'case_lying_miller_hand');
  for (const id of ['tower', 'frol', 'requests']) { gs.ladder.seen[id] = true; gs.ladder.first[id] = true; }
  gs.claimTowerFloor(1);
  gs.data.story.flags.case_4_opened = true;
  assert.equal(gs.depthOpen('glade_1'), true);
  assert.equal(gs.ladderFresh?.id, 'depth');
  assert.equal(gs.ladderFresh.target, 'g1b_heart');
  assert.equal(gs.act('set_depth', { gladeId: 'glade_1', depth: 2 }).reason, 'locked', 'II — после вожака I');
  gs.resolveLeader({ gladeId: 'glade_1', depth: 1 });
  assert.equal(gs.depthState('glade_1').unlocked, 2);
  assert.equal(gs.ladderDone('depth'), false, 'победить мало — нужно спуститься');
  assert.equal(gs.ladderComplete, false);
  assert.ok(gs.act('set_depth', { gladeId: 'glade_1', depth: 2 }).ok);
  assert.equal(gs.ladderDone('depth'), true);
  assert.equal(gs.ladderComplete, true, 'свободное плавание');
  assert.deepEqual(LADDER_IDS, ['powers', 'hunt', 'garden', 'tower', 'frol', 'requests', 'depth']);
});

test('Журнал: Башня и глубина — не главная цель; их места — отражение Башни и Сердце', () => {
  const ids = QUEST_STEPS.map((s) => s.id);
  assert.ok(!ids.includes(ladderStepId(rungById('tower'))) && !ids.includes(ladderStepId(rungById('depth'))));
  assert.deepEqual(STEP_GUIDE[ladderStepId(rungById('tower'))].targets, ['well_tower']);
  assert.deepEqual(STEP_GUIDE[ladderStepId(rungById('depth'))].targets, ['g1b_heart']);
  for (const id of ['well_tower', 'yard_greenhouse']) assert.ok(byId.get(id), `${id} есть в мире`);
  assert.equal(byId.get('yard_greenhouse').role, 'greenhouse');
  assert.ok(PACK_IMAGES.chapter1.prop_tower_portal, 'врата Башни грузятся с Поляной 1');
  for (const k of [...GREENHOUSE_ART, 'grove_rift']) assert.ok(PACK_IMAGES.chapter1[k], `${k} грузится с Поляной 1`);
  for (const a of ['greenhouse_plant', 'greenhouse_upgrade', 'greenhouse_speedup', 'greenhouse_harvest']) assert.ok(ACTIONS[a], a);
});

test('Разломы и Оранжерея: после дела пекаря по «Лучшей победе» 15; объявляются по одному после ступеней — сначала Разломы', () => {
  const gs0 = fresh();
  gs0.recordVictory(20, 'проверка', null);
  assert.equal(gs0.riftOpen, false, 'до дела пекаря Разломов нет');
  assert.equal(gs0.greenhouseOpen, false);
  const gs2 = afterLadder(fresh());
  assert.ok(gs2.bestVictoryLevel < 15, `после вожака I «Лучшая победа» ${gs2.bestVictoryLevel}`);
  assert.equal(gs2.riftOpen, false);
  gs2.resolveLeader({ gladeId: 'glade_1', depth: 2 });   // вожак II — уровень 15
  assert.equal(gs2.bestVictoryLevel, 15);
  assert.equal(gs2.riftOpen, true);
  assert.equal(gs2.greenhouseOpen, true);
  assert.deepEqual(GROWTH_OPENS.map((r) => r.id), ['rift', 'greenhouse']);
  assert.equal(gs2.ladderFresh?.id, 'rift');
  assert.ok(gs2.act('ladder_seen', { id: 'rift' }).ok);
  assert.equal(gs2.ladderFresh?.id, 'greenhouse');
  assert.equal(gs2.ladderFresh.who, 'agafya');
  assert.equal(gs2.seedQty(FIRST_SEED), 0);
  assert.ok(gs2.act('ladder_seen', { id: 'greenhouse' }).ok);
  assert.equal(gs2.seedQty(FIRST_SEED), 1, 'Агафья принесла семечко');
  assert.equal(gs2.ladderFresh, null);
  assert.equal(gs2.act('ladder_seen', { id: 'nonsense' }).reason, 'unknown');
});

test('Поляна 2 открывает Разломы и Оранжерею и без «Лучшей победы» 15', () => {
  const gs = afterLadder(fresh());
  gs.data.worldState.masteredGlades.push('glade_2');
  assert.equal(gs.riftOpen, true);
  assert.equal(gs.greenhouseOpen, true);
});

test('Оранжерея: посадка — 1-й уровень сразу; одно растение — в одном колпаке; первый сбор — завтра', () => {
  const gs = afterLadder(fresh());
  gs.data.worldState.masteredGlades.push('glade_2');
  gs.act('ladder_seen', { id: 'rift' });
  gs.act('ladder_seen', { id: 'greenhouse' });
  assert.equal(gs.greenhouseSlotCount, 2);
  assert.equal(gs.act('greenhouse_plant', { slot: 0, plant: 'fire_bloom' }).reason, 'no_seed');
  const r = gs.act('greenhouse_plant', { slot: 0, plant: FIRST_SEED });
  assert.ok(r.ok && r.first, 'первая посадка');
  assert.equal(gs.seedQty(FIRST_SEED), 0);
  const [s0, s1] = gs.greenhouseSlots();
  assert.equal(s0.plant, FIRST_SEED);
  assert.equal(s0.level, 1);
  assert.ok(s1.empty);
  gs.addItem(`seed_${FIRST_SEED}`, 1);
  assert.equal(gs.itemQty(`seed_${FIRST_SEED}`), 1, 'семя лежит в Оранжерее, не в сумке');
  assert.equal(gs.data.inventory[`seed_${FIRST_SEED}`], undefined);
  assert.equal(gs.act('greenhouse_plant', { slot: 1, plant: FIRST_SEED }).reason, 'planted');
  assert.equal(gs.act('greenhouse_plant', { slot: 5, plant: FIRST_SEED }).reason, 'slot');
  assert.equal(gs.greenhouseHarvestReady, false, 'сегодня растение только посажено');
  gs.greenhouse.harvestDate = '2000-01-01';   // наступило завтра
  assert.equal(gs.greenhouseHarvestReady, true);
  const h = gs.act('greenhouse_harvest');
  assert.ok(h.ok);
  assert.deepEqual(h.reward, { [PLANTS[FIRST_SEED].yield]: 1 });
  assert.equal(gs.act('greenhouse_harvest').reason, 'not_ready', 'раз в день');
  // Поляны 3 и 4 добавляют по колпаку
  gs.data.worldState.awakenedGlades.push('glade_3', 'glade_4');
  assert.equal(gs.greenhouseSlotCount, 4);
});

test('Оранжерея: уровень за пыль, монеты и траву и за время; ускорить — сапфиры или лишнее семя', () => {
  const gs = afterLadder(fresh());
  gs.data.worldState.masteredGlades.push('glade_2');
  gs.act('ladder_seen', { id: 'rift' });
  gs.act('ladder_seen', { id: 'greenhouse' });
  gs.act('greenhouse_plant', { slot: 0, plant: FIRST_SEED });
  const cost = plantUpgradeCost(FIRST_SEED, 1);
  assert.equal(gs.act('greenhouse_upgrade', { slot: 0 }).reason, 'cost', 'без травы растения не растёт');
  for (const [k, v] of Object.entries(cost)) if (k !== 'coins') gs.addItem(k, v);
  const coins = gs.data.coins;
  const t0 = Date.now();
  const up = gs.upgradeGreenhouse(0, t0);
  assert.ok(up.ok);
  assert.equal(up.hours, plantGrowHours(1));
  assert.equal(gs.data.coins, coins - cost.coins);
  let s = gs.greenhouseSlots(t0)[0];
  assert.ok(s.growing);
  assert.equal(s.level, 1, 'уровень — когда дорастёт');
  assert.equal(gs.upgradeGreenhouse(0, t0).reason, 'growing');
  s = gs.greenhouseSlots(t0 + plantGrowHours(1) * H + 1000)[0];
  assert.equal(s.level, 2);
  assert.equal(s.growing, false);
  // следующий уровень — сапфирами
  for (const [k, v] of Object.entries(plantUpgradeCost(FIRST_SEED, 2))) if (k !== 'coins') gs.addItem(k, v);
  assert.ok(gs.act('greenhouse_upgrade', { slot: 0 }).ok);
  const gems = gs.data.sapphires;
  const sp = gs.act('greenhouse_speedup', { slot: 0 });
  assert.ok(sp.ok);
  assert.equal(sp.level, 3);
  assert.ok(sp.cost > 0 && gs.data.sapphires === gems - sp.cost);
  // и семенем
  for (const [k, v] of Object.entries(plantUpgradeCost(FIRST_SEED, 3))) if (k !== 'coins') gs.addItem(k, v);
  assert.ok(gs.act('greenhouse_upgrade', { slot: 0 }).ok);
  assert.equal(gs.act('greenhouse_speedup', { slot: 0, seed: true }).reason, 'no_seed');
  gs.addItem(`seed_${FIRST_SEED}`, 1);
  const bySeed = gs.act('greenhouse_speedup', { slot: 0, seed: true });
  assert.ok(bySeed.ok && bySeed.level === 4 && bySeed.cost === 0);
  assert.equal(gs.seedQty(FIRST_SEED), 0);
});

test('Прибавка Оранжереи — в бою: Барсук (Земля) крепче от Каменного мха, Огненный — нет; движок без прибавки прежний', () => {
  const gs = afterLadder(fresh());
  gs.data.worldState.masteredGlades.push('glade_2');
  gs.act('ladder_seen', { id: 'rift' });
  gs.act('ladder_seen', { id: 'greenhouse' });
  const before = gs.unitStats('fam_badger');
  const powerBefore = gs.squadPower;
  assert.equal(gs.squadSpec.familiars.find((f) => f.id === 'fam_badger').bonus, undefined, 'до посадки поля bonus нет');
  gs.act('greenhouse_plant', { slot: 0, plant: FIRST_SEED });
  gs.greenhouse.slots[0].level = 10;
  const spec = gs.squadSpec.familiars.find((f) => f.id === 'fam_badger');
  assert.deepEqual(spec.bonus, { hpPct: 0.1, defPct: 0.1 });
  assert.equal(gs.squadSpec.hero.bonus, undefined, 'мох — только Земле');
  const after = gs.unitStats('fam_badger');
  assert.ok(after.maxHp > before.maxHp && after.def > before.def, `${before.maxHp}→${after.maxHp}`);
  assert.equal(after.atk, before.atk);
  assert.ok(gs.squadPower > powerBefore);
  assert.equal(gs.greenhouseBonusFor('fam_fox'), null, 'Лисица (Огонь) — без мха');
  // движок: спецификация без bonus даёт ровно прежние числа (старые записи боёв сходятся)
  const base = { id: 'fam_badger', rank: 'white', stars: 1, level: 3 };
  assert.deepEqual(calcUnitStats(gs.cfg, base), calcUnitStats(gs.cfg, { ...base, bonus: {} }));
  assert.ok(calcUnitStats(gs.cfg, { ...base, bonus: { atkPct: 0.2 } }).atk > calcUnitStats(gs.cfg, base).atk);
  // Живокорень — и героине
  gs.addItem('seed_living_root', 1);
  gs.act('greenhouse_plant', { slot: 1, plant: 'living_root' });
  assert.ok(gs.squadSpec.hero.bonus?.hpPct > 0);
});

test('Семена: веха Башни (10-й этаж), рекорд Разломов (5), вожак IV в первый раз, Лавка знаков — с Оранжереей', () => {
  const gs = afterLadder(fresh());
  assert.equal(gs.towerMilestone(10).reward[`seed_${SEED_DROPS.towerSeed}`], 1);
  assert.equal(gs.towerMilestone(5).reward[`seed_${SEED_DROPS.towerSeed}`], undefined);
  assert.ok(!gs.towerShop.some((o) => o.itemId.startsWith('seed_')), 'до Оранжереи семян в Лавке нет');
  gs.data.worldState.masteredGlades.push('glade_2');
  assert.ok(gs.towerShop.some((o) => o.itemId === 'seed_fire_bloom'), 'семена в Лавке знаков');
  gs.growth.rift.best = 4;
  const rr = gs.resolveRift({ riftLevel: 5 });
  assert.equal(rr[`seed_${SEED_DROPS.riftSeed}`], 1);
  assert.equal(gs.seedQty(SEED_DROPS.riftSeed), 1);
  const st = gs.depthState('glade_1');
  st.unlocked = 4;
  const lr = gs.resolveLeader({ gladeId: 'glade_1', depth: 4 });
  assert.equal(lr[`seed_${SEED_DROPS.leaderSeed}`], 1);
  const again = gs.resolveLeader({ gladeId: 'glade_1', depth: 4 });
  assert.equal(again[`seed_${SEED_DROPS.leaderSeed}`], undefined, 'семя — за первую победу на глубине');
  gs.addItem('tower_sign', 100);
  const offer = gs.towerShop.find((o) => o.itemId === 'seed_stone_moss');
  const b = gs.act('tower_shop_buy', { offerId: offer.id });
  assert.ok(b.ok);
  assert.equal(gs.seedQty('stone_moss'), 1);
});

test('«Лучшая победа» — событие best_victory только за новую, более сильную', () => {
  const gs = afterRequests(fresh());
  const ev = events(gs);
  assert.ok(gs.recordVictory(7, 'вожак', null));
  assert.ok(!gs.recordVictory(5, 'слабее', null));
  assert.ok(gs.recordVictory(15, 'сильнее', null));
  const bv = ev.filter(([e]) => e === 'best_victory').map(([, p]) => [p.level, p.prev]);
  assert.deepEqual(bv, [[7, 0], [15, 7]]);
});

test('Сохранение: Оранжерея и лестница переживают перезапуск; старое сохранение без них читается', () => {
  const gs = afterLadder(fresh());
  gs.data.worldState.masteredGlades.push('glade_2');
  gs.act('ladder_seen', { id: 'rift' });
  gs.act('ladder_seen', { id: 'greenhouse' });
  gs.act('greenhouse_plant', { slot: 0, plant: FIRST_SEED });
  const raw = JSON.parse(JSON.stringify(gs.data));
  const back = migrateSave(raw, createInitialState());
  assert.equal(back.greenhouse.slots[0].plant, FIRST_SEED);
  assert.equal(back.ladder.first.depth, true);
  const old = JSON.parse(JSON.stringify(createInitialState()));
  delete old.greenhouse;
  const m = migrateSave(old, createInitialState());
  assert.deepEqual(m.greenhouse, { slots: [], seeds: {}, harvestDate: null, gifted: false });
  assert.equal(GREENHOUSE_OBJECT.id, 'yard_greenhouse');
});

console.log(`\n✓ Этап 10: ${passed} проверок`);
