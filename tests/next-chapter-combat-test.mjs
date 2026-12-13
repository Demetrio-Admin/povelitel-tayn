#!/usr/bin/env node
/** Проверка боевого маршрута без покупок, заданного уровня, ручной выдачи побед и опыта. */
import assert from 'node:assert/strict';
import { CombatEngine, simulateCombat, verifyCombatReplay } from '../engine/combatSim.js';
import { GameStateStore } from '../src/next/game/GameState.js';
import { gladeCue } from '../src/next/combat/gladeCue.js';
import { combatXp } from '../src/next/game/systems/familiars.js';
import { THORN_DUST } from '../src/next/config/ladder.js';
import { CHAPTER_BATTLES } from '../src/next/config/chapterCombat.js';
import content from '../config/content.config.json' with { type: 'json' };
import story from '../config/chapter1/story.json' with { type: 'json' };

const fresh = () => { const g = new GameStateStore(); g.init(null, { reset: true }); return g; };
const boss = (i) => ({ mode: 'glade', gladeId: 'glade_' + i, guardId: 'guard_' + i });
const victory = { victory: true, totalWaves: 2, actionsLog: [] };
const test = (label, fn) => { fn(); console.log('  ✓ ' + label); };
console.log('=== Глава I: сила, решения, первая добыча ===');

test('Пыль Терновницы и Огонь II: сумка переполнена, полна и почти полна; повтор не дублирует добычу', () => {
  for (const free of [-2, 0, 3, 6, 7, 9]) {
    const g = fresh();
    g.data.heroLevel = 5; // не меняется вместимость после опыта
    const prior = g.bagFree() - free;
    g.addItem('amber_resin', prior);
    const r = g.applyCombatOutcome(boss(1), victory);
    assert.equal(r.rune_dust, THORN_DUST);
    assert.equal(g.daily.counters.kills, 4);
    assert.equal(g.itemQty('rune_dust'), THORN_DUST);
    assert.equal(g.itemQty('amber_resin'), prior);
    assert.equal(g.itemQty('baker_ember'), 1);
    assert.equal(g.itemQty('trophy_thorn'), 1);
    const herbs = Math.max(0, Math.min(3, free - THORN_DUST));
    assert.equal(g.itemQty('lunar_herb'), herbs);
    assert.equal(r.lost?.lunar_herb ?? 0, 3 - herbs);
    assert.equal(r.lost?.rune_dust, undefined);
    const snapshot = JSON.stringify(g.data);
    assert.deepEqual(g.applyCombatOutcome(boss(1), victory), {});
    assert.equal(JSON.stringify(g.data), snapshot);
    assert.ok(g.upgradePower('fire').ok);
    assert.ok(g.ladderDone('powers'));
  }
});

test('У рядовой группы опыт за каждого кошмара, награда сверх лимита по-прежнему теряется', () => {
  const g = fresh();
  const meta = g.zoneGroupMeta('glade_2_c', 'g2c_group_2');
  g.data.heroLevel = 8;
  g.addItem('amber_resin', g.bagFree());
  const expected = combatXp(g.cfg, g.heroLevel, meta.enemyLevel, 3);
  assert.equal(meta.enemies.length, 3);
  const r = g.applyCombatOutcome(meta, { victory: true, totalWaves: 1 });
  assert.equal(r.xp, expected);
  assert.ok(r.lost.rune_dust > 0);
  assert.equal(g.itemQty('rune_dust'), 0);
  assert.equal(g.data.worldState.masteredGlades.length, 0);
});

test('Стражи не меняют выбранный отряд и не присваивают спасение фамильяра', () => {
  const g = fresh();
  g.act('rescue_badger');
  g.toggleSquadFamiliar('fam_badger');
  g.applyCombatOutcome(boss(1), victory);
  assert.deepEqual(g.data.squadSlots, []);
  assert.ok(g.data.units.fam_badger.unlocked);
  assert.ok(!g.data.units.fam_hedgehog.unlocked);
  for (const [i, id] of [[2, 'fam_fox'], [3, 'fam_owl'], [4, 'fam_raven']]) {
    g.applyCombatOutcome(boss(i), victory);
    assert.ok(!g.data.units[id].unlocked && !g.data.squadSlots.includes(id));
    assert.ok(g.act('free_zone_familiar', { zoneId: 'glade_' + i + '_b' }).ok);
    assert.ok(g.data.units[id].unlocked);
  }
});

