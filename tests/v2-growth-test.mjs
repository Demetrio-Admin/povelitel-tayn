#!/usr/bin/env node
/**
 * tests/v2-growth-test.mjs — этап 7 «Рост без сюжета»: Башня снов на 100 этажей (вехи без амулетов,
 * босс каждые 5 этажей, дневник Ткача, Лавка знаков), глубина сна I–V с вожаками, Разломы сна,
 * «Лучшая победа», профиль и рейтинг «Сильнейшие ведьмы края».
 */

import assert from 'node:assert/strict';
import balanceConfig from '../config/balance.config.json' with { type: 'json' };
import { GameStateStore } from '../src/v2/state/GameState.js';
import { GROWTH } from '../src/v2/state/systems/growth.js';
import { applyPreset } from '../src/v2/dev/devLinks.js';
import { ACTIONS } from '../src/v2/state/actions.js';
import { buildRiftWaves, buildTowerWaves, calcTowerTargetPower, simulateCombat } from '../engine/combatSim.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}
const fresh = (preset = 'after_glade_1') => {
  const gs = new GameStateStore();
  gs.init({ id: 's7', nickname: 'Тест', isGuest: true }, { reset: true });
  if (preset) applyPreset(gs, preset);
  return gs;
};
const cfg = balanceConfig;
const win = (gs, meta) => gs.applyCombatOutcome(meta, { victory: true, actionsLog: [], stats: {}, enemiesDefeated: 3 });

console.log('=== Этап 7: Рост без сюжета ===');

test('Башня: 100 этажей, этажи 1–25 не изменились, дальше — кривая положе и босс каждые 5', () => {
  assert.equal(cfg.tower.maxFloor, 100);
  // Этажи 1–25 — прежние шаблоны (digest старых боёв не меняется)
  assert.deepEqual(buildTowerWaves(cfg, 15).map((w) => w.map((e) => e.id)), [['enemy_golem', 'enemy_wisp'], ['enemy_golem', 'enemy_wisp'], ['boss_miller']]);
  for (const f of [26, 30, 55, 100]) {
    const w = buildTowerWaves(cfg, f);
    assert.ok(w.length >= 2, `этаж ${f}`);
    assert.equal(f % 5 === 0, w[w.length - 1].length === 1 && w[w.length - 1].length === 1 && f % 5 === 0, `босс на этаже ${f}`);
    assert.ok(w[0][0].traits.length >= 1, 'у первого кошмара этажа есть свойства');
  }
  // Сила кошмаров растёт с этажом, но без скачка на 26-м
  const hp = (f) => buildTowerWaves(cfg, f)[0].reduce((a, e) => a + e.hp, 0);
  assert.ok(hp(60) > hp(40) && hp(40) > hp(27));
  const p25 = calcTowerTargetPower(cfg, 27);
  const p26 = calcTowerTargetPower(cfg, 28);
  assert.ok(p26 / p25 < cfg.tower.floorGrowth, 'после 25-го уровня рост рекомендуемой силы положе');
  assert.equal(calcTowerTargetPower(cfg, 20), Math.round(cfg.tower.basePower * cfg.tower.floorGrowth ** 19), 'до 25-го — как раньше');
  // Бой на 30-м этаже реально проигрывается и выигрывается движком
  const r = simulateCombat(cfg, { mode: 'tower', floor: 30, seed: 7, playerSquad: fresh().squadSpec, controlMode: 'auto' });
  assert.equal(typeof r.victory, 'boolean');
});

test('Вехи каждые 5 этажей: сапфиры и знаки Башни, без амулетов; 15 — Астрал, 30 — Рысь, 50 — звание', () => {
  const gs = fresh();
  const amulets = gs.data.amulets.length;
  for (let f = 1; f <= 50; f++) win(gs, { mode: 'tower', floor: f });
  assert.equal(gs.data.maxTowerFloor, 50);
  assert.equal(gs.data.amulets.length, amulets, 'амулеты больше не выдаются');
  assert.ok(gs.data.unlockedSpells.includes('spell_astral'));
  assert.ok(gs.data.units.fam_mirror_lynx.shards >= 10 || gs.data.units.fam_mirror_lynx.unlocked);
  assert.ok(gs.itemQty('tower_sign') > 0);
  assert.ok(gs.heroProfile.titles.some((t) => t.includes('Башни')));
  assert.equal(gs.bestVictoryLevel, 50, 'босс 50-го этажа — «Лучшая победа» 50');
  const again = win(gs, { mode: 'tower', floor: 10 });
  assert.equal(again.sapphires, undefined, 'повтор этажа наград вехи не даёт');
});

