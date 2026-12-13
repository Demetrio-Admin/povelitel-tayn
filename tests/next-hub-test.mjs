#!/usr/bin/env node
/**
 * tests/next-hub-test.mjs — новая версия, этап 6: Дом-хаб.
 * Хижина: Книга Ясны на пюпитре, котёл у печи, печь с котом Варфоломеем, карта, кровать, сундук, полка трофеев;
 * двор: Лунный колодец и дух Селена. Предмет скрыт под инеем, пока не нужен, и тает навсегда. Кот на печи подсказывает
 * по самому важному. Колодец: первый отклик — новый друг, песни, раз в день даром, сапфиры, верный отклик, без амулетов.
 * Старое сохранение получает Дом-хаб без потерь.
 */
import assert from 'node:assert/strict';
import { GameStateStore } from '../src/next/game/GameState.js';
import { migrateSave, SAVE_VERSION } from '../src/next/game/save.js';
import { createInitialState } from '../src/next/game/initialState.js';
import { HUB_REVEALS, STOVE_LINES, SELENA_LINES, TROPHY_TIERS, hubHidden, stoveLine, trophyTier } from '../src/next/config/hub.js';
import { CONTENT_INTERACTIVES, CONTENT_DECOR } from '../src/next/config/world.content.js';
import { WORLD, ZONES, INTERACTIVES, ENEMY_SPAWNS } from '../src/next/config/world.layout.js';
import { NEXT_HUD_ART, NEXT_OWN_ART, nextHudArtFiles } from '../src/next/config/nextArt.js';
import { PROPS, resolveMap, applyPos } from '../src/next/world/mapData.js';
import { buildTerrain } from '../src/next/world/terrain.js';
import { collectSolids, baseSolid } from '../src/next/world/solids.js';
import { buildNav, findPath } from '../src/next/world/nav.js';
import { TROPHIES } from '../src/next/config/items.js';
import balanceConfig from '../src/next/game/config.js';
import { encounterMeta } from '../src/next/combat/worldCombat.js';
import fs from 'node:fs';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };
const fresh = () => { const gs = new GameStateStore(); gs.init(null, { reset: true }); return gs; };
const HOUSE = ZONES.find((z) => z.id === 'A');
const inHouse = (o) => o.x > HOUSE.x && o.x < HOUSE.x + HOUSE.w && o.y > HOUSE.y && o.y <= HOUSE.y + HOUSE.h;
const LIVE = resolveMap({ storage: null, useDraft: false });
const PLACED = applyPos(INTERACTIVES, LIVE.pos);
const at = (id) => PLACED.find((o) => o.id === id);

console.log('=== Новая версия, этап 6: Дом-хаб ===');

test('Хижина: Книга на пюпитре, котёл у печи, печь с котом, карта, кровать, сундук и полка трофеев; во дворе — Лунный колодец', () => {
  const book = at('magic_book');
  assert.equal(book.texture, 'prop_book_lectern');
  for (const [id, role] of [['hub_stove', 'stove'], ['hub_map', 'map'], ['hub_bed', 'bed'], ['hub_trophies', 'trophies'], ['hub_well', 'well']]) {
    const o = at(id);
    assert.ok(o, `${id} есть в мире`);
    assert.equal(o.kind, 'hub');
    assert.equal(o.role, role);
  }
  for (const id of ['magic_book', 'house_cauldron', 'hub_stove', 'hub_map', 'hub_bed', 'hub_trophies', 'house_trunk']) assert.ok(inHouse(at(id)), `${id} — в Хижине`);
  assert.ok(!inHouse(at('hub_well')) && at('hub_well').y < HOUSE.y, 'колодец — во дворе, у крыльца');
  const stove = at('hub_stove'), cauldron = at('house_cauldron');
  assert.ok(Math.hypot(stove.x - cauldron.x, stove.y - cauldron.y) < 150, 'котёл стоит у печи');
  assert.equal(stove.cat?.texture, 'npc_cat_keeper', 'на печи — кот Варфоломей');
  assert.ok(Math.abs(at('hub_trophies').x - stove.x) < 80 && at('hub_trophies').y < stove.y, 'полка трофеев — над печью');
  // прежние «осмотры» дома ушли: кот Уголёк, шкаф, призрачные кровать и полка; кровать и стол коллайдерами не рисуются
  for (const id of ['house_cat', 'house_wardrobe', 'house_bed', 'house_shelf']) assert.ok(!CONTENT_INTERACTIVES.some((o) => o.id === id), `${id} убран`);
  for (const id of ['c10', 'c11', 'c13']) assert.ok(!LIVE.colliders.some((c) => c.id === id), `${id} убран`);
  assert.ok(!CONTENT_DECOR.some((d) => d.id === 'dc_plant'), 'горшок у сундука убран');
});

