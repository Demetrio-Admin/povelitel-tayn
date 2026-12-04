#!/usr/bin/env node
/**
 * tests/v2-combat-rules-test.mjs — правила боя v2 «Цепочка реакций» и «Срыв хода» (Node).
 *
 *   - вторая и третья реакция в окне reactionChain.windowSec бьют сильнее на bonusPct;
 *   - реакция по врагу, у которого до спецудара или начала телеграфа ≤ leadSec, срывает ход;
 *   - начатый телеграф реакция не сбивает (это делают Лёд и Флакон Стужи);
 *   - без двух ключей в balance.config бой считается как до правил (те же digest);
 *   - повтор боя с правилами совпадает бит-в-бит.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CombatEngine, simulateCombat, verifyCombatReplay } from '../engine/combatSim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/balance.config.json'), 'utf8'));
const content = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/content.config.json'), 'utf8'));

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

const squad = { hero: { atkStage: 3 }, spells: ['spell_fire', 'spell_ice'], familiars: [{ id: 'fam_badger', stars: 1 }], amulets: [], potions: {} };
const withoutRules = () => {
  const c = structuredClone(cfg);
  delete c.combat.reactionChain;
  delete c.combat.reactionCancelsMove;
  return c;
};

/** Бой на Поляне 1 без хода времени: только ручные касты по подготовленным меткам. */
function freshEngine(c = cfg) {
  const e = new CombatEngine(c, { mode: 'glade', gladeId: 'glade_1', seed: 7, controlMode: 'manual', playerSquad: squad });
  e.playerSparks = 4;
  for (const f of e.enemies) {
    f.maxHp = f.hp = 1e6; // цель не умирает, урон сравним
    f.def = 0;
  }
  return e;
}

const reactionDamage = (e, slot) => {
  const ev = e.events.filter((x) => x.type === 'dmg' && x.kind === 'reaction' && x.slot === slot).at(-1);
  return ev?.amt || 0;
};

test('Конфиг: окно цепочки и порог срыва заданы, бонусы растут', () => {
  const ch = cfg.combat.reactionChain;
  assert.ok(ch.windowSec > 0 && ch.bonusPct[0] === 0);
  for (let i = 1; i < ch.bonusPct.length; i++) assert.ok(ch.bonusPct[i] > ch.bonusPct[i - 1]);
  assert.ok(cfg.combat.reactionCancelsMove.leadSec > 0);
  assert.ok(content.combatView.cancel.label && content.combatView.chain.label && content.combatView.tips.chain.includes('{sec}'));
});

test('Цепочка: вторая реакция в окне сильнее первой на bonusPct[1], после окна — сброс', () => {
  const e = freshEngine();
  const t = e.enemies[0];
  t.specialTimer = 99; // не мешаем срывом хода
  const cast = () => {
    e._applyTag(t, 'knockdown', 3);
    e.playerSparks = 4;
    assert.ok(e.castHeroSpell('player', 'spell_fire', t.slotIdx));
    return e.events.filter((x) => x.type === 'reaction').at(-1);
  };
  const r1 = cast();
  const d1 = reactionDamage(e, t.slotIdx);
  e.time += 1.0;
  const r2 = cast();
  const d2 = reactionDamage(e, t.slotIdx);
  assert.equal(r1.chain, 1);
  assert.equal(r2.chain, 2);
  // Урон реакции без крита: отношение равно 1 + бонус (±1 из-за округления)
  const crit = e.events.filter((x) => x.type === 'dmg' && x.kind === 'reaction').some((x) => x.crit);
  if (!crit) assert.ok(Math.abs(d2 - Math.round(d1 * (1 + cfg.combat.reactionChain.bonusPct[1]))) <= 1, `${d1} → ${d2}`);
  e.time += 1.0;
  assert.equal(cast().chain, 3);
  e.time += cfg.combat.reactionChain.windowSec + 0.5;
  assert.equal(cast().chain, 1, 'после паузы цепочка начинается заново');
  assert.equal(e.stats.bestChain, 3);
});

test('Срыв хода: реакция за ≤ leadSec до спецудара сбрасывает таймер, раньше — нет', () => {
  const lead = cfg.combat.reactionCancelsMove.leadSec;
  const e = freshEngine();
  const t = e.enemies[0];
  const interval = t.defConfig.special.intervalSec;

  t.specialTimer = lead + 1.0;
  e._applyTag(t, 'knockdown', 3);
  e.castHeroSpell('player', 'spell_fire', t.slotIdx);
  assert.equal(t.specialTimer, lead + 1.0, 'рано: ход не сорван');
  assert.equal(e.stats.movesCancelled, 0);

  t.specialTimer = lead - 0.2;
  e._applyTag(t, 'knockdown', 3);
  e.playerSparks = 4;
  e.castHeroSpell('player', 'spell_fire', t.slotIdx);
  assert.equal(t.specialTimer, interval, 'ход сорван, следующий через полный интервал');
  assert.equal(e.stats.movesCancelled, 1);
  const ev = e.events.find((x) => x.type === 'cancel');
  assert.deepEqual([ev.slot, ev.move, ev.side], [t.slotIdx, 'strike', 'enemy']);

  // Простой каст без реакции ход не срывает
  t.specialTimer = lead - 0.2;
  e.playerSparks = 4;
  e.castHeroSpell('player', 'spell_fire', t.slotIdx);
  assert.equal(t.specialTimer, lead - 0.2);
});

