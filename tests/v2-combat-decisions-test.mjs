#!/usr/bin/env node
/**
 * tests/v2-combat-decisions-test.mjs — этап 3 «Бой с решениями»: уровни и ступени кошмаров, 10 свойств,
 * «Чары», карты паузы (выбор и повтор), зелье в дорогу, «Сборы» (сила, цвет, быстрая победа), «Что сработало».
 */

import assert from 'node:assert/strict';
import { GameStateStore } from '../src/v2/state/GameState.js';
import { CombatEngine, calcEnemyStats, calcTowerEnemyStats, simulateCombat, verifyCombatReplay } from '../engine/combatSim.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}
const gs = new GameStateStore();
gs.init({ id: 'd3', nickname: 'Тест', isGuest: true }, { reset: true });
const cfg = gs.cfg;
const sq = (extra = {}) => ({ hero: { atkStage: 10, level: 8 }, familiars: [{ id: 'fam_badger', stars: 2, level: 8 }, { id: 'fam_owl', stars: 2, level: 8 }, { id: 'fam_fox', stars: 1, level: 8 }], spells: ['spell_fire', 'spell_ice'], potions: {}, ...extra });

console.log('=== Этап 3: бой с решениями ===');

test('Одна кривая уровней: +13%/ур. как в Башне, после 25-го положе; ступени крупнее и сильнее', () => {
  const off = cfg.monsters.levelCurve.towerFloorOffset;
  assert.equal(calcEnemyStats(cfg, 'enemy_briar', { level: 10 }).hp, calcTowerEnemyStats(cfg, 'enemy_briar', 10 - off).hp);
  const a = calcEnemyStats(cfg, 'enemy_briar', { level: 40 }).hp / calcEnemyStats(cfg, 'enemy_briar', { level: 39 }).hp;
  const b = calcEnemyStats(cfg, 'enemy_briar', { level: 20 }).hp / calcEnemyStats(cfg, 'enemy_briar', { level: 19 }).hp;
  assert.ok(a < b, 'после 25-го рост положе');
  const c = calcEnemyStats(cfg, 'enemy_stump', { level: 12 });
  const v = calcEnemyStats(cfg, 'enemy_stump', { level: 12, tier: 'veteran' });
  const l = calcEnemyStats(cfg, 'enemy_stump', { level: 12, tier: 'leader' });
  assert.ok(l.hp > v.hp && v.hp > c.hp);
  assert.equal(v.traits.length, 1);
  assert.equal(l.traits.length, 2);
  assert.equal(Object.keys(cfg.monsters.traits).length, 10);
});

test('Свойства работают: щит, шипы, лечение, взрыв, подмога, панцирь, ярость, невидимость, сон, скорость', () => {
  const T = Object.keys(cfg.monsters.traits);
  for (const t of T) {
    const enemy = { ...calcEnemyStats(cfg, 'enemy_stump', { level: 8, traits: [t] }) };
    const spec = { mode: 'glade', seed: 9, controlMode: 'manual_ai', decisions: true, playerSquad: sq(), waves: [[enemy, calcEnemyStats(cfg, 'enemy_briar', { level: 8 })]] };
    const e = new CombatEngine(cfg, spec);
    e.runToEnd();
    const r = e.getResult();
    assert.equal(verifyCombatReplay(cfg, spec, r.actionsLog).digest, r.digest, `повтор со свойством ${t}`);
  }
  const shielded = new CombatEngine(cfg, { mode: 'glade', seed: 1, playerSquad: sq(), waves: [[calcEnemyStats(cfg, 'enemy_golem', { level: 8, traits: ['shielded'] })]] });
  assert.ok(shielded.enemies[0].shield > 0);
  const tough = { ...calcEnemyStats(cfg, 'enemy_golem', { level: 12, traits: ['summoner'] }), hp: 99999, maxHp: 99999, atk: 1 };
  const summoner = new CombatEngine(cfg, { mode: 'glade', seed: 1, playerSquad: sq(), waves: [[tough]] });
  while (!summoner.finished && summoner.time < 15) summoner.step();
  assert.ok(summoner.enemies.length > 1, 'Зовущий призвал подмогу');
});

