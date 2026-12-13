import assert from 'node:assert/strict';
import story from '../config/chapter1/story.json' with { type: 'json' };
import { GameStateStore } from '../src/next/game/GameState.js';
import { migrateSave } from '../src/next/game/save.js';
import { EVIDENCE, CHAPTER_ROUTE, availableDetours, brookCache } from '../src/next/config/chapter1.trail.js';
import { chapterFocus } from '../src/next/config/chapter1.guide.js';
import { personalGoal, savePersonalGoal } from '../src/next/game/personalGoal.js';
import { worldObjective, followObjective } from '../src/next/scenes/chapterGuide.js';

const fresh = () => { const g = new GameStateStore(); g.init(null, { reset: true }); return g; };
const seal = 'clue_seal_stone', soot = 'clue_thorns_soot';
const clue = (g, clueId) => g.act('collect_clue', { clueId });
const choose = (g, suspectId) => g.act('choose_suspect', { suspectId, caseId: story.case.id });
const awaken = g => g.act('awaken_glade', { gladeId: 'glade_1' });
const rescue = g => g.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_hedgehog' });
const win = g => g.act('combat_result', { meta: { mode: 'glade', gladeId: 'glade_1', guardId: 'guard_1' }, result: { victory: true, enemiesDefeated: 4 } });
const reload = g => migrateSave(structuredClone(g.data), fresh().data);

function start(familiarId = null) {
  const g = fresh();
  assert.ok(g.act('story_begin', { gender: 'witch' }).ok);
  assert.equal(g.act('rescue_badger'), true);
  g.completeTutorialCombat();
  assert.equal(g.act('inspect_seal'), true);
  for (const step of ['book_opened', 'brew_herb_1', 'brew_herb_2', 'brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done']) {
    assert.ok(g.act('story_brew_step', { step }).ok);
  }
  assert.ok(g.act('power_upgrade', { power: 'fire' }).ok);
  assert.ok(g.act('story_answer_gate').ok);
  assert.equal(availableDetours(g).length, 0);
  const xp = g.data.heroXp;
  assert.equal(clue(g, 'clue_frost_in_oven').xp, 10);
  assert.equal(g.data.heroXp, xp + 10);
  assert.equal(g.act('story_reveal_well').reason, 'order');
  assert.equal(g.act('story_well_choose', { familiarId: 'fam_stone_turtle' }).reason, 'well_hidden');
  assert.deepEqual(g.data.squadSlots, ['fam_badger']);
  if (familiarId) {
    // Только для фикстуры старого сохранения; на новом пути колодца нет.
    g.data.story.flags.well_revealed = true;
    g.data.story.flags.well_chosen = true;
    g.unlockFamiliar(familiarId);
    g.data.squadSlots.push(familiarId);
    g.data.squadFamiliarCap = 2;
  }
  assert.equal(g.storyStep.id, 'g1_seal');
  assert.equal(g.itemQty(story.brew.potion), 1);
  assert.deepEqual(availableDetours(g).map(d => d.id), ['g1_cocoon']);
  return g;
}

assert.equal(Object.keys(EVIDENCE).length, 12);
assert.deepEqual(Object.keys(EVIDENCE).sort(), Object.keys(story.clues).sort());
const route = CHAPTER_ROUTE.filter(st => st.id.startsWith('g1_')).map(st => st.id);
assert.deepEqual(route, ['g1_seal', 'g1_tracks', 'g1_guard', 'g1_ritual', 'g1_verdict', 'g1_oven']);
for (const step of ['v1_village', 'roots', ...route]) {
  assert.equal(chapterFocus(fresh(), step).title, 'Верни огонь Тихону');
}