test('Предметы не налезают друг на друга, к каждому дойти от порога и от кровати', () => {
  const ids = ['magic_book', 'house_cauldron', 'hub_stove', 'hub_map', 'hub_bed', 'house_trunk', 'npc_mirra', 'hub_well'];
  const boxes = ids.map((id) => [id, baseSolid(at(id))]).filter(([, b]) => b);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, A] = boxes[i], [b, B] = boxes[j];
      const hit = A.x < B.x + B.w && B.x < A.x + A.w && A.y < B.y + B.h && B.y < A.y + A.h;
      assert.ok(!hit, `${a} и ${b} не пересекаются`);
    }
  }
  const terrain = buildTerrain({ ROADS: LIVE.roads, WATERS: LIVE.waters });
  const solids = collectSolids({ colliders: LIVE.colliders, props: PROPS, interactives: PLACED, enemies: ENEMY_SPAWNS, waterRects: terrain.waterRects });
  const dims = { width: WORLD.width, height: WORLD.height };
  const grids = [buildNav({ ...dims, solids }), buildNav({ ...dims, solids, pad: 0 })];
  for (const from of [WORLD.playerStart, { x: 900, y: 4860 }]) {
    for (const id of ['magic_book', 'house_cauldron', 'hub_stove', 'hub_map', 'hub_bed', 'hub_trophies', 'house_trunk', 'hub_well']) {
      const o = at(id);
      const r = findPath(grids, from, { x: o.x, y: o.y });
      assert.ok(r && r.points.length, `путь к ${id}`);
      assert.ok(Math.hypot(r.end.x - o.x, r.end.y - o.y) <= (o.radius || 100), `${id}: путь приводит в зону касания (${Math.round(Math.hypot(r.end.x - o.x, r.end.y - o.y))} px)`);
    }
  }
});

test('Арт Хижины грузится: картинки прототипа есть в манифесте, стол с картой — свой файл', () => {
  const files = new Map(nextHudArtFiles());
  for (const k of ['prop_moon_well', 'prop_moon_well_frost', 'prop_book_lectern', 'prop_baker_hearth_lit', 'npc_cat_keeper', 'icon_elem_moon',
    'portrait_cat_keeper_laugh', 'portrait_cat_keeper_grumpy', 'portrait_cat_keeper_sleepy']) {
    assert.ok(NEXT_HUD_ART.includes(k), `${k} в списке`);
    assert.ok(files.has(k), `${k} — файл в манифесте`);
  }
  assert.ok(NEXT_OWN_ART.hub_map_table && fs.existsSync(`public/${NEXT_OWN_ART.hub_map_table}`), 'стол с картой края');
  for (const t of Object.values(TROPHIES)) assert.ok(t.icon, 'у трофея есть значок');
});

test('Под инеем, пока не нужно: колодец — после Грибной тропы, полка — с первым трофеем, кровать — когда откроются сны', () => {
  const gs = fresh();
  for (const id of Object.keys(HUB_REVEALS)) {
    assert.ok(hubHidden(id, gs), `${id} под инеем в начале`);
    assert.equal(gs.hubRevealed(id), false);
    assert.equal(HUB_REVEALS[id].when(gs, { data: { defeatedEnemies: [] } }), false, `${id}: ещё не нужен`);
    assert.ok(HUB_REVEALS[id].line.text && (id === 'well' || HUB_REVEALS[id].away), `${id}: кот говорит одну строку`);
  }
  assert.equal(gs.hubRevealed('stove'), true, 'печь, карта, Книга, котёл и сундук открыты с начала');
  gs.data.victories = 1;
  assert.equal(HUB_REVEALS.well.when(gs, null), false, 'Колодец не открывается от первой победы');
  gs.act('rescue_badger'); gs.completeTutorialCombat(); gs.act('inspect_seal');
  assert.equal(HUB_REVEALS.well.when(gs, null), false, 'после печати колодец ещё молчит');
  gs.data.story.clues.push('clue_frost_in_oven');
  assert.equal(HUB_REVEALS.well.when(gs, null), false, 'осмотр печи не будит Селену');
  assert.equal(gs.act('hub_reveal', { id: 'well' }).reason, 'order');
  assert.equal(gs.act('summon', { altar: 'lunar', count: 1 }).reason, 'well_hidden');
  assert.equal(gs.data.wellSongs, 1, 'ранний призыв не расходует песню');
  gs.data.worldState.masteredGlades.push('glade_1');
  assert.equal(HUB_REVEALS.well.when(gs, null), false);
  gs.data.worldState.masteredGlades.push('glade_2');
  assert.ok(HUB_REVEALS.well.when(gs, null), 'после Грибной тропы Колодец доступен');
  gs.addItem('trophy_thorn', 1);
  assert.ok(HUB_REVEALS.trophies.when(gs));
  gs.data.story.flags.session_end_line = true;   // этап 8: кот зовёт спать в конце первой сессии — сны открыты
  assert.ok(HUB_REVEALS.bed.when(gs));
  // иней тает действием и навсегда
  let emitted = 0;
  const off = gs.subscribe(() => { emitted += 1; });
  const r = gs.act('hub_reveal', { id: 'well' });
  assert.ok(r.ok && gs.hubRevealed('well') && !hubHidden('well', gs));
  assert.ok(emitted > 0, 'хранилище сохранилось и сообщило подписчикам');
  assert.equal(gs.act('hub_reveal', { id: 'well' }).already, true);
  assert.equal(gs.act('hub_reveal', { id: 'nope' }).ok, false);
  gs.act('hub_told', { id: 'trophies' });
  assert.equal(gs.data.hub.told.trophies, true);
  off();
});

