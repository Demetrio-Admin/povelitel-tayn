#!/usr/bin/env node
/**
 * tests/next-bag-test.mjs — новая версия, этап 5: вещи и валюты.
 * Одна сумка на мир и отряд (100 мест, +10 каждые 5 уровней, +50 за сапфиры), шесть валют в кошельке, добыча с
 * кошмаров, трофеи на полку и сундук дома. Сумка полна — подобрать нельзя, награды боя сверх места пропадают, а
 * сюжет и поручения отдают своё всегда. Старое сохранение переходит без потерь.
 */
import assert from 'node:assert/strict';
import { GameStateStore } from '../src/next/game/GameState.js';
import { migrateSave, SAVE_VERSION } from '../src/next/game/save.js';
import { createInitialState } from '../src/next/game/initialState.js';
import { GameState } from '../src/next/state/GameState.js';
import { bindBag } from '../src/next/game/bagBridge.js';
import { encounterMeta } from '../src/next/combat/worldCombat.js';
import { applyAction, toSnapshot } from '../src/next/cloud/playerModel.js';
import { bagUsed as worldBagUsed } from '../src/next/config/bag.js';
import { SIDE_QUESTS } from '../src/next/config/quests.js';
import {
  BAG_RULES, CHEST_RULES, CURRENCIES, LOOT, TROPHIES, TROPHY_BY_WORLD_ENEMY, takesSpace, itemInfo, lootFor,
} from '../src/next/config/items.js';
import { simulateCombat } from '../engine/combatSim.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };
const fresh = () => { const gs = new GameStateStore(); gs.init(null, { reset: true }); return gs; };
const sum = (o) => Object.values(o || {}).reduce((n, v) => n + v, 0);

console.log('=== Новая версия, этап 5: вещи и валюты ===');

test('Сумка: 100 мест, +10 каждые 5 уровней героини, +50 за 300 сапфиров', () => {
  const gs = fresh();
  assert.equal(gs.bagCapacity(), BAG_RULES.base);
  gs.data.heroLevel = 4;
  assert.equal(gs.bagCapacity(), 100);
  assert.equal(gs.bagView().nextLevel, 5);
  gs.data.heroLevel = 5;
  assert.equal(gs.bagCapacity(), 110);
  gs.data.heroLevel = 12;
  assert.equal(gs.bagCapacity(), 120);
  gs.data.sapphires = 299;
  const no = gs.act('bag_expand');
  assert.equal(no.ok, false);
  assert.equal(no.reason, 'sapphires');
  gs.data.sapphires = 350;
  assert.ok(gs.act('bag_expand').ok);
  assert.equal(gs.bagCapacity(), 170);
  assert.equal(gs.data.sapphires, 50);
});

test('Место занимают травы, пыль, зелья, лакомства и добыча; валюты, сюжет и трофеи — нет', () => {
  for (const id of ['lunar_herb', 'glow_mushroom', 'rune_dust', 'elixir_life', 'pot_second_breath', 'loot_thorn_knot']) assert.ok(takesSpace(id), id);
  for (const id of ['coins', 'sapphires', 'well_song', 'lunar_token', 'tower_sign', 'baker_ember', 'trophy_thorn', 'fam_badger_shards']) assert.ok(!takesSpace(id), id);
  const gs = fresh();
  const before = gs.bagUsed();
  gs.addItem('lunar_herb', 3);
  gs.addItem('well_song', 2);
  gs.addItem('baker_ember', 1);
  assert.equal(gs.bagUsed(), before + 3);
  assert.ok(gs.storyItems().some((it) => it.id === 'baker_ember'), 'сюжетная вещь — отдельной строкой');
});

test('Кошелёк — шесть валют; жетоны призыва стали песнями колодца, знаки режимов — одними знаками', () => {
  const gs = fresh();
  assert.deepEqual(gs.wallet().map((c) => c.id), ['coins', 'sapphires', 'rune_dust', 'wellSongs', 'signs', 'shards']);
  for (const c of CURRENCIES) assert.ok(c.from && c.for, `${c.id}: «откуда» и «на что»`);
  const songs = gs.data.wellSongs;
  gs.addItem('lunar_token', 1);
  gs.addItem('star_token', 1);
  assert.equal(gs.data.wellSongs, songs + 2);
  assert.equal(gs.itemQty('well_song'), songs + 2);
  gs.addItem('tower_sign', 2);
  gs.addItem('circle_sign', 1);
  assert.equal(gs.data.signs, 3);
  assert.equal(gs.data.inventory.lunar_token, undefined, 'валюты не лежат в сумке');
});

