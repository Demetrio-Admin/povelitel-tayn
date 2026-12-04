#!/usr/bin/env node
/**
 * tests/v2-familiars-test.mjs — этап 2 «Фамильяры и герой»: 16 фамильяров, 4 места, связки,
 * уровни героя и фамильяров, лакомства, лестница рангов с вещами, миграция сохранения v1 → v2.
 */

import assert from 'node:assert/strict';
import { GameStateStore } from '../src/v2/state/GameState.js';
import { MIGRATIONS } from '../src/v2/state/save.js';
import { createInitialState } from '../src/v2/state/initialState.js';
import { CombatEngine, activeBonds, simulateCombat, calcUnitStats } from '../engine/combatSim.js';
import { combatXp, xpToNext } from '../src/v2/state/systems/familiars.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

const fresh = () => {
  const gs = new GameStateStore();
  gs.init({ id: 'f2', nickname: 'Тест', isGuest: true }, { reset: true });
  return gs;
};
const cfg = fresh().cfg;
const NEW = ['fam_stone_turtle', 'fam_root_boar', 'fam_herb_toad', 'fam_ivy_squirrel', 'fam_ember_salamander', 'fam_snow_ermine', 'fam_frost_elk', 'fam_shadow_bat', 'fam_leshy'];

console.log('=== Этап 2: фамильяры и герой ===');

test('16 фамильяров: у каждого стихия, путь, редкость, особый приём и запись в сохранении', () => {
  const order = cfg.familiars.order;
  assert.equal(order.length, 16);
  const s = createInitialState();
  for (const id of order) {
    const m = cfg.familiars.units[id];
    assert.ok(cfg.units[id], id);
    assert.ok(cfg.familiars.elements[m.element], `${id} стихия`);
    assert.ok(cfg.familiars.paths[m.path], `${id} путь`);
    assert.ok(cfg.familiars.rarities[m.rarity], `${id} редкость`);
    assert.ok(m.special.name && m.special.text);
    assert.equal(s.units[id].level, 1);
  }
});

test('Отряд из 4 фамильяров; приём каждого нового фамильяра срабатывает, бой повторяется по seed', () => {
  for (let i = 0; i < NEW.length; i += 4) {
    const fams = NEW.slice(i, i + 4).map((id) => ({ id, stars: 3, rank: 'green' }));
    while (fams.length < 4) fams.push({ id: 'fam_badger', stars: 1 });
    const spec = { mode: 'glade', gladeId: 'glade_2', seed: 42, playerSquad: { hero: { atkStage: 5 }, familiars: fams, spells: ['spell_fire'] } };
    const eng = new CombatEngine(cfg, spec);
    assert.equal(eng.players.length, 5);
    const r = eng.runToEnd();
    const passUnits = new Set(eng.events.filter((e) => e.type === 'pass').map((e) => e.unit));
    for (const f of fams) if (NEW.includes(f.id)) assert.ok(passUnits.has(f.id), `${f.id} не сделал приём`);
    assert.equal(simulateCombat(cfg, spec).digest, r.digest);
  }
});

test('Связки: «Крепость» включается вдвоём и делает щиты крепче; Мышь сначала невидима', () => {
  assert.deepEqual(activeBonds(cfg, ['fam_badger', 'fam_stone_turtle']).map((b) => b.id), ['fortress']);
  assert.equal(activeBonds(cfg, ['fam_badger']).length, 0);
  const mk = (fams) => new CombatEngine(cfg, { mode: 'glade', gladeId: 'glade_1', seed: 1, playerSquad: { hero: {}, familiars: fams } });
  const withBond = mk([{ id: 'fam_badger' }, { id: 'fam_stone_turtle' }]);
  const noBond = mk([{ id: 'fam_owl' }, { id: 'fam_stone_turtle' }]);
  assert.ok(withBond.players[0].shield > noBond.players[0].shield, 'щит волны с «Крепостью» больше');
  const bat = mk([{ id: 'fam_shadow_bat' }]).players[1];
  assert.equal(bat.stealthSec, 5);
});