test('Победа в бою считается, поражение — нет; первые победы не открывают колодец', () => {
  const gs = fresh();
  gs.act('rescue_badger');
  assert.equal(gs.data.victories, 0);
  const meta = encounterMeta('forest_scavenger', 'scavenger_01');
  gs.applyCombatOutcome(meta, { victory: false, actionsLog: [] });
  assert.equal(gs.data.victories, 0);
  gs.applyCombatOutcome(meta, { victory: true, enemiesDefeated: 2, actionsLog: [] });
  assert.equal(gs.data.victories, 1);
  assert.equal(HUB_REVEALS.well.when(gs, null), false);
  gs.completeTutorialCombat();
  assert.equal(HUB_REVEALS.well.when(gs, null), false, 'учебный бой у крыльца — ещё не всё');
  gs.act('inspect_seal');
  assert.equal(HUB_REVEALS.well.when(gs, null), false);
});

test('Кот на печи: одна строка по самому важному, иначе — по очереди', () => {
  assert.equal(stoveLine({ bagFull: true, ready: true }), STOVE_LINES.bag);
  assert.equal(stoveLine({ ready: true, canUpgradePower: true }), STOVE_LINES.ready);
  assert.equal(stoveLine({ canUpgradePower: true, wellOpen: true, wellSongs: 2 }), STOVE_LINES.power);
  assert.equal(stoveLine({ wellOpen: true, wellSongs: 1, manaLow: true }), STOVE_LINES.well);
  assert.equal(stoveLine({ wellOpen: false, wellSongs: 3, manaLow: true }), STOVE_LINES.mana, 'колодец ещё под инеем — про песни молчит');
  const plain = new Set([1, 2, 3, 4].map((seed) => stoveLine({ seed }).text));
  assert.equal(plain.size, STOVE_LINES.plain.length, 'без дел кот не повторяется подряд');
  for (const l of [STOVE_LINES.bag, STOVE_LINES.ready, STOVE_LINES.power, STOVE_LINES.well, STOVE_LINES.mana, ...STOVE_LINES.plain]) {
    assert.ok(['proud', 'laugh', 'grumpy', 'sleepy'].includes(l.mood), 'у строки есть настроение — портрет кота');
  }
});

test('Полка трофеев растёт: полочка над печью → стеллаж → стена трофеев', () => {
  assert.equal(trophyTier(0).name, 'Полочка над печью');
  assert.equal(trophyTier(1).planks, 1);
  assert.equal(trophyTier(3).planks, 1);
  assert.equal(trophyTier(4).name, 'Стеллаж трофеев');
  assert.equal(trophyTier(7).name, 'Стена трофеев');
  TROPHY_TIERS.forEach((t, i) => {
    const most = TROPHY_TIERS[i + 1] ? TROPHY_TIERS[i + 1].min - 1 : Object.keys(TROPHIES).length;
    assert.ok(t.planks * t.perPlank >= most, `${t.name}: все трофеи яруса помещаются (${most})`);
  });
});

