#!/usr/bin/env node
/**
 * tests/v2-combat-view-events-test.mjs — события показа боя v2 (Node).
 *
 * События pass / special / dmg / avoid нужны сцене боя (лучи пасов, намерения, числа урона).
 * Они не должны менять сам бой: digest контрольных боёв закреплён и совпадает с выпуском до их появления.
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

const squadA = { hero: { atkStage: 3 }, spells: ['spell_fire'], familiars: [{ id: 'fam_badger', stars: 1 }, { id: 'fam_hedgehog', stars: 1 }], amulets: [], potions: {} };
const squadB = { hero: { atkStage: 20, rank: 'blue' }, spells: ['spell_fire', 'spell_ice'], familiars: [{ id: 'fam_badger', stars: 3 }, { id: 'fam_fox', stars: 4 }, { id: 'fam_raven', stars: 3 }], amulets: [], potions: { pot_smoke: 2, pot_frost_vial: 2 } };

const runEngine = (spec) => {
  const e = new CombatEngine(cfg, spec);
  while (!e.finished) e.step();
  return e;
};

test('Digest контрольных боёв закреплён', () => {
  // События показа не входят в digest. Значения сняты с правилами «Цепочка реакций» и «Срыв хода»;
  // прежние (до правил) проверяет tests/v2-combat-rules-test.mjs. При сознательной смене баланса обновить.
  const pinned = [
    [{ mode: 'glade', gladeId: 'glade_2', seed: 4242, controlMode: 'manual_ai', playerSquad: squadA }, '86aea020'],
    [{ mode: 'glade', gladeId: 'glade_1', seed: 4242, controlMode: 'auto', playerSquad: squadA }, 'f34a9b2c'],
    [{ mode: 'glade', gladeId: 'glade_1', tutorial: true, seed: 4242, controlMode: 'manual_ai', playerSquad: squadA }, '4c5a4d2b'],
  ];
  for (const [spec, digest] of pinned) {
    assert.equal(simulateCombat(cfg, spec).digest, digest, `${spec.gladeId}/${spec.controlMode}`);
  }
});

test('Пас каждого спутника называет помеченные цели, и метка на них действительно есть', () => {
  // Отряд послабее: бой длится достаточно, чтобы каждый спутник сделал несколько пасов
  const slow = { ...squadB, hero: { atkStage: 6 }, familiars: squadB.familiars.map((f) => ({ ...f, stars: 1 })) };
  const e = new CombatEngine(cfg, { mode: 'glade', gladeId: 'glade_3', seed: 11, controlMode: 'auto', playerSquad: slow });
  const seen = new Set();
  while (!e.finished && e.time < 30) {
    const before = e.events.length;
    e.step();
    for (const ev of e.events.slice(before)) {
      if (ev.type !== 'pass' || ev.side !== 'player') continue;
      assert.ok(Array.isArray(ev.marks), `${ev.unit}: у паса нет списка целей`);
      // Пустой список допустим, только если урон паса добил цель раньше, чем легла метка
      if (ev.marks.length) seen.add(ev.unit);
      for (const m of ev.marks) {
        assert.ok(content.combatView.tags[m.tag], `Подпись метки ${m.tag} есть в content.config`);
        const target = e.waves[ev.w] && ev.w === e.waveIndex ? e.enemies[m.slot] : null;
        if (target?.alive) assert.ok(target.tags[m.tag], `${ev.unit}: на цели ${m.slot} нет метки ${m.tag}`);
      }
    }
  }
  for (const id of ['fam_badger', 'fam_fox', 'fam_raven']) assert.ok(seen.has(id), `пас ${id} не замечен`);
});

test('События реакций и урона согласованы со статистикой боя', () => {
  const slow = { ...squadB, hero: { atkStage: 6 }, familiars: squadB.familiars.map((f) => ({ ...f, stars: 1 })) };
  const e = runEngine({ mode: 'glade', gladeId: 'glade_3', seed: 5, controlMode: 'manual_ai', playerSquad: slow });
  const rx = e.events.filter((ev) => ev.type === 'reaction' && ev.side === 'player');
  assert.equal(rx.length, e.stats.reactionsTriggered);
  // Каждой реакции соответствует событие урона вида reaction по той же цели в тот же момент
  for (const r of rx) {
    assert.ok(e.events.some((d) => d.type === 'dmg' && d.kind === 'reaction' && d.slot === r.slot && d.t === r.t && d.w === r.w), `урон реакции ${r.id}`);
  }
  const kinds = new Set(e.events.filter((ev) => ev.type === 'dmg').map((ev) => ev.kind));
  for (const k of ['basic', 'pass', 'reaction']) assert.ok(kinds.has(k), `нет урона вида ${k}`);
  assert.ok(e.events.some((ev) => ev.type === 'special'), 'спецудары врагов видны событием');
});

test('Подписи намерений и цвета реакций есть для всех врагов и реакций баланса', () => {
  for (const [id, en] of Object.entries(cfg.enemies)) {
    if (en.special || en.telegraph) assert.ok(content.combatView.intents[id]?.name, `намерение ${id}`);
  }
  for (const r of cfg.reactions) assert.match(content.combatView.reactionColors[r.id] || '', /^#[0-9a-f]{6}$/i, `цвет ${r.id}`);
});

test('Повтор боя с зельями совпадает бит-в-бит при включённых событиях показа', () => {
  const e = runEngine({ mode: 'glade', gladeId: 'glade_4', seed: 77, controlMode: 'manual_ai', playerSquad: squadB });
  const res = e.getResult();
  const rep = verifyCombatReplay(cfg, { mode: 'glade', gladeId: 'glade_4', seed: 77, playerSquad: squadB }, res.actionsLog);
  assert.equal(rep.digest, res.digest);
});

console.log(`\n✓ События показа боя: ${passed} проверок пройдено.`);
