#!/usr/bin/env node
/**
 * tests/next-powers-test.mjs — новая версия, этап 3: пять сил, Взгляд, быстрая мана.
 * Одна сила — один уровень на мир и бой: уровень не выше героини, прокачка за рунную пыль и монеты, каждые 5 уровней —
 * приём сразу в бою (движок) и в мире. Слотов нет — в бою все открытые силы. Мост отряд ↔ мир, мана 100 + 5 за уровень,
 * 10 в минуту в мире и 100 дома, сюжетные преграды бесплатны. Старое сохранение получает силы.
 */
import assert from 'node:assert/strict';
import { GameStateStore } from '../src/next/game/GameState.js';
import { migrateSave, SAVE_VERSION } from '../src/next/game/save.js';
import { createInitialState } from '../src/next/game/initialState.js';
import { GameState } from '../src/next/state/GameState.js';
import { POWERS, POWER_ORDER, SIGHT, powerUpgradeCost, powerOfSpell, powerOfWorld, spellLevelMult } from '../src/next/config/powers.js';
import { manaMaxFor, VITALS } from '../src/next/config/balance.hero.js';
import { bindPowers } from '../src/next/game/powersBridge.js';
import { encounterMeta } from '../src/next/combat/worldCombat.js';
import { advanceVitals, worldRuleMana, worldRuleMinLevel } from '../src/next/cloud/playerModel.js';
import { INTERACTIVES } from '../src/next/config/world.layout.js';
import { sightKind, sightLine } from '../src/next/systems/sight.js';
import { ABILITY_ORDER } from '../src/next/systems/AbilitySystem.js';
import { statsFor } from '../src/next/systems/abilityStats.js';
import { CombatEngine, simulateCombat, verifyCombatReplay } from '../engine/combatSim.js';
import baseBalance from '../config/balance.config.json' with { type: 'json' };

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`); };
function memStorage() { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
const fresh = () => { const gs = new GameStateStore(); gs.init(null, { reset: true }); return gs; };
const rich = (gs, level = 30) => { gs.data.heroLevel = level; gs.data.coins = 1e6; gs.addItem('rune_dust', 1e4); return gs; };
const setPower = (gs, id, level) => { gs.unlockPower(id); gs.data.powers[id] = level; gs._syncPowerSpells(); };

/** Бой с решениями против группы стражей; движок с числами сил этого отряда. */
function engineFor(gs, seed = 11) {
  const meta = encounterMeta('forest_guardian', 'test_spawn');
  const spec = gs.engineSpecFor(meta, { seed, controlMode: 'interactive' });
  const e = new CombatEngine(gs.combatCfg(), spec);
  e.playerSparks = e.cfg.combat.maxSparks;
  return { e, spec };
}
const foesAlive = (e) => e.enemies.filter((u) => u.alive);
/** Свежая волна из трёх врагов: щиты сняты, теги пусты, HP полное — чтобы видеть ровно эффект заклинания. */
function cleanWave(e) {
  for (const u of e.enemies) { u.shield = 0; u.tags = {}; u.hp = u.maxHp; u.stunSec = 0; u.freezeSec = 0; }
}

console.log('=== Новая версия, этап 3: силы, Взгляд, мана ===');

test('Пять сил по порядку; Огонь есть с начала, остальные даёт сюжет', () => {
  assert.deepEqual(POWER_ORDER, ['fire', 'telekinesis', 'ice', 'whirlwind', 'astral']);
  const gs = fresh();
  assert.deepEqual(gs.openPowers, ['fire']);
  assert.equal(gs.powerLevel('fire'), 1);
  assert.deepEqual(gs.combatSpellIds, ['spell_fire']);
  assert.deepEqual(gs.data.unlockedSpells, ['spell_fire'], 'поля прототипа следуют за силами');
  for (const id of POWER_ORDER) {
    assert.equal(POWERS[id].techniques.length, 5, `${id}: пять приёмов`);
    assert.deepEqual(POWERS[id].techniques.map((t) => t.level), [1, 5, 10, 15, 20]);
    assert.equal(powerOfSpell(POWERS[id].spell), id);
    assert.equal(powerOfWorld(POWERS[id].world), id);
    assert.ok(gs.cfg.spells[POWERS[id].spell], `${id}: заклинание есть в числах новой версии`);
  }
  // мир называет силы так же и в том же порядке (Астрал в мире — исторически 'seal')
  assert.deepEqual(ABILITY_ORDER, POWER_ORDER.map((id) => POWERS[id].world));
});

test('Сюжет даёт силу один раз; слотов нет — в бою все открытые силы', () => {
  const gs = fresh();
  assert.ok(gs.unlockPower('ice').ok);
  assert.equal(gs.unlockPower('ice').reason, 'already');
  gs.unlockPower('telekinesis');
  gs.unlockPower('whirlwind');
  gs.unlockPower('astral');
  assert.deepEqual(gs.combatSpellIds, ['spell_fire', 'spell_telekinesis', 'spell_ice', 'spell_whirlwind', 'spell_astral']);
  const { e } = engineFor(gs);
  assert.deepEqual(e.playerSpells, gs.combatSpellIds, 'движок берёт все пять');
  assert.equal(gs.squadSpec.spells.length, 5);
});

test('Прокачка: цена растёт, уровень не выше героини, деньги списываются', () => {
  assert.deepEqual(powerUpgradeCost(1), { rune_dust: 4, coins: 60 });
  assert.deepEqual(powerUpgradeCost(9), { rune_dust: 20, coins: 540 });
  const gs = fresh();
  assert.equal(gs.powerUpgradeInfo('fire').reason, 'hero_level', 'на 1-м уровне героини сила 1 — потолок');
  assert.equal(gs.powerUpgradeInfo('ice').reason, 'locked');
  gs.data.heroLevel = 3;
  assert.equal(gs.powerUpgradeInfo('fire').reason, 'rune_dust');
  gs.addItem('rune_dust', 4);
  assert.equal(gs.powerUpgradeInfo('fire').reason, 'coins');
  gs.data.coins = 100;
  assert.ok(gs.canUpgradeAnyPower);
  const r = gs.act('power_upgrade', { power: 'fire' });
  assert.ok(r.ok);
  assert.equal(gs.powerLevel('fire'), 2);
  assert.equal(gs.data.coins, 40);
  assert.equal(gs.itemQty('rune_dust'), 0);
  rich(gs, 3);
  assert.ok(gs.act('power_upgrade', { power: 'fire' }).ok);
  assert.equal(gs.act('power_upgrade', { power: 'fire' }).reason, 'hero_level', 'выше героини нельзя');
  assert.equal(gs.powerLevel('fire'), 3);
});

test('Каждые 5 уровней — приём; прокачка его называет, Книга отмечает', () => {
  const gs = rich(fresh(), 12);
  let technique = null;
  for (let i = 1; i < 5; i++) technique = gs.act('power_upgrade', { power: 'fire' }).technique;
  assert.equal(gs.powerLevel('fire'), 5);
  assert.equal(technique?.name, 'Поджог');
  assert.equal(gs.combatCfg().spells.spell_fire.burnSec, 4);
  for (let i = 5; i < 10; i++) gs.act('power_upgrade', { power: 'fire' });
  const fire = gs.combatCfg().spells.spell_fire;
  assert.equal(fire.target, 'all');
  assert.equal(fire.splashMult, 0.5);
  assert.equal(fire.skillMult, +(baseBalance.spells.spell_fire.skillMult * spellLevelMult(10)).toFixed(3), '+6% за уровень');
  assert.equal(gs.data.heroAtkStage, 10, 'удар героини растёт с лучшей силой');
  assert.equal(gs.cfg.spells.spell_fire.target, 'single', 'общие числа не меняются');
});

test('Приёмы работают в бою: огненный шар, двойной бросок, ледяной щит, сбить с ног, сквозь броню', () => {
  // Огонь 10: удар по всем, соседям — вполсилы, и поджог
  let gs = rich(fresh());
  setPower(gs, 'fire', 10);
  let { e } = engineFor(gs);
  cleanWave(e);
  assert.ok(foesAlive(e).length >= 2, 'в волне несколько врагов');
  const hp0 = e.enemies.map((u) => u.hp);
  assert.ok(e.castHeroSpell('player', 'spell_fire', 0));
  const lost = e.enemies.map((u, i) => hp0[i] - u.hp);
  assert.ok(lost.every((d) => d > 0), 'задеты все');
  assert.ok(lost.slice(1).every((d) => d < lost[0]), 'соседям меньше');
  assert.ok(e.enemies.every((u) => !u.alive || u.debuffs.burnSec >= 4), 'все горят');

  // Телекинез 5: камни летят в двоих, сбивают с ног и срывают замах
  gs = rich(fresh());
  setPower(gs, 'telekinesis', 5);
  ({ e } = engineFor(gs));
  cleanWave(e);
  const before = e.enemies.map((u) => u.hp);
  assert.ok(e.castHeroSpell('player', 'spell_telekinesis', 0));
  const hit = e.enemies.filter((u, i) => u.hp < before[i]);
  assert.equal(hit.length, Math.min(2, e.enemies.length));
  assert.ok(hit.every((u) => !u.alive || u.stunSec >= 1));

  // Лёд 10: щит всему отряду
  gs = rich(fresh());
  setPower(gs, 'ice', 10);
  ({ e } = engineFor(gs));
  cleanWave(e);
  const shields0 = e.players.map((u) => u.shield);
  assert.ok(e.castHeroSpell('player', 'spell_ice', 0));
  assert.ok(e.players.every((u, i) => !u.alive || u.shield > shields0[i]), 'ледяной щит');

  // Вихрь 1: бьёт передний ряд и сбивает с ног
  gs = rich(fresh());
  setPower(gs, 'whirlwind', 1);
  ({ e } = engineFor(gs));
  cleanWave(e);
  assert.ok(e.castHeroSpell('player', 'spell_whirlwind', 0));
  assert.ok(e.enemies.some((u) => u.stunSec >= 0.8), 'кто-то сбит с ног');

  // Астрал 20: защита не действует совсем — урон больше, чем на 1-м уровне с тем же ростом
  const dmgAt = (level) => {
    const g = rich(fresh());
    setPower(g, 'astral', level);
    const { e: en } = engineFor(g, 5);
    cleanWave(en);
    for (const u of en.enemies) u.def = 400;
    const h = en.enemies[0].hp;
    en.castHeroSpell('player', 'spell_astral', 0);
    return (h - en.enemies[0].hp) / spellLevelMult(level);
  };
  assert.ok(dmgAt(20) > dmgAt(1) * 1.5, 'Полная луна пробивает броню');
});

test('Бой с прокачанными силами повторяется точь-в-точь (проверка сервером)', () => {
  const gs = rich(fresh());
  for (const id of POWER_ORDER) setPower(gs, id, 20);
  const meta = encounterMeta('forest_guardian', 'test_spawn');
  const spec = gs.engineSpecFor(meta, { seed: 4242, controlMode: 'auto' });
  const cfg = gs.combatCfg();
  const a = simulateCombat(cfg, spec);
  const b = simulateCombat(cfg, spec);
  assert.equal(a.digest, b.digest);
  const v = verifyCombatReplay(cfg, spec, a.actionsLog);
  assert.equal(v.digest, a.digest);
});

test('Прототип и сервер combat-v2 не меняются: два заклинания и прежние числа', () => {
  const gs = fresh();
  gs.unlockPower('ice'); gs.unlockPower('whirlwind'); gs.unlockPower('astral');
  const spec = gs.engineSpecFor(encounterMeta('forest_guardian', 'x'), { seed: 3, controlMode: 'interactive' });
  const e = new CombatEngine(baseBalance, spec);
  assert.equal(e.playerSpells.length, 2, 'в прототипе по-прежнему 2 слота');
  assert.equal(baseBalance.spells.spell_telekinesis, undefined);
  assert.equal(baseBalance.combat.maxHeroSpells, undefined);
});

test('Старое сохранение: открытые заклинания становятся силами, ступень удара — уровнем Огня', () => {
  const base = createInitialState();
  const v1 = { ...base, saveVersion: 1, powers: undefined, unlockedSpells: ['spell_fire', 'spell_ice'], heroAtkStage: 4, heroLevel: 3 };
  const m = migrateSave(v1, base);
  assert.deepEqual(m.powers, { fire: 3, ice: 1 }, 'ступень 4 при героине 3 → Огонь 3');
  assert.equal(m.saveVersion, SAVE_VERSION);
  const gs = new GameStateStore();
  gs.init(null, { reset: true });
  gs.data = m;
  gs._syncPowerSpells();
  assert.deepEqual(gs.combatSpellIds, ['spell_fire', 'spell_ice']);
});

test('Мост: один уровень героини и одни силы в мире и в бою', () => {
  const gs = fresh();
  const world = new GameState(memStorage());
  let changes = 0;
  const off = bindPowers(gs, world, { onChange: () => { changes += 1; } });
  assert.equal(world.data.heroLevel, 1);
  assert.ok(world.isUnlocked('fire') && world.abilityLevel('fire') === 1);
  // отряд → мир
  gs.unlockPower('ice');
  assert.ok(world.isUnlocked('ice'));
  rich(gs, 12);
  gs.act('power_upgrade', { power: 'ice' });
  assert.equal(world.abilityLevel('ice'), 2);
  assert.equal(world.data.heroLevel, 12);
  assert.ok(changes > 0, 'HUD мира обновляется');
  // мир → отряд: сюжет мира открывает силу, опыт мира идёт героине
  world.unlockAbility('whirlwind');
  world.save();
  assert.equal(gs.powerLevel('whirlwind'), 1);
  const xp0 = gs.data.heroXp;
  world.data.heroXP += 40;
  world.save();
  assert.equal(gs.data.heroXp, xp0 + 40);
  // Астрал в мире — 'seal'
  gs.unlockPower('astral');
  assert.ok(world.isUnlocked('seal'));
  off();
});

test('Мана: 100 + 5 за уровень; новый уровень наполняет её сразу; 10 в минуту в мире, 100 дома', () => {
  assert.equal(manaMaxFor(1), 100);
  assert.equal(manaMaxFor(11), 150);
  assert.equal(Math.round(VITALS.manaRegenWorld * 60), 10);
  assert.equal(Math.round(VITALS.manaRegenHouse * 60), 100);
  const gs = fresh();
  const world = new GameState(memStorage());
  bindPowers(gs, world);
  world.data.mana = 7;
  gs.addHeroXp(1e5);
  assert.ok(gs.heroLevel > 1);
  assert.equal(world.data.mana, manaMaxFor(gs.heroLevel), 'мана полная');
  assert.equal(world.heroStats().maxMana, manaMaxFor(gs.heroLevel));
  // сервер мира восстанавливает ману по своим часам
  const s = { level: 1, hp: 120, mana: 20, vitalsAt: 0, pos: { x: 99999, y: 99999 } };
  advanceVitals(s, 60_000);
  assert.ok(Math.abs(s.mana - 30) < 1e-6, `за минуту в мире +10 (стало ${s.mana})`);
});

test('Сюжетные преграды бесплатны и поддаются силе любого уровня; необязательные — по цене', () => {
  const magic = INTERACTIVES.filter((o) => ['telekinesis', 'fire', 'ice'].includes(o.kind));
  const storyOnes = magic.filter((o) => o.doneEvent || o.destroyEvent || o.openEvent || o.opensPath || o.requiresEvent);
  assert.ok(storyOnes.length > 5);
  for (const o of storyOnes) {
    assert.equal(worldRuleMana(o.id), 0, `${o.id}: мана`);
    assert.equal(worldRuleMinLevel(o.id), 1, `${o.id}: уровень`);
  }
  // этап 7: необязательные преграды старого леса ушли вместе с ним; в крае главы 1 их место заняли загадки стихий участков
  const optional = magic.filter((o) => o.kind === 'fire' && !storyOnes.includes(o) && worldRuleMana(o.id) > 0);
  const zoneLocks = INTERACTIVES.filter((o) => o.kind === 'zone_lock');
  assert.ok(optional.length + zoneLocks.length >= 12, 'есть необязательные преграды: за ману или загадки участков');
  // тяжёлое необязательное — Телекинез 5 («Двойной бросок» поднимает тяжёлые глыбы)
  assert.equal(statsFor('telekinesis', 4).maxWeight, 'medium');
  assert.equal(statsFor('telekinesis', 5).maxWeight, 'heavy');
});

test('Взгляд: всегда есть и бесплатен; видит травы, тайники, следы и преграды; героиня говорит по-русски', () => {
  assert.equal(SIGHT.name, 'Взгляд');
  const obj = (kind, extra = {}) => ({ cfg: { kind }, sprite: { active: true, visible: true }, ...extra });
  assert.equal(sightKind(obj('gather')), 'herb');
  assert.equal(sightKind(obj('chest')), 'cache');
  assert.equal(sightKind(obj('inspect')), 'clue');
  assert.equal(sightKind(obj('fire', { ability: 'fire' })), 'magic');
  assert.equal(sightKind(obj('gather', { removed: true })), null);
  assert.equal(sightKind(obj('chest', { isDone: () => true })), null);
  assert.equal(sightLine({ herb: 2, cache: 1 }), 'Взгляд: рядом 2 травы и тайник.');
  assert.equal(sightLine({ herb: 5, clue: 1, magic: 2 }), 'Взгляд: рядом 5 трав, след и 2 преграды для силы.');
  assert.equal(sightLine({ cache: 21 }), 'Взгляд: рядом 21 тайник.');
  assert.match(sightLine({}), /ничего не прячется/);
});

console.log(`\n✓ Этап 3: ${passed} проверок`);