test('Уровень героя без предела, опыт за слабых кошмаров 10%, фамильяр не выше героя', () => {
  const gs = fresh();
  gs.unlockFamiliar('fam_badger');
  gs.data.squadSlots = ['fam_badger'];
  gs.data.squadFamiliarCap = 1;
  assert.equal(combatXp(cfg, 1, 7), 20 + 14 * 7);
  assert.equal(combatXp(cfg, 20, 7), Math.round((20 + 14 * 7) * 0.1));
  for (let i = 0; i < 40; i++) gs.grantCombatXp(12, 3);
  assert.ok(gs.heroLevel > 5, `герой ${gs.heroLevel}`);
  assert.ok(gs.data.units.fam_badger.level <= gs.heroLevel);
  const before = calcUnitStats(cfg, { id: 'fam_badger', level: 1 }).hp;
  assert.ok(calcUnitStats(cfg, { id: 'fam_badger', level: 10 }).hp > before);
  assert.equal(calcUnitStats(cfg, { id: 'fam_badger' }).hp, before, 'старые сохранения без уровня = уровень 1');
  assert.ok(xpToNext(cfg, 30) > xpToNext(cfg, 10));
});

test('Лакомства варятся в Котле и кормят фамильяра до уровня героя', () => {
  const gs = fresh();
  gs.unlockFamiliar('fam_fox');
  gs.data.coins = 1000;
  gs.addItem('lunar_herb', 30);
  gs.addItem('glow_mushroom', 10);
  assert.equal(gs.act('craft_treat', { treatId: 'treat_honey_cake' }).ok, true);
  assert.equal(gs.act('feed_treat', { unitId: 'fam_fox', treatId: 'treat_honey_cake' }).reason, 'hero_level');
  gs.data.heroLevel = 4;
  assert.equal(gs.act('feed_treat', { unitId: 'fam_fox', treatId: 'treat_honey_cake' }).ok, true);
  assert.ok(gs.data.units.fam_fox.level > 1 && gs.data.units.fam_fox.level <= 4);
});

test('Лестница рангов: 16 ступеней, цена и сила растут, у каждой ячейки названная вещь и «Идти»', () => {
  assert.equal(cfg.ranks.length, 16);
  let prevCoins = 0;
  let prevMult = 0;
  for (const r of cfg.ranks) {
    assert.ok(r.statMult > prevMult, r.id);
    prevMult = r.statMult;
    if (!r.slots.length) continue;
    assert.equal(r.slots.length, 6);
    assert.ok(r.slots[0].coins > prevCoins, `${r.id} монеты`);
    prevCoins = r.slots[0].coins;
    for (const s of r.slots) assert.ok(cfg.rankItems.items[s.item], `${r.id}:${s.index} вещь`);
  }
  const gs = fresh();
  gs.unlockFamiliar('fam_badger');
  const info = gs.rankSlotInfo('fam_badger', 0);
  assert.equal(info.item.name, 'Моховая подушка');
  assert.ok(info.missing.length > 0 && info.missing[0].go.kind.startsWith('glade'));
  gs.data.units.fam_badger.rank = 'green';
  gs.data.units.fam_badger.cauldronSlots = [true, true, true, true, true, true];
  assert.equal(gs.act('ascend', { unitId: 'fam_badger' }).rank, 'green_1');
});

test('Редкость: легендарные и мифические открываются с 3★; первый призыв даёт второе место', () => {
  const gs = fresh();
  gs.unlockFamiliar('fam_ash_wolf');
  assert.equal(gs.data.units.fam_ash_wolf.stars, 3);
  gs.unlockFamiliar('fam_herb_toad');
  assert.equal(gs.data.units.fam_herb_toad.stars, 2);
  gs.data.squadFamiliarCap = 1;
  gs.data.inventory.lunar_token = 1;
  gs.act('summon', { altar: 'lunar', count: 1 });
  assert.equal(gs.data.squadFamiliarCap, 2);
});

test('Сохранение v1 переходит в v2: уровни 1, новые фамильяры появляются, прогресс цел', () => {
  const old = createInitialState();
  old.saveVersion = 1;
  delete old.heroLevel;
  delete old.heroXp;
  for (const id of NEW) delete old.units[id];
  for (const u of Object.values(old.units)) { delete u.level; delete u.xp; }
  old.units.fam_fox.rank = 'blue';
  const m = { ...createInitialState(), ...MIGRATIONS[2](JSON.parse(JSON.stringify(old))) };
  m.units = { ...createInitialState().units, ...m.units };
  assert.equal(m.heroLevel, 1);
  assert.equal(m.units.fam_fox.level, 1);
  assert.equal(m.units.fam_fox.rank, 'blue');
  assert.ok(m.units.fam_leshy);
});

console.log(`✓ Все ${passed} проверок этапа 2 пройдены.`);