// Две дороги в одной игре. Результат боя вводим через обычный обработчик,
// а саму тактику проверяют тесты боевого движка.
for (const early of [false, true]) {
  const g = start();
  assert.equal(brookCache(g), null);
  const choice = { type: 'rescue', id: 'fam_hedgehog' };
  const expected = structuredClone(g.data);
  for (const id of ['__proto__', 'constructor', 'seal_glade_1', 'g1_seal', [seal]]) assert.equal(clue(g, id).reason, 'unknown');
  assert.equal(g.act('story_flag', { flag: 'ritual_done' }).reason, 'unknown_flag');
  assert.equal(g.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_fox' }).reason, 'unknown');
  assert.equal(g.act('choose_suspect', { caseId: 'glade_1', suspectId: 'shadow' }).reason, 'unknown_case');
  assert.deepEqual(g.data, expected, 'ошибочное действие не меняет ничего');
  assert.equal(awaken(g).reason, 'guard');
  if (early) {
    savePersonalGoal(g, choice);
    g.data = reload(g);
    assert.equal(personalGoal(g).target, 'g1a_cocoon');
    assert.equal(g.storyStep.id, 'g1_seal');
    const before = g.data.heroXp;
    const saved = rescue(g);
    assert.ok(saved.ok && !saved.joined);
    assert.equal(saved.xp, 20);
    assert.equal(personalGoal(g), null);
    g.data = reload(g);
    assert.equal(g.hedgehogRescued, true);
    assert.equal(g.data.units.fam_hedgehog.unlocked, false);
    assert.deepEqual(g.data.squadSlots, ['fam_badger']);
    assert.equal(g.data.squadFamiliarCap, 1);
    assert.equal(g.itemQty(story.brew.potion), 0);
    assert.equal(rescue(g).reason, 'freed');
    assert.equal(g.data.heroXp, before + 20);
    assert.equal(availableDetours(g).length, 0);
    assert.equal(brookCache(g), null);
    assert.equal(g.storyStep.id, 'g1_seal');
    assert.equal(clue(g, seal).count, 2);
    assert.equal(g.storyStep.id, 'g1_tracks');
    assert.equal(clue(g, soot).count, 3);
    assert.equal(g.storyStep.id, 'g1_guard');
    assert.equal(g.data.heroXp, before + 60);
    win(g);
    assert.deepEqual(g.data.squadSlots, ['fam_badger', 'fam_hedgehog']);
    assert.equal(g.joinRescuedHedgehog(), false);
    assert.equal(g.storyStep.id, 'g1_ritual');
  } else {
    win(g);
    assert.equal(g.storyStep.id, 'g1_seal');
    assert.equal(g.itemQty(story.brew.potion), 1);
    assert.equal(clue(g, soot).count, 2);
    assert.equal(choose(g, 'shadow').reason, 'clues');
    assert.equal(clue(g, soot).reason, 'already');
    assert.equal(clue(g, seal).count, 3);
    assert.equal(g.storyStep.id, 'g1_ritual');
    assert.deepEqual(g.data.squadSlots, ['fam_badger']);
    assert.equal(g.data.squadFamiliarCap, 1);
  }
  assert.equal(g.itemQty(story.case.ember), 1);
  if (early) assert.ok(awaken(g).ok);
  assert.equal(g.act('light_baker_oven').reason, 'verdict');
  assert.equal(choose(g, 'mitya').correct, false);
  assert.equal(choose(g, 'shadow').correct, true);
  if (!early) {
    assert.equal(g.act('light_baker_oven').reason, 'ritual');
    assert.equal(g.completeCase(story.case.id).reason, 'ritual');
    assert.equal(g.itemQty(story.case.ember), 1);
    assert.ok(awaken(g).ok);
  }
  assert.equal(g.storyStep.id, 'g1_oven');
  assert.ok(g.act('light_baker_oven').ok);
  assert.equal(g.itemQty(story.case.ember), 0);
  assert.equal(g.storyStep.id, 'g2_open');
  g.data = reload(g);
  assert.equal(g.itemQty(story.case.ember), 0, 'после завершения уголёк не возвращается');
  assert.equal(g.act('light_baker_oven').reason, 'completed');
  if (!early) {
    assert.equal(g.data.units.fam_hedgehog.unlocked, false);
    assert.equal(availableDetours(g)[0].id, 'g1_cocoon');
    assert.equal(rescue(g).joined, true);
  }
  assert.equal(rescue(g).reason, 'freed');
  assert.equal(g.itemQty(story.brew.potion), 0);
  assert.equal(g.storyStep.id, 'g2_open');
  assert.deepEqual(g.data.squadSlots, ['fam_badger', 'fam_hedgehog']);
  assert.equal(g.data.squadFamiliarCap, 2);
  assert.equal(availableDetours(g).length, 0);
  const chest = { zoneId: 'glade_1_a', chestId: 'g1a_cache' };
  assert.equal(g.act('open_zone_chest', chest).reason, 'locked');
  assert.equal(brookCache(g).target, 'g1a_lock');
  assert.ok(g.act('solve_zone_puzzle', { zoneId: chest.zoneId, puzzleId: 'g1a_lock' }).ok);
  assert.equal(brookCache(g).target, chest.chestId);
  assert.ok(g.act('open_zone_chest', chest).ok);
  assert.equal(g.act('open_zone_chest', chest).reason, 'opened');
  assert.equal(brookCache(g), null);
  console.log(early ? '  ✓ Ёж до стража, 3 улики, ритуал, решение и огонь; лаз открывает настоящий тайник'
    : '  ✓ Страж без ежа до улик, улика в обратном порядке, решение до дуба, спасение после пекарни');
}

// При позднем возвращении Спорик не должен вытеснить другого друга.
{
  const g = start('fam_stone_turtle');
  win(g);
  g.unlockFamiliar('fam_fox');
  g.data.squadFamiliarCap = 3;
  g.data.squadSlots = ['fam_badger', 'fam_stone_turtle', 'fam_fox'];
  assert.ok(rescue(g).ok);
  assert.equal(g.data.units.fam_hedgehog.unlocked, true);
  assert.deepEqual(g.data.squadSlots, ['fam_badger', 'fam_stone_turtle', 'fam_fox']);
  assert.equal(brookCache(g).target, 'g1a_lock', 'Спорик помогает у тайника даже из запаса');
  console.log('  ✓ При позднем спасении Спорик помогает открыть тайник, не меняя полный отряд');
}

// Старое освоение без записи отдельного стража: возвращаем только утерянный
// квестовый предмет, не подбрасываем ни улик, ни голоса, ни наград.
{
  const g = start('fam_snow_ermine');
  assert.equal(brookCache(g).target, 'g1a_lock', 'Горностайка тоже умеет пролезать');
  const before = structuredClone(g.data);
  assert.deepEqual(reload(g), before);
  g.data.worldState.masteredGlades = ['glade_1'];
  const expected = structuredClone(g.data);
  expected.inventory[story.case.ember] = 1;
  g.data = reload(g);
  assert.deepEqual(g.data, expected);
  assert.deepEqual(reload(g), expected);
  assert.equal(g.storyStep.id, 'g1_seal');
  clue(g, seal); clue(g, soot);
  assert.equal(g.storyStep.id, 'g1_ritual');
  assert.ok(awaken(g).ok);
  assert.equal(g.storyStep.id, 'g1_verdict');
  console.log('  ✓ Старое сохранение не откатывает шаги и не дублирует награды');
}

// Контракт цели с предметами мира: возвращаемся через проём только рядом
// с ним. За угольком можно прийти и в обход камня, но не потерять расследование.
{
  const game = start();
  const services = { game, quests: { currentStep: () => game.storyStep }, state: { hasEvent: () => true } };
  let lit = false;
  const calls = [];
  const object = (id, x, kind) => ({ id, cfg: { kind }, x, y: 0, radius: 100, isAvailable() { return !this.veiled; } });
  const pass = object('g1_ember_pass', 200, 'ch1_ember_pass');
  pass.burned = () => lit;
  pass.destination = () => ({ id: game.storyFlag('ritual_done') && game.storyFlag('verdict_done') ? 'bakery' : 'oak' });
  Object.defineProperty(pass, 'label', { get: () => lit ? 'К дубу' : 'Поджечь' });
  const oak = { ...object('g1_oak_pass', 1700, 'ch1_ember_pass'), burned: pass.burned, destination: pass.destination,
    label: 'К пекарне', isAvailable: () => pass.destination().id === 'bakery' };
  const scene = {
    player: { x: 0, y: 0, stop() {} }, zone: { id: 'glade_1_c' }, enemies: [],
    objects: [pass, oak, object('g1b_heart', 1740, 'zone_heart'), object('seal_glade_1', 3000, 'zone_clue'),
      object(soot, 56, 'zone_clue'), object('village_oven', 4000, 'ch1_story')],
    canAct: () => true, targetDone: id => id === 'guard_1' && game.data.worldState.masteredGlades.includes('glade_1'),
    showPath: (key, id) => { calls.push([key, id]); return { ok: true }; }, pulseTarget() {},
    interaction: { setFocus: o => calls.push(o.id), act: ability => { calls.push(ability); return true; } },
  };
  Object.defineProperty(game, 'hasIgnition', { get: () => game.data.worldState.masteredGlades.includes('glade_1') });
  const read = () => worldObjective(scene, services);
  assert.equal(read().id, soot);
  win(game);
  assert.equal(read().id, soot, 'при пропуске обеих улик сначала показываем ближайшую');
  clue(game, soot);
  assert.equal(read().id, pass.id);
  assert.equal(read().action, 'Путь');
  followObjective(scene, services, 'Путь');
  assert.deepEqual(calls, [['main:g1_seal', pass.id]]);
  scene.player.x = pass.x;
  assert.equal(read().action, 'Поджечь');
  assert.equal(followObjective(scene, services, 'Путь').ok, false);
  assert.equal(calls.length, 1, 'старый жест не поджигает корни');
  followObjective(scene, services, read().action);
  assert.deepEqual(calls.slice(-2), [pass.id, 'fire']);
  lit = true;
  assert.equal(read().action, 'К дубу');
  followObjective(scene, services, read().action);
  assert.deepEqual(calls.slice(-2), [pass.id, null]);
  scene.player.x = oak.x; scene.zone.id = 'glade_1_b';
  assert.equal(read().id, 'g1b_heart');
  assert.equal(read().action, 'Ритуал');
  awaken(game);
  assert.equal(read().id, 'seal_glade_1');
  clue(game, seal);
  assert.equal(read().action, 'Дела');
  choose(game, 'shadow');
  assert.equal(read().id, oak.id);
  assert.equal(read().action, 'К пекарне');
  scene.player.x = 4000; scene.zone.id = 'village';
  assert.equal(read().id, 'village_oven');
  assert.equal(read().action, 'Зажечь');
  console.log('  ✓ На коротком пути Поджог открывает корни, сохраняя улики, выбор и ручную активацию');
}
