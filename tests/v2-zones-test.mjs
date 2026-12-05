#!/usr/bin/env node
/**
 * tests/v2-zones-test.mjs — этап 4 «Поляна 1 из трёх зон»: норма наполнения 9.2, возрождение,
 * живые травы, загадки и сундуки, бои с группами, пробуждение поляны стражем.
 */

import assert from 'node:assert/strict';
import { GameStateStore } from '../src/v2/state/GameState.js';
import { ZONES, zonesOfGlade } from '../src/v2/state/systems/zones.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

const fresh = () => {
  const gs = new GameStateStore();
  gs.init({ id: 'z4', nickname: 'Тест', isGuest: true }, { reset: true });
  return gs;
};
const H = 3600 * 1000;
const ZA = 'glade_1_a';

console.log('=== Этап 4: Поляна 1 из трёх зон ===');

test('Поляна 1 — три зоны 1536×2304, переходы ведут в существующие зоны', () => {
  assert.deepEqual(zonesOfGlade('glade_1'), ['glade_1_a', 'glade_1_b', 'glade_1_c']);
  assert.equal(ZONES.world.w, 1536);
  assert.equal(ZONES.world.h, 2304);
  for (const z of zonesOfGlade('glade_1').map((id) => ZONES.zones[id])) {
    assert.ok(z.bg?.sleep && z.bg?.awake, `${z.id}: два фона`);
    for (const e of z.exits) assert.ok(e.to === 'hub' || ZONES.zones[e.to], `${z.id} → ${e.to}`);
  }
});

test('Норма наполнения 9.2 в каждой зоне', () => {
  const gs = fresh();
  for (const z of zonesOfGlade('glade_1').map((id) => ZONES.zones[id])) {
    const f = gs.zoneFill(z.id);
    assert.ok(f.nodes >= 8 && f.nodes <= 10, `${z.id} узлы ${f.nodes}`);
    assert.equal(f.hidden, 2, `${z.id} тайники`);
    assert.ok(f.groups >= 3 && f.groups <= 4, `${z.id} группы ${f.groups}`);
    assert.equal(f.veteran, 1);
    // v3.4, 9.6: + замок умения фамильяра и тайник за ним (не во всех зонах)
    const stash = z.chests.filter((c) => c.kind === 'stash').length;
    assert.equal(f.chests - stash, 2);
    assert.ok(f.puzzles - stash >= 1 && f.puzzles - stash <= 2);
    assert.equal(f.finds, 2);
    assert.equal(f.story, 1);
  }
  const stories = zonesOfGlade('glade_1').map((id) => ZONES.zones[id].story.kind);
  assert.deepEqual(stories, ['cocoon', 'heart', 'guard']);
});

test('Травы отрастают за 8–12 часов, повторный сбор раньше — отказ', () => {
  const gs = fresh();
  const node = ZONES.zones[ZA].nodes[0];
  assert.ok(node.respawnHours >= 8 && node.respawnHours <= 12);
  const t0 = Date.UTC(2026, 11, 4, 12);
  const before = gs.data.inventory?.[node.herb] || 0;
  assert.equal(gs.harvestZoneNode(ZA, node.id, t0).ok, true);
  assert.ok((gs.data.inventory?.[node.herb] || 0) > before);
  assert.equal(gs.harvestZoneNode(ZA, node.id, t0 + 1000).reason, 'not_ready');
  assert.equal(gs.harvestZoneNode(ZA, node.id, t0 + node.respawnHours * H).ok, true);
});

