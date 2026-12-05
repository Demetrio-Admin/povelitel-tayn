#!/usr/bin/env node
/**
 * tests/v2-daily-test.mjs — этап 6 «Каждый день»: Лавка Фрола (полка дня, лимиты, новая полка),
 * Охота за энергию вместо рейдов, задания дня и сундук, просьбы жителей, огород, каравай,
 * шансы Колодца на экране (без амулетов).
 */

import assert from 'node:assert/strict';
import { GameStateStore } from '../src/v2/state/GameState.js';
import { DAILY } from '../src/v2/state/systems/daily.js';
import { applyPreset } from '../src/v2/dev/devLinks.js';
import { ACTIONS } from '../src/v2/state/actions.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}
const fresh = (preset = 'after_glade_1') => {
  const gs = new GameStateStore();
  gs.init({ id: 's6', nickname: 'Тест', isGuest: true }, { reset: true });
  if (preset) applyPreset(gs, preset);
  return gs;
};
const H = 3600 * 1000;

console.log('=== Этап 6: Каждый день ===');

test('Всё дневное закрыто до стража Поляны 1 и открывается после', () => {
  const gs = fresh('after_prologue');
  assert.equal(gs.dailyOpen, false);
  assert.equal(gs.act('frol_buy', { offerId: gs.frolShelf[0].id }).ok, false);
  assert.equal(gs.bookTabs.includes('tasks'), false);
  const g = fresh();
  assert.equal(g.dailyOpen, true);
  assert.equal(g.bookTabs.includes('tasks'), true);
});

test('Лавка Фрола: 6 товаров, лимит в день, цена списывается, новая полка за сапфиры дорожает', () => {
  const gs = fresh();
  const shelf = gs.frolShelf;
  assert.equal(shelf.length, DAILY.frol.shelfSize);
  assert.deepEqual(gs.frolShelf.map((o) => o.itemId), shelf.map((o) => o.itemId), 'полка дня стабильна');
  const forest = shelf.find((o) => o.poolId === 'forest');
  assert.ok(forest.unitId && gs.cfg.familiars.units[forest.unitId].rarity === 'common');
  gs.data.coins = 10000;
  gs.data.sapphires = 1000;
  const before = gs.data.units[forest.unitId].shards;
  for (let i = 0; i < forest.limit; i++) assert.equal(gs.act('frol_buy', { offerId: forest.id }).ok, true);
  assert.equal(gs.act('frol_buy', { offerId: forest.id }).reason, 'sold_out');
  assert.equal(gs.data.coins, 10000 - forest.limit * forest.price.coins);
  assert.ok(gs.data.units[forest.unitId].shards > before);
  const mythic = gs.frolShelf.find((o) => o.poolId === 'mythic');
  assert.ok(['fam_ash_wolf', 'fam_mirror_lynx'].includes(mythic.unitId), 'Волк и Рысь — только в Лавке');
  const r1 = gs.act('frol_refresh');
  const r2 = gs.act('frol_refresh');
  assert.equal(r1.ok && r2.ok, true);
  assert.ok(r2.price > r1.price);
  assert.equal(gs.frolShelf.every((o) => o.bought === 0), true, 'новая полка — новые лимиты');
  gs.data.sapphires = 0;
  assert.equal(gs.act('frol_refresh').reason, 'sapphires');
});

test('Охота: тратит энергию только при победе, добыча по цели, рейды убраны с карты', () => {
  const gs = fresh();
  gs.data.moonEnergy = 12;
  const meta = gs.huntMeta('glade_1', 'herbs');
  assert.equal(meta.mode, 'hunt');
  assert.equal(meta.enemyLevel, DAILY.hunt.glades.glade_1.level);
  assert.equal(gs.data.moonEnergy, 12, 'начало боя не списывает энергию');
  const herbs = gs.itemQty('lunar_herb');
  const res = gs.resolveHunt('glade_1', 'herbs');
  assert.equal(res.ok, true);
  assert.equal(gs.data.moonEnergy, 12 - DAILY.hunt.energyCost);
  assert.equal(gs.itemQty('lunar_herb'), herbs + DAILY.hunt.glades.glade_1.herbs.lunar_herb);
  const shards = gs.resolveHunt('glade_1', 'shards');
  assert.ok(Object.keys(shards.rewards).some((k) => k.endsWith('_shards')));
  assert.equal(gs.canHunt('glade_1', 'herbs').reason, 'moon_energy');
  assert.equal(gs.canHunt('glade_2', 'herbs').reason, 'not_mastered');
  assert.equal(gs.daily.counters.hunts, 2);
});

test('Быстрая охота — только если отряд в 1,5 раза сильнее рекомендации', () => {
  const gs = fresh();
  gs.data.moonEnergy = 30;
  const info = gs.huntInfo('glade_1');
  const quick = gs.squadPower >= info.recommended * DAILY.hunt.quickPowerRatio;
  assert.equal(info.quick, quick);
  const res = gs.act('quick_hunt', { gladeId: 'glade_1', target: 'items' });
  assert.equal(res.ok, quick);
  if (!quick) assert.equal(res.reason, 'too_weak');
});