test('Колодец: первый отклик — новый друг, даже если Ёж уже пришёл от стража', () => {
  const gs = fresh();
  gs.data.worldState.masteredGlades.push('glade_1', 'glade_2');
  assert.equal(gs.data.wellSongs, 1, 'первая песня — с начала');
  gs.unlockFamiliar('fam_hedgehog');
  const owned = Object.values(gs.data.units).filter((u) => u.unlocked).length;
  const r = gs.act('summon', { altar: 'lunar', count: 1 });
  assert.ok(r.ok);
  const d = r.drops[0];
  assert.equal(d.kind, 'familiar');
  assert.equal(d.isNew, true, 'новый друг');
  assert.notEqual(d.unitId, 'fam_hedgehog');
  assert.equal(Object.values(gs.data.units).filter((u) => u.unlocked).length, owned + 1);
  assert.equal(gs.data.wellSongs, 0, 'песня потрачена');
  assert.ok(gs.data.squadSlots.includes(d.unitId), 'новый друг сразу в отряде');
});

test('Колодец: раз в день даром, потом песни, без песен — сапфиры; нечем — отказ', () => {
  const gs = fresh();
  gs.data.worldState.masteredGlades.push('glade_1', 'glade_2');
  gs.act('summon', { altar: 'lunar', count: 1 });   // первый отклик — песней
  const songs = gs.data.wellSongs, gems = gs.data.sapphires;
  assert.ok(gs.act('summon', { altar: 'lunar', count: 1 }).ok, 'второй ×1 — даром (раз в день)');
  assert.equal(gs.data.wellSongs, songs);
  assert.equal(gs.data.sapphires, gems);
  gs.data.wellSongs = 10;
  assert.ok(gs.act('summon', { altar: 'lunar', count: 10 }).ok);
  assert.equal(gs.data.wellSongs, 0, '×10 — десять песен');
  gs.data.sapphires = balanceConfig.altars.lunar.singleSapphires;
  assert.ok(gs.act('summon', { altar: 'lunar', count: 1 }).ok);
  assert.equal(gs.data.sapphires, 0, 'без песен — 150 сапфиров');
  const no = gs.act('summon', { altar: 'lunar', count: 1 });
  assert.equal(no.ok, false);
  assert.equal(no.reason, 'sapphires');
});

test('Колодец: каждый десятый отклик верный — целый зверь, по возможности новый; амулетов нет', () => {
  const gs = fresh();
  gs.data.worldState.masteredGlades.push('glade_1', 'glade_2');
  gs.data.wellSongs = 200;
  gs.data.altars.lastFreeLunarAt = Date.now();
  gs.act('summon', { altar: 'lunar', count: 1 });
  const before = Object.values(gs.data.units).filter((u) => u.unlocked).map((u) => u.id);
  const r = gs.act('summon', { altar: 'lunar', count: 10 });
  const sure = r.drops[r.drops.length - 1];
  assert.equal(gs.data.altars.lunarPity, 0, 'счётчик верного отклика сброшен');
  assert.equal(sure.kind, 'familiar', 'десятый — целый зверь');
  assert.ok(!before.includes(sure.unitId) && sure.isNew === true, 'новый — пока есть кого звать');
  for (let i = 0; i < 15; i++) {
    const rr = gs.act('summon', { altar: 'lunar', count: 10 });
    if (!rr.ok) break;
    assert.ok(rr.drops.every((x) => x.kind !== 'amulet' && !x.amuletId), 'амулетов среди отклика нет');
  }
  assert.ok(gs.wellOdds.every((o) => !/amulet/.test(o.kind)), 'и в шансах тоже');
  assert.equal(Math.round(gs.wellOdds.reduce((n, o) => n + o.pct, 0)), 100);
});

test('Селена говорит одну строку: первый отклик, новый друг, осколки, тишина без песен', () => {
  for (const k of ['first', 'newFriend', 'whole', 'shards', 'empty']) assert.ok(typeof SELENA_LINES[k] === 'string' && SELENA_LINES[k].length > 10, k);
  assert.ok(SELENA_LINES.idle.length >= 3);
});

test('Старое сохранение: Дом-хаб добавляется, оттаявшее остаётся', () => {
  const base = createInitialState();
  const old = { ...base, saveVersion: SAVE_VERSION, version: base.version };
  delete old.hub; delete old.victories;
  const m = migrateSave(JSON.parse(JSON.stringify(old)), createInitialState());
  assert.deepEqual(m.hub, { revealed: {}, told: {} });
  assert.equal(m.victories, 0);
  const kept = migrateSave({ ...JSON.parse(JSON.stringify(base)), hub: { revealed: { well: true } }, victories: 3 }, createInitialState());
  assert.deepEqual(kept.hub, { revealed: { well: true }, told: {} });
  assert.equal(kept.victories, 3);
});

console.log(`\n✓ Этап 6: ${passed} проверок`);