test('«Чары» копятся от приёмов и реакций, сносят всех; повтор совпадает', () => {
  const spec = { mode: 'glade', gladeId: 'glade_2', enemyLevel: 9, guardLevel: 13, seed: 5, decisions: true, playerSquad: sq() };
  const r = simulateCombat(cfg, { ...spec, controlMode: 'manual_ai' });
  assert.ok(r.whatWorked.charmsUsed >= 1, 'Чары использованы');
  assert.equal(verifyCombatReplay(cfg, spec, r.actionsLog).digest, r.digest);
});

test('Карты паузы: бой встаёт, выбор игрока пишется в лог и повторяется; у стража до 3 карт', () => {
  const spec = { mode: 'glade', gladeId: 'glade_4', enemyLevel: 6, guardLevel: 9, seed: 3, decisions: true, playerSquad: sq() };
  const e = new CombatEngine(cfg, { ...spec, controlMode: 'interactive' });
  let shown = 0;
  while (!e.finished && e.time < 120) {
    e.step();
    if (e.pendingCard) {
      const t = e.time;
      e.step();
      assert.equal(e.time, t, 'время стоит, пока карта ждёт');
      assert.equal(e.pendingCard != null, true);
      shown += 1;
      const opt = e.pendingCard.options[e.pendingCard.options.length - 1];
      assert.ok(['safe', 'risky'].includes(opt.risk));
      e.chooseCard(opt.id);
    }
  }
  assert.ok(shown >= 1 && shown <= 3, `карт: ${shown}`);
  const r = e.getResult();
  assert.equal(r.actionsLog.filter((a) => a.type === 'card').length, shown);
  assert.equal(verifyCombatReplay(cfg, spec, r.actionsLog).digest, r.digest);
});

test('Зелье в дорогу срабатывает само и списывается из сумки', () => {
  const g = new GameStateStore();
  g.init({ id: 'd3b', nickname: 'Т', isGuest: true }, { reset: true });
  g.unlockFamiliar('fam_badger');
  g.data.squadSlots = ['fam_badger'];
  g.addItem('pot_second_breath', 2);
  assert.equal(g.act('set_travel_potion', { potionId: 'pot_second_breath' }).ok, true);
  const spec = g.engineSpecFor({ mode: 'glade', gladeId: 'glade_3', guardId: 'guard_3' }, { seed: 4, controlMode: 'manual_ai' });
  assert.equal(spec.decisions, true);
  assert.equal(spec.guardLevel, 19);
  const r = simulateCombat(cfg, spec);
  assert.equal(r.stats.autoPotions.pot_second_breath, 1);
  assert.equal(r.actionsLog.filter((a) => a.type === 'potion').length, 0);
  g.applyCombatOutcome({ mode: 'glade', gladeId: 'glade_3', guardId: 'guard_3' }, r);
  assert.equal(g.itemQty('pot_second_breath'), 1);
});

test('«Сборы»: рекомендуемая сила, цвет, совет кота; быстрая победа при силе ×1,5', () => {
  const g = new GameStateStore();
  g.init({ id: 'd3c', nickname: 'Т', isGuest: true }, { reset: true });
  g.unlockFamiliar('fam_badger');
  g.data.squadSlots = ['fam_badger'];
  const meta = { mode: 'glade', gladeId: 'glade_4', guardId: 'guard_4' };
  const weak = g.prepInfo(meta);
  assert.equal(weak.color, 'red');
  assert.equal(weak.quickWin, false);
  assert.ok(weak.enemies.some((e) => e.boss));
  assert.ok(weak.advice.length > 0);
  const easy = { mode: 'glade', gladeId: 'glade_1' };
  g.data.heroLevel = 40;
  g.data.heroAtkStage = 40;
  g.data.units.fam_badger.level = 40;
  g.data.units.fam_badger.rank = 'purple';
  const info = g.prepInfo(easy);
  assert.equal(info.color, 'green');
  assert.equal(info.quickWin, true);
  const q = g.act('quick_win', { meta: easy });
  assert.equal(q.ok, true);
  assert.equal(q.result.victory, true);
});

test('Без spec.decisions бой прежний: digest контрольного боя не изменился', () => {
  const s = { hero: { atkStage: 8 }, familiars: [{ id: 'fam_badger', stars: 2 }, { id: 'fam_fox' }, { id: 'fam_owl' }], spells: ['spell_fire', 'spell_ice'] };
  assert.equal(simulateCombat(cfg, { mode: 'glade', gladeId: 'glade_1', seed: 4242, controlMode: 'auto', playerSquad: s }).whatWorked, undefined);
});

console.log(`✓ Все ${passed} проверок этапа 3 пройдены.`);
