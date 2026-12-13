#!/usr/bin/env node
/** Проверка боевого маршрута без покупок, заданного уровня, ручной выдачи побед и опыта. */
import assert from 'node:assert/strict';
import { BUD_FIRE, startEncounter, replayEncounter } from '../src/next/combat/firstGladeEngine.js';
import { GameStateStore } from '../src/next/game/GameState.js';
import { gladeCue, firstGladeDefeat } from '../src/next/combat/gladeCue.js';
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
function play(cfg, spec, { everySec = 0, back = true, skipFirst = false, observe } = {}) {
  const e = startEncounter(cfg, spec);
  let missed = false;
  for (let tick = 0; !e.finished && tick < 1200; tick++) {
    if (e.pendingCard) {
      const c = e.pendingCard;
      const choice = c.kind === 'wave' && ((spec.firstGlade && back) || e.enemies.some((u) => u.id === 'enemy_wisp')) ? 'focus_back' :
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
      const target = tag || (spec.firstGlade && back && foes.find(u => u.row === 'back')) || foes.find((u) => u.id === 'enemy_wisp') || foes[0];
      if (skipFirst && e.openBud && !missed) missed = e.openBud.traitTimers.healing < 0.6;
      else if (e.openBud && e.playerSparks) e.queueAction({ type: 'spell', id: BUD_FIRE, targetIdx: e.openBud.slotIdx });
      else if (e.charms >= cfg.charms.max) e.queueAction({ type: 'charms' });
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

function toGlade() {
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
  assert.deepEqual(g.data.squadSlots, ['fam_badger']);
  assert.equal(g.data.squadFamiliarCap, 1);
  return g;
}

function earn(g, id, observe) {
  const meta = g.zoneGroupMeta('glade_1_' + id[2], id);
  const old = JSON.stringify(g.data);
  const preview = g.prepInfo(meta);
  assert.equal(JSON.stringify(g.data), old);
  assert.equal(preview.enemies.reduce((n, foe) => n + foe.count, 0), meta.enemies.length);
  assert.equal(preview.quickWin, false);
  const veteran = meta.tier === 'veteran';
  assert.deepEqual(preview.loot, { xp: veteran ? 50 : 30, coins: veteran ? 40 : 20, rune_dust: 1 });
  const spec = g.engineSpecFor(meta, { seed: 871, controlMode: 'interactive' });
  const cfg = g.combatCfg(meta);
  const r = play(cfg, spec, { observe });
  assert.ok(r.victory);
  assert.equal(replayEncounter(cfg, spec, r.actionsLog).digest, r.digest);
  assert.deepEqual(g.applyCombatOutcome(meta, r), preview.loot);
  const after = JSON.stringify(g.data);
  assert.deepEqual(g.applyCombatOutcome(meta, r), {});
  assert.equal(JSON.stringify(g.data), after);
  return r;
}

function equip(g) {
  assert.ok(g.act('harvest_zone_node', { zoneId: 'glade_1_a', nodeId: 'g1a_herb_1' }).ok);
  assert.ok(g.act('brew_slot', { unitId: 'fam_badger', slotIdx: 0 }).ok);
}

test('Варианты Колодца после второй поляны: 4 стража, 14 групп на каждой поляне и повторы', () => {
  let total = 0, groups = 0, idleDefeats = 0;
  for (const ally of story.well.choices) {
    const g = toGlade();
    earn(g, 'g1a_group_2');
    equip(g);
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
        assert.equal(replayEncounter(cfg, spec, win.actionsLog).digest, win.digest, label);
        total++;
        if (i === 4) {
          const idle = replayEncounter(cfg, spec, []);
          if (!idle.victory) idleDefeats++;
        }
      }
      const rewards = g.applyCombatOutcome(meta, win);
      if (i === 1) assert.ok(g.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_hedgehog' }).ok);
      if (i === 2) {
        assert.ok(g.act('story_reveal_well').ok);
        assert.ok(g.act('story_well_choose', { familiarId: ally }).ok);
        if (!g.data.squadSlots.includes(ally)) {
          // Ключевой выбор позднего набора: оставляем Барсука на передней линии.
          if (g.data.squadSlots.includes('fam_fox')) g.toggleSquadFamiliar('fam_fox');
          g.toggleSquadFamiliar(ally);
        }
      }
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

test('Зелёный бутон: точное окно, одна искра, запрет повторного каста, действенная подсказка и повтор без Спорика', () => {
  const g = toGlade();
  const meta = g.zoneGroupMeta('glade_1_a', 'g1a_group_2');
  const spec = g.engineSpecFor(meta, { seed: 871, controlMode: 'interactive' });
  const cfg = g.combatCfg(meta);
  const e = startEncounter(cfg, spec);
  const sparks = e.playerSparks;
  assert.equal(e.castHeroSpell('player', BUD_FIRE, 0), false);
  assert.equal(e.playerSparks, sparks);
  while (!e.openBud && !e.finished && !e.pendingCard) e.step();
  assert.ok(e.openBud);
  assert.equal(e.castHeroSpell('player', BUD_FIRE, 1), false);
  const before = e.playerSparks;
  assert.equal(e.castHeroSpell('player', BUD_FIRE, 0), true);
  assert.ok(!e.openBud);
  assert.equal(e.castHeroSpell('player', BUD_FIRE, 0), false);
  assert.equal(e.playerSparks, before - 1);
  assert.equal(e.stats.budsBurned, 1);
  assert.equal(gladeCue(e, 0).signal, 'scorched');

  let cues = 0, blocked = 0;
  const r = earn(g, 'g1a_group_2', engine => {
    const cue = gladeCue(engine, 0);
    if (cue?.signal === 'heal') {
      assert.ok(engine.openBud && engine.openBud.traitTimers.healing <= 3.00001);
      cues++;
    }
    if (cue?.signal === 'scorched') blocked++;
  });
  assert.ok(cues && blocked && r.stats.budsBurned >= 1);
  assert.equal(r.stats.budsHealed, 0);
  assert.ok(g.storyFlag('budLesson'));
  assert.ok(!g.hasIgnition && !g.combatCfg().spells.spell_fire.burnSec);
  assert.equal(g.quickWin(meta).ok, false);
  const m = boss(1);
  const loss = play(g.combatCfg(m), g.engineSpecFor(m, { seed: 72917, controlMode: 'interactive' }), { everySec: 0.1 });
  assert.ok(!loss.victory && loss.stats.budsHealed > 0);
  assert.match(firstGladeDefeat(g, loss, m), /бутон.*Моховая подушка.*монеты ×10/);
  assert.equal(g.applyCombatOutcome(m, loss), null);
  assert.ok(!g.hasIgnition);
  equip(g);
  assert.match(firstGladeDefeat(g, loss, m), /опыта/);
});

test('Поляна 1: обычная игра, одна ошибка, подготовка и спам на одинаковых 100 семенах', () => {
  const g = toGlade();
  const meta = boss(1);
  earn(g, 'g1a_group_2');
  assert.equal(g.quickWin(meta).ok, false);
  assert.equal(g.prepInfo(meta).quickWin, false);
  assert.ok(!g.hasIgnition && !g.data.units.fam_hedgehog.unlocked);
  const sample = (label) => {
    const cfg = g.combatCfg(meta);
    const wins = { idle: 0, spam: 0, miss: 0, front: 0, tactics: 0 };
    let elapsed = 0, mage = 0, spells = 0;
    for (let i = 0; i < 100; i++) {
      const spec = g.engineSpecFor(meta, { seed: 72917 + 7919 * i, controlMode: 'interactive' });
      assert.deepEqual(spec.playerSquad.familiars.map(f => f.id), ['fam_badger']);
      const rs = {
        idle: replayEncounter(cfg, spec, []),
        spam: play(cfg, spec, { everySec: 0.1, back: false }),
        miss: play(cfg, spec, { skipFirst: true, back: false }),
        front: play(cfg, spec, { back: false }),
        tactics: play(cfg, spec),
      };
      for (const [style, r] of Object.entries(rs)) {
        if (r.victory) wins[style]++;
        if (style === 'tactics' || i < 3) assert.equal(replayEncounter(cfg, spec, r.actionsLog).digest, r.digest, style + '/' + i);
      }
      const r = rs.tactics;
      elapsed += r.elapsedSec;
      mage += r.stats.mageDamage / r.stats.totalPlayerDamage;
      spells += r.stats.magicDamage / r.stats.totalPlayerDamage;
    }
    console.log('  ' + label + ':', wins, Math.round(elapsed / 100) + ' c, маг ' + Math.round(mage) + '%, ручная магия ' + Math.round(spells) + '%');
    assert.equal(wins.idle, 0);
    assert.ok(wins.spam <= 20);
    assert.ok(mage >= 70 && spells >= 35 && elapsed > 3500 && elapsed < 9000);
    return wins;
  };
  const raw = sample('Огонь II');
  equip(g);
  const prepared = sample('Огонь II + Моховая подушка');
  assert.ok(raw.tactics > raw.front && raw.tactics >= 60 && raw.miss < raw.front);
  assert.ok(prepared.miss > raw.miss && prepared.front > raw.front);
  // Пять обычных стычек, включая урок, и две с матёрыми. Ни ожидания возрождения, ни выданной вручную добычи.
  for (const id of ['g1a_group_1', 'g1a_group_3', 'g1a_veteran', 'g1b_group_1', 'g1b_group_2', 'g1b_veteran']) earn(g, id);
  assert.equal(g.heroLevel, 3);
  assert.ok(g.upgradePower('fire').ok);
  assert.equal(g.powerLevel('fire'), 3);
  assert.ok(!g.hasIgnition);
  const strong = sample('Огонь III + Моховая подушка');
  assert.ok(strong.miss >= 60 && strong.miss >= raw.miss + 30);
  assert.ok(strong.tactics >= 90);
});

test('Огонь II: «Поджог» даёт победа, а не повышение уровня. Пыль стража и 80 опыта выдаются один раз', () => {
  const g = toGlade();
  const meta = boss(1);
  earn(g, 'g1a_group_2');
  const cfg = g.combatCfg(meta);
  const spec = g.engineSpecFor(meta, { seed: 72917, controlMode: 'interactive' });
  const win = play(cfg, spec);
  assert.ok(win.victory && win.stats.budsBurned > 0);
  const rewards = g.applyCombatOutcome(meta, win);
  assert.equal(rewards.xp, 80);
  assert.equal(rewards.rune_dust, THORN_DUST);
  assert.equal(rewards.baker_ember, 1);
  assert.equal(g.powerLevel('fire'), 2);
  assert.equal(g.powerUpgradeInfo('fire').technique.level, 10);
  assert.equal(g.combatCfg().spells.spell_fire.burnSec, 4);
  assert.equal(replayEncounter(cfg, spec, win.actionsLog).digest, win.digest);
  const restored = fresh();
  restored.data = JSON.parse(JSON.stringify(g.data));
  delete restored.data.worldState.defeatedGuards.glade_1;
  assert.ok(restored.hasIgnition, 'старое сохранение помнит только освоенную поляну');
  assert.deepEqual(restored.applyCombatOutcome(meta, win), {});
  const next = g.zoneGroupMeta('glade_1_a', 'g1a_group_1');
  const e = startEncounter(g.combatCfg(next), g.engineSpecFor(next, { seed: 932, controlMode: 'interactive' }));
  e.queueAction({ type: 'spell', id: 'spell_fire', targetIdx: 0 });
  e.step();
  assert.ok(e.enemies[0].debuffs.burnSec > 3 && e.enemies[0].debuffs.burnDps > 0);
});