test('Дневник Ткача: страницы до 25-го каждые 5 этажей, дальше каждые 10; читаются по одной', () => {
  const gs = fresh();
  const floors = GROWTH.tower.diary.map((p) => p.floor);
  assert.deepEqual(floors.filter((f) => f <= 25), [5, 10, 15, 20, 25]);
  assert.ok(floors.filter((f) => f > 25).every((f, i, a) => i === 0 || f - a[i - 1] === 10));
  assert.equal(gs.act('read_diary_page', { floor: 5 }).reason, 'locked');
  for (let f = 1; f <= 12; f++) win(gs, { mode: 'tower', floor: f });
  assert.equal(gs.weaverDiary.filter((p) => p.open).length, 2);
  assert.equal(gs.act('read_diary_page', { floor: 10 }).ok, true);
  assert.equal(gs.weaverDiary.find((p) => p.floor === 10).read, true);
});

test('Лавка знаков Башни: Белка за знаки, Рысь — с 30-го этажа, лимит в день', () => {
  const gs = fresh();
  gs.addItem('tower_sign', 500);
  assert.equal(gs.act('tower_shop_buy', { offerId: 'ts_lynx' }).reason, 'locked');
  const sq = gs.data.units.fam_ivy_squirrel.shards;
  assert.equal(gs.act('tower_shop_buy', { offerId: 'ts_squirrel' }).ok, true);
  assert.ok(gs.data.units.fam_ivy_squirrel.shards > sq || gs.data.units.fam_ivy_squirrel.unlocked);
  gs.act('tower_shop_buy', { offerId: 'ts_squirrel' });
  assert.equal(gs.act('tower_shop_buy', { offerId: 'ts_squirrel' }).reason, 'sold_out');
  gs.data.maxTowerFloor = 30;
  assert.equal(gs.act('tower_shop_buy', { offerId: 'ts_lynx' }).ok, true);
});

test('Глубина сна: I–V, +8 уровней за ступень, вожак открывает следующую (на П1 — 7, 15, 23, 31, 39)', () => {
  const gs = fresh();
  assert.deepEqual([1, 2, 3, 4, 5].map((d) => gs.leaderLevel('glade_1', d)), [7, 15, 23, 31, 39]);
  assert.equal(gs.act('set_depth', { gladeId: 'glade_1', depth: 2 }).reason, 'locked');
  const meta = gs.leaderMeta('glade_1');
  assert.equal(meta.mode, 'leader');
  assert.equal(meta.guardLevel, 7);
  win(gs, meta);
  assert.equal(gs.depthState('glade_1').unlocked, 2);
  assert.equal(gs.act('set_depth', { gladeId: 'glade_1', depth: 2 }).ok, true);
  assert.equal(gs.depthLevelBonus('glade_1'), 8);
  // Кошмары зон и Охоты становятся сильнее, добыча богаче
  const group = gs.zoneGroupMeta('glade_1_a', gs.zoneDef('glade_1_a').groups[0].id);
  assert.equal(group.enemyLevel, gs.zoneDef('glade_1_a').groups[0].level + 8);
  assert.equal(gs.huntMeta('glade_1', 'herbs').enemyLevel, 4 + 8);
  assert.equal(gs.depthLootMult('glade_1'), GROWTH.depth.lootMult[1]);
  for (let d = 2; d <= 5; d++) {
    gs.act('set_depth', { gladeId: 'glade_1', depth: d });
    win(gs, gs.leaderMeta('glade_1'));
  }
  assert.equal(gs.depthState('glade_1').unlocked, 5);
  assert.equal(gs.bestVictoryLevel, 39);
  assert.ok(gs.heroProfile.titles.some((t) => t.includes('поляны')), 'знак «Хозяйка поляны» за глубину V');
  assert.equal(gs.leaderMeta('glade_2'), null, 'спящая поляна глубины не имеет');
});