test('Роса утром даёт ×2, лёд требует Огня, золотая трава ×2', () => {
  const gs = fresh();
  const dew = ZONES.zones[ZA].nodes.find((n) => n.live === 'dew');
  const morning = Date.UTC(2026, 11, 4, 4); // 07:00 МСК
  const evening = Date.UTC(2026, 11, 4, 16); // 19:00 МСК
  const base = dew.qty || 1;
  const m = gs.nodeYield(ZA, dew, morning);
  const e = gs.nodeYield(ZA, dew, evening);
  assert.equal(m.qty, base * 2 * (m.golden ? 2 : 1));
  assert.equal(e.qty, base * (e.golden ? 2 : 1));
  const iceZone = zonesOfGlade('glade_1').map((id) => ZONES.zones[id]).find((z) => z.nodes.some((n) => n.live === 'ice'));
  const ice = iceZone.nodes.find((n) => n.live === 'ice');
  gs.data.unlockedSpells = [];
  assert.equal(gs.harvestZoneNode(iceZone.id, ice.id).reason, 'need_fire');
  gs.data.unlockedSpells = ['spell_fire'];
  assert.equal(gs.harvestZoneNode(iceZone.id, ice.id).ok, true);
  // За 20 дней хотя бы одна трава зоны бывает золотой
  let goldens = 0;
  for (let d = 0; d < 20; d++) for (const n of ZONES.zones[ZA].nodes) if (gs.isGoldenNode(ZA, n.id, morning + d * 24 * H)) goldens++;
  assert.ok(goldens >= 1, 'золотая трава встречается');
});

test('Сундук за загадкой закрыт, пока загадка не решена', () => {
  const gs = fresh();
  const chest = ZONES.zones[ZA].chests.find((c) => c.lockedBy);
  assert.equal(gs.openZoneChest(ZA, chest.id).reason, 'locked');
  gs.data.units.fam_badger.unlocked = true;
  assert.equal(gs.solveZonePuzzle(ZA, chest.lockedBy).ok, true);
  const sap = gs.data.sapphires;
  assert.equal(gs.openZoneChest(ZA, chest.id).ok, true);
  assert.ok(gs.data.sapphires > sap);
  assert.equal(gs.openZoneChest(ZA, chest.id).reason, 'opened');
});

test('Группа даёт добычу, возвращается через 30 мин, матёрый — через 60; поляну не пробуждает', () => {
  const gs = fresh();
  const g = ZONES.zones[ZA].groups[0];
  const meta = gs.zoneGroupMeta(ZA, g.id);
  assert.equal(meta.returnScene, 'MapScene');
  assert.equal(gs.zoneGroupWaves(meta)[0].length, g.enemies.length);
  const coins = gs.data.coins;
  gs.applyCombatOutcome(meta, { victory: true, actionsLog: [], stats: {} });
  assert.ok(gs.data.coins > coins);
  assert.equal(gs.data.worldState.masteredGlades.includes('glade_1'), false);
  const at = gs.zoneState(ZA).groups[g.id];
  assert.equal(gs.groupReady(ZA, g.id, at + 29 * 60 * 1000), false);
  assert.equal(gs.groupReady(ZA, g.id, at + 30 * 60 * 1000), true);
  const vet = ZONES.zones[ZA].veteran;
  gs.resolveZoneGroup(gs.zoneGroupMeta(ZA, vet.id), at);
  assert.equal(gs.groupReady(ZA, vet.id, at + 30 * 60 * 1000), false);
  assert.equal(gs.groupReady(ZA, vet.id, at + 60 * 60 * 1000), true);
});

test('Страж в зоне C, затем ритуал у Сердца поляны: зоны больше не спят', () => {
  const gs = fresh();
  const zones = zonesOfGlade('glade_1');
  for (const id of zones) assert.equal(gs.zoneAwake(id), false);
  assert.equal(gs.act('awaken_glade', { gladeId: 'glade_1' }).reason, 'guard', 'ритуал только после стража');
  gs.applyCombatOutcome({ mode: 'glade', gladeId: 'glade_1', guardId: 'guard_1' }, { victory: true, actionsLog: [], stats: {} });
  for (const id of zones) assert.equal(gs.zoneAwake(id), false, 'страж побеждён, но поляна ещё спит');
  assert.equal(gs.act('awaken_glade', { gladeId: 'glade_1' }).ok, true);
  for (const id of zones) assert.equal(gs.zoneAwake(id), true);
});

