#!/usr/bin/env node
/**
 * tests/next-growth-test.mjs — новая версия, этап 2: рост отряда.
 * Уровни героини и фамильяров (фамильяр не выше героини), лакомства из Котла, 6 вещей ранга и обряд, звёзды за осколки,
 * связки; в лесу первой версии стражи освобождают фамильяров (отряд растёт), а собранные травы идут в запас отряда.
 */
import assert from 'node:assert/strict';
import { GameStateStore } from '../src/next/game/GameState.js';
import { EventBus, MSG } from '../src/next/state/EventBus.js';
import { bindForestHerbs, FOREST_HERBS } from '../src/next/game/forestBridge.js';
import { grantSpawnFamiliar, SPAWN_FAMILIARS } from '../src/next/combat/worldCombat.js';
import { MENU_ITEMS } from '../src/next/config/menu.config.js';
import { getRankDef } from '../engine/combatSim.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };
const fresh = () => { const gs = new GameStateStore(); gs.init(null, { reset: true }); return gs; };

console.log('=== Новая версия, этап 2: рост ===');

test('Уровень героини без предела; фамильяр растёт вместе с ней, но не выше', () => {
  const gs = fresh();
  for (let i = 0; i < 40; i++) gs.grantCombatXp(30, 3);
  assert.ok(gs.heroLevel > 10, `героиня ${gs.heroLevel}`);
  assert.ok(gs.data.units.fam_badger.level <= gs.heroLevel);
  assert.ok(gs.data.units.fam_badger.level > 1, 'Барсук в отряде получает опыт');
});

test('Лакомство варится в Котле и поднимает уровень фамильяра', () => {
  const gs = fresh();
  gs.data.heroLevel = 10;
  const [tid, t] = Object.entries(gs.cfg.levels.treats)[0];
  gs.data.coins = 10000;
  for (const [id, q] of Object.entries(t.ingredients)) gs.addItem(id, q * 3);
  assert.ok(gs.act('craft_treat', { treatId: tid }).ok);
  const before = gs.data.units.fam_badger.level;
  const r = gs.act('feed_treat', { unitId: 'fam_badger', treatId: tid });
  assert.ok(r.ok && gs.data.units.fam_badger.level >= before);
  assert.ok((gs.data.units.fam_badger.xp || 0) > 0 || gs.data.units.fam_badger.level > before);
});

test('Ранг: 6 вещей варятся в ячейках из трав и монет, обряд поднимает ранг', () => {
  const gs = fresh();
  gs.data.coins = 100000;
  const rank = getRankDef(gs.cfg, gs.data.units.fam_badger.rank);
  for (const sl of rank.slots) for (const [id, q] of Object.entries(sl.items)) gs.addItem(id, q);
  rank.slots.forEach((_, i) => assert.ok(gs.act('brew_slot', { unitId: 'fam_badger', slotIdx: i }).ok, `ячейка ${i}`));
  const r = gs.act('ascend', { unitId: 'fam_badger' });
  assert.ok(r.ok, 'обряд');
  assert.notEqual(gs.data.units.fam_badger.rank, rank.id || 'white');
});

test('Звезда за осколки', () => {
  const gs = fresh();
  const need = gs.nextStarShardsCost('fam_badger');
  gs.data.units.fam_badger.shards = need;
  const stars = gs.data.units.fam_badger.stars;
  assert.ok(gs.act('promote_star', { unitId: 'fam_badger' }).ok);
  assert.equal(gs.data.units.fam_badger.stars, stars + 1);
});

test('Лес первой версии: стражи освобождают фамильяров, отряд растёт до 3', () => {
  const gs = fresh();
  const a = grantSpawnFamiliar(gs, 'forest_guardian_01');
  assert.equal(a.name, gs.cfg.units[SPAWN_FAMILIARS.forest_guardian_01.familiar].name);
  assert.equal(gs.data.squadFamiliarCap, 2);
  assert.deepEqual(gs.data.squadSlots, ['fam_badger', 'fam_hedgehog']);
  assert.equal(grantSpawnFamiliar(gs, 'forest_guardian_01'), null, 'второй раз — ничего');
  grantSpawnFamiliar(gs, 'node_trial');
  assert.equal(gs.data.squadSlots.length, 3);
  assert.ok(gs.squadPower > 0);
});

test('Связки включаются, когда все участники в отряде', () => {
  const gs = fresh();
  const bond = gs.cfg.bonds?.list?.[0] || Object.values(gs.cfg.bonds || {}).find((b) => Array.isArray(b?.members));
  assert.ok(bond, 'в конфиге есть связки');
  for (const id of bond.members) gs.unlockFamiliar(id);
  gs.data.squadFamiliarCap = 4;
  gs.data.squadSlots = [...bond.members].slice(0, 4);
  assert.ok(gs.activeBondsList.some((b) => b.name === bond.name), `связка «${bond.name}» включена`);
});

test('Травы леса идут в запас отряда', () => {
  const gs = fresh();
  const bus = new EventBus();
  const off = bindForestHerbs(bus, gs);
  bus.emit(MSG.GATHERED, { item: 'moon_herb', amount: 2 });
  bus.emit(MSG.GATHERED, { item: 'lunar_shard', amount: 1 });
  assert.equal(gs.itemQty(FOREST_HERBS.moon_herb), 2);
  off();
  bus.emit(MSG.GATHERED, { item: 'moon_herb', amount: 2 });
  assert.equal(gs.itemQty('lunar_herb'), 2);
});

test('Меню: «Фамильяры» открывает Книгу прототипа, Банка нет', () => {
  assert.ok(MENU_ITEMS.some((i) => i.id === 'familiars' && i.dom));
  assert.ok(!MENU_ITEMS.some((i) => i.id === 'bank'));
});

console.log(`\n✓ Этап 2: ${passed} проверок`);
