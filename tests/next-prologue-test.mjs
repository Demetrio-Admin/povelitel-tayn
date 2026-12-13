#!/usr/bin/env node
/**
 * tests/next-prologue-test.mjs — новая версия, этап 8: пролог и Поляна 1 (дизайн, разделы 5 и 10.1–10.2).
 * Без браузера: порядок шагов, что видно на крыльце и во дворе на каждом шаге, варка по шагам, иней на Книге и котле,
 * что ждёт конца пролога (жители, травы, корни, карта), Мирра — только после главы, сны — с конца первой сессии,
 * сохранение этапов 1–7 (версия 4) и голос кота для ведьмы и колдуна.
 *   node tests/next-prologue-test.mjs
 */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { afterFrameMs, fadeThen } from '../src/next/scenes/sceneDeadline.js';
import storyConfig from '../config/chapter1/story.json' with { type: 'json' };
import { GameStateStore } from '../src/next/game/GameState.js';
import { migrateSave, SAVE_VERSION } from '../src/next/game/save.js';
import { createInitialState } from '../src/next/game/initialState.js';
import { GameState } from '../src/next/state/GameState.js';
import { linkChapterGame } from '../src/next/game/chapterLink.js';
import {
  PROLOGUE_OBJECTS, AFTER_PROLOGUE, PROLOGUE_LINES, STORY_TARGETS, prologueView, prologueDone, mapOpen, brewNext, BREW_LABEL,
  bookFrozen, cauldronFrozen, ovenState, sessionEndDue, lineOf,
} from '../src/next/config/prologue.js';
import { INTERACTIVES } from '../src/next/config/world.layout.js';
import { QUEST_STEPS } from '../src/next/config/events.js';
import { STEP_GUIDE } from '../src/next/config/guidance.js';
import { STEP_WHY } from '../src/next/config/story.js';
import { PACK_IMAGES } from '../src/next/config/assets.packs.js';
import { NEXT_HUD_ART } from '../src/next/config/nextArt.js';
import { HUB_REVEALS } from '../src/next/config/hub.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };
const fresh = () => { const gs = new GameStateStore(); gs.init(null, { reset: true }); return gs; };
function memStorage() { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
const byId = new Map(INTERACTIVES.map((o) => [o.id, o]));
const BREW = ['book_opened', 'brew_herb_1', 'brew_herb_2', 'brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done'];
const porch = (gs) => { gs.act('story_begin', { gender: 'witch' }); gs.act('rescue_badger'); gs.completeTutorialCombat(); gs.act('inspect_seal'); };
const toGate = (gs) => {
  porch(gs);
  for (const step of BREW) assert.ok(gs.act('story_brew_step', { step }).ok);
  assert.ok(gs.act('power_upgrade', { power: 'fire' }).ok);
};

console.log('=== Новая версия, этап 8: пролог и Поляна 1 ===');

test('Редкие кадры: засада и переходы ждут время, не число кадров; остановка сцены снимает обработчики', () => {
  const events = new EventEmitter(), camera = new EventEmitter();
  camera.fadeOut = () => {};
  const scene = { events, cameras: { main: camera }, time: { now: 100 } };
  let n = 0;
  afterFrameMs(scene, 1100, () => { n += 1; });
  events.emit('update', 550, 16.67);
  events.emit('update', 1000, 16.67);
  assert.equal(n, 0);
  events.emit('update', 1450, 16.67);
  assert.equal(n, 1, 'сработало при 1350 мс по меткам кадров, а не 50 мс сглаженной delta');
  for (const end of ['camera', 'timeout', 'shutdown']) {
    scene.time.now = 1500;
    const before = n;
    fadeThen(scene, 380, () => { n += 1; });
    events.emit('update', 2110, 16.67);
    assert.equal(n, before);
    if (end === 'camera') camera.emit('camerafadeoutcomplete');
    if (end === 'shutdown') events.emit('shutdown');
    events.emit('update', 2400, 16.67);
    camera.emit('camerafadeoutcomplete');
    assert.equal(n, before + (end === 'shutdown' ? 0 : 1), 'однократный переход или отмена при выходе');
    assert.equal(events.listenerCount('shutdown') + events.listenerCount('update') + camera.listenerCount('camerafadeoutcomplete'), 0);
  }
});

test('Новая игра: отряд пуст, шаг первый — Барсук в терне; выбор героя из меню засчитывается, а крыльцо — нет', () => {
  const gs = fresh();
  assert.deepEqual(gs.data.squadSlots, []);
  assert.equal(gs.data.onboardingStep, 0);
  assert.equal(gs.storyStep.id, 'p3_badger');
  gs.act('story_begin', { gender: 'warlock' });
  assert.equal(gs.storyFlag('hero_picked'), true);
  assert.equal(gs.data.heroGender, 'warlock');
  assert.equal(gs.data.onboardingStep, 0, 'story_begin не трогает крыльцо');
  assert.equal(gs.storyStep.id, 'p3_badger');
});

test('Крыльцо по одному: Барсук → Куст-воришка (после спасения) → печать (видна, но касается только после боя)', () => {
  const gs = fresh();
  gs.act('story_begin', { gender: 'witch' });
  const v = (id) => prologueView(gs, id);
  assert.deepEqual([v('porch_badger'), v('porch_briar'), v('porch_seal')], [{ show: true, active: true }, { show: false, active: false }, { show: false, active: false }]);
  gs.act('rescue_badger');
  assert.deepEqual(gs.data.squadSlots, ['fam_badger'], 'Барсук встал в отряд до первого боя');
  assert.deepEqual([v('porch_badger').show, v('porch_briar').active, v('porch_seal').show], [false, true, false]);
  gs.completeTutorialCombat();
  assert.deepEqual([v('porch_briar').show, v('porch_seal').show, v('porch_seal').active], [false, true, true]);
  gs.act('inspect_seal');
  assert.deepEqual(v('porch_seal'), { show: true, active: false }, 'осмотренная печать остаётся следом на пороге');
  assert.equal(gs.storyStep.id, 'p8_book');
  assert.ok(!HUB_REVEALS.well.when(gs), 'до печи Тихона колодец не нужен');
  assert.equal(gs.act('story_reveal_well').reason, 'order');
});

test('Печать отогревает Книгу. Свежая игра требует двух сборов и ручной варки', () => {
  const gs = fresh();
  assert.equal(bookFrozen(gs), true);
  assert.equal(gs.brewStep('book_opened').reason, 'order');
  porch(gs);
  assert.equal(bookFrozen(gs), false);
  assert.equal(cauldronFrozen(gs), true);
  assert.equal(brewNext(gs), null);
  assert.equal(gs.itemQty('lunar_herb'), 0);
  assert.deepEqual(gs.data.squadSlots, ['fam_badger']);
  assert.equal(prologueView(gs, 'brew_herb_1').show, false, 'травы — только после рецепта');
  gs.act('story_brew_step', { step: 'book_opened' });
  assert.equal(cauldronFrozen(gs), false);
  assert.equal(gs.storyStep.id, 'p8_herbs');
  assert.equal(brewNext(gs), 'need_herbs');
  assert.deepEqual([prologueView(gs, 'brew_herb_1').active, prologueView(gs, 'brew_herb_2').active], [true, true]);
  assert.equal(gs.act('story_brew_step', { step: 'brew_cauldron' }).ok, false, 'без трав котёл не разжечь');
  gs.act('story_brew_step', { step: 'brew_herb_1' });
  gs.act('story_brew_step', { step: 'brew_herb_2' });
  assert.equal(prologueView(gs, 'brew_herb_1').show, false);
  const labels = [];
  for (let i = 0; i < 4; i++) { const n = brewNext(gs); labels.push(BREW_LABEL[n]); gs.act('story_brew_step', { step: n }); }
  assert.deepEqual(labels, ['Разжечь', 'Травы в котёл', 'Помешать', 'Разлить']);
  assert.equal(brewNext(gs), null);
  assert.equal(gs.storyStep.id, 'p8_fire');
  assert.equal(gs.act('story_answer_gate').reason, 'fire');
  assert.equal(gs.act('thaw_yard_cache').reason, 'fire');
  assert.equal(gs.itemQty('rune_dust'), 4);
  assert.equal(gs.itemQty('det_warmth'), 1);
  assert.equal(gs.heroLevel, 2);
  assert.ok(gs.act('power_upgrade', { power: 'fire' }).ok);
  assert.equal(gs.storyStep.id, 'p9_tikhon');
  assert.ok(gs.act('thaw_yard_cache').ok);
  assert.equal(gs.act('thaw_yard_cache').reason, 'already');
  assert.equal(gs.itemQty('rune_dust'), 1);
  assert.equal(gs.data.coins, 25);
  assert.equal(gs.itemQty('det_warmth'), 1, 'первый Отвар остаётся для Ежа');
  assert.equal(gs.storyFlag('yasna_letter'), false);
  assert.equal(gs.storyStep.id, 'p9_tikhon', 'тайник не продвигает сюжет');
  assert.deepEqual(prologueView(gs, 'yard_tikhon'), { show: true, active: true }, 'Тихон стучит в калитку');
});

test('Первая варка принимает добычу, списывает травы один раз и переживает перезагрузку', () => {
  for (const have of [0, 1, 2, 3]) {
    const gs = fresh();
    porch(gs);
    gs.data.inventory.lunar_herb = have;
    gs.brewStep('book_opened');
    for (let i = 1; i <= 2 - have; i++) {
      assert.equal(gs.storyStep.id, 'p8_herbs');
      assert.ok(gs.brewStep('brew_herb_' + i).ok);
    }
    assert.equal(gs.storyStep.id, 'p8_brew');
    assert.ok(gs.brewStep('brew_cauldron').ok);
    const before = gs.itemQty('lunar_herb');
    gs.addItem('lunar_herb', -before);
    assert.equal(gs.brewStep('brew_herbs_in').ok, false);
    gs.addItem('lunar_herb', before);
    assert.ok(gs.brewStep('brew_herbs_in').ok);
    const loaded = fresh();
    loaded.data = structuredClone(gs.data);
    assert.equal(loaded.brewStep('brew_herbs_in').ok, false);
    assert.equal(loaded.storyStep.id, 'p8_brew');
    assert.equal(brewNext(loaded), 'brew_stirred');
    assert.equal(loaded.itemQty('lunar_herb'), Math.max(have - 2, 0));
    assert.ok(loaded.brewStep('brew_stirred').ok);
    assert.ok(loaded.brewStep('brew_done').ok);
    assert.equal(loaded.brewStep('brew_done').ok, false);
    assert.equal(loaded.itemQty('det_warmth'), 1);
    assert.equal(loaded.storyStep.id, 'p8_fire');
  }
});

test('Трава из сундука годится для варки. После потери ингредиентов можно вернуться к забору', () => {
  const gs = fresh();
  porch(gs);
  gs.addItem('lunar_herb', 3);
  assert.ok(gs.chestPut('lunar_herb', 3).ok);
  gs.brewStep('book_opened');
  assert.equal(brewNext(gs), 'brew_cauldron');
  gs.addItem('lunar_herb', -3);
  assert.ok(gs.brewStep('brew_herb_1').ok && gs.brewStep('brew_herb_2').ok);
  gs.discardItem('lunar_herb', 1);
  assert.equal(brewNext(gs), 'need_herbs');
  assert.ok(gs.brewStep('brew_herb_2').ok);
  assert.equal(gs.brewStep('brew_herb_2').ok, false);
  assert.equal(gs.itemQty('lunar_herb'), 2);
});

test('Двор открывается после Тихона: жители, травы, тайники, выход и карта ждут, корни — горят только потом; Мирра — во второй главе', () => {
  const gs = fresh();
  linkChapterGame(gs);
  const world = new GameState(memStorage());
  for (const id of AFTER_PROLOGUE) assert.equal(byId.get(id)?.requiresStory, 'tikhon_knocked', `${id} ждёт пролог`);
  assert.equal(byId.get('exit_forest').requiresStory, 'tikhon_knocked');
  assert.equal(byId.get('corrupted_roots').waitStory, 'tikhon_knocked', 'корни видны, но горят только после пролога');
  assert.equal(byId.get('npc_mirra').requiresEvent, 'ch2_start', 'Мирра в главе 1 не встречается — только свиток (этап 11: лично — в главе 2)');
  assert.equal(mapOpen(gs, world), false);
  toGate(gs);
  assert.equal(prologueDone(gs), false);
  gs.act('story_answer_gate');
  assert.equal(prologueDone(gs), true);
  assert.equal(mapOpen(gs, world), true);
  assert.equal(gs.storyStep.id, 'v1_village');
  // прошедшие главу 1 в старом лесу: пролог не держит ни двор, ни карту
  const old = new GameState(memStorage());
  old.markEvent('chapter_1_complete');
  assert.equal(mapOpen(fresh(), old), true);
  assert.ok(byId.get('npc_goran').storyBypass.includes('chapter_1_complete'));
  linkChapterGame(null);
});

test('Печь Тихона: холодная → улика (иней) → после приговора и уголька — горит; дело №1 закрыто', () => {
  const gs = fresh();
  toGate(gs);
  gs.act('story_answer_gate');
  assert.equal(ovenState(gs), 'cold');
  assert.ok(gs.act('collect_clue', { clueId: 'clue_frost_in_oven' }).ok);
  assert.equal(ovenState(gs), 'clue');
  assert.equal(gs.storyStep.id, 'g1_seal');
  assert.equal(gs.act('story_reveal_well').reason, 'order');
  assert.deepEqual(gs.data.squadSlots, ['fam_badger']);
  assert.equal(gs.act('light_baker_oven').ok, false, 'без приговора и уголька печь не разжечь');
  assert.equal(prologueView(gs, 'village_oven').show, true);
});

test('Колодец после Грибной тропы: один выбор и ни одного обязательного шага', () => {
  const gs = fresh();
  toGate(gs);
  gs.act('story_answer_gate');
  gs.act('collect_clue', { clueId: 'clue_frost_in_oven' });
  gs.data.worldState.masteredGlades.push('glade_2');
  const step = gs.storyStep.id;
  assert.ok(gs.act('story_reveal_well').ok);
  assert.equal(gs.act('story_well_choose', { familiarId: 'fam_badger' }).ok, false);
  assert.ok(gs.act('story_well_choose', { familiarId: 'fam_snow_ermine' }).ok);
  assert.deepEqual(gs.data.squadSlots, ['fam_badger', 'fam_snow_ermine']);
  assert.equal(gs.act('story_well_choose', { familiarId: 'fam_stone_turtle' }).reason, 'already');
  assert.equal(gs.storyStep.id, step);
});

test('Конец первой сессии: Ёж освобождён и опушка пройдена — кот зовёт спать; сны открываются, кровать оттаивает', () => {
  const gs = fresh();
  toGate(gs);
  gs.act('story_answer_gate');
  assert.equal(gs.dreamsOpen, false);
  assert.equal(sessionEndDue(gs, true), false, 'Ёж ещё в коконе');
  assert.equal(gs.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_hedgehog' }).joined, false);
  assert.equal(gs.data.units.fam_hedgehog.unlocked, false);
  assert.equal(sessionEndDue(gs, false), false, 'участок б ещё не видели');
  assert.equal(sessionEndDue(gs, true), true);
  assert.equal(gs.act('story_flag', { flag: 'bogus' }).ok, false);
  gs.act('story_flag', { flag: 'session_end_line' });
  assert.equal(sessionEndDue(gs, true), false, 'один раз');
  assert.equal(gs.dreamsOpen, true);
  assert.ok(HUB_REVEALS.bed.when(gs));
  assert.equal(gs.dreamDue, true);
  const r = gs.act('watch_dream');
  assert.ok(r.ok, 'первый сон — сон Ясны');
  assert.equal(gs.dreamDue, false, 'один сон за день');
});

test('Сохранение этапов 1–7 (версия 3 → 4): Барсук и отряд на месте, крыльцо засчитано, ночь не повторяется', () => {
  const base = createInitialState();
  const v3 = { ...base, saveVersion: 3, onboardingStep: 0, squadSlots: ['fam_badger', 'fam_fox'], coins: 321,
    units: { ...base.units, fam_badger: { ...base.units.fam_badger, unlocked: true, level: 7 }, fam_fox: { ...base.units.fam_fox, unlocked: true } } };
  const d = migrateSave(JSON.parse(JSON.stringify(v3)), base);
  assert.equal(d.saveVersion, SAVE_VERSION);
  assert.equal(SAVE_VERSION, 4);
  assert.deepEqual(d.squadSlots, ['fam_badger', 'fam_fox'], 'отряд не трогается, Барсук не удваивается');
  assert.equal(d.units.fam_badger.level, 7);
  assert.equal(d.coins, 321);
  assert.equal(d.onboardingStep, 3);
  assert.equal(d.story.flags.hero_picked, true);
  assert.equal(d.story.seenLines.night_intro, true);
  // Барсука почему-то нет (сохранение без отряда) — он приходит в отряд, раз крыльцо засчитано
  const v3b = { ...base, saveVersion: 3, squadSlots: [], units: { ...base.units, fam_badger: { ...base.units.fam_badger, unlocked: false } } };
  const d2 = migrateSave(JSON.parse(JSON.stringify(v3b)), base);
  assert.equal(d2.units.fam_badger.unlocked, true);
  assert.deepEqual(d2.squadSlots, ['fam_badger']);
  const gs = new GameStateStore();
  gs.init(null, { reset: true });
  gs.data = { ...gs.data, ...d };
  assert.equal(gs.storyStep.id, 'p8_book', 'дальше — Книга');
});

test('Старое сохранение у калитки получает недостающий урок один раз, пройденное не откатывается', () => {
  const gs = fresh();
  porch(gs);
  // В старой версии к этому моменту колодец уже был пройден.
  gs.setStoryFlag('well_revealed');
  gs.setStoryFlag('well_chosen');
  gs.unlockFamiliar('fam_stone_turtle');
  gs.data.squadFamiliarCap = 2;
  gs.data.squadSlots.push('fam_stone_turtle');
  gs.data = migrateSave(structuredClone(gs.data), fresh().data);
  for (const step of BREW) gs.setStoryFlag(step);
  gs.data.coins = 0;
  gs.data.inventory.rune_dust = 0;
  gs.data.inventory.det_warmth = 1;
  gs.finishFirstLesson();
  assert.equal(gs.heroLevel, 2);
  const old = structuredClone(gs.data);
  gs.finishFirstLesson();
  assert.deepEqual(gs.data, old);
  assert.ok(gs.act('power_upgrade', { power: 'fire' }).ok, 'расходы до обновления не блокируют калитку');
  assert.ok(gs.act('story_answer_gate').ok);
  assert.ok(gs.act('collect_clue', { clueId: 'clue_frost_in_oven' }).ok);
  assert.equal(gs.storyStep.id, 'g1_seal');
  assert.deepEqual(gs.data.squadSlots, ['fam_badger', 'fam_stone_turtle']);
  assert.equal(gs.itemQty('det_warmth'), 1);
  gs.data.powers.fire = 1;
  assert.equal(gs.storyStep.id, 'g1_seal', 'за калиткой не требуем переигрывать новый урок');
});

test('Каждый шаг пролога ведёт к предмету мира: цель, подсказка, «зачем» и строка шага', () => {
  const ids = QUEST_STEPS.slice(0, QUEST_STEPS.findIndex((s) => s.id === 'v1_village') + 1).map((s) => s.id);
  assert.deepEqual(ids, ['p3_badger', 'p4_fight', 'p5_seal', 'p8_book', 'p8_herbs', 'p8_brew', 'p8_fire', 'p9_tikhon', 'v1_village']);
  assert.ok(!QUEST_STEPS.some(s => s.id === 'p7_well'));
  const ALL = new Set([...byId.keys()]);
  for (const id of ids) {
    assert.ok(STEP_GUIDE[id]?.targets?.length, `${id}: наведение`);
    for (const t of STEP_GUIDE[id].targets) assert.ok(ALL.has(t), `${id}: цель ${t} есть в мире`);
    for (const t of STORY_TARGETS[id] || []) assert.ok(ALL.has(t), `${id}: кольцо у ${t}`);
    assert.ok(STEP_WHY[id], `${id}: «зачем»`);
  }
  for (const o of PROLOGUE_OBJECTS) assert.equal(o.kind, 'ch1_story');
});

test('Картинки пролога есть в пакетах: крыльцо, травы, Тихон, печь; Книга и котёл под инеем, кот встревожен', () => {
  const has = (k) => ['core', 'chapter1', 'chapter1_far'].some((id) => PACK_IMAGES[id]?.[k]) || NEXT_HUD_ART.includes(k);
  const need = [...PROLOGUE_OBJECTS.map((o) => o.texture), 'fam_badger_trapped', 'prop_baker_hearth_lit', 'icon_item_baker_ember', 'icon_det_warmth',
    'prop_book_lectern_frost', 'prop_cauldron_frost', 'portrait_cat_keeper_alarm', 'portrait_cat_keeper_scared'];
  assert.deepEqual(need.filter((k) => !has(k)), []);
});

test('Кот говорит с ведьмой и с колдуном по-разному; у каждой сцены пролога есть строка', () => {
  assert.match(lineOf(PROLOGUE_LINES.yasna, 'warlock'), /мотылёк на пороге/);
  assert.match(lineOf(PROLOGUE_LINES.morning, 'warlock'), /звал Ясну/);
  assert.equal(lineOf('Ты {проснулась|проснулся}?', 'witch'), 'Ты проснулась?');
  assert.equal(lineOf('Ты {проснулась|проснулся}?', 'warlock'), 'Ты проснулся?');
  assert.equal(lineOf({ witch: 'а', warlock: 'б' }, 'warlock'), 'б');
  for (const k of ['yasna', 'wake', 'badger', 'afterFight', 'seal', 'wellPick', 'bookFrozen', 'herbs', 'brewDone', 'knock', 'oven', 'ovenLit', 'weaver', 'sessionEnd', 'bed', 'morning']) {
    assert.ok(PROLOGUE_LINES[k], `строка ${k}`);
  }
});

console.log(`\n✓ Этап 8: ${passed} проверок`);