test('Кошмары роняют добычу: по штуке с каждого, у вожака свита — вдвое', () => {
  assert.deepEqual(lootFor(['enemy_briar', 'enemy_stump']), { loot_thorn_knot: 1, loot_stump_heart: 1 });
  assert.deepEqual(lootFor(['guardian_resin_bear', 'enemy_stump'], { boss: true }), { loot_stump_heart: 2 });
  for (const [id, l] of Object.entries(LOOT)) assert.ok(l.sell > 0 && itemInfo(id).hint.includes('Фрол'), id);
  const gs = fresh();
  const r = gs.applyCombatOutcome(encounterMeta('forest_scavenger', 'scavenger_01'), { victory: true, enemiesDefeated: 2, actionsLog: [] });
  assert.equal(r.loot_thorn_knot, 1);
  assert.equal(gs.bagQty('loot_thorn_knot'), 1);
});

test('Вожак: трофей за первую победу — на полку, сундук +20; второй раз трофея нет', () => {
  const gs = fresh();
  const cap = gs.chestCapacity();
  assert.equal(cap, CHEST_RULES.base);
  const meta = encounterMeta('forest_guardian', 'forest_guardian_01');
  const r1 = gs.applyCombatOutcome(meta, { victory: true, enemiesDefeated: 2, actionsLog: [] });
  assert.equal(r1.trophy, TROPHY_BY_WORLD_ENEMY.forest_guardian);
  assert.ok(gs.hasTrophy(r1.trophy));
  assert.equal(gs.chestCapacity(), cap + TROPHIES[r1.trophy].chest);
  assert.equal(gs.bagQty(r1.trophy), 0, 'трофей не в сумке');
  const r2 = gs.applyCombatOutcome(meta, { victory: true, enemiesDefeated: 2, actionsLog: [] });
  assert.equal(r2.trophy, undefined);
  assert.equal(gs.trophyList().length, 1);
});

test('Сумка полна: награды боя сверх места пропадают — с конца списка, монеты и опыт остаются', () => {
  const gs = fresh();
  for (const id of Object.keys(gs.data.inventory)) if (takesSpace(id)) gs.data.inventory[id] = 0;
  gs.addItem('lunar_herb', gs.bagCapacity() - 2);
  const coins = gs.data.coins;
  const r = gs.applyCombatOutcome(encounterMeta('forest_scavenger', 'scavenger_01'), { victory: true, enemiesDefeated: 2, actionsLog: [] });
  assert.equal(gs.bagUsed(), gs.bagCapacity(), 'сумка заполнена до края, не сверх');
  assert.ok(r.lost && sum(r.lost) >= 1, 'есть «не влезло»');
  assert.ok(r.lost.loot_stump_heart >= 1, 'пропадает последнее в списке наград');
  assert.ok(gs.data.coins > coins && r.xp > 0, 'монеты и опыт не занимают места');
});

test('Сюжет и поручения отдают своё всегда — даже сверх места (через мир)', () => {
  const gs = fresh();
  const world = new GameState(null);
  const off = bindBag(gs, world);
  gs.addItem('lunar_herb', gs.bagFree());
  gs._emit('test_fill');
  assert.equal(gs.bagFree(), 0);
  world.data.inventory.moon_herb = (world.data.inventory.moon_herb || 0) + 3;   // как awardItem поручения
  world.save();
  assert.ok(gs.bagView().over, 'сумка сверх места');
  assert.equal(gs.bagUsed(), gs.bagCapacity() + 3);
  off();
});

test('Мир не даёт подобрать траву в полную сумку: место мира — свободное место общей сумки', () => {
  const gs = fresh();
  const world = new GameState(null);
  const off = bindBag(gs, world);
  const pb = world.data.worldObjects.player_bag;
  assert.equal(pb.capacity - worldBagUsed(world.data.inventory), gs.bagFree());
  const now = Date.now();
  const okGather = applyAction(toSnapshot(world.data), { op: 'world', obj: 'herb_g1' }, now);
  assert.equal(okGather.result.ok, true, `свободно — трава собирается (${okGather.result.reason || ''})`);
  gs.addItem('lunar_herb', gs.bagFree());
  gs._emit('test_fill');
  const full = applyAction(toSnapshot(world.data), { op: 'world', obj: 'herb_g1' }, now);
  assert.equal(full.result.ok, false);
  assert.equal(full.result.reason, 'bag_full');
  off();
});

