#!/usr/bin/env node
/**
 * tools/balance/v2-economy-model.mjs — модель экономики v2 по дням (этап 2, пересчёт на этапах 3, 7, 8).
 *
 * Игрок день за днём: доход (этап 7: Охота за энергию, обход зон с группами кошмаров, задания дня,
 * просьбы жителей и каравай — вместо урожая по расписанию и рейдов; первые прохождения Башни), опыт за бои, траты на самое дешёвое улучшение (ячейка ранга или ступень атаки
 * героя), сюжет (следующая поляна — если отряд её проходит), потолок Башни настоящим боем.
 * Правила экономики из плана: рост виден, перекача нет (фамильяр ≤ герой, слабые враги дают 10%),
 * цены растут быстрее дохода. Цели: глава 1 за 7–10 дней, Башня 18–19 на 7-й день без покупок.
 *
 * Запуск: node tools/balance/v2-economy-model.mjs [--days 10] [--json]
 * Травы модель не считает: монеты — узкое место; травы проверяет раздел 4 sim-v2.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { simulateCombat, calcSquadPower } from '../../engine/combatSim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

const daily = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/daily.json'), 'utf8'));

export const PROFILES = {
  f2p: { label: 'Без покупок', huntsPerDay: 18, zoneFightsPerDay: 10, bonusCoinsPerDay: 0, famLevelLag: 2, extraStars: 0, wolf: false, },
  payer: { label: 'Платящий ~3 000 ₽/нед.', huntsPerDay: 30, zoneFightsPerDay: 10, bonusCoinsPerDay: 2500, famLevelLag: 0, extraStars: 1, wolf: true },
};

/** Монеты «дел дня» после Поляны 1: задания, сундук, просьбы жителей, каравай. */
function dailyChoresCoins() {
  const tasks = daily.tasks.pool.slice(0, daily.tasks.perDay).reduce((a, t) => a + (t.reward.coins || 0), 0);
  const req = daily.requests.pool.reduce((a, r) => a + (r.reward.coins || 0), 0) / daily.requests.pool.length * daily.requests.perDay;
  return Math.round(tasks + req + (daily.karavai.reward.coins || 0));
}

function xpToNext(cfg, level) {
  return Math.round(cfg.levels.xpBase * Math.pow(Math.max(1, level), cfg.levels.xpExponent));
}
function combatXp(cfg, heroLevel, enemyLevel, enemies) {
  const L = cfg.levels;
  let xp = (L.combatXpBase + L.combatXpPerEnemyLevel * enemyLevel) * enemies;
  if (heroLevel - enemyLevel >= L.weakEnemyLevelGap) xp *= L.weakEnemyXpPct;
  return Math.round(xp);
}

function winRate(cfg, spec, seeds = 4) {
  let w = 0;
  for (let s = 1; s <= seeds; s++) if (simulateCombat(cfg, { ...spec, seed: 500 + s * 31, controlMode: 'manual_ai', decisions: true }).victory) w += 1;
  return w / seeds;
}