test('Бой с вожаком: две волны, вожак уровня глубины со свойствами', () => {
  const gs = fresh();
  const meta = gs.leaderMeta('glade_1');
  const info = gs.prepInfo(meta);
  const leader = info.enemies.find((e) => e.level === 7);
  assert.ok(leader, 'вожак уровня 7');
  assert.ok(info.recommended > 0);
  const r = simulateCombat(cfg, { ...gs.engineSpecFor(meta), seed: 3, controlMode: 'auto' });
  assert.equal(r.totalWaves, 2);
});

test('Разломы: открываются Поляной 2 или «Лучшей победой» 15; уровень на выбор, свойства недели, рекорд', () => {
  const gs = fresh();
  assert.equal(gs.riftOpen, false);
  gs.recordVictory(15, 'тест');
  assert.equal(gs.riftOpen, true);
  const meta = gs.riftMeta(5);
  assert.equal(meta.riftLevel, 1, 'выше рекорда +1 не прыгнуть');
  assert.equal(meta.riftTraits.length, 2);
  const w = buildRiftWaves(cfg, 3, meta.riftTraits);
  assert.equal(w.length, 3);
  assert.equal(w[2][0].level, gs.riftBossLevel(3), 'босс на 12 уровней выше');
  assert.deepEqual(w[0][0].traits, meta.riftTraits);
  const coins = gs.data.coins;
  const rw = win(gs, meta);
  assert.equal(gs.growth.rift.best, 1);
  assert.ok(gs.data.coins > coins && rw.sapphires > 0, 'новый рекорд даёт сапфиры');
  for (let L = 2; L <= 5; L++) win(gs, gs.riftMeta(L));
  assert.equal(gs.growth.rift.best, 5);
  assert.ok(gs.data.units.fam_ash_wolf.shards >= GROWTH.rift.recordShards.qty || gs.data.units.fam_ash_wolf.unlocked, 'мифические осколки за рекорд 5');
  assert.equal(gs.bestVictoryLevel, gs.riftBossLevel(5));
  const spec = gs.engineSpecFor(gs.riftMeta(2));
  assert.equal(spec.riftLevel, 2);
  assert.equal(simulateCombat(cfg, { ...spec, seed: 5, controlMode: 'auto' }).totalWaves, 3);
});

test('«Лучшая победа»: страж сюжета, только сильнее прежней', () => {
  const gs = fresh();
  assert.equal(gs.bestVictoryLevel, 7, 'Терновница — 7');
  assert.equal(gs.recordVictory(5, 'слабее'), false);
  assert.equal(gs.bestVictoryLevel, 7);
  assert.match(gs.heroProfile.bestVictory.label, /страж/);
});

test('Рейтинг «Сильнейшие ведьмы края»: игрок в списке, порядок по «Лучшей победе», стабилен', () => {
  const gs = fresh();
  const r = gs.strongestRating;
  assert.equal(r.title, 'Сильнейшие ведьмы края');
  assert.equal(r.total, GROWTH.rating.rivals + 1);
  assert.ok(r.me && r.me.pos >= 1);
  for (let i = 1; i < r.top.length; i++) assert.ok(gs.ratingScore(r.top[i - 1].best, r.top[i - 1].tower) >= gs.ratingScore(r.top[i].best, r.top[i].tower));
  assert.deepEqual(gs.strongestRating.top.map((x) => x.name), r.top.map((x) => x.name));
  const before = r.me.pos;
  gs.recordVictory(60, 'рывок');
  assert.ok(gs.strongestRating.me.pos < before, 'сильная победа поднимает в рейтинге');
});

test('Новые действия описаны в actions.js с RPC', () => {
  for (const a of ['read_diary_page', 'tower_shop_buy', 'set_depth']) assert.ok(ACTIONS[a]?.rpc, a);
});

console.log(`\n✓ Рост без сюжета (этап 7): ${passed} проверок пройдено.`);