// Реальные нажатия с паузой в полсекунды: метки, замахи, «Чары». Не используем «идеальный» ИИ.
function play(cfg, spec, { everySec = 0, observe } = {}) {
  const e = new CombatEngine(cfg, spec);
  for (let tick = 0; !e.finished && tick < 1200; tick++) {
    if (e.pendingCard) {
      const c = e.pendingCard;
      const choice = c.kind === 'wave' && e.enemies.some((u) => u.id === 'enemy_wisp') ? 'focus_back' :
        (c.options.find((o) => o.risk === 'safe') || c.options[0]).id;
      e.chooseCard(choice);
    }
    observe?.(e);
    if (everySec) {
      // Не следим за метками и не выпускаем Чары. Огонь нажимаем через равные интервалы.
      if (tick % Math.round(everySec / e.tickSec) === 0 && e.playerSparks) e.queueAction({ type: 'spell', id: 'spell_fire', targetIdx: e.enemies.find(u => u.alive)?.slotIdx });
    } else if (tick % 5 === 0) {
      const foes = e.enemies.filter((u) => u.alive);
      const threat = foes.find((u) => u.telegraphRemaining > 0);
      const tag = foes.find((u) => e._findReaction('spell_fire', u));
      const target = tag || foes.find((u) => u.id === 'enemy_wisp') || foes[0];
      if (e.charms >= cfg.charms.max) e.queueAction({ type: 'charms' });
      else if (threat && e.playerSpells.includes('spell_telekinesis') && e.playerSparks) {
        e.queueAction({ type: 'spell', id: 'spell_telekinesis', targetIdx: threat.slotIdx });
      } else if (target && e.playerSparks && (tag || e.playerSparks >= 2)) {
        e.queueAction({ type: 'spell', id: 'spell_fire', targetIdx: target.slotIdx });
      }
    }
    e.step();
  }
  assert.ok(e.finished);
  return e.getResult();
}

