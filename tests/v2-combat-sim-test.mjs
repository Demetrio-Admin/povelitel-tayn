#!/usr/bin/env node
/**
 * tests/v2-combat-sim-test.mjs — контрактные и детерминированные тесты ядра v2.0 (Спринт 1).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CombatEngine,
  simulateCombat,
  verifyCombatReplay,
  calcHeroAtk,
  calcSquadPower,
  calcTowerTargetPower,
} from '../engine/combatSim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/balance.config.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/assets.manifest.json'), 'utf8'));

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log('Тесты engine/combatSim.js и config/balance.config.json (v2.0):');

// 1. Детерминизм и серверная верификация replay
test('Детерминизм и битовая идентичность verifyCombatReplay (PvE босс)', () => {
  const spec = {
    mode: 'glade',
    gladeId: 'glade_4',
    seed: 424242,
    controlMode: 'manual_ai',
    playerSquad: {
      hero: { rank: 'green', atkStage: 14 },
      spells: ['spell_fire', 'spell_ice'],
      familiars: [
        { id: 'fam_badger', rank: 'green', stars: 2 },
        { id: 'fam_raven', rank: 'green', stars: 2 },
        { id: 'fam_owl', rank: 'green', stars: 2 },
      ],
      amulets: [{ id: 'amu_ember', rarity: 'rare', level: 6 }],
      potions: { pot_frost_vial: 2, pot_smoke: 2 },
    },
  };
  const live = simulateCombat(cfg, spec);
  assert.equal(live.victory, true);
  assert.ok(live.actionsLog.length > 0, 'Лог действий не пуст');

  const replayed = verifyCombatReplay(cfg, spec, live.actionsLog);
  assert.equal(replayed.digest, live.digest, 'Дайджест серверного повтора обязан совпадать');
  assert.equal(replayed.elapsedSec, live.elapsedSec);
  assert.equal(replayed.stats.totalPlayerDamage, live.stats.totalPlayerDamage);
  assert.equal(replayed.stats.reactionsTriggered, live.stats.reactionsTriggered);

  const tampered = verifyCombatReplay(cfg, spec, live.actionsLog.slice(0, 1));
  assert.notEqual(tampered.digest, live.digest, 'Подмена лога меняет дайджест');
});

// 2. Все 6 стихийных реакций
test('Все 6 стихийных реакций срабатывают и снимают метку', () => {
  const cases = [
    { tag: 'frost', spell: 'spell_fire', expected: 'armor_shatter' },
    { tag: 'heat', spell: 'spell_fire', expected: 'flare_burst' },
    { tag: 'heat', spell: 'spell_ice', expected: 'steam_blind' },
    { tag: 'spores', spell: 'spell_fire', expected: 'spore_scorch' },
    { tag: 'lunar_mark', spell: 'spell_astral', expected: 'veil_strip' },
    { tag: 'knockdown', spell: 'spell_whirlwind', expected: 'finishing_blow' },
  ];

  for (const c of cases) {
    const eng = new CombatEngine(cfg, {
      mode: 'glade',
      gladeId: 'glade_1',
      seed: 7,
      controlMode: 'interactive',
      playerSquad: {
        hero: { rank: 'blue', atkStage: 15 },
        spells: [c.spell],
        familiars: [],
        amulets: [],
        potions: {},
      },
    });
    eng.playerSparks = 4;
    eng.enemies[0].hp = 5000;
    eng.enemies[0].maxHp = 5000;
    eng.enemies[0].shield = 200;
    eng._applyTag(eng.enemies[0], c.tag, 5.0);
    assert.equal(eng.castHeroSpell('player', c.spell, 0), true);
    assert.equal(eng.stats.reactionCounts[c.expected], 1, `Ожидалась реакция ${c.expected}`);
    assert.equal(eng.enemies[0].tags[c.tag], undefined, 'Метка должна сняться после реакции');
    if (c.expected === 'veil_strip') {
      assert.equal(eng.enemies[0].shield, 0, 'Сорвать покров снимает щит');
    }
    if (c.expected === 'steam_blind') {
      assert.equal(eng.enemies[0].blindNextAttack, true, 'Клубы пара ослепляют следующую атаку');
    }
    if (c.expected === 'armor_shatter') {
      assert.ok(eng.enemies[0].debuffs.defReducePct >= 0.5, 'Треск брони снижает DEF');
    }
  }
});

// 3. Все 6 боевых зелий и лимиты за бой
test('Все 6 боевых зелий работают и соблюдают limitPerBattle', () => {
  const eng = new CombatEngine(cfg, {
    mode: 'glade',
    gladeId: 'glade_4',
    seed: 9,
    controlMode: 'interactive',
    playerSquad: {
      hero: { rank: 'blue', atkStage: 15 },
      spells: ['spell_fire', 'spell_ice'],
      familiars: [{ id: 'fam_badger', rank: 'blue', stars: 2 }],
      amulets: [],
      potions: {
        pot_smoke: 5,
        pot_fury_spark: 5,
        pot_lunar_water: 5,
        pot_frost_vial: 5,
        pot_fire_nectar: 5,
        pot_second_breath: 5,
      },
    },
  });

  // pot_smoke: 2 раза можно, 3-й запрещён (limit=2)
  assert.equal(eng.usePotion('pot_smoke'), true);
  assert.ok(eng.playerDodgeSec >= 3.0);
  assert.equal(eng.usePotion('pot_smoke'), true);
  assert.equal(eng.usePotion('pot_smoke'), false, 'Лимит 2/бой для Дымовой склянки');

  // pot_fury_spark: +2 искры
  eng.playerSparks = 1;
  assert.equal(eng.usePotion('pot_fury_spark'), true);
  assert.equal(eng.playerSparks, 3);

  // pot_lunar_water: снимает щиты
  eng.enemies[0].shield = 500;
  assert.equal(eng.usePotion('pot_lunar_water'), true);
  assert.equal(eng.enemies[0].shield, 0);

  // pot_frost_vial: сбивает телеграф + вешает frost
  eng.enemies[0].telegraphRemaining = 1.5;
  assert.equal(eng.usePotion('pot_frost_vial', 0), true);
  assert.equal(eng.enemies[0].telegraphRemaining, 0);
  assert.ok(eng.enemies[0].tags.frost?.remaining > 0);

  // pot_fire_nectar: вешает heat на всех
  assert.equal(eng.usePotion('pot_fire_nectar'), true);
  assert.ok(eng.enemies.every((e) => e.tags.heat?.remaining > 0));

  // pot_second_breath: бессмертие 1 HP и лимит 1/бой
  assert.equal(eng.usePotion('pot_second_breath'), true);
  assert.equal(eng.usePotion('pot_second_breath'), false, 'Лимит 1/бой для Второго Дыхания');
  eng._applyRawHpLoss(eng.players[0], 999999);
  assert.equal(eng.players[0].hp, 1, 'Эликсир Второго Дыхания не даёт упасть ниже 1 HP');
  assert.equal(eng.players[0].alive, true);
});

// 4. Мифические фамильяры (Пепельный Волк возрождение + Зеркальная Рысь кража щита/отражение)
test('Мифические фамильяры: возрождение Пепельного Волка и зеркальный щит Рыси', () => {
  const eng = new CombatEngine(cfg, {
    mode: 'arena',
    seed: 123,
    controlMode: 'interactive',
    playerSquad: {
      hero: { rank: 'purple', atkStage: 20 },
      spells: ['spell_fire', 'spell_astral'],
      familiars: [
        { id: 'fam_ash_wolf', rank: 'purple', stars: 5 },
        { id: 'fam_mirror_lynx', rank: 'purple', stars: 5 },
      ],
      amulets: [],
      potions: {},
    },
    defenderSquad: {
      hero: { rank: 'purple', atkStage: 20 },
      spells: ['spell_fire'],
      familiars: [{ id: 'fam_badger', rank: 'purple', stars: 3 }],
      amulets: [],
      potions: {},
    },
  });

  // 5★ Зеркальная Рысь на Арене ставит стартовый зеркальный щит
  assert.ok(eng.playerMirrorWard > 0, '5★ Рысь даёт стартовый зеркальный барьер на Арене');

  // Возрождение Пепельного Волка (1 раз за бой)
  const wolf = eng.players.find((u) => u.id === 'fam_ash_wolf');
  eng._applyRawHpLoss(wolf, 999999);
  assert.equal(wolf.alive, true, 'Пепельный Волк должен восстать из пепла');
  assert.equal(wolf.revivedUsed, true);
  assert.ok(wolf.hp > 0);
  // Второй раз не возрождается
  eng._applyRawHpLoss(wolf, 999999);
  assert.equal(wolf.alive, false);
});

// 5. Арена: атакующий с зельями пробивает более сильного защитника (+25% мощи), а автобой проигрывает
test('Арена: ручное нападение с зельями побеждает +25% защитника, автобой проигрывает', () => {
  const atk = {
    hero: { rank: 'blue', atkStage: 20, cauldronSlots: [true, true, false, false, false, false] },
    spells: ['spell_fire', 'spell_ice'],
    familiars: [
      { id: 'fam_badger', rank: 'blue', stars: 3 },
      { id: 'fam_fox', rank: 'blue', stars: 3 },
      { id: 'fam_owl', rank: 'blue', stars: 3 },
    ],
    amulets: [
      { id: 'amu_ember', rarity: 'rare', level: 10 },
      { id: 'amu_oak', rarity: 'rare', level: 10 },
      { id: 'amu_pendulum', rarity: 'rare', level: 10 },
      { id: 'amu_eye', rarity: 'rare', level: 10 },
    ],
    potions: { pot_fire_nectar: 2, pot_second_breath: 1 },
  };
  const def = {
    hero: { rank: 'blue', atkStage: 24, cauldronSlots: [true, true, true, true, true, false] },
    spells: ['spell_fire', 'spell_ice'],
    familiars: [
      { id: 'fam_badger', rank: 'blue', stars: 4 },
      { id: 'fam_fox', rank: 'blue', stars: 4 },
      { id: 'fam_owl', rank: 'blue', stars: 3 },
    ],
    amulets: [
      { id: 'amu_ember', rarity: 'epic', level: 11 },
      { id: 'amu_oak', rarity: 'epic', level: 11 },
      { id: 'amu_pendulum', rarity: 'rare', level: 11 },
      { id: 'amu_eye', rarity: 'rare', level: 11 },
    ],
    potions: {},
  };
  assert.ok(calcSquadPower(cfg, def) > calcSquadPower(cfg, atk) * 1.2);
  const resAuto = simulateCombat(cfg, { mode: 'arena', playerSquad: atk, defenderSquad: def, controlMode: 'auto', seed: 55 });
  const resMan = simulateCombat(cfg, { mode: 'arena', playerSquad: atk, defenderSquad: def, controlMode: 'manual_ai', seed: 55 });
  assert.equal(resAuto.victory, false, 'Автобой без зелий уступает +25% защитнику');
  assert.equal(resMan.victory, true, 'Ручное управление + зелья побеждают +25% защитника');
  assert.equal(verifyCombatReplay(cfg, { mode: 'arena', playerSquad: atk, defenderSquad: def, seed: 55 }, resMan.actionsLog).digest, resMan.digest);
});

// 6. Триггер оффера «Реванш» при поражении с <15% HP врага
test('Триггер оффера «Реванш» срабатывает при поражении с остатком HP врага < 15%', () => {
  const eng = new CombatEngine(cfg, {
    mode: 'glade',
    gladeId: 'glade_1',
    seed: 1,
    controlMode: 'interactive',
    playerSquad: { hero: { rank: 'white', atkStage: 1 }, spells: ['spell_fire'], familiars: [], amulets: [], potions: {} },
  });
  eng.enemies[0].hp = Math.round(eng.enemies[0].maxHp * 0.1);
  eng.enemies[1].hp = 0;
  eng.enemies[1].alive = false;
  eng.players[0].hp = 0;
  eng.players[0].alive = false;
  eng.finished = true;
  eng.victory = false;
  eng.finishReason = 'squad_wiped';
  const res = eng.getResult();
  assert.ok(res.remainingEnemyHpPct > 0 && res.remainingEnemyHpPct < 0.15);
  assert.equal(res.triggerRevengeOffer, true);
});

// 7. Консистентность balance.config.json и assets.manifest.json + старт 1–3 мин
test('Консистентность конфигов: формулы, старт 1–3 мин и ссылки на assets.manifest.json', () => {
  assert.equal(calcHeroAtk(cfg, 1), 20);
  assert.equal(calcHeroAtk(cfg, 10), 38);
  assert.equal(calcHeroAtk(cfg, 20), 79);
  assert.equal(calcHeroAtk(cfg, 30), 163);
  assert.equal(calcTowerTargetPower(cfg, 1), 120);
  assert.equal(calcTowerTargetPower(cfg, 25), 2255);

  // Проверка старта 1–3 мин (слот 1 Котла не требует ресурсов Поляны 2)
  const slot0 = cfg.ranks[0].slots[0];
  assert.equal(slot0.items.glow_mushroom, undefined);
  assert.equal(slot0.items.amber_resin, undefined);
  const starter = cfg.worldAndEnergy.tutorialStarterLoot;
  assert.ok(starter.coins >= slot0.coins + cfg.heroProgression.baseCoinCost);

  // Проверка ссылок на VFX эволюций и иконки зелий/амулетов в assets.manifest.json
  for (const evo of cfg.heroProgression.evolutions) {
    assert.ok(manifest.assets[evo.vfx], `Отсутствует VFX в манифесте: ${evo.vfx}`);
  }
  for (const pid of Object.keys(cfg.potions)) {
    assert.ok(manifest.assets[`icon_${pid}`], `Отсутствует иконка зелья в манифесте: icon_${pid}`);
  }
  for (const aid of Object.keys(cfg.amulets.catalog)) {
    assert.ok(manifest.assets[`icon_${aid}`], `Отсутствует иконка амулета в манифесте: icon_${aid}`);
  }
});

// 8. Интерактивный ввод queueAction (учебный бой) совпадает с verifyCombatReplay бит-в-бит
test('Интерактивный ввод queueAction (учебный бой) бит-в-бит совпадает с verifyCombatReplay', () => {
  const spec = {
    mode: 'glade',
    gladeId: 'glade_1',
    tutorial: true,
    seed: 777,
    controlMode: 'interactive',
    playerSquad: {
      hero: { rank: 'white', atkStage: 1 },
      spells: ['spell_fire'],
      familiars: [{ id: 'fam_badger', rank: 'white', stars: 1 }],
      amulets: [],
      potions: {},
    },
  };
  const eng = new CombatEngine(cfg, spec);
  while (!eng.finished) {
    if (Math.abs(eng.time - 2.0) < 0.05 || Math.abs(eng.time - 5.0) < 0.05) {
      eng.queueAction({ type: 'spell', id: 'spell_fire', targetIdx: 0 });
    }
    eng.step();
  }
  const live = eng.getResult();
  assert.equal(live.victory, true);
  assert.ok(live.stats.reactionsTriggered >= 1, 'В учебном бою должна сработать реакция Добивание');
  const replayed = verifyCombatReplay(cfg, spec, live.actionsLog);
  assert.equal(replayed.digest, live.digest, 'Интерактивный учебный бой обязан сходиться с verifyCombatReplay');
});

console.log(`\n✓ Все ${passed} тестов v2.0 пройдены успешно.`);
