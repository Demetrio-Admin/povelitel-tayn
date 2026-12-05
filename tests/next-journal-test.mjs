#!/usr/bin/env node
/**
 * tests/next-journal-test.mjs — новая версия, этап 4: Книга и журнал (дизайн объединённой игры, разделы 6 и 11).
 * Цель на экране не висит: журнал — первая закладка Книги, у цели одна строка «что и зачем», под «Подробнее» — что нужно
 * и советы, «Показать путь» ведёт к первой невыполненной цели. Без дела игра не подталкивает: ни подсказок, ни стрелки.
 * Голос журнала — кот Варфоломей.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameState } from '../src/next/state/GameState.js';
import { EventBus } from '../src/next/state/EventBus.js';
import { QuestFlags } from '../src/next/state/QuestFlags.js';
import { QuestLog } from '../src/next/state/QuestLog.js';
import { GuidanceSystem } from '../src/next/systems/GuidanceSystem.js';
import { journalView, sideTargets, catJournalLine, CAT_JOURNAL, CAT_NEW_GOAL, parseProgress, stepNeeds } from '../src/next/game/journal.js';
import { QUEST_STEPS } from '../src/next/config/events.js';
import { STEP_WHY } from '../src/next/config/story.js';
import { BOOK_TABS, BOOK_TITLE } from '../src/next/dom/book/tabs.js';
import { RECIPES } from '../src/next/config/recipes.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };
const world = () => {
  const state = new GameState(null);
  const bus = new EventBus();
  const quests = new QuestFlags(state, bus);
  const log = new QuestLog(state, bus);
  const guidance = new GuidanceSystem({ state, quests, log, bus });
  return { state, bus, quests, log, guidance };
};

console.log('=== Новая версия, этап 4: Книга и журнал ===');

test('Книга — одно окно: «Журнал» первой закладкой, меню 3×2 и окно журнала мира убраны', () => {
  assert.equal(BOOK_TITLE, 'Книга Ясны');
  assert.equal(BOOK_TABS[0], 'journal');
  for (const t of ['story', 'powers', 'familiars', 'herbal', 'bestiary', 'settings']) assert.ok(BOOK_TABS.includes(t), t);
  assert.equal(new Set(BOOK_TABS).size, BOOK_TABS.length, 'закладки не повторяются');
  for (const gone of ['src/next/config/menu.config.js', 'src/next/ui/windowsJournal.js']) assert.ok(!fs.existsSync(gone), `${gone} удалён`);
  const hud = fs.readFileSync('src/next/ui/hud082.js', 'utf8');
  assert.ok(!/openMenu\s*\(/.test(hud), 'в HUD нет меню');
  assert.ok(/'Книга'/.test(hud) && /'Карта'/.test(hud), 'справа — «Книга» и «Карта»');
});

test('Главная цель: одна строка «зачем», под «Подробнее» — советы шага; путь есть, если у шага есть место', () => {
  const w = world();
  const v = journalView(w);
  const step = w.quests.currentStep();
  assert.equal(v.main.id, `main:${step.id}`);
  assert.equal(v.main.title, step.text);
  assert.equal(v.main.line, STEP_WHY[step.id] || '');
  assert.ok(v.main.line.length > 0, 'у первого шага есть строка «зачем»');
  assert.ok(Array.isArray(v.main.tips) && v.main.tips.length > 0, 'советы шага (прежние подсказки «если застряли»)');
  assert.equal(v.main.path, true);
  assert.deepEqual(v.side, []);
  assert.ok(v.available.length > 0, 'можно взять поручения');
  assert.deepEqual(v.done, []);
});

test('Шаг с рецептом: «что нужно» — состав, сколько есть и где взять', () => {
  const w = world();
  const step = QUEST_STEPS.find((s) => s.craft && RECIPES[s.craft]);
  const needs = stepNeeds(step, w.state);
  assert.equal(needs.length, Object.keys(RECIPES[step.craft].needs).length);
  for (const n of needs) {
    assert.equal(n.have, 0);
    assert.ok(n.need > 0 && n.name && n.where, JSON.stringify(n));
  }
  w.state.addItem(needs[0].item, 99);
  assert.equal(stepNeeds(step, w.state)[0].have, 99);
  assert.deepEqual(parseProgress('2/3'), { have: 2, need: 3 });
  assert.equal(parseProgress('скоро'), null);
});

test('Поручение жителя: строка — первая фраза, путь — к зверю, потом к заказчику', () => {
  const w = world();
  w.log.accept('sq_hunter');
  const v = journalView(w);
  assert.equal(v.side.length, 1);
  const g = v.side[0];
  assert.equal(g.id, 'side:sq_hunter');
  assert.equal(g.giverName, 'Горан');
  assert.equal(g.ready, false);
  assert.equal(g.line, 'Падальщик разорил лагерь охотника Горана у ручья и утащил силки.');
  assert.ok(!v.available.some((a) => a.id === 'sq_hunter'), 'взятое поручение не в «Можно взять»');
  const npcObjects = [{ id: 'npc_goran', npc: 'goran' }, { id: 'npc_veda', npc: 'veda' }];
  assert.deepEqual(sideTargets(w.log, 'sq_hunter', { npcObjects }), ['scavenger_02', 'npc_goran']);
  w.state.markEnemyDefeated('scavenger_02');
  const ready = journalView(w).side[0];
  assert.equal(ready.ready, true);
  assert.match(ready.line, /^Готово — вернись к заказчику: Горан/);
  assert.deepEqual(sideTargets(w.log, 'sq_hunter', { npcObjects }), ['npc_goran'], 'готово — путь к Горану');
});

test('Поручение за травами: путь — к месту, где трава растёт', () => {
  const w = world();
  w.log.accept('sq_herbs');
  const herbObjective = w.log.def('sq_herbs').objectives.find((o) => o.type === 'item');
  const sources = sideTargets(w.log, 'sq_herbs', { npcObjects: [], itemSources: (item) => (item === herbObjective.item ? ['herb_1', 'herb_2'] : []) });
  assert.deepEqual(sources.slice(0, 2), ['herb_1', 'herb_2']);
});

test('Голос журнала — кот: награда ждёт → напомнит, не хватает трав → поворчит, иначе — по очереди', () => {
  const plainView = { main: { needs: [] }, side: [] };
  const lines = new Set([0, 1, 2].map((s) => catJournalLine(plainView, s).text));
  assert.equal(lines.size, CAT_JOURNAL.plain.length, 'кот не повторяется подряд');
  assert.ok(CAT_JOURNAL.ready.includes(catJournalLine({ main: { needs: [] }, side: [{ ready: true }] }, 0)));
  assert.ok(CAT_JOURNAL.needs.includes(catJournalLine({ main: { needs: [{ have: 0, need: 2 }] }, side: [] }, 1)));
  for (const l of [...CAT_JOURNAL.ready, ...CAT_JOURNAL.needs, ...CAT_JOURNAL.plain]) {
    assert.ok(fs.existsSync(`public/assets/v2/portraits/portrait_cat_keeper_${l.mood}.webp`), `портрет кота: ${l.mood}`);
  }
  assert.ok(CAT_NEW_GOAL.every((t) => t.startsWith('Новая цель')));
});

test('Без дела игра не подталкивает: 20 минут простоя — ни подсказки, ни стрелки', () => {
  const w = world();
  for (let i = 0; i < 1200; i++) assert.equal(w.guidance.tick(1), null);
  assert.equal(w.guidance.pointerActive(), false);
  // после события — короткий намёк-стрелка (NUDGES), потом гаснет сам
  w.guidance.onEvent('unlock_fire_1');
  assert.equal(w.guidance.pointerActive(), true);
  for (let i = 0; i < 31; i++) w.guidance.tick(1);
  assert.equal(w.guidance.pointerActive(), false);
});

console.log(`\n✓ Этап 4: ${passed} проверок`);