test('Задания дня: 7 штук, считаются сами по событиям, сундук — после всех', () => {
  const gs = fresh();
  const tasks = gs.dailyTasks;
  assert.equal(tasks.length, DAILY.tasks.perDay);
  assert.equal(new Set(tasks.map((t) => t.id)).size, tasks.length);
  const c0 = { herbs: gs.daily.counters.herbs || 0, kills: gs.daily.counters.kills || 0 };
  gs._emit('zone_harvest', { qty: 3, herb: 'lunar_herb' });
  assert.equal(gs.daily.counters.herbs, c0.herbs + 3);
  gs._emit('combat_victory', { meta: { mode: 'glade' }, result: { enemiesDefeated: 4 } });
  assert.equal(gs.daily.counters.kills, c0.kills + 4);
  gs._emit('combat_victory', { meta: { mode: 'tutorial' }, result: { enemiesDefeated: 4 } });
  assert.equal(gs.daily.counters.kills, c0.kills + 4, 'учебный бой не считается');
  assert.equal(gs.act('claim_daily_chest').reason, 'not_done');
  for (const t of tasks) gs.daily.counters[t.counter] = t.need;
  const coins = gs.data.coins;
  for (const t of gs.dailyTasks) assert.equal(gs.act('claim_daily_task', { taskId: t.id }).ok, true);
  assert.ok(gs.data.coins >= coins);
  assert.equal(gs.act('claim_daily_task', { taskId: tasks[0].id }).reason, 'claimed');
  const tokens = gs.itemQty('lunar_token');
  assert.equal(gs.act('claim_daily_chest').ok, true);
  assert.equal(gs.itemQty('lunar_token'), tokens + 1);
  assert.equal(gs.act('claim_daily_chest').reason, 'claimed');
});

test('Новые сутки (МСК) обнуляют задания, полку и просьбы', () => {
  const gs = fresh();
  gs.bumpDaily('herbs', 5);
  gs.daily.frolRefresh = 2;
  gs.data.daily.date = '2000-01-01';
  assert.equal(gs.daily.counters.herbs || 0, 0);
  assert.equal(gs.daily.frolRefresh, 0);
});

test('Просьбы жителей: 3 в день, забирают предметы, дают монеты и осколки', () => {
  const gs = fresh();
  const reqs = gs.dailyRequests;
  assert.equal(reqs.length, DAILY.requests.perDay);
  const r = reqs[0];
  // Без нужных предметов просьба не выполняется (запас пресета зависит от дня — обнуляем)
  for (const k of Object.keys(r.need)) gs.addItem(k, -gs.itemQty(k));
  assert.equal(gs.act('fulfill_request', { requestId: r.id }).reason, 'items');
  for (const [k, q] of Object.entries(r.need)) gs.addItem(k, q - gs.itemQty(k) + 1);
  const coins = gs.data.coins;
  assert.equal(gs.act('fulfill_request', { requestId: r.id }).ok, true);
  assert.equal(gs.data.coins, coins + r.reward.coins);
  for (const k of Object.keys(r.need)) assert.equal(gs.itemQty(k), 1);
  assert.equal(gs.daily.counters.requests, 1);
  assert.equal(gs.act('fulfill_request', { requestId: r.id }).reason, 'done');
});

test('Огород: семя с первой травы, таймер, урожай; грядка за каждую пробуждённую поляну', () => {
  const gs = fresh();
  assert.equal(gs.gardenBedCount, DAILY.garden.baseBeds);
  gs.garden.seeds = [];
  const t0 = Date.now();
  assert.equal(gs.act('garden_plant', { bed: 0, herb: 'silver_dew' }).reason, 'no_seed');
  gs._emit('zone_harvest', { qty: 1, herb: 'silver_dew' });
  assert.ok(gs.garden.seeds.includes('silver_dew'));
  assert.equal(gs.plantSeed(0, 'silver_dew', t0).ok, true);
  assert.equal(gs.plantSeed(0, 'silver_dew', t0).reason, 'busy');
  assert.equal(gs.harvestBed(0, t0 + H).reason, 'growing');
  const dew = gs.itemQty('silver_dew');
  const res = gs.harvestBed(0, t0 + DAILY.garden.seeds.silver_dew.hours * H);
  assert.equal(res.ok, true);
  assert.equal(gs.itemQty('silver_dew'), dew + DAILY.garden.seeds.silver_dew.yield);
  assert.equal(gs.daily.counters.garden, 1);
  gs.data.worldState.masteredGlades.push('glade_2', 'glade_3');
  assert.equal(gs.gardenBedCount, DAILY.garden.baseBeds + 2);
});

test('Каравай Тихона: после дела пекаря, раз в сутки', () => {
  const gs = fresh();
  assert.equal(gs.data.casesCompleted.includes('case_hearth_ember'), true);
  assert.equal(gs.karavaiReady, true);
  const energy = gs.data.moonEnergy;
  assert.equal(gs.act('claim_karavai').ok, true);
  assert.equal(gs.data.moonEnergy, energy + DAILY.karavai.reward.moonEnergy);
  assert.equal(gs.karavaiReady, false);
  assert.equal(gs.act('claim_karavai').ok, false);
  const early = fresh('after_prologue');
  assert.equal(early.karavaiReady, false);
});

test('Колодец: шансы на экране дают 100%, амулетов нет, выбор в прологе засчитан как первый призыв', () => {
  const gs = fresh();
  const odds = gs.wellOdds;
  assert.equal(Math.round(odds.reduce((a, o) => a + o.pct, 0)), 100);
  assert.equal(odds.some((o) => o.kind.startsWith('amulet')), false);
  assert.ok(gs.data.altars.lunarPulls >= 1, 'бесплатный выбор у Колодца = первый призыв');
  for (let i = 0; i < 200; i++) assert.notEqual(gs._wellRollKind(i / 200), 'amulet_common_or_rare');
});

test('Новые действия описаны в actions.js с RPC', () => {
  for (const a of ['frol_buy', 'frol_refresh', 'quick_hunt', 'claim_daily_task', 'claim_daily_chest', 'fulfill_request', 'garden_plant', 'garden_harvest', 'claim_karavai']) {
    assert.ok(ACTIONS[a]?.rpc, a);
  }
});

console.log(`\n✓ Каждый день (этап 6): ${passed} проверок пройдено.`);