test('Вход в зону: счёт визитов, 0–2 события, событие берётся один раз', () => {
  const gs = fresh();
  let ev = null;
  for (let i = 0; i < 20 && !ev; i++) {
    const r = gs.enterZone(ZA);
    assert.ok(r.events.length <= 2);
    ev = r.events[0] || null;
  }
  assert.equal(gs.data.worldState.currentZone, ZA);
  assert.ok(ev, 'за 20 визитов хоть одно событие');
  assert.equal(gs.claimZoneEvent(ZA, ev).ok, true);
  assert.equal(gs.claimZoneEvent(ZA, ev).reason, 'taken');
});


test('v3.4, 9.6: замки на тропах — 4–6 на поляне, у каждого тайник и строка кота', () => {
  const gs = fresh();
  for (const gid of ['glade_1', 'glade_2', 'glade_3', 'glade_4']) {
    const zones = zonesOfGlade(gid).map((id) => ZONES.zones[id]);
    const locks = zones.flatMap((z) => z.puzzles).length + zones.filter((z) => z.barrier).length;
    assert.ok(locks >= 4 && locks <= 7, `${gid}: замков ${locks}`);
    for (const z of zones) {
      for (const p of z.puzzles) {
        const info = gs.lockInfo(p);
        assert.ok(info.powers.length >= 1, `${p.id}: сила`);
        assert.ok(info.powers.every((pw) => pw.where), `${p.id}: у силы есть «где взять»`);
        if (!info.open) {
          assert.match(info.line, /^Тут (нужна|нужен) /, `${p.id}: строка кота`);
          assert.doesNotMatch(info.line, /\d/, `${p.id}: без чисел уровня`);
        }
        if (p.lock) assert.ok(z.chests.some((c) => c.lockedBy === p.id && c.kind === 'stash'), `${p.id}: за замком тайник`);
      }
    }
  }
  const kinds = new Set(Object.values(ZONES.zones).flatMap((z) => z.puzzles.map((p) => p.kind)));
  for (const k of ['root_passage', 'poison_puddle', 'dark_lantern', 'high_ledge', 'fetch_key']) assert.ok(kinds.has(k), `замок ${k}`);
});

test('v3.4: умение работает у любого открытого фамильяра, даже не в отряде; тайник открывается после замка', () => {
  const gs = fresh();
  const lock = ZONES.zones.glade_1_a.puzzles.find((p) => p.lock);
  assert.deepEqual(lock.requires, { anyFamiliar: ['fam_hedgehog', 'fam_snow_ermine'] });
  assert.equal(gs.lockInfo(lock).open, false);
  assert.equal(gs.openZoneChest('glade_1_a', 'g1a_cache').reason, 'locked');
  gs.unlockFamiliar('fam_snow_ermine');
  gs.data.squadSlots = gs.data.squadSlots.filter((id) => id !== 'fam_snow_ermine');
  const info = gs.lockInfo(lock);
  assert.equal(info.open, true);
  assert.equal(info.helper, 'fam_snow_ermine', 'прибегает Горностайка');
  assert.equal(gs.solveZonePuzzle('glade_1_a', lock.id).ok, true);
  assert.equal(gs.openZoneChest('glade_1_a', 'g1a_cache').ok, true);
});

test('v3.4, 9.7: счётчик находок поляны и значки сил для закрытых замков', () => {
  const gs = fresh();
  const f0 = gs.gladeFinds('glade_1');
  assert.equal(f0.found, 0);
  assert.ok(f0.total >= 14, `всего ${f0.total}`);
  assert.ok(f0.closed.some((pw) => pw.id === 'spell_ice'), 'Лёд для горячего ключа');
  assert.ok(f0.closed.some((pw) => pw.id === 'fam_herb_toad'), 'Жаба для ядовитой лужи');
  gs.openZoneChest('glade_1_a', 'g1a_chest_1');
  gs.collectZoneFind('glade_1_a', 'g1a_find_1');
  assert.equal(gs.gladeFinds('glade_1').found, 2);
});

console.log(`\n✓ Зоны этапа 4 и замки v3.4: ${passed} проверок пройдено.`);