test('Мост: монеты, сапфиры и травы мира — одни с отрядом в обе стороны', () => {
  const gs = fresh();
  const world = new GameState(null);
  const off = bindBag(gs, world);
  const coins = gs.data.coins, saph = gs.data.sapphires;
  world.data.inventory.coins += 40;
  world.data.wallet = { ...world.data.wallet, sapphires: (world.data.wallet?.sapphires || 0) + 7 };
  world.addItem('forest_mushroom', 2);
  world.save();
  assert.equal(gs.data.coins, coins + 40);
  assert.equal(gs.data.sapphires, saph + 7);
  assert.ok(gs.bagQty('glow_mushroom') >= 2, 'гриб леса — светящийся гриб Котла');
  gs.data.coins -= 15;
  gs.addItem('glow_mushroom', -1);
  gs._emit('spend');
  assert.equal(world.data.inventory.coins, gs.data.coins);
  assert.equal(world.data.inventory.forest_mushroom, gs.bagQty('glow_mushroom'));
  off();
});

test('Песня колодца за поручение Селены уходит в кошелёк; амулетов в наградах нет', () => {
  for (const [id, q] of Object.entries(SIDE_QUESTS)) {
    for (const item of Object.keys(q.reward?.items || {})) assert.ok(!item.startsWith('amulet_'), `${id}: ${item}`);
    assert.ok(!/амулет/i.test(q.rewardText || ''), id);
  }
  assert.equal(SIDE_QUESTS.sq_dust.reward.items.well_song, 1);
  const gs = fresh();
  const world = new GameState(null);
  const off = bindBag(gs, world);
  const songs = gs.data.wellSongs;
  world.data.inventory.well_song = 1;
  world.save();
  assert.equal(gs.data.wellSongs, songs + 1);
  assert.equal(world.data.inventory.well_song, undefined, 'у мира песни не остаётся');
  off();
});

test('Сундук: 200 мест, только трофеи его растят; «Разложить всё» оставляет зелья, взятые в бой', () => {
  const gs = fresh();
  gs.data.chest = {};
  gs.addItem('lunar_herb', 5);
  const pot = Object.keys(gs.cfg.potions).find((id) => gs.cfg.potions[id].type === 'combat' && !gs.cfg.potions[id].found);
  gs.addItem(pot, 2);
  gs.data.combatPotions = [pot];
  const potBefore = gs.bagQty(pot);
  const r = gs.act('chest_put_all');
  assert.ok(r.ok && r.moved >= 5);
  assert.equal(gs.bagQty('lunar_herb'), 0);
  assert.equal(gs.bagQty(pot), potBefore, 'зелье в дорогу осталось в сумке');
  assert.ok(gs.data.chest.lunar_herb >= 5);
  const take = gs.act('chest_take', { itemId: 'lunar_herb', qty: 2 });
  assert.ok(take.ok);
  assert.equal(gs.bagQty('lunar_herb'), 2);
  gs.addItem('glow_mushroom', 400);
  const tooMuch = gs.act('chest_put', { itemId: 'glow_mushroom', qty: 400 });
  assert.equal(tooMuch.reason, 'chest_full');
  gs.addItem('trophy_moth_dust', 1);
  assert.equal(gs.chestCapacity(), CHEST_RULES.base + 20);
});

test('Сундук полон наоборот: достать в полную сумку нельзя; выбросить — только из сумки', () => {
  const gs = fresh();
  gs.data.chest = { amber_resin: 3 };
  gs.addItem('lunar_herb', gs.bagFree());
  const r = gs.act('chest_take', { itemId: 'amber_resin', qty: 1 });
  assert.equal(r.reason, 'bag_full');
  const d = gs.act('bag_discard', { itemId: 'lunar_herb', qty: 4 });
  assert.ok(d.ok);
  assert.equal(gs.bagFree(), 4);
  assert.equal(gs.act('bag_discard', { itemId: 'baker_ember', qty: 1 }).ok, false, 'сюжетную вещь не выбросить');
});

