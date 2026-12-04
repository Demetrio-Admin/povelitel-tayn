#!/usr/bin/env node
/**
 * tests/v2-dreams-circle-test.mjs — этап 9: Круг ведьм (один рейтинг, открытие главой или «Лучшей
 * победой» 30, знаки, лавка Лося, звания, письма Матрёны) и утренние сны (лента из 7 снов, один
 * в сутки, лунная капля, большой подарок 7-го сна, вещие сны, тайник дня до полуночи).
 */

import assert from 'node:assert/strict';
import { GameStateStore } from '../src/v2/state/GameState.js';
import { applyPreset } from '../src/v2/dev/devLinks.js';
import { ACTIONS } from '../src/v2/state/actions.js';
import { CIRCLE } from '../src/v2/state/systems/circle.js';
import { DREAMS } from '../src/v2/state/systems/dreams.js';
import ZONES from '../config/chapter1/zones.json' with { type: 'json' };

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}
const fresh = (preset = 'after_glade_1') => {
  const gs = new GameStateStore();
  gs.init({ id: 's9', nickname: 'Тест', isGuest: true }, { reset: true });
  if (preset) applyPreset(gs, preset);
  return gs;
};
/** Следующие МСК-сутки: сдвигаем дату последнего сна на вчера. */
const nextDay = (gs) => { gs.data.dreams.lastDate = '2000-01-01'; };

console.log('=== Этап 9: Круг ведьм и утренние сны ===');

test('Круг ведьм открывается главой 1 или «Лучшей победой» 30; рейтинг один', () => {
  const a = fresh('after_glade_3');
  assert.equal(a.features.arena, false);
  a.recordVictory(30, 'Босс 30-го этажа');
  assert.equal(a.features.arena, true, '«Лучшая победа» 30 открывает Круг');
  const b = fresh('chapter_end');
  assert.equal(b.circleOpen, true);
  assert.deepEqual(b.features.ratings, ['arena']);
});

test('Победа в Круге: место, знаки Круга, лучшее место и звание', () => {
  const gs = fresh('chapter_end');
  const start = gs.data.arena.rankPos;
  assert.equal(gs.circleTitle.id, 'circle_guest');
  const opp = gs.getArenaOpponents()[0];
  const r = gs.applyCombatOutcome({ mode: 'arena', defender: opp }, { victory: true, actionsLog: [], stats: {} });
  assert.equal(r.ok, true);
  assert.ok(gs.data.arena.rankPos < start);
  assert.equal(gs.itemQty('circle_sign'), CIRCLE.winSigns);
  assert.equal(gs.circle.wins, 1);
  assert.equal(gs.circle.bestRank, gs.data.arena.rankPos);
  gs.data.arena.rankPos = 3;
  gs.circle.bestRank = 3;
  assert.equal(gs.circleTitle.name, 'Старшая Круга');
});

test('Выплата 20:00 по таблице Круга: знаки вместо звёздных жетонов, один раз в сутки', () => {
  const gs = fresh('chapter_end');
  gs.data.arena.rankPos = 1;
  const elk = gs.data.units.fam_frost_elk.shards;
  const r = gs.act('arena_payout');
  assert.equal(r.ok, true);
  assert.equal(gs.itemQty('circle_sign'), 30);
  assert.equal(gs.itemQty('star_token'), 0, 'звёздных жетонов больше нет');
  assert.ok(gs.data.units.fam_frost_elk.shards > elk);
  assert.equal(gs.act('arena_payout').reason, 'already_claimed');
});

test('Лавка знаков Круга: осколки Лося, недельный лимит; письма Матрёны по победам', () => {
  const gs = fresh('chapter_end');
  gs.addItem('circle_sign', 300);
  const elk = gs.data.units.fam_frost_elk.shards;
  assert.equal(gs.act('circle_shop_buy', { offerId: 'elk_shards' }).ok, true);
  assert.equal(gs.data.units.fam_frost_elk.shards, elk + 5);
  for (let i = 0; i < 3; i++) gs.act('circle_shop_buy', { offerId: 'elk_shards' });
  assert.equal(gs.act('circle_shop_buy', { offerId: 'elk_shards' }).reason, 'limit');
  assert.equal(gs.act('read_circle_letter', { letterId: 'letter_1' }).reason, 'locked');
  gs.circle.wins = 5;
  assert.equal(gs.circleLetters.filter((l) => l.open).length, 2);
  assert.equal(gs.act('read_circle_letter', { letterId: 'letter_2' }).ok, true);
  assert.ok(gs.circleLetters.find((l) => l.id === 'letter_2').read);
});