export function runEconomyModel(cfg, chapter, profileId = 'f2p', days = 10) {
  const P = PROFILES[profileId];
  const glades = cfg.worldAndEnergy.glades;
  const rankIds = cfg.ranks.map((r) => r.id);
  const st = {
    coins: cfg.worldAndEnergy.tutorialStarterLoot.coins || 0,
    atkStage: 1,
    heroLevel: 1,
    heroXp: 0,
    mastered: 0,
    tower: 0,
    cap: 2, // спасение Барсука + первый призыв
    units: { hero: { ri: 0, filled: 0 }, fam_badger: { ri: 0, filled: 0 }, fam_hedgehog: { ri: 0, filled: 0 } },
  };
  const roster = ['fam_badger', 'fam_hedgehog'];
  const rows = [];

  const squad = (day) => {
    const stars = Math.min(6, 1 + Math.floor((day - 1) / 3) + P.extraStars);
    const famLevel = Math.max(1, st.heroLevel - P.famLevelLag);
    const ids = (P.wolf ? ['fam_ash_wolf', ...roster] : roster).slice(0, st.cap);
    for (const id of ids) st.units[id] ||= { ri: 0, filled: 0 };
    const u = (id) => ({ rank: rankIds[st.units[id].ri], cauldronSlots: Array.from({ length: 6 }, (_, i) => i < st.units[id].filled) });
    return {
      hero: { ...u('hero'), atkStage: st.atkStage, level: st.heroLevel },
      spells: ['spell_fire', 'spell_ice'],
      familiars: ids.map((id) => ({ id, ...u(id), stars: id === 'fam_ash_wolf' ? Math.max(3, stars) : stars, level: famLevel })),
      amulets: [],
      potions: {},
    };
  };

  const heroAtkCost = () => Math.round(cfg.heroProgression.baseCoinCost * Math.pow(cfg.heroProgression.coinCostGrowth, st.atkStage - 1));

  for (let day = 1; day <= days; day++) {
    // --- Доход дня (этап 7: Охота, обход зон, дела дня) ---
    const best = glades[Math.max(0, st.mastered - 1)];
    const ch = chapter.glades[Math.min(st.mastered, chapter.glades.length - 1)];
    const enemyLevel = ch.levels[1];
    const hunts = st.mastered ? P.huntsPerDay : 0;
    const huntCoins = hunts * (daily.hunt.glades[best.id]?.coins || 0);
    // Группа зоны: 20 + 8·ур.·2 кошмара (zones.resolveZoneGroup); уровень — середина текущей поляны
    const zoneLvl = Math.round((ch.levels[0] + ch.levels[1]) / 2);
    const zoneCoins = P.zoneFightsPerDay * (20 + 8 * zoneLvl * 2);
    const chores = st.mastered ? dailyChoresCoins() : 0;
    const income = huntCoins + zoneCoins + chores + P.bonusCoinsPerDay;
    st.coins += income;

    // --- Опыт: Охота, обход зон и сюжетные бои; уровень кошмаров — верх текущей поляны главы ---
    const fights = hunts + P.zoneFightsPerDay + 6;
    for (let f = 0; f < fights; f++) {
      st.heroXp += combatXp(cfg, st.heroLevel, enemyLevel, 2);
      while (st.heroXp >= xpToNext(cfg, st.heroLevel)) { st.heroXp -= xpToNext(cfg, st.heroLevel); st.heroLevel += 1; }
    }

    // --- Траты: всегда самое дешёвое улучшение ---
    let spent = 0;
    let nextCost = 0;
    for (;;) {
      const options = [{ kind: 'atk', cost: heroAtkCost() }];
      for (const [id, u] of Object.entries(st.units)) {
        if (id !== 'hero' && !squad(day).familiars.some((f) => f.id === id)) continue;
        const r = cfg.ranks[u.ri];
        if (!r.slots.length) continue;
        if (u.filled >= 6) { u.ri += 1; u.filled = 0; continue; }
        options.push({ kind: 'slot', id, cost: r.slots[u.filled].coins });
      }
      options.sort((a, b) => a.cost - b.cost);
      const o = options[0];
      nextCost = o.cost;
      if (st.coins < o.cost) break;
      st.coins -= o.cost;
      spent += o.cost;
      if (o.kind === 'atk') st.atkStage += 1;
      else st.units[o.id].filled += 1;
    }

    // --- Сюжет: следующая поляна (не больше одной за день), если стража проходим ---
    const sq = squad(day);
    if (st.mastered < glades.length) {
      const g = glades[st.mastered];
      const chg = chapter.glades[st.mastered];
      const wr = winRate(cfg, { mode: 'glade', gladeId: g.id, playerSquad: sq, enemyLevel: chg.levels[1], guardLevel: chg.guard.level });
      if (wr >= 0.5) {
        st.mastered += 1;
        const fam = g.unlocksFamiliar;
        if (fam && !roster.includes(fam)) roster.push(fam);
        if (g.squadFamiliarCap) st.cap = Math.max(st.cap, g.squadFamiliarCap);
      }
    }

    // --- Башня: потолок настоящим боем, первые прохождения дают монеты ---
    let f = st.tower;
    while (f < (cfg.tower.maxFloor || 40) && winRate(cfg, { mode: 'tower', floor: f + 1, playerSquad: squad(day) }) >= 0.5) {
      f += 1;
      st.coins += Math.round(cfg.tower.floorRewardBase.coins * (1 + (Math.min(f, 40) - 1) * 0.15) + Math.max(0, f - 40) * 20);
    }
    st.tower = f;

    rows.push({
      day,
      income,
      spent,
      nextCost,
      costToIncome: +(nextCost / Math.max(1, income)).toFixed(3),
      heroLevel: st.heroLevel,
      famLevel: Math.max(1, st.heroLevel - P.famLevelLag),
      atkStage: st.atkStage,
      rank: rankIds[Math.min(...Object.values(st.units).map((u) => u.ri))],
      power: calcSquadPower(cfg, squad(day)),
      glades: st.mastered,
      tower: st.tower,
    });
  }
  const chapterDay = rows.find((r) => r.glades >= glades.length)?.day ?? null;
  return { profile: profileId, label: P.label, rows, chapterDay, towerDay7: rows[6]?.tower ?? null };
}