test('Котёл берёт из сумки и сундука сразу; в бой идёт только сумка', () => {
  const gs = fresh();
  gs.data.heroLevel = 10;
  gs.data.coins = 10000;
  const [tid, t] = Object.entries(gs.cfg.levels.treats)[0];
  for (const id of Object.keys(t.ingredients)) gs.data.inventory[id] = 0;
  gs.data.chest = { ...t.ingredients };
  assert.ok(gs.act('craft_treat', { treatId: tid }).ok, 'варится из сундука');
  for (const [id, q] of Object.entries(t.ingredients)) assert.equal(gs.data.chest[id] || 0, 0, `${id}: списано из сундука (${q})`);
  gs.addItem('elixir_life', 1);
  assert.ok(gs.act('set_travel_potion', { potionId: 'elixir_life' }).ok);
  gs.data.chest.elixir_life = 3;
  const spec = gs.engineSpecFor(encounterMeta('forest_scavenger', 's'));
  assert.equal(spec.playerSquad.potions.elixir_life, 1, 'в бою — только то, что в сумке');
});

test('Настой жизни из леса в дорогу: в бою сам лечит весь отряд', () => {
  const gs = fresh();
  assert.equal(gs.cfg.potions.elixir_life.effect.healTeamPct, 0.35);
  gs.addItem('elixir_life', 2);
  assert.ok(gs.act('set_travel_potion', { potionId: 'elixir_life' }).ok);
  const meta = { ...encounterMeta('forest_guardian', 'g'), enemyLevel: 9 };
  let used = 0;
  for (let seed = 1; seed <= 6 && !used; seed++) {
    const r = simulateCombat(gs.combatCfg(), gs.engineSpecFor(meta, { seed, controlMode: 'auto' }));
    used = r.stats?.autoPotions?.elixir_life || r.summary?.whatWorked?.autoPotions?.elixir_life || 0;
  }
  assert.ok(used >= 1, 'настой сработал сам, когда отряду стало худо');
});

test('Старое сохранение (версия 2): жетоны — песни, знаки и звёздная пыль — знаки, шип — на полку, купленное место — сохранено', () => {
  const base = createInitialState();
  const v2 = {
    ...base, saveVersion: 2, wellSongs: undefined, signs: undefined, bag: undefined, chest: undefined, trophies: undefined, bagUnified: undefined,
    inventory: { ...base.inventory, lunar_token: 2, star_token: 1, tower_sign: 3, circle_sign: 1, trophy_thorn: 1, lunar_herb: 4 },
    starDust: 2,
    world: { worldObjects: { player_bag: { capacity: 200, pending: {} } } },
  };
  const m = migrateSave(v2, base);
  assert.equal(m.saveVersion, SAVE_VERSION);
  assert.equal(m.wellSongs, 3);
  assert.equal(m.signs, 6);
  assert.equal(m.starDust, 0);
  assert.deepEqual(m.trophies, ['trophy_thorn']);
  assert.equal(m.bag.bought, 2);
  assert.equal(m.bagUnified, false, 'при первом запуске сумки мира и отряда сведутся в одну');
  assert.equal(m.inventory.lunar_token, undefined);
  assert.equal(m.inventory.trophy_thorn, undefined);
  assert.equal(m.inventory.lunar_herb, 4);
});

test('Первое сведение: травы мира и отряда не задваиваются, монеты и сапфиры мира прибавляются', () => {
  const gs = fresh();
  gs.data.bagUnified = false;
  gs.data.inventory.lunar_herb = 5;   // мост этапа 2 уже копировал травы леса
  const coins = gs.data.coins, saph = gs.data.sapphires;
  const world = new GameState(null);
  world.data.inventory.moon_herb = 5;
  world.data.inventory.coins = 30;
  world.data.wallet = { ...world.data.wallet, sapphires: 4 };
  world.data.worldObjects.player_bag = { capacity: 100, pending: { tree_resin: 2 } };
  const off = bindBag(gs, world);
  assert.equal(gs.bagQty('lunar_herb'), 5, 'большее из двух, а не сумма');
  assert.equal(gs.bagQty('amber_resin') >= 2, true, 'незабранное из сумки мира — в общую сумку');
  assert.equal(gs.data.coins, coins + 30);
  assert.equal(gs.data.sapphires, saph + 4);
  assert.equal(gs.data.bagUnified, true);
  assert.deepEqual(world.data.worldObjects.player_bag.pending, {});
  off();
});

console.log(`\n✓ Этап 5: ${passed} проверок`);