function toGlade(ally, rescue) {
  const g = fresh();
  g.act('story_begin', { gender: 'witch' });
  g.act('rescue_badger');
  const tutorial = { mode: 'glade', gladeId: 'glade_1', playerSquad: g.squadSpec, tutorial: true, seed: 53, controlMode: 'interactive' };
  const intro = play(g.combatCfg(), tutorial);
  assert.ok(intro.victory && intro.stats.reactionCounts.finishing_blow > 0);
  g.applyCombatOutcome({ mode: 'tutorial' }, intro);
  g.act('inspect_seal');
  assert.equal(g.itemQty('lunar_herb'), 0);
  for (const step of ['book_opened', 'brew_herb_1', 'brew_herb_2', 'brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done']) assert.ok(g.act('story_brew_step', { step }).ok);
  assert.equal(g.heroLevel, 2);
  assert.deepEqual(g.powerUpgradeInfo('fire').cost, { rune_dust: 4, coins: 60 });
  assert.ok(g.act('power_upgrade', { power: 'fire' }).ok);
  assert.ok(g.act('story_answer_gate').ok);
  assert.ok(g.act('collect_clue', { clueId: 'clue_frost_in_oven' }).ok);
  assert.ok(g.act('story_reveal_well').ok);
  assert.ok(g.act('story_well_choose', { familiarId: ally }).ok);
  if (rescue) assert.ok(g.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_hedgehog' }).ok);
  return g;
}

test('Каждый из трёх спутников проходит четырёх стражей без фарма, подняв Огонь на добыче и сварив зелья дел', () => {
  let total = 0, groups = 0, idleDefeats = 0;
  for (const ally of story.well.choices) {
    const g = toGlade(ally, true);
    for (let i = 1; i <= 4; i++) {
      const meta = boss(i);
      if (i > 1) assert.ok(g.act('free_zone_familiar', { zoneId: meta.gladeId + '_b' }).ok);
      const prep = g.prepInfo(meta);
      assert.equal(prep.quickWin, false);
      assert.equal(prep.prize, CHAPTER_BATTLES[meta.gladeId].prize);
      assert.notEqual(prep.color, 'red');
      const cfg = g.combatCfg(meta);
      // Встречи с обходных дорожек проверяем, но в сохранение их добыча не попадает.
      for (const suffix of ['a', 'b', 'c']) {
        const zoneId = meta.gladeId + '_' + suffix;
        const zone = g.zoneDef(zoneId);
        for (const encounter of [...zone.groups, zone.veteran]) {
          const group = g.zoneGroupMeta(zoneId, encounter.id);
          const spec = g.engineSpecFor(group, { seed: 871, controlMode: 'interactive' });
          assert.ok(play(g.combatCfg(group), spec).victory, ally + ' / ' + encounter.id);
          groups++;
        }
      }
      let win;
      for (const seed of [7, 52013, 135701, 809277]) {
        const spec = g.engineSpecFor(meta, { seed, controlMode: 'interactive' });
        assert.equal(spec.waves.length, 2);
        win = play(cfg, spec);
        const label = ally + ' / ' + meta.guardId + ' / ' + seed;
        assert.ok(win.victory, label);
        assert.ok(win.stats.cards.some((c) => c.kind === 'wave'), label);
        assert.ok(win.stats.reactionsTriggered > 0, label);
        assert.equal(verifyCombatReplay(cfg, spec, win.actionsLog).digest, win.digest, label);
        total++;
        if (i === 4) {
          const idle = simulateCombat(cfg, { ...spec, controlMode: 'replay', actionsLog: [] });
          if (!idle.victory) idleDefeats++;
        }
      }
      const rewards = g.applyCombatOutcome(meta, win);
      assert.ok(g.itemQty('rune_dust') >= rewards.rune_dust);
      const task = content.noticeBoardCases.find((c) => c.glade === meta.gladeId);
      const mystery = [story.case, ...story.moreCases].find(c => c.id === task.id);
      for (const clueId of mystery.clues) if (clueId !== 'clue_frost_in_oven') assert.ok(g.act('collect_clue', { clueId }).ok);
      assert.ok(g.act('choose_suspect', { caseId: task.id, suspectId: mystery.suspects.find(s => s.correct).id }).correct);
      if (i === 2) assert.ok(g.act('lift_story_slab', { slabId: 'g2c_stone' }).ok);
      if (i === 4) assert.ok(g.act('mill_moral_choice', { choice: 'pact' }).ok);
      assert.ok(g.act('awaken_glade', { gladeId: meta.gladeId }).ok);
      if (i === 4) assert.ok(g.act('read_yasna_letter').ok);
      const potionId = task.requiresPotion;
      if (potionId) assert.ok(g.act('queue_potion', { potionId }).ok, potionId);
      assert.ok(g.act('complete_case', { caseId: task.id }).ok);
      if (i > 1 && i < 4) assert.ok(g.upgradePower('fire').ok);
    }
    assert.equal(g.powerLevel('fire'), 4);
  }
  console.log('  Групп кошмаров: ' + groups + '. Проверено боёв и повторов: ' + total + '. Поражений без заклинаний у Мельника: ' + idleDefeats + '/12.');
  assert.ok(idleDefeats >= 9);
});

test('Поляна 1: каждому спутнику доступны тактика без фарма и помощь Спорика. Без магии вдвоём не пройти', () => {
  const meta = boss(1);
  let tactics = 0, noSpells = 0, seenSpores = 0;
  for (const ally of story.well.choices) for (const rescue of [false, true]) {
    const g = toGlade(ally, rescue);
    assert.equal(g.hasIgnition, false);
    assert.equal(g.powerLevel('fire'), 2);
    const cfg = g.combatCfg(meta);
    assert.ok(!cfg.spells.spell_fire.burnSec);
    assert.equal(g.prepInfo(meta).quickWin, false);
    assert.equal(g.quickWin(meta).ok, false);
    assert.equal(cfg.reactions[0].id, 'spore_scorch');
    assert.equal(g.combatCfg(boss(2)).reactions, g.cfg.reactions);
    let cues = 0, blocked = 0, win, spec;
    for (const seed of [7, 52013, 135701, 809277, 1234, 1251357, 87695, 9331]) {
      spec = g.engineSpecFor(meta, { seed, controlMode: 'interactive' });
      win = play(cfg, spec, { observe(e) {
        const signal = gladeCue(e, 0);
        if (signal?.signal === 'heal' && signal.spell && signal.text.includes('Споры')) {
          assert.equal(e._findReaction(signal.spell, e.enemies[0]).reaction.id, 'spore_scorch');
          cues++;
        }
        if (signal?.signal === 'scorched') blocked++;
      } });
      assert.ok(win.victory, [ally, rescue, seed].join(' / '));
      assert.equal(verifyCombatReplay(cfg, spec, win.actionsLog).digest, win.digest);
      tactics++;
      if (!rescue) {
        const idle = simulateCombat(cfg, { ...spec, controlMode: 'replay', actionsLog: [] });
        assert.ok(!idle.victory);
        noSpells++;
      }
    }
    if (rescue) {
      assert.ok(cues && blocked, 'подсказка по настоящей метке и обратная связь о запрете лечения: ' + ally);
      seenSpores += cues;
    } else assert.equal(cues + blocked, 0);
    const rewards = g.applyCombatOutcome(meta, win);
    assert.ok(g.hasIgnition);
    assert.equal(rewards.baker_ember, 1);
    assert.equal(g.powerLevel('fire'), 2);
    assert.equal(g.powerUpgradeInfo('fire').technique.level, 10);
    assert.equal(g.combatCfg().spells.spell_fire.burnSec, 4);
    // Приём из победы не проникает в повтор только что завершённого боя.
    assert.equal(verifyCombatReplay(cfg, spec, win.actionsLog).digest, win.digest);
    const restored = fresh();
    restored.data = JSON.parse(JSON.stringify(g.data));
    delete restored.data.worldState.defeatedGuards.glade_1;
    assert.ok(restored.hasIgnition, 'старое сохранение помнит только освоенную поляну');
    assert.deepEqual(restored.applyCombatOutcome(meta, win), {});
    const next = g.zoneGroupMeta('glade_1_a', 'g1a_group_1');
    const e = new CombatEngine(g.combatCfg(next), g.engineSpecFor(next, { seed: 932, controlMode: 'interactive' }));
    e.queueAction({ type: 'spell', id: 'spell_fire', targetIdx: 0 });
    e.step();
    assert.ok(e.enemies[0].debuffs.burnSec > 3 && e.enemies[0].debuffs.burnDps > 0);
  }
  console.log(`  Тактика: ${tactics} побед и повторов. Без Огня и Спорика: ${noSpells} поражения. Окно для спор: ${seenSpores} тиков.`);
});

test('Шесть необязательных групп: из показанной добычи Огонь III, можно победить без точного выбора момента и без ежа', () => {
  const g = toGlade('fam_snow_ermine', false);
  const meta = boss(1);
  const before = g.squadPower;
  const slow = (everySec) => (seed) => {
    const spec = g.engineSpecFor(meta, { seed, controlMode: 'interactive' });
    const cfg = g.combatCfg(meta);
    const r = play(cfg, spec, { everySec });
    assert.equal(verifyCombatReplay(cfg, spec, r.actionsLog).digest, r.digest);
    return r.victory;
  };
  const seeds = [7, 52013, 135701, 809277, 1234, 1251357, 87695, 9331];
  const weak = [3, 4].map((interval) => seeds.filter(slow(interval)).length);
  let count = 0;
  for (const id of ['glade_1_a', 'glade_1_b']) {
    const zone = g.zoneDef(id);
    for (const group of [...zone.groups, zone.veteran]) {
      if (count === 6) break;
      const m = g.zoneGroupMeta(id, group.id);
      const old = JSON.stringify(g.data);
      const prep = g.prepInfo(m);
      assert.equal(JSON.stringify(g.data), old);
      assert.equal(prep.enemies.reduce((n, foe) => n + foe.count, 0), m.enemies.length);
      const r = play(g.combatCfg(m), g.engineSpecFor(m, { seed: 1234, controlMode: 'interactive' }));
      assert.ok(r.victory);
      assert.deepEqual(g.applyCombatOutcome(m, r), prep.loot);
      count++;
    }
  }
  assert.equal(count, 6);
  assert.ok(g.upgradePower('fire').ok);
  assert.ok(g.squadPower > before);
  assert.equal(g.powerLevel('fire'), 3);
  assert.ok(!g.hasIgnition && !g.combatCfg().spells.spell_fire.burnSec);
  const strong = [3, 4].map((interval) => seeds.filter(slow(interval)).length);
  for (const [i, interval] of [3, 4].entries()) {
    console.log(`  Огонь раз в ${interval} с, без Спорика и Чар: ${weak[i]} → ${strong[i]} побед из ${seeds.length}`);
    assert.ok(strong[i] > seeds.length / 2 && strong[i] > weak[i]);
  }
  assert.equal(strong[0], seeds.length);
});