/** Проверки правил экономики плана. */
export function checkEconomyRules(model) {
  const r = model.rows;
  const grows = r.every((x, i) => i === 0 || x.power >= r[i - 1].power);
  const tail = r.slice(3);
  const costsOutpace = tail.length < 2 || tail[tail.length - 1].costToIncome >= tail[0].costToIncome;
  const noOverLevel = r.every((x) => x.famLevel <= x.heroLevel);
  return { grows, costsOutpace, noOverLevel };
}

export function printEconomy(cfg, chapter, days = 10) {
  const out = {};
  for (const pid of Object.keys(PROFILES)) {
    const m = runEconomyModel(cfg, chapter, pid, days);
    out[pid] = m;
    console.log(`• ${m.label}: глава 1 — ${m.chapterDay ? `день ${m.chapterDay}` : `не пройдена за ${days} дн.`}, Башня на 7-й день — этаж ${m.towerDay7}`);
    console.log('    день | доход  | ур.героя | ур.фам | атака | ранг     | мощь  | поляны | Башня | цена/доход');
    for (const x of m.rows) {
      console.log(`    ${String(x.day).padStart(4)} | ${String(x.income).padStart(6)} | ${String(x.heroLevel).padStart(8)} | ${String(x.famLevel).padStart(6)} | ${String(x.atkStage).padStart(5)} | ${x.rank.padEnd(8)} | ${String(x.power).padStart(5)} | ${String(x.glades).padStart(6)} | ${String(x.tower).padStart(5)} | ${x.costToIncome}`);
    }
    const ok = checkEconomyRules(m);
    console.log(`    рост виден: ${ok.grows ? '✓' : '✗'} • цены обгоняют доход: ${ok.costsOutpace ? '✓' : '✗'} • фамильяр ≤ герой: ${ok.noOverLevel ? '✓' : '✗'}`);
  }
  const f = out.f2p;
  const chapterOk = f.chapterDay != null && f.chapterDay >= 7 && f.chapterDay <= 10;
  const towerOk = f.towerDay7 >= 18 && f.towerDay7 <= 19;
  console.log(`  Цели плана: глава 1 за 7–10 дней ${chapterOk ? '✓' : '✗'} (день ${f.chapterDay ?? '—'}); Башня 18–19 на 7-й день ${towerOk ? '✓' : '✗'} (этаж ${f.towerDay7})`);
  return { ...out, chapterOk, towerOk };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/balance.config.json'), 'utf8'));
  const chapter = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/chapter1/chapter.json'), 'utf8'));
  const di = process.argv.indexOf('--days');
  const days = di > 0 ? Number(process.argv[di + 1]) : 10;
  console.log('МОДЕЛЬ ЭКОНОМИКИ v2 ПО ДНЯМ');
  const r = printEconomy(cfg, chapter, days);
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 1));
}
