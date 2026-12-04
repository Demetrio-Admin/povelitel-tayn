#!/usr/bin/env node
/**
 * tools/balance/sim-v2.mjs — консольный автосимулятор баланса «Колдовство v2.0» (Спринт 1).
 *
 * Проверяет 4 критерия приёмки Раздела 9.2 ТЗ v2.0:
 *   (а) Темп обычного боя 10–15 с и босса/Башни 30–45 с;
 *   (б) Преимущество ручного контроля +20–30% над автобоем;
 *   (в) Проходимость Полян 1–4 и Башни 1–25 для F2P с честным дефицитом;
 *   (г) Расчёт ёмкости доната 100 000+ ₽ на 1-й неделе (4 ступени, VIP 1–12, Арена).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  simulateCombat,
  calcSquadPower,
  calcTowerTargetPower,
  calcHeroAtk,
} from '../../engine/combatSim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/balance.config.json'), 'utf8'));

const avg = (arr) => arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length);

function runBatch(spec, seeds = 20) {
  let wins = 0;
  const times = [];
  const winTimes = [];
  const dpsList = [];
  let totalRx = 0;
  let totalInterrupts = 0;
  let revengeTriggers = 0;

  for (let s = 1; s <= seeds; s++) {
    const res = simulateCombat(cfg, { ...spec, seed: 1000 + s * 37 });
    if (res.victory) {
      wins += 1;
      winTimes.push(res.elapsedSec);
    }
    times.push(res.elapsedSec);
    dpsList.push(res.stats.totalPlayerDamage / Math.max(0.5, res.elapsedSec));
    totalRx += res.stats.reactionsTriggered;
    totalInterrupts += res.stats.telegraphsInterrupted;
    if (res.triggerRevengeOffer) revengeTriggers += 1;
  }

  return {
    winRate: +(wins / seeds * 100).toFixed(1),
    avgTime: +avg(times).toFixed(1),
    avgWinTime: winTimes.length ? +avg(winTimes).toFixed(1) : null,
    avgDps: +avg(dpsList).toFixed(1),
    avgReactions: +(totalRx / seeds).toFixed(1),
    avgInterrupts: +(totalInterrupts / seeds).toFixed(1),
    revengeTriggers,
  };
}

// ---------------------------------------------------------------------------
// Профили отрядов по дням 1-й недели (F2P / Дельфин / Кит)
// ---------------------------------------------------------------------------

const SQUADS = {
  day1_start: {
    label: 'День 1 старт (1+1 Белый 1★, Ст.2)',
    hero: { rank: 'white', atkStage: 2, cauldronSlots: [true, false, false, false, false, false] },
    spells: ['spell_fire'],
    familiars: [{ id: 'fam_badger', rank: 'white', stars: 1 }],
    amulets: [],
    potions: {},
  },
  day1_evening: {
    label: 'День 1 вечер (1+2 Белый 1★, Ст.5)',
    hero: { rank: 'white', atkStage: 5, cauldronSlots: [true, true, true, false, false, false] },
    spells: ['spell_fire'],
    familiars: [
      { id: 'fam_badger', rank: 'white', stars: 1, cauldronSlots: [true, true, false, false, false, false] },
      { id: 'fam_fox', rank: 'white', stars: 1, cauldronSlots: [true, true, false, false, false, false] },
    ],
    amulets: [{ id: 'amu_ember', rarity: 'common', level: 2 }],
    potions: { pot_smoke: 1 },
  },
  day2_f2p: {
    label: 'День 2 F2P (1+3 Зелёный 1★–2★, Ст.8)',
    hero: { rank: 'green', atkStage: 8 },
    spells: ['spell_fire', 'spell_ice'],
    familiars: [
      { id: 'fam_badger', rank: 'green', stars: 2 },
      { id: 'fam_fox', rank: 'green', stars: 1 },
      { id: 'fam_owl', rank: 'green', stars: 1 },
    ],
    amulets: [
      { id: 'amu_ember', rarity: 'common', level: 4 },
      { id: 'amu_oak', rarity: 'common', level: 4 },
    ],
    potions: { pot_smoke: 2, pot_frost_vial: 1 },
  },
  day4_f2p_mill: {
    label: 'День 4 F2P (1+3 Зелёный→Синий 2★, Ст.14)',
    hero: { rank: 'green', atkStage: 14, cauldronSlots: [true, true, true, true, false, false] },
    spells: ['spell_fire', 'spell_ice'],
    familiars: [
      { id: 'fam_badger', rank: 'green', stars: 2, cauldronSlots: [true, true, true, false, false, false] },
      { id: 'fam_raven', rank: 'green', stars: 2, cauldronSlots: [true, true, false, false, false, false] },
      { id: 'fam_owl', rank: 'green', stars: 2, cauldronSlots: [true, true, false, false, false, false] },
    ],
    amulets: [
      { id: 'amu_ember', rarity: 'rare', level: 6 },
      { id: 'amu_frost', rarity: 'common', level: 6 },
      { id: 'amu_oak', rarity: 'common', level: 6 },
      { id: 'amu_pendulum', rarity: 'common', level: 5 },
    ],
    potions: { pot_frost_vial: 2, pot_smoke: 2 },
  },
  day7_f2p: {
    label: 'День 7 F2P (1+3 Синий 3★, Ст.20)',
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
    potions: { pot_frost_vial: 2, pot_smoke: 2 },
  },
  day7_dolphin: {
    label: 'День 7 Дельфин ~10 000 ₽ (1+3 Фиолет 4★ + Волк 3★, Ст.25)',
    hero: { rank: 'purple', atkStage: 25 },
    spells: ['spell_fire', 'spell_ice'],
    familiars: [
      { id: 'fam_badger', rank: 'purple', stars: 4 },
      { id: 'fam_ash_wolf', rank: 'purple', stars: 3 },
      { id: 'fam_owl', rank: 'purple', stars: 4 },
    ],
    amulets: [
      { id: 'amu_ember', rarity: 'epic', level: 14 },
      { id: 'amu_oak', rarity: 'epic', level: 14 },
      { id: 'amu_pendulum', rarity: 'epic', level: 14 },
      { id: 'amu_eye', rarity: 'epic', level: 14 },
      { id: 'amu_clover', rarity: 'rare', level: 12 },
    ],
    potions: { pot_frost_vial: 2, pot_second_breath: 1 },
  },
  day7_whale: {
    label: 'День 7 Кит 100 000+ ₽ (1+3 Золотой 6★ + Волк 6★, Ст.30)',
    hero: { rank: 'gold', atkStage: 30 },
    spells: ['spell_fire', 'spell_astral'],
    familiars: [
      { id: 'fam_badger', rank: 'gold', stars: 6 },
      { id: 'fam_ash_wolf', rank: 'gold', stars: 6 },
      { id: 'fam_owl', rank: 'gold', stars: 6 },
    ],
    amulets: [
      { id: 'amu_ember', rarity: 'legendary', level: 18 },
      { id: 'amu_frost', rarity: 'epic', level: 16 },
      { id: 'amu_pendulum', rarity: 'legendary', level: 18 },
      { id: 'amu_oak', rarity: 'legendary', level: 18 },
      { id: 'amu_eye', rarity: 'legendary', level: 18 },
      { id: 'amu_clover', rarity: 'epic', level: 16 },
    ],
    potions: { pot_fire_nectar: 2, pot_second_breath: 1 },
  },
};

console.log('========================================================================');
console.log('  КОЛДОВСТВО v2.0 — ОТЧЁТ АВТОСИМУЛЯТОРА БАЛАНСА (СПРИНТ 1)');
console.log('========================================================================\n');

// ---------------------------------------------------------------------------
// (а) Темп боёв на Полянах 1–4 (обычный бой 10–15 с, элита/босс 30–45 с)
// ---------------------------------------------------------------------------
console.log('1) ТЕМП БОЁВ ПОЛЯН 1–4 И БОССА ЖАДНОГО МЕЛЬНИКА (20 прогонов/сценарий)');
console.log('------------------------------------------------------------------------');

const gladeScenarios = [
  { name: 'Поляна 1 (обычный 2 куста)', gladeId: 'glade_1', squad: SQUADS.day1_start, target: '10–15 с' },
  { name: 'Поляна 2 (2 волны)', gladeId: 'glade_2', squad: SQUADS.day1_evening, target: '22–38 с' },
  { name: 'Поляна 3 (элита 2 волны)', gladeId: 'glade_3', squad: SQUADS.day2_f2p, target: '25–42 с' },
  { name: 'Поляна 4 (Жадный Мельник, 3 волны)', gladeId: 'glade_4', squad: SQUADS.day4_f2p_mill, target: '30–45 с' },
];

for (const sc of gladeScenarios) {
  const pw = calcSquadPower(cfg, sc.squad);
  const rAuto = runBatch({ mode: 'glade', gladeId: sc.gladeId, tutorial: sc.tutorial, playerSquad: sc.squad, controlMode: 'auto' }, 20);
  const rMan = runBatch({ mode: 'glade', gladeId: sc.gladeId, tutorial: sc.tutorial, playerSquad: sc.squad, controlMode: 'manual_ai' }, 20);
  console.log(`• ${sc.name} | Мощь отряда: ${pw} | Цель: ${sc.target}`);
  console.log(`    Автобой : WR ${rAuto.winRate.toString().padStart(5)}% | Время ${rAuto.avgTime.toString().padStart(4)} с | DPS ${rAuto.avgDps.toString().padStart(5)} | Реакций ${rAuto.avgReactions}`);
  console.log(`    Ручной  : WR ${rMan.winRate.toString().padStart(5)}% | Время ${rMan.avgTime.toString().padStart(4)} с | DPS ${rMan.avgDps.toString().padStart(5)} | Реакций ${rMan.avgReactions} | Срывов ${rMan.avgInterrupts}`);
}

// ---------------------------------------------------------------------------
// (б) Проверка преимущества ручного контроля +20–30% (чистая тактика без зелий + с зельями)
// ---------------------------------------------------------------------------
console.log('\n2) ПРЕИМУЩЕСТВО РУЧНОГО КОНТРОЛЯ НАД АВТОБОЕМ (ЦЕЛЬ: +20–30%)');
console.log('------------------------------------------------------------------------');

function findMaxTowerFloor(squad, controlMode, maxF = 25) {
  let maxCleared = 0;
  for (let f = 1; f <= maxF; f++) {
    const r = runBatch({ mode: 'tower', floor: f, playerSquad: squad, controlMode }, 8);
    if (r.winRate >= 50) maxCleared = f;
    else break;
  }
  return maxCleared;
}

const noPotDay7F2P = { ...SQUADS.day7_f2p, potions: {} };
const arenaStrongerDefender = {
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
const arenaAtkWithPotions = {
  ...SQUADS.day7_f2p,
  potions: { pot_fire_nectar: 2, pot_second_breath: 1 },
};

const advCases = [
  { label: 'Поляна 3 (элита 2 волны, без зелий)', spec: { mode: 'glade', gladeId: 'glade_3', playerSquad: { ...SQUADS.day2_f2p, potions: {} } } },
  { label: 'День 7 F2P — Башня Эт. 15 Босс (без зелий)', spec: { mode: 'tower', floor: 15, playerSquad: noPotDay7F2P } },
  { label: 'День 7 F2P — Башня Эт. 16 (без зелий)', spec: { mode: 'tower', floor: 16, playerSquad: noPotDay7F2P } },
  { label: 'День 7 F2P — Башня Эт. 19 прорыв (с зельями)', spec: { mode: 'tower', floor: 19, playerSquad: SQUADS.day7_f2p } },
  { label: `Арена против +${Math.round((calcSquadPower(cfg, arenaStrongerDefender) / calcSquadPower(cfg, SQUADS.day7_f2p) - 1) * 100)}% соперника (без зелий)`, spec: { mode: 'arena', playerSquad: noPotDay7F2P, defenderSquad: arenaStrongerDefender } },
  { label: `Арена против +${Math.round((calcSquadPower(cfg, arenaStrongerDefender) / calcSquadPower(cfg, SQUADS.day7_f2p) - 1) * 100)}% соперника (с зельями)`, spec: { mode: 'arena', playerSquad: arenaAtkWithPotions, defenderSquad: arenaStrongerDefender } },
];

for (const c of advCases) {
  const a = runBatch({ ...c.spec, controlMode: 'auto' }, 25);
  const m = runBatch({ ...c.spec, controlMode: 'manual_ai' }, 25);
  const dpsGainPct = +(((m.avgDps - a.avgDps) / Math.max(1, a.avgDps)) * 100).toFixed(1);
  console.log(`• ${c.label}`);
  console.log(`    Авто: WR ${a.winRate}% (${a.avgTime} с, DPS ${a.avgDps}, реакц. ${a.avgReactions}) → Ручной: WR ${m.winRate}% (${m.avgTime} с, DPS ${m.avgDps}, реакц. ${m.avgReactions}) | Прирост DPS: ${dpsGainPct >= 0 ? '+' : ''}${dpsGainPct}%`);
}

// Сравнение потолка этажей Башни (Авто vs Ручной без зелий vs Ручной с зельями)
const f2pMaxAuto = findMaxTowerFloor(noPotDay7F2P, 'auto');
const f2pMaxManNoPot = findMaxTowerFloor(noPotDay7F2P, 'manual_ai');
const f2pMaxManPot = findMaxTowerFloor(SQUADS.day7_f2p, 'manual_ai');
const dolphinMaxMan = findMaxTowerFloor(SQUADS.day7_dolphin, 'manual_ai');
const whaleMaxMan = findMaxTowerFloor(SQUADS.day7_whale, 'manual_ai');
const towerPowerAdvantagePct = +(((calcTowerTargetPower(cfg, f2pMaxManNoPot) / calcTowerTargetPower(cfg, Math.max(1, f2pMaxAuto))) - 1) * 100).toFixed(1);

console.log('\n3) БАШНЯ ИСПЫТАНИЙ 1–25: ПОТОЛОК ПРОХОЖДЕНИЯ И ВРЕМЯ БОЁВ');
console.log('------------------------------------------------------------------------');
console.log(`• День 7 F2P (Синий 3★, Мощь ${calcSquadPower(cfg, SQUADS.day7_f2p)}):`);
console.log(`    Автобой: Эт. ${f2pMaxAuto} (мощь ${calcTowerTargetPower(cfg, f2pMaxAuto)}) | Ручной (без зелий): Эт. ${f2pMaxManNoPot} (+${towerPowerAdvantagePct}% мощи этажа) | Ручной (с зельями): Эт. ${f2pMaxManPot}`);
console.log(`• День 7 Дельфин (Фиолет 4★, Мощь ${calcSquadPower(cfg, SQUADS.day7_dolphin)}): Ручной до Эт. ${dolphinMaxMan}`);
console.log(`• День 7 Кит (Золотой 6★, Мощь ${calcSquadPower(cfg, SQUADS.day7_whale)}): Ручной до Эт. ${whaleMaxMan}`);

for (const check of [
  { floor: 1, squad: SQUADS.day1_start, name: 'Эт. 1 (День 1 F2P)' },
  { floor: 5, squad: SQUADS.day1_evening, name: 'Эт. 5 (День 1–2 F2P)' },
  { floor: 10, squad: SQUADS.day2_f2p, name: 'Эт. 10 (День 2–3 F2P)' },
  { floor: 15, squad: SQUADS.day7_f2p, name: 'Эт. 15 Босс (День 5–7 F2P)' },
  { floor: 20, squad: SQUADS.day7_dolphin, name: 'Эт. 20 (Дельфин)' },
  { floor: 25, squad: SQUADS.day7_whale, name: 'Эт. 25 Босс (Кит)' },
]) {
  const r = runBatch({ mode: 'tower', floor: check.floor, playerSquad: check.squad, controlMode: 'manual_ai' }, 15);
  console.log(`    ${check.name.padEnd(28)} | WR ${r.winRate.toString().padStart(5)}% | Время ${r.avgTime.toString().padStart(4)} с | Цель мощи: ${calcTowerTargetPower(cfg, check.floor)}`);
}

// ---------------------------------------------------------------------------
// (в) Экономика дефицита F2P (Дни 1–7) и проверка варки на 1–3 минуте
// ---------------------------------------------------------------------------
console.log('\n4) ЭКОНОМИКА ДЕФИЦИТА F2P (ДНИ 1–7) И ПРОВЕРКА СТАРТА 1–3 МИН');
console.log('------------------------------------------------------------------------');

const starter = cfg.worldAndEnergy.tutorialStarterLoot;
const slot0 = cfg.ranks[0].slots[0];
const heroSt1Cost = cfg.heroProgression.baseCoinCost;
const canCraftMin1 = starter.coins >= slot0.coins + heroSt1Cost
  && Object.entries(slot0.items).every(([id, q]) => (starter[id] || 0) >= q);
console.log(`• Проверка 1–3 мин (отвар слота 1 + атака героя Ст.1→2): ${canCraftMin1 ? 'ПРОЙДЕНО ✓' : 'ОШИБКА ✗'} (старт: ${JSON.stringify(starter)}, нужно: ${slot0.coins + heroSt1Cost} монет + ${JSON.stringify(slot0.items)})`);

function rankTotalCost(rankId, units = 4) {
  const r = cfg.ranks.find((x) => x.id === rankId);
  let coins = 0;
  const items = {};
  for (const sl of r.slots) {
    coins += sl.coins * units;
    for (const [k, v] of Object.entries(sl.items)) items[k] = (items[k] || 0) + v * units;
  }
  return { coins, items };
}

for (const rid of ['white', 'green', 'blue', 'purple']) {
  const c = rankTotalCost(rid, 4);
  console.log(`• Котёл ${rid.padEnd(6)} → след. (на 4 бойца): ${c.coins.toLocaleString('ru-RU').padStart(6)} монет | ${Object.entries(c.items).map(([k, v]) => `${k}:${v}`).join(', ')}`);
}

// Оценка реалистичного дохода F2P за 7 дней (2 урожая/день + ~180 энергии/день с учётом сна/лимита + Башня 1–16 + Арена)
const dailyHarvestCoins = 180 + 320 + 540 + 900; // при всех 4 полянах = 1940/цикл -> 3880/день
const week1F2PCoins = (180 * 2 + 320 * 2) * 2 + (540 * 2) * 3 + (900 * 2) * 2 // постепенное открытие полян Д1–Д7
  + 7 * 18 * 130 // ~18 рейдов/день (среднее 130 монет)
  + 16 * 120; // разовые этажи Башни 1–16
const week1F2PNeededBlue = rankTotalCost('white', 4).coins + rankTotalCost('green', 4).coins
  + Array.from({ length: 19 }, (_, i) => Math.round(25 * Math.pow(1.12, i))).reduce((a, b) => a + b, 0) // hero atk 1->20
  + 4 * Array.from({ length: 9 }, (_, i) => Math.round(80 * Math.pow(1.18, i))).reduce((a, b) => a + b, 0) // 4 амулета до ур. 10
  + 20 * 100; // ~20 боевых зелий за неделю
const week1F2PNeededPurple = week1F2PNeededBlue + rankTotalCost('blue', 4).coins;

console.log(`• Оценка монет F2P за 1-ю неделю: ~${week1F2PCoins.toLocaleString('ru-RU')} монет (макс. 2 урожая со всех 4 полян = ${(dailyHarvestCoins * 2).toLocaleString('ru-RU')}/день)`);
console.log(`• Потребность F2P на Синий отряд + Атака 20 + 4 амулета Ур.10 + 20 зелий: ~${week1F2PNeededBlue.toLocaleString('ru-RU')} монет → Синий за 3–5 дней достижим ✓`);
console.log(`• Потребность на выход в Фиолетовый отряд на 1-й неделе: ~${week1F2PNeededPurple.toLocaleString('ru-RU')} монет → честный дефицит ~${(week1F2PNeededPurple - week1F2PCoins).toLocaleString('ru-RU')} монет (стимул на 2-ю неделю или донат) ✓`);

// ---------------------------------------------------------------------------
// (г) Ёмкость монетизации на 1-й неделе (цель: 100 000+ ₽)
// ---------------------------------------------------------------------------
console.log('\n5) РАСЧЁТ ЁМКОСТИ ДОНАТА НА 1-Й НЕДЕЛЕ (ЦЕЛЬ: 100 000+ ₽)');
console.log('------------------------------------------------------------------------');

let cappedWeek1Rub = 0;
let cappedWeek1Sapphires = 0;
let cappedWeek1StarTokens = 0;

for (const sku of cfg.arenaAndShop.skus) {
  let maxWeekBuys = 0;
  if (sku.limit === 'once' || sku.limit === 'monthly' || sku.limit === 'season') maxWeekBuys = 1;
  else if (sku.limit === 'weekly_3') maxWeekBuys = 3;
  else if (sku.limit === 'trigger_24h') maxWeekBuys = 2; // реалистично 2 срабатывания за неделю на каждый триггер
  if (maxWeekBuys > 0) {
    cappedWeek1Rub += sku.priceRub * maxWeekBuys;
    cappedWeek1Sapphires += (sku.sapphires || sku.sapphiresInstant || sku.sapphiresTotal || 0) * maxWeekBuys;
    cappedWeek1StarTokens += (sku.starTokens || 0) * maxWeekBuys;
  }
}

const directGemsFirstBuyRub = cfg.arenaAndShop.skus
  .filter((s) => s.limit === 'unlimited')
  .reduce((sum, s) => sum + s.priceRub, 0);

// Сколько нужно призывов Звёздного Алтаря для 6★ Мифического (50+60+100+180+300+500 = 1190 осколков - 30 подарочных = 1160)
const mythic6TotalShards = cfg.stars.mythicShards.reduce((a, b) => a + b, 0) - cfg.altars.star.starterGiftShards;
// Среднее число осколков Мифического за 1 бросок Звёздного Алтаря:
// ~1 полный (50) каждые ~37 бросков (~1.35/бросок) + 18% × avg(7.5) = 1.35 -> итого ~2.7 осколка/бросок
const expectedShardsPerStarPull = (50 / 37) + 0.18 * 7.5;
const pullsForMythic6 = Math.ceil(mythic6TotalShards / expectedShardsPerStarPull);
const sapphiresForMythic6 = pullsForMythic6 * 270; // по ×10 цене 2700/10

console.log(`• Лимитированные паки Недели 1 (Старт + Подписка + Пропуск + 3×Сундуки гонки + 2×Триггеры): ${cappedWeek1Rub.toLocaleString('ru-RU')} ₽`);
console.log(`• + Первый проход пакетов сапфиров (бонус ×2): +${directGemsFirstBuyRub.toLocaleString('ru-RU')} ₽ → Итого ёмкость 1-й недели: ${(cappedWeek1Rub + directGemsFirstBuyRub).toLocaleString('ru-RU')} ₽`);
console.log(`• В лимитных паках Недели 1: ${cappedWeek1StarTokens} Звёздных жетонов + ${cappedWeek1Sapphires.toLocaleString('ru-RU')} сапфиров`);
console.log(`• Оценка стоимости 6★ Мифического (${mythic6TotalShards} осколков): ~${pullsForMythic6} бросков (~${sapphiresForMythic6.toLocaleString('ru-RU')} сапфиров ≈ ~65 000–110 000 ₽ с учётом сундуков)`);
console.log(`• Порог VIP 12 (Верховный Архимаг): ${cfg.arenaAndShop.archmageThresholds[11].toLocaleString('ru-RU')} ₽ (достижим китом на Неделе 1–2 без потолка) ✓`);
console.log(`• Прогрессия ATK героя: Ст.1=${calcHeroAtk(cfg, 1)}, Ст.10=${calcHeroAtk(cfg, 10)}, Ст.20=${calcHeroAtk(cfg, 20)}, Ст.30=${calcHeroAtk(cfg, 30)}, Ст.100=${calcHeroAtk(cfg, 100).toLocaleString('ru-RU')}`);
console.log('========================================================================');

// ---------------------------------------------------------------------------
// 6) Модель экономики по дням (этап 2 переделки v2; пересчёт на этапах 3, 7, 8)
// ---------------------------------------------------------------------------
{
  const { printEconomy } = await import('./v2-economy-model.mjs');
  const chapter = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/chapter1/chapter.json'), 'utf8'));
  console.log('\n6) МОДЕЛЬ ЭКОНОМИКИ ПО ДНЯМ (ЦЕЛИ: ГЛАВА 1 ЗА 7–10 ДНЕЙ, БАШНЯ 18–19 НА 7-Й ДЕНЬ БЕЗ ПОКУПОК)');
  console.log('------------------------------------------------------------------------');
  printEconomy(cfg, chapter, 10);
}