test('Сны открываются пробуждением Поляны 1; один сон в сутки, лунная капля', () => {
  const pre = fresh('after_prologue');
  assert.equal(pre.dreamDue, false);
  const gs = fresh('after_glade_1');
  assert.equal(gs.dreamDue, true);
  assert.equal(gs.nextDream.id, 'dream_01');
  const sap = gs.data.sapphires;
  const r = gs.act('watch_dream');
  assert.equal(r.ok, true);
  assert.equal(gs.data.sapphires, sap + DREAMS.drop.sapphires);
  assert.equal(gs.dreamDue, false);
  assert.equal(gs.act('watch_dream').reason, 'already_today');
  nextDay(gs);
  assert.equal(gs.nextDream.id, 'dream_02', 'пропуск дня не наказывается: следующий сон ждёт');
});

test('Тайник дня: на пробуждённой поляне, на тропе зоны, берётся один раз', () => {
  const gs = fresh('after_glade_3');
  gs.act('watch_dream');
  const c = gs.dreamCache;
  assert.ok(c);
  assert.ok(gs.data.worldState.awakenedGlades.includes(c.glade));
  assert.ok(ZONES.zones[c.zoneId], c.zoneId);
  assert.ok(c.x >= 120 && c.x <= 1416 && c.y > 0 && c.y < 2304);
  const before = JSON.stringify(gs.data.units);
  const r = gs.act('take_dream_cache');
  assert.equal(r.ok, true);
  assert.ok(Object.keys(r.reward).length >= 1);
  assert.ok(before !== JSON.stringify(gs.data.units) || gs.data.coins > 0);
  assert.equal(gs.dreamCache, null);
  assert.equal(gs.act('take_dream_cache').reason, 'none');
  // Вчерашний тайник исчезает в полночь
  nextDay(gs);
  gs.act('watch_dream');
  gs.data.dreams.cache.date = '2000-01-01';
  assert.equal(gs.dreamCache, null);
});

test('7-й сон — большой подарок; после 7 снов приходят вещие сны о тайнике', () => {
  const gs = fresh('chapter_end');
  const elk = gs.data.units.fam_frost_elk.shards;
  for (let i = 0; i < 7; i++) {
    const r = gs.act('watch_dream');
    assert.equal(r.ok, true, `сон ${i + 1}`);
    if (i === 6) {
      assert.equal(r.dream.id, 'dream_07');
      assert.equal(r.dream.big, true);
      assert.equal(r.cache.big, true);
    }
    nextDay(gs);
  }
  assert.equal(gs.data.units.fam_frost_elk.shards, elk + DREAMS.bigGift.fam_frost_elk_shards);
  assert.equal(gs.dreamArchive.filter((d) => d.seen).length, 7);
  const p = gs.nextDream;
  assert.equal(p.prophetic, true);
  assert.match(p.caption, /тайник/);
  assert.ok(p.art.startsWith('bg_glade_'));
  assert.equal(gs.act('watch_dream').ok, true);
  assert.equal(gs.dreams.prophetic, 1);
});

test('Действия этапа 9 повторяют RPC схемы; старые сохранения без полей читаются', () => {
  for (const id of ['circle_shop_buy', 'read_circle_letter', 'watch_dream', 'take_dream_cache']) assert.ok(ACTIONS[id]?.rpc, id);
  const gs = fresh('chapter_end');
  delete gs.data.dreams;
  delete gs.data.arena.circle;
  assert.equal(gs.dreamCount, 0);
  assert.equal(gs.circle.wins, 0);
});

console.log(`\n✓ Круг ведьм и утренние сны (этап 9): ${passed} проверок пройдено.`);
