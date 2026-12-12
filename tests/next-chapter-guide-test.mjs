#!/usr/bin/env node
import assert from 'node:assert/strict';
import { duplicatesFocus } from '../src/next/dom/objective.js';
import { GameStateStore } from '../src/next/game/GameState.js';
import { QUEST_STEPS } from '../src/next/config/events.js';
import { chapterFocus, hasChapterFocus, growthLesson, victoryProgress } from '../src/next/config/chapter1.guide.js';
import { TutorialSystem } from '../src/next/systems/TutorialSystem.js';
import { SIGHT } from '../src/next/config/powers.js';
import { worldObjective, followObjective, updateFootprints } from '../src/next/scenes/chapterGuide.js';

const game = new GameStateStore();
game.init(null, { reset: true });
const steps = QUEST_STEPS.slice(0, QUEST_STEPS.findIndex(st => st.id === 'end') + 1);
assert.ok(steps.length > 40);
for (const { id } of steps) {
  const goal = chapterFocus(game, id);
  assert.equal(goal?.stepId, id);
  assert.ok(goal.title.length <= 32 && goal.title.length > 4, goal.title);
  assert.ok(goal.why.length <= 43 && goal.why.length > 4, goal.why);
}
assert.equal(chapterFocus(game, 'ch2_road'), null);
const old = new TutorialSystem({ data: { tutorial: [] } }, { get: () => true });
let current = 'v1_village';
old.guided = () => hasChapterFocus(current);
assert.equal(old.show('interact'), false);
assert.equal(old.show('move'), false);
old.complete('interact');
assert.deepEqual(old.seenList, []);
current = 'ch2_road';
assert.equal(old.show('interact'), true);
old.settings = { get: () => false };
old.onSettingsChanged();
assert.equal(old.active, null);
assert.equal(old.show('move'), false);

let step = 'p3_badger';
const services = { game, quests: { currentStep: () => ({ id: step }) }, state: { hasEvent: () => true } };
const calls = [];
const object = (id, x, cfg = {}) => ({ id, cfg, x, y: 0, radius: 100, isAvailable() { return !this.veiled; } });
const thorn = object('porch_badger', 240);
const scene = {
  player: { x: 0, y: 0, stop() {} }, objects: [thorn], enemies: [], time: { now: 100 },
  canAct: () => true, targetDone(id) { return !this.objects.some(o => o.id === id); },
  registry: { get: () => ({ openBook: tab => calls.push(tab) }) },
  interaction: { setFocus: o => calls.push(o.id), act: ability => { calls.push(ability); return true; } },
  showPath: (key, id) => { calls.push({ key, id }); return { ok: true }; }, pulseTarget() {}, castSight: () => calls.push('sight'),
};
const read = () => worldObjective(scene, services);
const press = (label = read().action) => followObjective(scene, services, label);
assert.equal(read().action, 'Путь');
press();
assert.deepEqual(calls, [{ key: 'main:p3_badger', id: thorn.id }]);
scene.player.x = 200;
assert.equal(read().action, 'Огонь');
assert.equal(duplicatesFocus(read(), thorn.id, 'Огонь'), true);
assert.equal(duplicatesFocus(read(), 'other_thorn', 'Огонь'), false);
assert.equal(duplicatesFocus(read(), thorn.id, 'Огонь · 5 маны'), false);
assert.equal(duplicatesFocus(false, thorn.id, 'Огонь'), false);
assert.equal(press('Путь').ok, false);
assert.equal(calls.length, 1, 'подход не превращает старую кнопку в колдовство');
press();
assert.deepEqual(calls.slice(-2), [thorn.id, 'fire']);

step = 'p5_seal';
const seal = object('porch_seal', scene.player.x + SIGHT.radius + 1);
scene.objects = [seal];
seal.veiled = true;
assert.equal(read().action, 'Путь');
scene.player.x = seal.x - 55;
scene.sightReadyAt = 900;
assert.equal(read().action, '');
assert.match(read().why, /1 с/);
scene.time.now = 901;
assert.equal(read().action, 'Взгляд');
press();
assert.equal(calls.at(-1), 'sight');
seal.veiled = false;
assert.equal(read().action, 'Изучить');
press();
assert.deepEqual(calls.slice(-2), [seal.id, null]);

step = 'g1_verdict';
press();
assert.equal(calls.at(-1), 'cases');
assert.equal(game.story.verdict, null);
step = 'g2_enter';
scene.objects = [{ ...object('frost_glade_2', 100), open: () => true }, object('clue_basket_tracks', 200)];
assert.equal(read().id, 'clue_basket_tracks', 'открытая стена не задерживает маршрут');

step = 'g2_close';
const node = (id, dist, glade, ready = true) => ({
  ...object(id, scene.player.x + dist, { kind: 'zone_node', herb: 'lunar_herb', glade }), ready: () => ready,
});
scene.objects = [node('locked', 1, 'glade_4'), node('empty', 5, 'glade_1', false), node('far', 900, 'glade_1'),
  node('near', 60, 'glade_1'), object('house_cauldron', 0), object('ch1_agafya', 0)];
assert.equal(read().id, 'near');
assert.equal(read().recipe, 'det_insight');
assert.equal(read().action, 'Собрать');
game.addItem('lunar_herb', 2);
assert.equal(read().item, 'rune_dust');
scene.enemies.push(object('mob', 0, { kind: 'zone_group', glade: 'glade_1' }));
assert.equal(read().id, 'mob');
game.addItem('rune_dust', 1);
assert.equal(read().item, 'coins');
game.data.coins = 30;
assert.equal(read().id, 'house_cauldron');
assert.equal(read().recipe, 'det_insight');
game.addItem('det_insight', 1);
assert.equal(read().id, 'ch1_agafya');
assert.equal(read().recipe, undefined);
assert.equal(chapterFocus(game, 'g3_close').recipe, 'det_truth');
assert.equal(chapterFocus(game, 'g4_close').recipe, 'det_cleanse');
assert.match(growthLesson(game), /уровень мага/);
assert.match(victoryProgress(game, { xp: 10 }, true), /опыт/);
game.data.heroLevel = 2;
game.data.coins = 60;
assert.match(growthLesson(game), /Не хватает 3/);
game.addItem('rune_dust', 3);
assert.match(victoryProgress(game, { xp: 10 }), /Огонь/);
assert.match(growthLesson(game), /6%.*4 рунной пыли и 60 монет/);
assert.equal(game.powerLevel('fire'), 1, 'подсказка не покупает уровень');

let routeCalls = 0;
const dots = [];
scene.guideTrail = { clear: () => { dots.length = 0; }, fillStyle() { return this; }, fillCircle(x, y) { dots.push([x, y]); } };
scene.player.x = 0;
scene.planPath = () => { routeCalls++; return { points: [{ x: 0, y: 200 }, { x: 300, y: 200 }] }; };
updateFootprints(scene, 'near', { x: 300, y: 200 });
assert.ok(dots.length > 6 && dots.every(([x, y]) => x === 0 || y >= 200), 'след огибает препятствие');
updateFootprints(scene, 'near', { x: 300, y: 200 });
assert.equal(routeCalls, 1, 'повторный кадр не запускает A*');
updateFootprints(scene, null, null);
assert.equal(dots.length, 0);
console.log('✓ Путь, подсказки, Взгляд и прокачка: ' + steps.length + ' целей главы I');