test('Срыв хода: телеграф до замаха срывается, начатый замах — нет', () => {
  const e = new CombatEngine(cfg, { mode: 'glade', gladeId: 'glade_4', seed: 3, controlMode: 'manual', playerSquad: squad });
  // Ищем врага с телеграфом на любой волне
  let foe = null;
  for (let w = 0; w < e.waves.length && !foe; w++) {
    if (w) e._spawnWave(w);
    foe = e.enemies.find((f) => f.telegraphTimer != null);
  }
  assert.ok(foe, 'на Поляне 4 есть враг с телеграфом');
  foe.maxHp = foe.hp = 1e6;
  e.playerSparks = 4;

  foe.telegraphRemaining = 1.0; // замах уже идёт
  foe.telegraphTimer = 0.5;
  e._applyTag(foe, 'knockdown', 3);
  e.castHeroSpell('player', 'spell_fire', foe.slotIdx);
  assert.equal(foe.telegraphRemaining, 1.0, 'начатый замах реакция не сбивает');

  foe.telegraphRemaining = 0;
  foe.telegraphTimer = 1.0;
  if (foe.specialTimer != null) foe.specialTimer = 99;
  e.playerSparks = 4;
  e._applyTag(foe, 'knockdown', 3);
  e.castHeroSpell('player', 'spell_fire', foe.slotIdx);
  assert.equal(foe.telegraphTimer, foe.defConfig.telegraph.intervalSec);
  assert.equal(e.events.filter((x) => x.type === 'cancel').at(-1).move, 'telegraph');
});

test('Без ключей правил бой считается как до них: digest контрольных боёв прежний', () => {
  const sq = { hero: { atkStage: 3 }, spells: ['spell_fire'], familiars: [{ id: 'fam_badger', stars: 1 }, { id: 'fam_hedgehog', stars: 1 }], amulets: [], potions: {} };
  const c = withoutRules();
  assert.equal(simulateCombat(c, { mode: 'glade', gladeId: 'glade_2', seed: 4242, controlMode: 'manual_ai', playerSquad: sq }).digest, '41ec6984');
  assert.equal(simulateCombat(c, { mode: 'glade', gladeId: 'glade_1', seed: 4242, controlMode: 'auto', playerSquad: sq }).digest, 'f34a9b2c');
});

test('Умный игрок срывает ходы и собирает цепочки; повтор совпадает', () => {
  const sq = { hero: { atkStage: 20, rank: 'blue' }, spells: ['spell_fire', 'spell_ice'], familiars: [{ id: 'fam_badger', stars: 3 }, { id: 'fam_fox', stars: 3 }, { id: 'fam_owl', stars: 3 }], amulets: [], potions: {} };
  let cancels = 0;
  let chains = 0;
  for (const seed of [11, 12, 13, 14]) {
    const spec = { mode: 'tower', floor: 17, seed, playerSquad: sq };
    const res = simulateCombat(cfg, { ...spec, controlMode: 'manual_ai' });
    cancels += res.stats.movesCancelled;
    chains = Math.max(chains, res.stats.bestChain);
    assert.equal(verifyCombatReplay(cfg, spec, res.actionsLog).digest, res.digest, `повтор seed ${seed}`);
  }
  assert.ok(cancels > 0, 'ходы срываются в обычной игре');
  assert.ok(chains >= 2, 'цепочки случаются в обычной игре');
});

test('Эт. 19 — предвратный: срыв хода не заменяет зелья (F2P дня 7, умный игрок)', () => {
  // Срыв хода дал F2P +1 этаж без зелий; 19-й этаж усилен вторым Огоньком, чтобы прорыв снова требовал зелий
  const f2p = { hero: { rank: 'blue', atkStage: 20, cauldronSlots: [true, true, false, false, false, false] }, spells: ['spell_fire', 'spell_ice'], familiars: [{ id: 'fam_badger', rank: 'blue', stars: 3 }, { id: 'fam_fox', rank: 'blue', stars: 3 }, { id: 'fam_owl', rank: 'blue', stars: 3 }], amulets: [{ id: 'amu_ember', rarity: 'rare', level: 10 }, { id: 'amu_oak', rarity: 'rare', level: 10 }, { id: 'amu_pendulum', rarity: 'rare', level: 10 }, { id: 'amu_eye', rarity: 'rare', level: 10 }], potions: { pot_frost_vial: 2, pot_smoke: 2 } };
  const wr = (floor, squad) => {
    let w = 0;
    for (let s = 1; s <= 16; s++) if (simulateCombat(cfg, { mode: 'tower', floor, playerSquad: squad, controlMode: 'manual_ai', seed: 1000 + s * 37 }).victory) w += 1;
    return w / 16;
  };
  const noPot = { ...f2p, potions: {} };
  assert.ok(wr(18, noPot) >= 0.5, 'Эт. 18 проходится без зелий');
  assert.ok(wr(19, noPot) < 0.5, 'Эт. 19 без зелий — нет');
  assert.ok(wr(19, f2p) >= 0.5, 'Эт. 19 с зельями — да');
});

console.log(`\n✓ Правила боя v2: ${passed} проверок пройдено.`);
