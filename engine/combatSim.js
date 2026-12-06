/**
 * engine/combatSim.js — чистый детерминированный боевой движок «Колдовство v2.0».
 *
 * Без зависимостей от Phaser и DOM: исполняется одинаково в клиенте, Node-симуляторе
 * баланса (tools/balance/sim-v2.mjs) и Supabase Edge Functions.
 */

// ---------------------------------------------------------------------------
// Детерминированный ГСЧ (Mulberry32) и хеш результата для серверной проверки
// ---------------------------------------------------------------------------

export function createRng(seed = 1) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fnv1aHex(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// ---------------------------------------------------------------------------
// Расчёт статов, амулетов, Мощи и кривой Башни
// ---------------------------------------------------------------------------

export function calcHeroAtk(cfg, stage = 1) {
  const n = Math.max(1, Math.min(cfg.heroProgression.maxStage, Math.floor(stage)));
  return Math.round(cfg.heroProgression.baseAtk * Math.pow(cfg.heroProgression.atkGrowth, n - 1));
}

export function calcHeroEvolution(cfg, stage = 1) {
  const n = Math.max(1, Math.floor(stage));
  let active = cfg.heroProgression.evolutions[0];
  for (const evo of cfg.heroProgression.evolutions) {
    if (n >= evo.stage) active = evo;
  }
  return active;
}

export function getRankDef(cfg, rankId = 'white') {
  return cfg.ranks.find((r) => r.id === rankId) || cfg.ranks[0];
}

export function calcAmuletBonuses(cfg, amulets = []) {
  const out = {
    fireAndBurnDmgPct: 0,
    dmgVsFrostPct: 0,
    sparkRegenPct: 0,
    waveStartShieldPct: 0,
    tankHpPct: 0,
    heroBasicDmgPct: 0,
    heroCritPct: 0,
    allAttackDmgPct: 0,
    extraRaidDropChance: 0,
  };
  const seen = new Set();
  for (const amu of amulets || []) {
    if (!amu || !cfg.amulets.catalog[amu.id]) continue;
    if (!cfg.amulets.allowDuplicateArchetypes && seen.has(amu.id)) continue;
    seen.add(amu.id);
    const def = cfg.amulets.catalog[amu.id];
    const lvl = Math.max(1, Math.min(cfg.amulets.maxLevel, amu.level || 1));
    const rMult = cfg.amulets.rarityMultipliers[amu.rarity || 'common'] || 1.0;
    const primary = (def.basePct + (lvl - 1) * def.perLevelPct) * rMult;
    out[def.stat] = (out[def.stat] || 0) + primary;
    if (def.secondaryStat && def.secondaryBasePct != null) {
      const secondary = (def.secondaryBasePct + (lvl - 1) * (def.secondaryPerLevelPct || 0)) * rMult;
      out[def.secondaryStat] = (out[def.secondaryStat] || 0) + secondary;
    }
  }
  return out;
}

export function calcSquadAuras(cfg, squadSpec) {
  let teamStatAuraPct = 0;
  let teamAtkAuraPct = 0;
  let sparkRegenBonusPct = 0;

  for (const f of squadSpec.familiars || []) {
    const def = cfg.units[f.id];
    if (!def) continue;
    const stars = Math.max(1, Math.min(6, f.stars || 1));
    if (stars >= 6 && def.passives?.star6?.teamStatAuraPct) {
      teamStatAuraPct += def.passives.star6.teamStatAuraPct;
    }
    if (stars >= 3 && def.passives?.star3?.teamAtkAuraPct) {
      teamAtkAuraPct += def.passives.star3.teamAtkAuraPct;
    }
    if (stars >= 3 && def.passives?.star3?.sparkRegenSpeedPct) {
      sparkRegenBonusPct += def.passives.star3.sparkRegenSpeedPct;
    }
  }
  return { teamStatAuraPct, teamAtkAuraPct, sparkRegenBonusPct };
}

export function calcUnitStats(cfg, unitSpec, { amuletBonuses, squadAuras } = {}) {
  const isHero = unitSpec.id === 'hero';
  const def = cfg.units[unitSpec.id];
  if (!def) throw new Error(`Unknown unit id: ${unitSpec.id}`);

  const rankDef = getRankDef(cfg, unitSpec.rank || 'white');
  const rankMult = rankDef.statMult;
  const stars = isHero ? 1 : Math.max(1, Math.min(6, unitSpec.stars || 1));
  const starMult = isHero ? 1.0 : cfg.stars.statMultipliers[stars - 1];

  const baseAtk = isHero ? calcHeroAtk(cfg, unitSpec.atkStage || 1) : def.atk;
  const auraStatMult = 1 + (squadAuras?.teamStatAuraPct || 0);
  const auraAtkMult = 1 + (squadAuras?.teamAtkAuraPct || 0);

  let slotHp = 0;
  let slotAtk = 0;
  let slotDef = 0;
  let slotCrit = 0;
  let slotSpdPct = 0;
  let slotReactionPct = 0;
  let slotHealPct = 0;

  const filled = unitSpec.cauldronSlots || [];
  for (let i = 0; i < Math.min(filled.length, rankDef.slots.length); i++) {
    if (!filled[i]) continue;
    const b = rankDef.slots[i].bonus || {};
    slotHp += b.hp || 0;
    slotAtk += b.atk || 0;
    slotDef += b.def || 0;
    slotCrit += b.crit || 0;
    slotSpdPct += b.spdPct || 0;
    slotReactionPct += b.reactionPct || 0;
    slotHealPct += b.healPct || 0;
  }

  const evo = isHero ? calcHeroEvolution(cfg, unitSpec.atkStage || 1) : null;
  const tankHpMult = def.role === 'tank' ? 1 + (amuletBonuses?.tankHpPct || 0) : 1;

  // Уровень (этап 2): герой +3%/ур., фамильяр +4%/ур. Уровень 1 (и старые сохранения без уровня) = ×1.
  const lvl = Math.max(1, Math.floor(unitSpec.level || 1));
  const lvlPct = isHero ? cfg.levels?.heroStatPerLevelPct || 0 : cfg.levels?.familiarStatPerLevelPct || 0;
  const levelMult = 1 + lvlPct * (lvl - 1);

  // Новая версия, этап 10: постоянная прибавка (Оранжерея Ясны) — доли к здоровью, урону и защите. Без поля — ×1.
  const bonus = unitSpec.bonus || {};
  const bonusHp = 1 + Math.max(0, bonus.hpPct || 0);
  const bonusAtk = 1 + Math.max(0, bonus.atkPct || 0);
  const bonusDef = 1 + Math.max(0, bonus.defPct || 0);

  const hp = Math.round((def.hp * rankMult * starMult * levelMult + slotHp) * auraStatMult * tankHpMult * bonusHp);
  const atk = Math.round((baseAtk * rankMult * starMult * levelMult + slotAtk) * auraStatMult * auraAtkMult * bonusAtk);
  const armor = Math.round((def.def * rankMult * starMult * levelMult + slotDef) * auraStatMult * bonusDef);
  const spd = +(def.spd * (1 + slotSpdPct) * (evo ? evo.spdMult : 1)).toFixed(3);
  const crit = Math.min(0.85, +(def.crit + slotCrit + (isHero ? amuletBonuses?.heroCritPct || 0 : 0)).toFixed(4));

  return {
    id: unitSpec.id,
    name: def.name,
    isHero,
    role: def.role,
    row: def.row || (cfg.combat.frontlineRoles.includes(def.role) ? 'front' : 'back'),
    rank: rankDef.id,
    stars,
    level: lvl,
    atkStage: isHero ? unitSpec.atkStage || 1 : null,
    evo,
    hp,
    maxHp: hp,
    atk,
    def: armor,
    spd,
    crit,
    reactionBonusPct: slotReactionPct,
    healBonusPct: slotHealPct,
    defConfig: def,
  };
}

export function calcUnitPower(cfg, stats) {
  const w = cfg.combat.powerFormulaWeights;
  const effectiveAtk = stats.isHero && stats.evo ? stats.atk * stats.evo.dmgMult : stats.atk;
  return Math.round(stats.maxHp * w.hp + effectiveAtk * stats.spd * w.atkDps + stats.def * w.def + stats.crit * w.crit);
}

export function calcSquadPower(cfg, squadSpec) {
  const amuletBonuses = calcAmuletBonuses(cfg, squadSpec.amulets);
  const squadAuras = calcSquadAuras(cfg, squadSpec);
  const heroStats = calcUnitStats(cfg, { id: 'hero', ...(squadSpec.hero || {}) }, { amuletBonuses, squadAuras });
  let total = calcUnitPower(cfg, heroStats);
  for (const f of squadSpec.familiars || []) {
    total += calcUnitPower(cfg, calcUnitStats(cfg, f, { amuletBonuses, squadAuras }));
  }
  return total;
}

export function calcTowerTargetPower(cfg, floor) {
  // Этап 7: после softAfter кривая положе (дизайн 10.4), иначе этажи 26–100 и глубина V недостижимы
  const lc = cfg.monsters?.levelCurve;
  const f = Math.max(1, floor);
  if (lc?.powerGrowthAfter && f > lc.softAfter) {
    return Math.round(cfg.tower.basePower * Math.pow(cfg.tower.floorGrowth, lc.softAfter - 1) * Math.pow(lc.powerGrowthAfter, f - lc.softAfter));
  }
  return Math.round(cfg.tower.basePower * Math.pow(cfg.tower.floorGrowth, f - 1));
}

export function calcTowerEnemyStats(cfg, enemyId, floor = null) {
  const def = cfg.enemies[enemyId];
  if (!def) throw new Error(`Unknown enemy id: ${enemyId}`);

  let hp = def.hp;
  let atk = def.atk;
  let armor = def.def;

  if (floor != null) {
    const anchor = def.anchorFloor || 1;
    const hpRel = Math.pow(cfg.tower.hpAnchorGrowth || 1.25, floor - anchor);
    const atkRel = Math.pow(cfg.tower.atkAnchorGrowth || 1.18, floor - anchor);
    const bossHpMult = def.isBoss ? (cfg.tower.towerBossHpMult || 1.0) : 1.0;
    hp = Math.round(def.hp * hpRel * bossHpMult);
    atk = Math.round(def.atk * atkRel);
    const defScale = hpRel >= 1 ? 1 + cfg.tower.defSublinearFactor * (hpRel - 1) : hpRel;
    armor = Math.min(cfg.tower.defCapMvp, Math.max(6, Math.round(def.def * defScale)));
  }

  return {
    id: enemyId,
    name: def.name,
    isHero: false,
    isEnemyTemplate: true,
    isBoss: !!def.isBoss,
    role: def.row === 'front' ? 'tank' : 'dps',
    row: def.row || 'front',
    hp,
    maxHp: hp,
    atk,
    def: armor,
    spd: def.spd,
    crit: 0.05,
    defConfig: def,
  };
}

/**
 * Кошмар по уровню (этап 3, дизайн 10.1 и 10.4): уровень = этаж Башни, одна кривая во всех режимах,
 * после softAfter рост положе. Ступень (обычный / матёрый / вожак) множит силу и даёт свойства.
 */
export function calcEnemyStats(cfg, enemyId, { level = null, tier = 'common', traits = null } = {}) {
  const lc = cfg.monsters?.levelCurve;
  let st;
  // Уровень L считается по кривой Башни со сдвигом: этаж Башни — испытание, он на towerFloorOffset уровней злее
  const curveAt = level == null ? null : level - (lc?.towerFloorOffset || 0);
  if (curveAt != null && lc && curveAt > lc.softAfter) {
    st = calcTowerEnemyStats(cfg, enemyId, lc.softAfter);
    const k = curveAt - lc.softAfter;
    st.hp = Math.round(st.hp * Math.pow(lc.hpGrowthAfter, k));
    st.maxHp = st.hp;
    st.atk = Math.round(st.atk * Math.pow(lc.atkGrowthAfter, k));
  } else {
    st = calcTowerEnemyStats(cfg, enemyId, curveAt);
  }
  const t = cfg.monsters?.tiers?.[tier] || { hpMult: 1, atkMult: 1, traits: 0 };
  // Бои по уровню идут дольше Башни (дизайн 11.5: обычный 45–75 с): запас здоровья кошмаров
  const durability = level != null ? cfg.monsters?.levelCurve?.hpMult || 1 : 1;
  st.hp = Math.round(st.hp * t.hpMult * durability);
  st.maxHp = st.hp;
  st.atk = Math.round(st.atk * t.atkMult);
  st.level = level;
  st.tier = tier;
  if (traits == null) {
    const pool = [...new Set([...(cfg.monsters?.familyTraits?.[enemyId] || []), 'furious', 'shielded', 'fast'])];
    traits = pool.slice(0, t.traits || 0);
  }
  st.traits = traits;
  if (traits.includes('fast')) st.spd = +(st.spd * (cfg.monsters.traits.fast.spdMult || 1.4)).toFixed(3);
  return st;
}

/**
 * Этап 7: этажи Башни после mvpMaxFloor (26–100). Шаблон по кругу из tower.deepTemplates, кошмары по
 * кривой уровней (calcEnemyStats) со свойствами этажа; каждый bossEvery-й этаж — босс уровня этажа.
 */
function buildDeepTowerWaves(cfg, floor) {
  const T = cfg.tower;
  const deep = T.deep;
  const tpl = deep.templates[(floor - T.mvpMaxFloor - 1) % deep.templates.length];
  // Уровень кошмара — как этаж Башни: сдвиг towerFloorOffset + бонус этажа
  const level = floor + (T.floorLevelBonus || 0) + (cfg.monsters?.levelCurve?.towerFloorOffset || 0);
  const traits = deep.traitCycle[floor % deep.traitCycle.length];
  const waves = tpl.map((wave) => wave.map((eid, i) => calcEnemyStats(cfg, eid, { level, tier: i === 0 && floor % 2 === 0 ? 'veteran' : 'common', traits: i === 0 ? traits : [] })));
  if (floor % (T.bossEvery || 5) === 0) {
    const bossId = deep.bosses[Math.floor(floor / (T.bossEvery || 5)) % deep.bosses.length];
    const boss = calcEnemyStats(cfg, bossId, { level, tier: cfg.enemies[bossId]?.isBoss ? 'common' : 'leader', traits: [...new Set([...(cfg.monsters?.familyTraits?.[bossId] || []), ...traits])] });
    waves.push([boss]);
  }
  return waves;
}

/** Этап 7: Разлом сна уровня L — две волны и босс уровня L + bossBonus; свойства недели на всех. */
export function buildRiftWaves(cfg, riftLevel = 1, weekTraits = []) {
  const R = cfg.rift;
  const L = Math.max(1, riftLevel);
  const level = R.baseLevel + R.levelStep * (L - 1);
  const pack = R.packs[(L - 1) % R.packs.length];
  const waves = pack.map((wave) => wave.map((eid, i) => calcEnemyStats(cfg, eid, { level, tier: i === 0 ? 'veteran' : 'common', traits: i === 0 ? weekTraits : weekTraits.slice(0, 1) })));
  const bossId = R.bosses[(L - 1) % R.bosses.length];
  const boss = calcEnemyStats(cfg, bossId, { level: level + R.bossBonus, tier: cfg.enemies[bossId]?.isBoss ? 'common' : 'leader', traits: weekTraits });
  waves.push([boss]);
  return waves;
}

export function buildTowerWaves(cfg, floor) {
  if (cfg.tower.deep && floor > cfg.tower.mvpMaxFloor) return buildDeepTowerWaves(cfg, floor);
  const tpl = cfg.tower.floorTemplates.find((t) => floor >= t.from && floor <= t.to)
    || cfg.tower.floorTemplates[cfg.tower.floorTemplates.length - 1];
  const f = floor + (cfg.tower.floorLevelBonus || 0);
  return tpl.waves.map((wave) => wave.map((eid) => calcTowerEnemyStats(cfg, eid, f)));
}

export function buildGladeWaves(cfg, gladeId, { tutorial = false, level = null, guardLevel = null } = {}) {
  const glade = cfg.worldAndEnergy.glades.find((g) => g.id === gladeId);
  if (!glade) throw new Error(`Unknown glade: ${gladeId}`);
  const srcWaves = tutorial && glade.tutorialWaves ? glade.tutorialWaves : glade.waves;
  if (level == null || tutorial) return srcWaves.map((wave) => wave.map((eid) => calcTowerEnemyStats(cfg, eid, null)));
  // Этап 3: бой по уровню (дизайн 10.3–10.4).
  // Обычный бой — первая волна поляны. Бой со стражем — две волны: группа поляны с матёрым впереди,
  // затем страж (вожак уровня стража; босс остаётся боссом) и один обычный кошмар рядом.
  if (!guardLevel) return [srcWaves[0].map((eid) => calcEnemyStats(cfg, eid, { level }))];
  const lastWave = srcWaves[srcWaves.length - 1];
  // Этап 5: у поляны может быть свой страж (Матушка-Терновница); без него — вожак последней волны
  const guardId = glade.guardEnemy || lastWave[0];
  const guard = cfg.enemies[guardId]?.isBoss
    ? calcEnemyStats(cfg, guardId, { level: guardLevel, traits: cfg.monsters?.familyTraits?.[guardId] || [] })
    : calcEnemyStats(cfg, guardId, { level: guardLevel, tier: 'leader' });
  return [
    srcWaves[0].map((eid, i) => calcEnemyStats(cfg, eid, { level, tier: i === 0 ? 'veteran' : 'common' })),
    [guard, calcEnemyStats(cfg, srcWaves[0][srcWaves[0].length - 1], { level })],
  ];
}

// ---------------------------------------------------------------------------
// Внутренний класс CombatEngine (используется и для пошагового клиента, и для батч-прогона)
// ---------------------------------------------------------------------------

function makeFighter(stats, side, slotIdx, cfg) {
  const firstPassDelay = stats.defConfig?.passIntervalSec
    ? (stats.stars >= 5 && stats.defConfig.passives?.star5?.instantFirstPassSec != null
        ? stats.defConfig.passives.star5.instantFirstPassSec
        : stats.defConfig.passIntervalSec * cfg.combat.firstPassDelayPct)
    : null;

  return {
    ...stats,
    side, // 'player' | 'enemy'
    slotIdx,
    alive: true,
    shield: 0,
    attackTimer: 1 / Math.max(0.2, stats.spd),
    basicShotCount: 0,
    passTimer: firstPassDelay,
    specialTimer: stats.defConfig?.special?.intervalSec ? stats.defConfig.special.intervalSec * 0.8 : null,
    telegraphTimer: stats.defConfig?.telegraph?.intervalSec ? stats.defConfig.telegraph.intervalSec * 0.75 : null,
    telegraphRemaining: 0,
    revivedUsed: false,
    selfShieldCd: 0,
    immortalSec: 0,
    spellDmgBonusSec: 0,
    spellDmgBonusPct: 0,
    freezeSec: 0,
    stunSec: 0,
    blindNextAttack: false,
    armorShatteredOnce: false,
    knockedBack: false,
    // Метки «пасов»: { tagName: { remaining, sourceAtk, reactionAmpPct } }
    tags: {},
    // Активные баффы/дебаффы
    debuffs: {
      defReducePct: 0,
      defReduceSec: 0,
      healReducePct: 0,
      healReduceSec: 0,
      atkReducePct: 0,
      atkReduceSec: 0,
      slowPct: 0,
      slowSec: 0,
      burnDps: 0,
      burnSec: 0,
    },
    spdBonusPct: 0,
    spdBonusSec: 0,
  };
}

export function squadFamiliarCap(cfg) {
  return cfg.combat?.squadFormat?.familiars || 3;
}

/** Активные связки (12.7): все участники связки стоят в отряде. */
export function activeBonds(cfg, familiarIds = []) {
  const set = new Set(familiarIds);
  return (cfg.bonds || []).filter((b) => b.members.every((m) => set.has(m)));
}

function mergeBondEffects(bonds) {
  const fx = {};
  for (const b of bonds) Object.assign(fx, b.effects || {});
  return fx;
}

export class CombatEngine {
  constructor(cfg, spec) {
    this.cfg = cfg;
    this.spec = spec;
    this.mode = spec.mode || 'glade'; // 'glade' | 'raid' | 'tower' | 'arena'
    this.seed = spec.seed ?? 1337;
    this.rng = createRng(this.seed);
    this.tickSec = cfg.combat.tickSec;
    this.time = 0;
    this.maxTime = this.mode === 'arena' ? cfg.combat.arenaTimerSec : cfg.combat.pveTimerSec;
    this.controlMode = spec.controlMode || 'auto'; // 'auto' | 'manual_ai' | 'replay' | 'interactive'
    this.replayActions = (spec.actionsLog || []).slice().sort((a, b) => a.t - b.t);
    this.replayCursor = 0;
    this.interactiveQueue = [];
    this.recordedActions = [];
    this.events = [];
    this._passTargets = null;

    // Игрок
    const pSquad = spec.playerSquad;
    this.playerAmulets = calcAmuletBonuses(cfg, pSquad.amulets);
    this.playerAuras = calcSquadAuras(cfg, pSquad);
    // Сколько заклинаний героя в бою: в прототипе 2 (слоты), в новой версии — все открытые силы (cfg.combat.maxHeroSpells)
    this.playerSpells = (pSquad.spells || ['spell_fire']).filter((id) => cfg.spells[id]).slice(0, cfg.combat.maxHeroSpells || 2);
    this.playerPotions = this.mode === 'arena_defense' ? {} : { ...(pSquad.potions || {}) };
    this.potionsUsedCount = {};

    this.players = [
      makeFighter(
        calcUnitStats(cfg, { id: 'hero', ...(pSquad.hero || {}) }, { amuletBonuses: this.playerAmulets, squadAuras: this.playerAuras }),
        'player',
        0,
        cfg,
      ),
      ...(pSquad.familiars || []).slice(0, squadFamiliarCap(cfg)).map((f, idx) =>
        makeFighter(
          calcUnitStats(cfg, f, { amuletBonuses: this.playerAmulets, squadAuras: this.playerAuras }),
          'player',
          idx + 1,
          cfg,
        ),
      ),
    ];

    // Связки отряда игрока (этап 2)
    this.playerBonds = activeBonds(cfg, (pSquad.familiars || []).slice(0, squadFamiliarCap(cfg)).map((f) => f.id));
    this.bondFx = mergeBondEffects(this.playerBonds);
    this.bondAutoTimer = this.bondFx.autoReaction ? this.bondFx.everySec || 8 : null;
    for (const u of this.players) {
      if (u.defConfig?.stealthSec) u.stealthSec = u.defConfig.stealthSec;
      if (u.id === 'fam_ash_wolf' && this.bondFx.wolfRevives) u.revivesLeft = this.bondFx.wolfRevives;
      if (u.id === 'fam_leshy' && this.bondFx.leshyPassIntervalMult && u.passTimer != null) {
        u.passTimer *= this.bondFx.leshyPassIntervalMult;
      }
    }

    this.playerSparks = cfg.combat.initialSparks;
    this.playerSparkAccum = 0;
    this.playerDodgeSec = 0;
    this.playerMirrorWard = 0; // отражение % следующего вражеского каста

    // Волны врагов или отряд Защиты Арены
    this.waveIndex = 0;
    this.enemyAmulets = null;
    this.enemySpells = [];
    this.enemySparks = cfg.combat.initialSparks;
    this.enemySparkAccum = 0;
    this.enemyMirrorWard = 0;

    if (this.mode === 'arena') {
      const dSquad = spec.defenderSquad;
      this.enemyAmulets = calcAmuletBonuses(cfg, dSquad.amulets);
      this.enemyAuras = calcSquadAuras(cfg, dSquad);
      this.enemySpells = (dSquad.spells || ['spell_fire']).filter((id) => cfg.spells[id]).slice(0, 2);
      this.waves = [[
        calcUnitStats(cfg, { id: 'hero', ...(dSquad.hero || {}) }, { amuletBonuses: this.enemyAmulets, squadAuras: this.enemyAuras }),
        ...(dSquad.familiars || []).slice(0, squadFamiliarCap(cfg)).map((f) =>
          calcUnitStats(cfg, f, { amuletBonuses: this.enemyAmulets, squadAuras: this.enemyAuras }),
        ),
      ]];
    } else if (spec.waves) {
      this.waves = spec.waves;
    } else if (this.mode === 'tower') {
      this.waves = buildTowerWaves(cfg, spec.floor || 1);
    } else if (this.mode === 'rift') {
      this.waves = buildRiftWaves(cfg, spec.riftLevel || 1, spec.riftTraits || []);
    } else {
      this.waves = buildGladeWaves(cfg, spec.gladeId || 'glade_1', { tutorial: !!spec.tutorial, level: spec.enemyLevel ?? null, guardLevel: spec.guardLevel ?? null });
    }

    this.stats = {
      totalPlayerDamage: 0,
      totalEnemyDamage: 0,
      reactionsTriggered: 0,
      reactionCounts: {},
      telegraphsInterrupted: 0,
      telegraphsDodged: 0,
      potionsUsed: 0,
      sparksSpent: 0,
      movesCancelled: 0,
      bestChain: 0,
    };
    // Цепочка реакций по сторонам: номер реакции в цепочке и время последней
    this.rxChain = { player: { n: 0, lastT: -1e9 }, enemy: { n: 0, lastT: -1e9 } };

    // Этап 3: решения игрока — «Чары», карты паузы, зелье в дорогу. Без spec.decisions бой прежний.
    this.decisions = !!spec.decisions && this.mode !== 'arena';
    this.charms = 0;
    this.stats.charmsUsed = 0;
    this.stats.cards = [];
    this.stats.autoPotions = {};
    const pc = cfg.pauseCards || {};
    this.cardsLeft = this.decisions ? (spec.guardLevel || this.mode === 'tower' && (spec.floor || 1) % 5 === 0 ? pc.perGuardFight || 3 : pc.perFight || 2) : 0;
    this.cardN = 0;
    this.pendingCard = null;
    this._cardTriggers = [];
    this.playerFocus = null;
    this.travelPotion = this.decisions ? pSquad.travelPotion || null : null;
    if (this.travelPotion) this.playerPotions = { [this.travelPotion]: Math.max(1, pSquad.potions?.[this.travelPotion] || 1) };

    this.finished = false;
    this.victory = false;
    this.finishReason = null;

    this._spawnWave(0);
  }

  _spawnWave(idx) {
    this.waveIndex = idx;
    this.enemies = this.waves[idx].map((st, sIdx) => makeFighter(st, 'enemy', sIdx, this.cfg));
    for (const e of this.enemies) this._applySpawnTraits(e);
    if (this.decisions) {
      if (idx > 0) this._cardTriggers.push({ kind: 'wave' });
      this._autoPotion('wave_start');
    }

    // На старте волны: щит от амулета Корень дуба (и для игрока, и для защитника Арены)
    if (this.playerAmulets.waveStartShieldPct > 0) {
      for (const u of this.players) {
        if (u.alive) u.shield = Math.max(u.shield, Math.round(u.maxHp * this.playerAmulets.waveStartShieldPct));
      }
    }
    // «Панцирь для всех» (Черепах): щит отряду в начале каждой волны
    for (const src of this.players) {
      const pct = src.alive ? src.defConfig?.pass?.waveStartShieldPct : 0;
      if (!pct) continue;
      const mult = this.bondFx?.shieldMult || 1;
      for (const u of this.players) if (u.alive) u.shield += Math.round(src.maxHp * pct * mult);
    }
    if (this.mode === 'arena' && this.enemyAmulets?.waveStartShieldPct > 0) {
      for (const u of this.enemies) {
        if (u.alive) u.shield = Math.max(u.shield, Math.round(u.maxHp * this.enemyAmulets.waveStartShieldPct));
      }
    }
    // 5★ Зеркальная Рысь — мгновенный щит зеркала на старте Арены
    if (this.mode === 'arena') {
      for (const u of this.players) {
        if (u.alive && u.id === 'fam_mirror_lynx' && u.stars >= 5) {
          this.playerMirrorWard = Math.max(this.playerMirrorWard, u.defConfig.teamMirrorWardReflectPct + (u.defConfig.passives?.star4?.extraReflectPct || 0));
        }
      }
      for (const u of this.enemies) {
        if (u.alive && u.id === 'fam_mirror_lynx' && u.stars >= 5) {
          this.enemyMirrorWard = Math.max(this.enemyMirrorWard, u.defConfig.teamMirrorWardReflectPct + (u.defConfig.passives?.star4?.extraReflectPct || 0));
        }
      }
    }

    if (idx === 0 && this.spec.tutorial) {
      const badger = this.players.find((u) => u.id === 'fam_badger');
      if (badger) badger.passTimer = 1.8;
      const tutorialHp = this.cfg.worldAndEnergy.glades.find((g) => g.id === (this.spec.gladeId || 'glade_1'))?.tutorialEnemyHp ?? 150;
      for (const e of this.enemies) {
        e.hp = tutorialHp;
        e.maxHp = tutorialHp;
      }
    }

    if (idx > 0) {
      // Переход волны: +20% HP выжившим союзникам, Искры переносятся
      for (const u of this.players) {
        if (!u.alive) continue;
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * this.cfg.combat.waveTransitionHpRestorePct));
      }
    }
  }

  _applySpawnTraits(e) {
    const T = this.cfg.monsters?.traits;
    if (!T || !e.traits?.length) return;
    e.traitTimers = {};
    for (const tr of e.traits) {
      if (tr === 'shielded') e.shield += Math.round(e.maxHp * T.shielded.shieldHpPct);
      if (tr === 'invisible') e.stealthSec = T.invisible.stealthSec;
      if (tr === 'ice_armor') e.iceArmor = true;
      if (T[tr]?.everySec) e.traitTimers[tr] = T[tr].everySec;
    }
  }

  _tickTraits(unit, dt, foes) {
    const T = this.cfg.monsters.traits;
    for (const tr of Object.keys(unit.traitTimers)) {
      unit.traitTimers[tr] -= dt;
      if (unit.traitTimers[tr] > 0) continue;
      unit.traitTimers[tr] = T[tr].everySec;
      const allies = this._alive(unit.side);
      if (tr === 'healing') {
        const low = allies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (low) this._applyHeal(unit, low, low.maxHp * T.healing.healPct);
        this._viewEvent({ type: 'trait', trait: tr, side: unit.side, slot: unit.slotIdx });
      } else if (tr === 'summoner' && allies.length < T.summoner.maxAlive) {
        const st = calcEnemyStats(this.cfg, unit.id, { level: unit.level, traits: [] });
        const add = makeFighter(st, 'enemy', this.enemies.length, this.cfg);
        add.hp = Math.round(add.maxHp * T.summoner.hpPct);
        add.summoned = true;
        this.enemies.push(add);
        this._viewEvent({ type: 'summon', side: unit.side, slot: add.slotIdx, unit: add.id });
      } else if (tr === 'sleepy') {
        const fams = foes.filter((f) => !f.isHero && f.alive && !(f.stunSec > 0));
        if (fams.length) {
          const victim = fams[Math.floor(this.rng() * fams.length)];
          victim.stunSec = Math.max(victim.stunSec, T.sleepy.sleepSec);
          victim.asleep = true;
          this._viewEvent({ type: 'trait', trait: tr, side: victim.side, slot: victim.slotIdx, by: unit.slotIdx });
          if (this.decisions && victim.side === 'player') this._cardTriggers.push({ kind: 'sleep', unitSlot: victim.slotIdx, enemySlot: unit.slotIdx });
        }
      }
    }
  }

  _alive(side) {
    return (side === 'player' ? this.players : this.enemies).filter((u) => u.alive);
  }

  _visible(targets) {
    const alive = targets.filter((u) => u.alive);
    const seen = alive.filter((u) => !(u.stealthSec > 0));
    return seen.length ? seen : alive;
  }

  _pickDefaultTarget(targets) {
    const alive = this._visible(targets);
    if (!alive.length) return null;
    if (this.playerFocus === 'back' && alive[0].side === 'enemy') {
      const back = alive.filter((u) => u.row === 'back');
      if (back.length) return back[0];
    }
    const front = alive.filter((u) => u.row === 'front' && !u.knockedBack);
    return front[0] || alive[0];
  }

  _pickHighestThreat(targets) {
    const alive = this._visible(targets);
    if (!alive.length) return null;
    return alive.slice().sort((a, b) => {
      if (a.isBoss !== b.isBoss) return a.isBoss ? -1 : 1;
      if ((a.shield > 0) !== (b.shield > 0)) return a.shield > 0 ? -1 : 1;
      return b.atk - a.atk;
    })[0];
  }

  _effectiveDef(target, ignoreDefPct = 0) {
    let d = target.def;
    if (target.defConfig?.bonusDefPctUntilArmorShatter && !target.armorShatteredOnce) {
      d *= 1 + target.defConfig.bonusDefPctUntilArmorShatter;
    }
    if (target.iceArmor && !target.armorShatteredOnce) d *= this.cfg.monsters.traits.ice_armor.defMult || 2;
    if (target.debuffs.defReduceSec > 0) {
      d *= Math.max(0, 1 - target.debuffs.defReducePct);
    }
    d *= Math.max(0, 1 - ignoreDefPct);
    return Math.max(0, d);
  }

  /**
   * События для показа (числа урона, пасы, спецудары). В digest и в расчёт боя не входят:
   * сверка повтора и сервер видят тот же бой, что и до их появления.
   */
  _viewEvent(ev) {
    this.events.push({ t: +this.time.toFixed(1), w: this.waveIndex, ...ev });
  }

  _applyDamage(attacker, target, rawBaseDmg, opts = {}) {
    if (!target || !target.alive) return 0;

    // Уклонение отряда (Дымовая склянка)
    if (target.side === 'player' && this.playerDodgeSec > 0 && opts.canDodge !== false) {
      if (opts.isTelegraph) this.stats.telegraphsDodged += 1;
      this._viewEvent({ type: 'avoid', side: target.side, slot: target.slotIdx, why: 'dodge' });
      return 0;
    }

    // Свойство «Невидимый»: не получает урон, пока не проявлен (лунная метка или время)
    if (target.stealthSec > 0 && target.traits?.includes('invisible') && !opts.rx) {
      this._viewEvent({ type: 'avoid', side: target.side, slot: target.slotIdx, why: 'invisible' });
      return 0;
    }

    // Ослепление паром («Клубы пара»): 100% промах следующей атаки/умения
    if (attacker && attacker.blindNextAttack && opts.canMiss !== false) {
      attacker.blindNextAttack = false;
      this._viewEvent({ type: 'avoid', side: target.side, slot: target.slotIdx, why: 'blind', by: attacker.slotIdx });
      return 0;
    }

    const defEff = this._effectiveDef(target, opts.ignoreDefPct || 0);
    const mitigation = this.cfg.combat.armorConstant / (this.cfg.combat.armorConstant + defEff);

    let dmg = rawBaseDmg * mitigation;

    // Бонус амулетов атакующей стороны
    const amu = attacker?.side === 'player' ? this.playerAmulets : this.enemyAmulets;
    if (amu) {
      dmg *= 1 + (amu.allAttackDmgPct || 0);
      if (opts.isFireOrBurn) dmg *= 1 + (amu.fireAndBurnDmgPct || 0);
      if ((target.tags.frost || target.freezeSec > 0) && amu.dmgVsFrostPct) {
        dmg *= 1 + amu.dmgVsFrostPct;
      }
    }

    // Связки игрока (этап 2)
    const fx = this.bondFx || {};
    if (attacker?.side === 'player') {
      if (fx.boarVsKnockdownPct && attacker.id === 'fam_root_boar' && target.tags.knockdown) dmg *= 1 + fx.boarVsKnockdownPct;
      if (fx.markVulnerablePct && target.tags.lunar_mark) dmg *= 1 + fx.markVulnerablePct;
    }
    if (target.side === 'player' && fx.frontDamageTakenPct && target.row === 'front') dmg *= 1 - fx.frontDamageTakenPct;

    // Крит
    let isCrit = false;
    if (attacker && opts.canCrit !== false) {
      const critBonus = attacker.side === 'player' && fx.critVsBackPct && target.row === 'back' ? fx.critVsBackPct : 0;
      if (this.rng() < attacker.crit + critBonus) {
        dmg *= this.cfg.combat.critMultiplier;
        isCrit = true;
      }
    }

    dmg = Math.max(1, Math.round(dmg));

    // Зеркальный щит отряда отражает часть заклинания обратно
    if (opts.isSpell) {
      const ward = target.side === 'player' ? this.playerMirrorWard : this.enemyMirrorWard;
      if (ward > 0 && attacker && attacker.alive) {
        if (target.side === 'player') this.playerMirrorWard = 0;
        else this.enemyMirrorWard = 0;
        const reflected = Math.max(1, Math.round(dmg * ward));
        dmg = Math.max(1, dmg - reflected);
        this._applyRawHpLoss(attacker, reflected);
      }
    }

    // Поглощение щитом
    let absorbed = 0;
    if (target.shield > 0) {
      absorbed = Math.min(target.shield, dmg);
      target.shield -= absorbed;
      dmg -= absorbed;
    }

    if (dmg > 0) {
      this._applyRawHpLoss(target, dmg);
    }

    // Пассивка 3★ Мохового Барсука: самощит при получении урона
    if (target.alive && target.id === 'fam_badger' && target.stars >= 3 && target.selfShieldCd <= 0 && (dmg + absorbed) > 0) {
      const p3 = target.defConfig.passives.star3;
      target.shield += Math.round(target.maxHp * p3.onHitSelfShieldHpPct);
      target.selfShieldCd = p3.cooldownSec;
    }

    // Пассивка 3★ Спорика: отражение части урона шипами
    if (target.alive && target.id === 'fam_hedgehog' && target.stars >= 3 && attacker && attacker.alive && !opts.isDot && (dmg + absorbed) > 0) {
      const thorns = Math.max(1, Math.round((dmg + absorbed) * target.defConfig.passives.star3.thornsReflectPct));
      this._applyRawHpLoss(attacker, thorns);
    }

    // Свойство «Шипастый»: часть урона возвращается
    if (target.traits?.includes('thorny') && attacker && attacker.alive && !opts.isDot && (dmg + absorbed) > 0 && attacker.hp !== undefined) {
      this._applyRawHpLoss(attacker, Math.max(1, Math.round((dmg + absorbed) * this.cfg.monsters.traits.thorny.reflectPct)));
    }

    const total = dmg + absorbed;
    if (attacker?.side === 'player') this.stats.totalPlayerDamage += total;
    else if (attacker?.side === 'enemy') this.stats.totalEnemyDamage += total;

    if (!opts.isDot) {
      const kind = opts.isTelegraph ? 'telegraph' : opts.rx ? 'reaction' : opts.isSpell ? 'spell'
        : opts.isSpecial ? 'special' : opts.isPass ? 'pass' : 'basic';
      this._viewEvent({ type: 'dmg', side: target.side, slot: target.slotIdx, amt: total, crit: isCrit, kind, killed: !target.alive });
    }

    return total;
  }

  _applyRawHpLoss(unit, dmg) {
    if (!unit.alive || dmg <= 0) return;
    unit.hp -= dmg;
    if (unit.immortalSec > 0 && unit.hp < 1) {
      unit.hp = 1;
      return;
    }
    if (unit.hp <= 0) {
      // Возрождение Пепельного Волка (1 раз за бой)
      if (unit.id === 'fam_ash_wolf' && unit.defConfig?.reviveOnce && (!unit.revivedUsed || unit.revivesLeft > 1)) {
        if (unit.revivedUsed) unit.revivesLeft -= 1;
        unit.revivedUsed = true;
        unit.hp = Math.max(1, Math.round(unit.maxHp * unit.defConfig.reviveOnce.hpPct));
        const foes = this._alive(unit.side === 'player' ? 'enemy' : 'player');
        for (const f of foes) {
          this._applyDamage(unit, f, unit.atk * unit.defConfig.reviveOnce.aoeAtkMult, { isFireOrBurn: true });
          this._applyTag(f, 'heat', unit.defConfig.passDurationSec, unit);
        }
        this.events.push({ t: +this.time.toFixed(1), type: 'revive', unit: unit.id, side: unit.side });
        return;
      }
      unit.hp = 0;
      unit.alive = false;
      unit.telegraphRemaining = 0;
      if (unit.traits?.includes('explosive')) {
        const foes = this._alive(unit.side === 'player' ? 'enemy' : 'player');
        for (const f of foes) this._applyDamage(unit, f, unit.atk * this.cfg.monsters.traits.explosive.atkMult, { canCrit: false, isSpecial: true });
        this._viewEvent({ type: 'trait', trait: 'explosive', side: unit.side, slot: unit.slotIdx });
      }
      return;
    }
    if (unit.traits?.includes('furious') && !unit.enraged && unit.hp < unit.maxHp * this.cfg.monsters.traits.furious.belowPct) {
      unit.enraged = true;
      unit.atk = Math.round(unit.atk * this.cfg.monsters.traits.furious.atkMult);
      this._viewEvent({ type: 'trait', trait: 'furious', side: unit.side, slot: unit.slotIdx });
    }
    if (this.decisions && unit.side === 'player' && !unit.isHero && !unit.lowCarded && unit.hp < unit.maxHp * (this.cfg.pauseCards.lowHpPct || 0.35)) {
      unit.lowCarded = true;
      this._cardTriggers.push({ kind: 'low', unitSlot: unit.slotIdx });
    }
  }

  _applyHeal(healer, target, amount) {
    if (!target || !target.alive || amount <= 0) return 0;
    let eff = amount * (1 + (healer?.healBonusPct || 0));
    if (target.debuffs.healReduceSec > 0) {
      eff *= Math.max(0, 1 - target.debuffs.healReducePct);
    }
    const healInt = Math.round(eff);
    const missing = target.maxHp - target.hp;
    const applied = Math.min(missing, healInt);
    target.hp += applied;

    // Пассивка 4★ Лунной Совы: щит поверх лечения
    if (healer?.id === 'fam_owl' && healer.stars >= 4) {
      const shieldAdd = Math.round(target.maxHp * healer.defConfig.passives.star4.overhealShieldPct);
      target.shield += shieldAdd;
    }
    return applied;
  }

  _applyTag(target, tag, durationSec, sourceUnit = null) {
    if (!target || !target.alive) return;
    let reactionAmpPct = 0;
    if (sourceUnit?.stars >= 4 && sourceUnit.defConfig?.passives?.star4?.reactionDmgAmpPct) {
      reactionAmpPct = sourceUnit.defConfig.passives.star4.reactionDmgAmpPct;
    }
    if (this._passTargets) this._passTargets.push({ slot: target.slotIdx, tag });
    if (tag === 'lunar_mark' && target.traits?.includes('invisible')) target.stealthSec = 0;
    target.tags[tag] = {
      remaining: Math.max(target.tags[tag]?.remaining || 0, durationSec),
      reactionAmpPct: Math.max(target.tags[tag]?.reactionAmpPct || 0, reactionAmpPct),
    };
  }

  _findReaction(spellId, target) {
    if (!target) return null;
    for (const r of this.cfg.reactions) {
      if (!r.spell.includes(spellId)) continue;
      for (const tg of r.tag) {
        if (target.tags[tg]?.remaining > 0) {
          return { reaction: r, matchedTag: tg, tagMeta: target.tags[tg] };
        }
      }
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Публичные действия игрока (и вызов из replay / AI / UI)
  // -------------------------------------------------------------------------

  castHeroSpell(side, spellId, targetIdx = null) {
    const isPlayer = side === 'player';
    const allies = isPlayer ? this.players : this.enemies;
    const foes = this._alive(isPlayer ? 'enemy' : 'player');
    const hero = allies.find((u) => u.isHero && u.alive);
    const spell = this.cfg.spells[spellId];
    if (!hero || !spell || !foes.length) return false;
    if (hero.freezeSec > 0 || hero.stunSec > 0) return false;

    const sparks = isPlayer ? this.playerSparks : this.enemySparks;
    if (sparks < spell.sparkCost) return false;

    if (isPlayer) {
      this.playerSparks -= spell.sparkCost;
      this.stats.sparksSpent += spell.sparkCost;
    } else {
      this.enemySparks -= spell.sparkCost;
    }

    let primary = null;
    if (targetIdx != null) {
      const allFoes = isPlayer ? this.enemies : this.players;
      if (allFoes[targetIdx]?.alive) primary = allFoes[targetIdx];
    }
    if (!primary) primary = this._pickDefaultTarget(foes);
    if (!primary) return false;

    const dmgBoost = 1 + (hero.spellDmgBonusSec > 0 ? hero.spellDmgBonusPct : 0);
    const rxMatch = this._findReaction(spellId, primary);
    const rx = rxMatch?.reaction || null;
    const chain = rx ? this._advanceReactionChain(side) : 0;
    const chainCfg = this.cfg.combat.reactionChain;
    const chainBonus = chainCfg ? (chainCfg.bonusPct[Math.min(chain, chainCfg.bonusPct.length) - 1] || 0) : 0;
    const rxMult = rx
      ? rx.dmgMult * (1 + (hero.reactionBonusPct || 0) + (rxMatch.tagMeta?.reactionAmpPct || 0)) * (1 + chainBonus)
      : 1.0;

    if (rx) {
      if (this.cfg.combat.consumeTagOnReaction) {
        delete primary.tags[rxMatch.matchedTag];
      }
      if (isPlayer) {
        if (this.decisions) this.charms = Math.min(this.cfg.charms.max, this.charms + this.cfg.charms.perReaction);
        this.stats.reactionsTriggered += 1;
        this.stats.reactionCounts[rx.id] = (this.stats.reactionCounts[rx.id] || 0) + 1;
      }
      this.events.push({ t: +this.time.toFixed(1), w: this.waveIndex, type: 'reaction', id: rx.id, name: rx.name, side, target: primary.id, slot: primary.slotIdx, tag: rxMatch.matchedTag, chain, chainBonus });
    }

    // Определение списка целей заклинания/реакции
    let hitTargets = [primary];
    if (rx?.aoe || spell.target === 'all') {
      hitTargets = foes;   // порядок прежний: от него зависит, кому достаются броски крита (повтор боя)
    } else if (spell.target === 'frontline') {
      const front = foes.filter((u) => u.row === 'front' && !u.knockedBack);
      hitTargets = front.length ? front : [primary];
    } else if (spell.extraTargets > 0) {
      // Приём силы (новая версия): ещё N целей после основной — по порядку мест
      hitTargets = [primary, ...foes.filter((u) => u !== primary).slice(0, spell.extraTargets)];
    }

    const baseSpellDmg = hero.atk * spell.skillMult * rxMult * dmgBoost;
    for (const t of hitTargets) {
      // Приём силы: по соседям основной цели — доля урона (splashMult); без него — полный урон, как в прототипе
      const splash = t !== primary && spell.splashMult != null && !rx?.aoe ? spell.splashMult : 1;
      // «Сорвать покров»: снимает щиты и баффы до урона
      if (rx?.stripBuffsAndShields) {
        t.shield = 0;
        t.spdBonusSec = 0;
        t.spdBonusPct = 0;
        if (t.side === 'enemy') this.enemyMirrorWard = 0;
        else this.playerMirrorWard = 0;
      }
      if (spell.stripShields) {   // приём силы (новая версия): срывает щиты со всех задетых
        t.shield = 0;
        t.spdBonusSec = 0;
        t.spdBonusPct = 0;
      }
      this._applyDamage(hero, t, baseSpellDmg * splash, {
        isSpell: true,
        rx: rx?.id || null,
        isFireOrBurn: spellId === 'spell_fire',
        ignoreDefPct: spell.ignoreDefPct || 0,
      });

      if (!t.alive) continue;

      // Эффекты базового заклинания
      if (spell.freezeSec) {
        t.freezeSec = Math.max(t.freezeSec, spell.freezeSec);
      }
      // Приёмы сил (новая версия; у заклинаний прототипа этих полей нет): сбить с ног, поджечь, иней, брешь в защите
      if (spell.stunSec) t.stunSec = Math.max(t.stunSec, spell.stunSec);
      if (spell.burnSec) {
        t.debuffs.burnDps = Math.max(t.debuffs.burnDps, hero.atk * this.cfg.combat.burnAtkPctPerSec);
        t.debuffs.burnSec = Math.max(t.debuffs.burnSec, spell.burnSec);
      }
      if (spell.applyTag && !rx) this._applyTag(t, spell.applyTag.tag, spell.applyTag.sec || 4);
      if (spell.defReduce) {
        t.debuffs.defReducePct = Math.max(t.debuffs.defReducePct, spell.defReduce.pct);
        t.debuffs.defReduceSec = Math.max(t.debuffs.defReduceSec, spell.defReduce.sec);
      }
      if (spell.interruptsTelegraph && t.telegraphRemaining > 0) {
        t.telegraphRemaining = 0;
        if (isPlayer) this.stats.telegraphsInterrupted += 1;
        this.events.push({ t: +this.time.toFixed(1), w: this.waveIndex, type: 'interrupt', side, target: t.id, slot: t.slotIdx });
      }

      // Эффекты стихийных реакций
      if (rx) {
        if (rx.id === 'armor_shatter') {
          t.armorShatteredOnce = true;
          t.debuffs.defReducePct = Math.max(t.debuffs.defReducePct, rx.debuff.defReducePct);
          t.debuffs.defReduceSec = Math.max(t.debuffs.defReduceSec, rx.debuff.durationSec);
        }
        if (rx.burnSec) {
          t.debuffs.burnDps = Math.max(t.debuffs.burnDps, hero.atk * this.cfg.combat.burnAtkPctPerSec);
          t.debuffs.burnSec = Math.max(t.debuffs.burnSec, rx.burnSec);
        }
        if (rx.blindNextAttack) {
          t.blindNextAttack = true;
        }
        if (rx.debuff?.healReducePct) {
          t.debuffs.healReducePct = Math.max(t.debuffs.healReducePct, rx.debuff.healReducePct);
          t.debuffs.healReduceSec = Math.max(t.debuffs.healReduceSec, rx.debuff.durationSec);
        }
      }
    }

    // Реакция за миг до хода врага срывает этот ход
    if (rx && primary.alive) this._cancelImminentMove(primary, side);

    // Приёмы сил: отброс в задний ряд, ледяной щит отряду, искра за реакцию
    if (spell.knockbackToBackline && primary.alive) primary.knockedBack = true;
    if (spell.teamShieldPct) {
      for (const a of allies) if (a.alive) a.shield += Math.round(a.maxHp * spell.teamShieldPct);
    }
    if (rx && spell.sparkOnReaction) {
      if (isPlayer) this.playerSparks = Math.min(this.cfg.combat.maxSparks, this.playerSparks + spell.sparkOnReaction);
      else this.enemySparks = Math.min(this.cfg.combat.maxSparks, this.enemySparks + spell.sparkOnReaction);
    }

    // «Добивание»: отброс в задний ряд + оглушение заднего ряда на 2 с
    if (rx?.knockbackToBackline) {
      if (primary.alive) primary.knockedBack = true;
      for (const f of foes) {
        if (f.alive && (f.row === 'back' || f.knockedBack)) {
          f.stunSec = Math.max(f.stunSec, rx.backlineStunSec || 2.0);
        }
      }
    }

    if (isPlayer && this.controlMode !== 'replay') {
      this.recordedActions.push({ t: +this.time.toFixed(1), type: 'spell', id: spellId, targetIdx: primary.slotIdx });
    }
    return true;
  }

  _moveImminent(u) {
    const lead = this.cfg.combat.reactionCancelsMove?.leadSec;
    if (!lead) return false;
    return (u.specialTimer != null && u.specialTimer <= lead)
      || (u.telegraphTimer != null && u.telegraphRemaining <= 0 && u.telegraphTimer <= lead);
  }

  /** Номер реакции в цепочке стороны: следующая реакция в окне windowSec продолжает цепочку. */
  _advanceReactionChain(side) {
    const cfg = this.cfg.combat.reactionChain;
    const ch = this.rxChain[side];
    if (!cfg) return 1;
    ch.n = this.time - ch.lastT <= cfg.windowSec ? Math.min(ch.n + 1, cfg.bonusPct.length) : 1;
    ch.lastT = this.time;
    if (side === 'player') this.stats.bestChain = Math.max(this.stats.bestChain, ch.n);
    return ch.n;
  }

  /**
   * Срыв хода: если до спецудара или начала телеграфа цели осталось не больше leadSec, реакция
   * отменяет этот ход, следующий наступит через resetPct от обычного интервала.
   * Уже начатый телеграф сбивают только Лёд и Флакон Стужи.
   */
  _cancelImminentMove(target, side) {
    const cfg = this.cfg.combat.reactionCancelsMove;
    if (!cfg) return;
    let move = null;
    if (!this._moveImminent(target)) return;
    if (target.specialTimer != null && target.specialTimer <= cfg.leadSec) {
      const sp = target.defConfig.special;
      target.specialTimer = sp.intervalSec * (cfg.resetPct ?? 1);
      move = sp.atkMult ? 'strike' : 'shield';
    } else if (target.telegraphTimer != null && target.telegraphRemaining <= 0 && target.telegraphTimer <= cfg.leadSec) {
      target.telegraphTimer = target.defConfig.telegraph.intervalSec * (cfg.resetPct ?? 1);
      move = 'telegraph';
    }
    if (!move) return;
    if (side === 'player') this.stats.movesCancelled += 1;
    this.events.push({ t: +this.time.toFixed(1), w: this.waveIndex, type: 'cancel', side: target.side, slot: target.slotIdx, unit: target.id, move });
  }

  /** «Чары» (этап 3): большое заклинание героя, копится от приёмов и реакций. */
  castCharms() {
    if (!this.decisions || this.charms < this.cfg.charms.max) return false;
    const hero = this.players.find((u) => u.isHero && u.alive);
    const foes = this._alive('enemy');
    if (!hero || !foes.length) return false;
    this.charms = 0;
    this.stats.charmsUsed += 1;
    for (const f of foes) {
      this._applyDamage(hero, f, hero.atk * this.cfg.charms.atkMult, { isSpecial: true, canCrit: false });
      if (f.alive) f.stunSec = Math.max(f.stunSec, this.cfg.charms.stunSec);
    }
    if (this.controlMode !== 'replay') {
      this.recordedActions.push({ t: +this.time.toFixed(1), type: 'charms' });
    }
    this._viewEvent({ type: 'charms', side: 'player' });
    return true;
  }

  _autoPotion(trigger) {
    const id = this.travelPotion;
    if (!id || this.cfg.potions[id]?.autoTrigger !== trigger) return;
    if (this.usePotion(id, null, { auto: true })) this.stats.autoPotions[id] = (this.stats.autoPotions[id] || 0) + 1;
  }

  _hasFamiliar(ids) {
    return this.players.find((u) => u.alive && ids.includes(u.id)) || null;
  }

  _buildCard(tr) {
    const EARTH = ['fam_badger', 'fam_stone_turtle', 'fam_root_boar'];
    const HEAL = ['fam_owl', 'fam_herb_toad', 'fam_leshy'];
    const ICE = ['fam_raven', 'fam_snow_ermine', 'fam_frost_elk'];
    const FIRE = ['fam_fox', 'fam_ember_salamander', 'fam_ash_wolf'];
    const opts = [];
    const add = (id, actor) => opts.push({ id, actor: actor ? actor.id : 'hero', ...this.cfg.pauseCards.options[id] });
    if (tr.kind === 'wave') {
      add('focus_front');
      add('focus_back');
      add('charge');
    } else if (tr.kind === 'telegraph') {
      add('interrupt');
      const e = this._hasFamiliar(EARTH); if (e) add('shield_all', e);
      const i = this._hasFamiliar(ICE); if (i) add('slow', i);
      if (opts.length < 2) add('charge');
    } else if (tr.kind === 'low') {
      const h = this._hasFamiliar(HEAL); if (h) add('heal', h);
      add('retreat');
      const e = this._hasFamiliar(EARTH); if (e && opts.length < 3) add('shield_all', e);
    } else if (tr.kind === 'sleep') {
      const h = this._hasFamiliar(HEAL);
      add('wake', h);
      const f = this._hasFamiliar(FIRE); add('burn', f);
    }
    return { n: this.cardN, kind: tr.kind, unitSlot: tr.unitSlot ?? null, enemySlot: tr.enemySlot ?? null, options: opts };
  }

  _processCardTriggers() {
    while (this._cardTriggers.length && !this.pendingCard && !this.finished) {
      const tr = this._cardTriggers.shift();
      if (this.cardsLeft <= 0) { this._cardTriggers.length = 0; return; }
      if (!this._alive('enemy').length || !this._alive('player').length) return;
      const card = this._buildCard(tr);
      if (card.options.length < 2) continue;
      this.cardsLeft -= 1;
      this.cardN += 1;
      if (this.controlMode === 'interactive') {
        this.pendingCard = card;
        this._viewEvent({ type: 'card', kind: card.kind, n: card.n });
        return;
      }
      let choice = card.options.find((o) => o.risk === 'safe') || card.options[0];
      if (this.controlMode === 'replay') {
        const logged = this.replayActions.find((a) => a.type === 'card' && a.n === card.n);
        if (logged) choice = card.options.find((o) => o.id === logged.option) || choice;
      }
      this._applyCard(card, choice);
    }
  }

  /** Выбор игрока на карте паузы (интерактивный бой). */
  chooseCard(optionId) {
    const card = this.pendingCard;
    if (!card) return false;
    const choice = card.options.find((o) => o.id === optionId) || card.options[0];
    this.pendingCard = null;
    this.recordedActions.push({ t: +this.time.toFixed(1), type: 'card', n: card.n, option: choice.id });
    this._applyCard(card, choice);
    this._processCardTriggers();
    return true;
  }

  _applyCard(card, o) {
    const O = this.cfg.pauseCards.options;
    const players = this._alive('player');
    const foes = this._alive('enemy');
    const unit = card.unitSlot != null ? this.players.find((u) => u.slotIdx === card.unitSlot) : null;
    const enemy = card.enemySlot != null ? this.enemies.find((u) => u.slotIdx === card.enemySlot && u.alive) : null;
    const hero = this.players.find((u) => u.isHero && u.alive);
    switch (o.id) {
      case 'focus_back': this.playerFocus = 'back'; break;
      case 'focus_front': this.playerFocus = null; break;
      case 'charge': this.charms = Math.min(this.cfg.charms.max, this.charms + O.charge.charms); break;
      case 'shield_all': for (const u of players) u.shield += Math.round(u.maxHp * O.shield_all.shieldHpPct); break;
      case 'heal': {
        const t = unit?.alive ? unit : players.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (t) this._applyHeal(null, t, t.maxHp * O.heal.healPct);
        break;
      }
      case 'retreat': if (unit?.alive) { unit.immortalSec = Math.max(unit.immortalSec, O.retreat.immortalSec); unit.row = 'back'; } break;
      case 'interrupt': {
        const t = enemy || foes.find((f) => f.telegraphRemaining > 0);
        if (t) {
          if (t.telegraphRemaining > 0) this.stats.telegraphsInterrupted += 1;
          t.telegraphRemaining = 0;
          t.stunSec = Math.max(t.stunSec, O.interrupt.stunSec);
        }
        break;
      }
      case 'slow': {
        const t = enemy || this._pickHighestThreat(foes);
        if (t) { t.debuffs.slowPct = Math.max(t.debuffs.slowPct, O.slow.slowPct); t.debuffs.slowSec = Math.max(t.debuffs.slowSec, O.slow.sec); }
        break;
      }
      case 'wake': for (const u of players) if (u.asleep) { u.stunSec = 0; u.asleep = false; } break;
      case 'burn': {
        const t = enemy || this._pickHighestThreat(foes);
        const src = this.players.find((u) => u.id === o.actor && u.alive) || hero;
        if (t && src) { this._applyDamage(src, t, src.atk * O.burn.atkMult, { isFireOrBurn: true, isSpecial: true }); this._applyTag(t, 'heat', 4, src); }
        break;
      }
      default: break;
    }
    this.stats.cards.push({ kind: card.kind, option: o.id, actor: o.actor });
    this._viewEvent({ type: 'card_done', kind: card.kind, option: o.id });
  }

  usePotion(potionId, targetIdx = null, { auto = false } = {}) {
    const pot = this.cfg.potions[potionId];
    if (!pot || pot.type !== 'combat') return false;
    const avail = this.playerPotions[potionId] || 0;
    const used = this.potionsUsedCount[potionId] || 0;
    if (avail <= 0 || used >= pot.limitPerBattle) return false;

    const foes = this._alive('enemy');
    const hero = this.players.find((u) => u.isHero && u.alive);
    if (!hero || !foes.length) return false;

    this.playerPotions[potionId] = avail - 1;
    this.potionsUsedCount[potionId] = used + 1;
    this.stats.potionsUsed += 1;

    const eff = pot.effect;
    if (eff.teamDodgeSec) {
      this.playerDodgeSec = Math.max(this.playerDodgeSec, eff.teamDodgeSec);
    }
    if (eff.addSparks) {
      this.playerSparks = Math.min(this.cfg.combat.maxSparks, this.playerSparks + eff.addSparks);
    }
    if (eff.stripAllEnemies) {
      for (const f of foes) {
        f.shield = 0;
        f.spdBonusSec = 0;
        f.spdBonusPct = 0;
      }
      this.enemyMirrorWard = 0;
    }
    if (eff.freezeSec || eff.applyTag) {
      let tgt = targetIdx != null && this.enemies[targetIdx]?.alive ? this.enemies[targetIdx] : null;
      if (!tgt) tgt = foes.find((f) => f.telegraphRemaining > 0) || this._pickHighestThreat(foes);
      if (tgt) {
        if (eff.freezeSec) tgt.freezeSec = Math.max(tgt.freezeSec, eff.freezeSec);
        if (eff.interruptsTelegraph && tgt.telegraphRemaining > 0) {
          tgt.telegraphRemaining = 0;
          this.stats.telegraphsInterrupted += 1;
          this.events.push({ t: +this.time.toFixed(1), w: this.waveIndex, type: 'interrupt', side: 'player', source: potionId, target: tgt.id, slot: tgt.slotIdx });
        }
        if (eff.applyTag) this._applyTag(tgt, eff.applyTag, eff.tagDurationSec || 5.0);
      }
    }
    if (eff.applyTagAll) {
      for (const f of foes) this._applyTag(f, eff.applyTagAll, eff.durationSec || 5.0);
    }
    // новая версия (этап 5): зелья здоровья мира первой версии лечат весь отряд (поле есть только у них)
    if (eff.healTeamPct) {
      for (const u of this._alive('player')) this._applyHeal(null, u, u.maxHp * eff.healTeamPct);
    }
    if (eff.immortalHeroSec) {
      hero.immortalSec = Math.max(hero.immortalSec, eff.immortalHeroSec);
      hero.spellDmgBonusSec = Math.max(hero.spellDmgBonusSec, eff.immortalHeroSec);
      hero.spellDmgBonusPct = Math.max(hero.spellDmgBonusPct, eff.spellDmgBonusPct || 0.5);
    }

    if (this.controlMode !== 'replay' && !auto) {
      this.recordedActions.push({ t: +this.time.toFixed(1), type: 'potion', id: potionId, targetIdx });
    }
    this.events.push({ t: +this.time.toFixed(1), type: 'potion', id: potionId });
    return true;
  }

  // -------------------------------------------------------------------------
  // Автономные действия юнитов (базовые атаки, «пасы» фамильяров, телеграфы)
  // -------------------------------------------------------------------------

  _triggerFamiliarPass(unit) {
    const def = unit.defConfig;
    const foes = this._alive(unit.side === 'player' ? 'enemy' : 'player');
    const allies = this._alive(unit.side);
    if (!foes.length) return;

    const dur = def.passDurationSec + (unit.stars >= 4 && def.passives?.star4?.extraDurationSec ? def.passives.star4.extraDurationSec : 0);
    // Кого спутник пометил — для луча паса и подписи на цели
    this._passTargets = [];
    if (this.decisions && unit.side === 'player') this.charms = Math.min(this.cfg.charms.max, this.charms + this.cfg.charms.perPass);
    this._runFamiliarPass(unit, def, foes, allies, dur);
    const marks = this._passTargets;
    this._passTargets = null;
    this._viewEvent({ type: 'pass', side: unit.side, slot: unit.slotIdx, unit: unit.id, marks });
  }

  _runFamiliarPass(unit, def, foes, allies, dur) {
    if (def.pass) return this._runGenericPass(unit, def, foes, allies, dur);

    if (unit.id === 'fam_badger') {
      const sh = Math.round(unit.maxHp * def.teamShieldHpPct * (unit.side === 'player' ? this.bondFx?.shieldMult || 1 : 1));
      for (const a of allies) a.shield += sh;
      const tgt = this._pickDefaultTarget(foes);
      if (tgt) {
        this._applyTag(tgt, 'knockdown', dur, unit);
        if (unit.stars >= 4 && def.passives?.star4?.targetAtkReducePct) {
          tgt.debuffs.atkReducePct = Math.max(tgt.debuffs.atkReducePct, def.passives.star4.targetAtkReducePct);
          tgt.debuffs.atkReduceSec = Math.max(tgt.debuffs.atkReduceSec, dur);
        }
      }
    } else if (unit.id === 'fam_fox') {
      const tgts = unit.stars >= 4 && def.passives?.star4?.targetsAll ? foes : foes.slice(0, def.targets || 3);
      for (const t of tgts) {
        this._applyDamage(unit, t, unit.atk * def.passAtkMult, { isFireOrBurn: true, isPass: true });
        this._applyTag(t, 'heat', dur, unit);
      }
    } else if (unit.id === 'fam_owl') {
      const hurt = allies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (hurt) this._applyHeal(unit, hurt, hurt.maxHp * def.healMaxHpPct);
      const tgt = this._pickHighestThreat(foes);
      if (tgt) this._applyTag(tgt, 'lunar_mark', dur, unit);
    } else if (unit.id === 'fam_raven') {
      const tgt = this._pickHighestThreat(foes);
      if (tgt) {
        this._applyDamage(unit, tgt, unit.atk * def.passAtkMult, { isPass: true });
        this._applyTag(tgt, 'frost', dur, unit);
        const slow = def.slowPct + (unit.stars >= 3 ? def.passives?.star3?.extraSlowPct || 0 : 0);
        tgt.debuffs.slowPct = Math.max(tgt.debuffs.slowPct, slow);
        tgt.debuffs.slowSec = Math.max(tgt.debuffs.slowSec, dur);
      }
    } else if (unit.id === 'fam_hedgehog') {
      for (const t of foes) {
        this._applyDamage(unit, t, unit.atk * def.passAtkMult, { isPass: true });
        this._applyTag(t, 'spores', dur, unit);
        t.debuffs.defReducePct = Math.max(t.debuffs.defReducePct, def.defReducePct);
        t.debuffs.defReduceSec = Math.max(t.debuffs.defReduceSec, dur);
        t.debuffs.healReducePct = Math.max(t.debuffs.healReducePct, def.healReducePct);
        t.debuffs.healReduceSec = Math.max(t.debuffs.healReduceSec, dur);
      }
    } else if (unit.id === 'fam_ash_wolf') {
      for (const t of foes) {
        this._applyDamage(unit, t, unit.atk * (def.passAtkMult || 1.25), { isFireOrBurn: true, isPass: true });
        this._applyTag(t, 'heat', dur, unit);
      }
    } else if (unit.id === 'fam_mirror_lynx') {
      const tgt = foes.find((f) => f.shield > 0) || this._pickHighestThreat(foes);
      if (tgt) {
        if (tgt.shield > 0) {
          unit.shield += tgt.shield;
          tgt.shield = 0;
        }
        this._applyDamage(unit, tgt, unit.atk * (def.passAtkMult || 1.15), { isPass: true });
        this._applyTag(tgt, 'mirror', dur, unit);
        const reflect = def.teamMirrorWardReflectPct + (unit.stars >= 4 ? def.passives?.star4?.extraReflectPct || 0 : 0);
        if (unit.side === 'player') this.playerMirrorWard = Math.max(this.playerMirrorWard, reflect);
        else this.enemyMirrorWard = Math.max(this.enemyMirrorWard, reflect);

        if (unit.stars >= 3 && def.passives?.star3?.stealSpdPct) {
          const sp = def.passives.star3.stealSpdPct;
          const sd = def.passives.star3.durationSec;
          tgt.debuffs.slowPct = Math.max(tgt.debuffs.slowPct, sp);
          tgt.debuffs.slowSec = Math.max(tgt.debuffs.slowSec, sd);
          unit.spdBonusPct = Math.max(unit.spdBonusPct, sp);
          unit.spdBonusSec = Math.max(unit.spdBonusSec, sd);
        }
      }
    }
  }

  /** Особый приём новых фамильяров (этап 2) — описан данными в units.<id>.pass. */
  _runGenericPass(unit, def, foes, allies, dur) {
    const p = def.pass;
    const fx = unit.side === 'player' ? this.bondFx || {} : {};
    const visible = this._visible(foes);
    let targets;
    switch (p.target) {
      case 'all': targets = visible; break;
      case 'front_row': targets = visible.filter((f) => f.row === 'front'); if (!targets.length) targets = visible.slice(0, 1); break;
      case 'backline': {
        const back = visible.filter((f) => f.row === 'back' || f.defConfig?.role === 'support');
        targets = [(back.length ? back : visible).slice().sort((a, b) => a.hp - b.hp)[0]];
        break;
      }
      case 'lowest_hp': targets = [visible.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]]; break;
      case 'highest': targets = [this._pickHighestThreat(visible)]; break;
      default: targets = [this._pickDefaultTarget(visible)];
    }
    targets = targets.filter(Boolean);
    const tagDur = dur * (p.heatDurationMult || 1);
    for (const t of targets) {
      let mult = p.dmgMult || 0;
      if (p.executeBelowPct && t.hp / t.maxHp < p.executeBelowPct) mult *= p.executeMult || 2;
      if (mult > 0) this._applyDamage(unit, t, unit.atk * mult, { isPass: true, isFireOrBurn: p.tag === 'heat' });
      if (!t.alive) continue;
      if (p.tag) this._applyTag(t, p.tag, tagDur, unit);
      if (p.stunSec) {
        t.stunSec = Math.max(t.stunSec, p.stunSec);
        if (fx.stunThornsAtkMult) this._applyDamage(unit, t, unit.atk * fx.stunThornsAtkMult, { isPass: true, canCrit: false });
      }
      if (p.slowPct) {
        t.debuffs.slowPct = Math.max(t.debuffs.slowPct, p.slowPct);
        t.debuffs.slowSec = Math.max(t.debuffs.slowSec, dur);
      }
    }
    if (fx.heatSpreads && p.tag === 'heat' && targets[0]) {
      const next = visible.find((f) => f.alive && !targets.includes(f));
      if (next) this._applyTag(next, 'heat', tagDur, unit);
    }
    if (p.teamShieldHpPct) {
      const sh = Math.round(unit.maxHp * p.teamShieldHpPct * (fx.shieldMult || 1));
      for (const a of allies) a.shield += sh;
    }
    if (p.healLowestPct) {
      const hurt = allies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (hurt) {
        this._applyHeal(unit, hurt, hurt.maxHp * p.healLowestPct);
        if (p.cleanse) {
          hurt.blindNextAttack = false;
          hurt.stunSec = 0;
          hurt.debuffs.burnSec = 0; hurt.debuffs.burnDps = 0;
        }
      }
    }
    if (p.teamHealPct || (fx.sporesHealPct && p.tag === 'spores')) {
      const pct = (p.teamHealPct || 0) + (p.tag === 'spores' ? fx.sporesHealPct || 0 : 0);
      for (const a of allies) this._applyHeal(unit, a, a.maxHp * pct);
    }
    if (p.teamSpdPct) {
      for (const a of allies) {
        a.spdBonusPct = Math.max(a.spdBonusPct, p.teamSpdPct);
        a.spdBonusSec = Math.max(a.spdBonusSec, p.teamSpdSec || dur);
      }
    }
  }

  _tickUnit(unit, dt) {
    if (!unit.alive) return;

    // Таймеры баффов/дебаффов
    if (unit.selfShieldCd > 0) unit.selfShieldCd = Math.max(0, unit.selfShieldCd - dt);
    if (unit.immortalSec > 0) unit.immortalSec = Math.max(0, unit.immortalSec - dt);
    if (unit.spellDmgBonusSec > 0) unit.spellDmgBonusSec = Math.max(0, unit.spellDmgBonusSec - dt);
    if (unit.spdBonusSec > 0) {
      unit.spdBonusSec = Math.max(0, unit.spdBonusSec - dt);
      if (unit.spdBonusSec <= 0) unit.spdBonusPct = 0;
    }

    if (unit.stealthSec > 0) unit.stealthSec = Math.max(0, unit.stealthSec - dt);
    const frostHeld = unit.side === 'enemy' && this.bondFx?.frostPersists
      && this.players.some((p) => p.alive && ['fam_raven', 'fam_snow_ermine', 'fam_frost_elk'].includes(p.id));
    for (const [tag, meta] of Object.entries(unit.tags)) {
      if (tag === 'frost' && frostHeld) continue;
      meta.remaining -= dt;
      if (meta.remaining <= 0) delete unit.tags[tag];
    }

    const d = unit.debuffs;
    if (d.defReduceSec > 0) { d.defReduceSec -= dt; if (d.defReduceSec <= 0) d.defReducePct = 0; }
    if (d.healReduceSec > 0) { d.healReduceSec -= dt; if (d.healReduceSec <= 0) d.healReducePct = 0; }
    if (d.atkReduceSec > 0) { d.atkReduceSec -= dt; if (d.atkReduceSec <= 0) d.atkReducePct = 0; }
    if (d.slowSec > 0) { d.slowSec -= dt; if (d.slowSec <= 0) d.slowPct = 0; }
    if (d.burnSec > 0) {
      const burnTick = d.burnDps * dt;
      d.burnSec -= dt;
      if (d.burnSec <= 0) d.burnDps = 0;
      const attackerSide = unit.side === 'player' ? 'enemy' : 'player';
      const fakeCaster = { side: attackerSide, crit: 0, alive: true };
      this._applyDamage(fakeCaster, unit, burnTick, { isFireOrBurn: true, isDot: true, canCrit: false, canMiss: false, canDodge: false });
      if (!unit.alive) return;
    }

    // Контроль: заморозка / оглушение
    if (unit.freezeSec > 0) {
      unit.freezeSec = Math.max(0, unit.freezeSec - dt);
      return;
    }
    if (unit.stunSec > 0) {
      unit.stunSec = Math.max(0, unit.stunSec - dt);
      return;
    }

    const foes = this._alive(unit.side === 'player' ? 'enemy' : 'player');
    if (!foes.length) return;
    if (unit.traitTimers) this._tickTraits(unit, dt, foes);

    // Активный телеграф босса / элиты
    if (unit.telegraphRemaining > 0) {
      unit.telegraphRemaining -= dt;
      if (unit.telegraphRemaining <= 0) {
        const tg = unit.defConfig.telegraph;
        const atkEff = unit.atk * (1 - d.atkReducePct);
        const targets = tg.target === 'all' ? foes : foes.filter((f) => f.row === 'front' && !f.knockedBack);
        const hitList = targets.length ? targets : [foes[0]];
        for (const f of hitList) {
          this._applyDamage(unit, f, atkEff * tg.atkMult, { isTelegraph: true });
        }
        this.events.push({ t: +this.time.toFixed(1), w: this.waveIndex, type: 'telegraph_hit', unit: unit.id, side: unit.side, slot: unit.slotIdx });
      }
      return;
    }

    // Старт нового телеграфа
    if (unit.telegraphTimer != null) {
      unit.telegraphTimer -= dt;
      if (unit.telegraphTimer <= 0) {
        unit.telegraphTimer = unit.defConfig.telegraph.intervalSec;
        unit.telegraphRemaining = unit.defConfig.telegraph.durationSec;
        if (this.decisions && unit.side === 'enemy') {
          this._cardTriggers.push({ kind: 'telegraph', enemySlot: unit.slotIdx });
          this._autoPotion('telegraph');
        }
        this.events.push({ t: +this.time.toFixed(1), w: this.waveIndex, type: 'telegraph_start', unit: unit.id, side: unit.side, slot: unit.slotIdx });
        return;
      }
    }

    // Спец-умения рядовых врагов (Briar / Wisp)
    if (unit.specialTimer != null) {
      unit.specialTimer -= dt;
      if (unit.specialTimer <= 0) {
        const sp = unit.defConfig.special;
        unit.specialTimer = sp.intervalSec;
        this._viewEvent({ type: 'special', side: unit.side, slot: unit.slotIdx, unit: unit.id, kind: sp.atkMult ? 'strike' : 'shield' });
        if (this.decisions && unit.id === 'enemy_briar' && unit.side === 'enemy' && this.charms > 0) this.charms -= 1;
        if (sp.atkMult) {
          const atkEff = unit.atk * (1 - d.atkReducePct);
          const front = foes.filter((f) => f.row === 'front' && !f.knockedBack);
          const hitList = front.length ? front : [foes[0]];
          for (const f of hitList) this._applyDamage(unit, f, atkEff * sp.atkMult, { isSpecial: true });
        }
        if (sp.shieldHpPct) {
          const allies = this._alive(unit.side);
          unit.shield += Math.round(unit.maxHp * sp.shieldHpPct);
          if (sp.healAllyHpPct && allies.length) {
            const low = allies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
            this._applyHeal(unit, low, low.maxHp * sp.healAllyHpPct);
          }
        }
      }
    }

    // Автономный «пас» фамильяра
    if (unit.passTimer != null) {
      unit.passTimer -= dt;
      if (unit.passTimer <= 0) {
        unit.passTimer = unit.defConfig.passIntervalSec
          * (unit.id === 'fam_leshy' && unit.side === 'player' && this.bondFx?.leshyPassIntervalMult ? this.bondFx.leshyPassIntervalMult : 1);
        this._triggerFamiliarPass(unit);
      }
    }

    // Базовая автоатака
    const spdEff = Math.max(0.25, unit.spd * (1 + unit.spdBonusPct) * (1 - d.slowPct));
    unit.attackTimer -= dt * (spdEff / Math.max(0.2, unit.spd));
    if (unit.attackTimer <= 0) {
      unit.attackTimer += 1 / Math.max(0.2, unit.spd);
      const tgt = this._pickDefaultTarget(foes);
      if (!tgt) return;

      const atkEff = unit.atk * (1 - d.atkReducePct);
      let mult = 1.0;
      if (unit.isHero) {
        unit.basicShotCount += 1;
        const amu = unit.side === 'player' ? this.playerAmulets : this.enemyAmulets;
        mult = (unit.evo?.dmgMult || 1.0) * (1 + (amu?.heroBasicDmgPct || 0));
        if (unit.evo?.homingEveryShots && unit.basicShotCount % unit.evo.homingEveryShots === 0) {
          mult += unit.evo.homingBonusMult || 0;
        }
      }
      this._applyDamage(unit, tgt, atkEff * mult);

      // Пассивка 3★ Искры-Лисы: пассивный поджог
      if (unit.id === 'fam_fox' && unit.stars >= 3 && tgt.alive) {
        const p3 = unit.defConfig.passives.star3;
        if (this.rng() < p3.basicAttackBurnChance) {
          tgt.debuffs.burnDps = Math.max(tgt.debuffs.burnDps, unit.atk * this.cfg.combat.burnAtkPctPerSec);
          tgt.debuffs.burnSec = Math.max(tgt.debuffs.burnSec, p3.burnSec);
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // ИИ управления героем: «честный автобой» vs «умный ручной игрок»
  // -------------------------------------------------------------------------

  _runAutoAI(side) {
    // Раздел 4.5: автобой тратит Искры по мере накопления (приоритет: заклинание за 1 искра, затем за 2),
    // не ждёт «пасы», не сбивает телеграфы, не тратит зелья.
    const spells = (side === 'player' ? this.playerSpells : this.enemySpells)
      .slice()
      .sort((a, b) => this.cfg.spells[a].sparkCost - this.cfg.spells[b].sparkCost);
    const sparks = side === 'player' ? this.playerSparks : this.enemySparks;
    for (const sid of spells) {
      if (sparks >= this.cfg.spells[sid].sparkCost) {
        this.castHeroSpell(side, sid, null);
        return;
      }
    }
  }

  _runManualSmartAI() {
    const foes = this._alive('enemy');
    const hero = this.players.find((u) => u.isHero && u.alive);
    if (!hero || !foes.length) return;

    // 1. Реакция на телеграф босса/элиты (срыв Льдом / Флаконом Стужи или уворот Дымом)
    const telegraphing = foes.find((f) => f.telegraphRemaining > 0 && f.telegraphRemaining <= 1.6);
    if (telegraphing) {
      if (this.playerSpells.includes('spell_ice') && this.playerSparks >= this.cfg.spells.spell_ice.sparkCost) {
        this.castHeroSpell('player', 'spell_ice', telegraphing.slotIdx);
        return;
      }
      if (this.usePotion('pot_frost_vial', telegraphing.slotIdx)) return;
      if (this.playerDodgeSec <= 0 && this.usePotion('pot_smoke')) return;
    }

    // 2. Срочное спасение героя Эликсиром Второго Дыхания
    if (hero.hp / hero.maxHp < 0.35 && hero.immortalSec <= 0) {
      if (this.usePotion('pot_second_breath')) return;
    }

    // 3. Снятие вражеских щитов Лунной водой
    const totalEnemyShield = foes.reduce((s, f) => s + f.shield, 0);
    if (totalEnemyShield > 120 && this.usePotion('pot_lunar_water')) return;

    // 4. Подготовка массовой «Вспышки» Горючим нектаром при 2+ врагах
    const anyHeat = foes.some((f) => f.tags.heat?.remaining > 0);
    if (!anyHeat && foes.length >= 2 && this.playerSpells.includes('spell_fire') && this.playerSparks >= 1) {
      if (this.usePotion('pot_fire_nectar')) {
        this.castHeroSpell('player', 'spell_fire', foes[0].slotIdx);
        return;
      }
    }

    // 5. Ищем самую сильную доступную реакцию по текущим «пасам» на врагах
    let best = null;
    for (const sid of this.playerSpells) {
      const sp = this.cfg.spells[sid];
      if (this.playerSparks < sp.sparkCost) continue;
      for (const f of foes) {
        const m = this._findReaction(sid, f);
        if (!m) continue;
        // Оценка ценности реакции (приоритет: Треск брони по боссу/жирным, Вспышка по 2+ врагам, Сорвать покров по щиту)
        let score = m.reaction.dmgMult * sp.skillMult;
        if (m.reaction.aoe) score *= Math.min(2.5, foes.length);
        if (m.reaction.id === 'veil_strip' && f.shield > 0) score *= 2.0;
        if (m.reaction.id === 'armor_shatter' && (f.isBoss || f.def >= 30)) score *= 1.5;
        // Умный игрок бьёт реакцией того, кто вот-вот ударит: ход сорвётся
        if (this._moveImminent(f)) score *= 1.4;
        if (!best || score > best.score) best = { sid, targetIdx: f.slotIdx, score };
      }
    }
    if (best) {
      this.castHeroSpell('player', best.sid, best.targetIdx);
      return;
    }

    // 6. Резерв Искр: если скоро телеграф (< 3.0 с) и есть Лёд — держим 2 Искры; иначе держим 1 Искру под скорый «пас»
    const incomingTelegraph = foes.some((f) => f.telegraphTimer != null && f.telegraphTimer < 3.0);
    const soonPass = this.players.some((u) => u.alive && u.passTimer != null && u.passTimer <= 2.4);
    const reserveSparks = incomingTelegraph && this.playerSpells.includes('spell_ice')
      ? 2
      : (soonPass ? 1 : 0);

    // 7. Искрой Ярости добираем Искры при открытом «пасе» или на волне с боссом/несколькими врагами
    const hasTagWaiting = foes.some((f) => Object.keys(f.tags).length > 0);
    if (hasTagWaiting && this.playerSparks < 2 && this.usePotion('pot_fury_spark')) return;

    // 8. Добивание последнего слабого врага без лишнего ожидания
    const totalFoeHp = foes.reduce((s, f) => s + f.hp + f.shield, 0);
    if (totalFoeHp <= hero.atk * 2.4 && this.playerSparks >= 1) {
      const cheap = this.playerSpells
        .filter((sid) => this.playerSparks >= this.cfg.spells[sid].sparkCost)
        .sort((a, b) => this.cfg.spells[a].sparkCost - this.cfg.spells[b].sparkCost);
      if (cheap.length) {
        this.castHeroSpell('player', cheap[0], foes[0].slotIdx);
        return;
      }
    }

    // 9. Если есть Искры сверх резерва (или шкала заполнена >= 3 при отсутствии скорого паса) — тратим в приоритетную цель
    const spendThreshold = Math.max(reserveSparks + 1, soonPass ? 3 : 2);
    if (this.playerSparks >= spendThreshold || this.playerSparks >= this.cfg.combat.maxSparks) {
      const affordable = this.playerSpells
        .filter((sid) => this.playerSparks - this.cfg.spells[sid].sparkCost >= reserveSparks)
        .sort((a, b) => this.cfg.spells[b].skillMult / this.cfg.spells[b].sparkCost - this.cfg.spells[a].skillMult / this.cfg.spells[a].sparkCost);
      if (affordable.length) {
        const tgt = this._pickHighestThreat(foes);
        this.castHeroSpell('player', affordable[0], tgt?.slotIdx ?? null);
      }
    }
  }

  queueAction(action) {
    this.interactiveQueue.push(action);
  }

  // -------------------------------------------------------------------------
  // Один шаг симуляции (tickSec = 0.1 c)
  // -------------------------------------------------------------------------

  step() {
    if (this.finished) return;
    if (this.pendingCard) return; // карта паузы ждёт выбора: время стоит
    const dt = this.tickSec;
    this.time = +(this.time + dt).toFixed(4);

    if (this.playerDodgeSec > 0) this.playerDodgeSec = Math.max(0, this.playerDodgeSec - dt);

    // Регенерация общих Искр магии (ускоряется Лунным маятником и пассивкой 3★ Совы)
    const pSparkRate = 1 + (this.playerAmulets.sparkRegenPct || 0) + (this.playerAuras.sparkRegenBonusPct || 0);
    if (this.playerSparks < this.cfg.combat.maxSparks) {
      this.playerSparkAccum += dt * pSparkRate;
      while (this.playerSparkAccum >= this.cfg.combat.sparkRegenSec && this.playerSparks < this.cfg.combat.maxSparks) {
        this.playerSparkAccum -= this.cfg.combat.sparkRegenSec;
        this.playerSparks += 1;
      }
    }
    if (this.mode === 'arena') {
      const eSparkRate = 1 + (this.enemyAmulets?.sparkRegenPct || 0) + (this.enemyAuras?.sparkRegenBonusPct || 0);
      if (this.enemySparks < this.cfg.combat.maxSparks) {
        this.enemySparkAccum += dt * eSparkRate;
        while (this.enemySparkAccum >= this.cfg.combat.sparkRegenSec && this.enemySparks < this.cfg.combat.maxSparks) {
          this.enemySparkAccum -= this.cfg.combat.sparkRegenSec;
          this.enemySparks += 1;
        }
      }
    }

    // Применение действий игрока (replay / interactive / auto / manual_ai)
    if (this.controlMode === 'replay') {
      while (this.replayCursor < this.replayActions.length && this.replayActions[this.replayCursor].t <= this.time + 1e-6) {
        const act = this.replayActions[this.replayCursor++];
        if (act.type === 'spell') this.castHeroSpell('player', act.id, act.targetIdx ?? null);
        else if (act.type === 'potion') this.usePotion(act.id, act.targetIdx ?? null);
        else if (act.type === 'charms') this.castCharms();
      }
    } else if (this.controlMode === 'interactive') {
      while (this.interactiveQueue.length) {
        const act = this.interactiveQueue.shift();
        if (act.type === 'spell') this.castHeroSpell('player', act.id, act.targetIdx ?? null);
        else if (act.type === 'potion') this.usePotion(act.id, act.targetIdx ?? null);
        else if (act.type === 'charms') this.castCharms();
      }
    } else if (this.controlMode === 'auto') {
      this._runAutoAI('player');
      if (this.decisions && this.charms >= this.cfg.charms.max) this.castCharms();
    } else if (this.controlMode === 'manual_ai') {
      this._runManualSmartAI();
      if (this.decisions && this.charms >= this.cfg.charms.max) this.castCharms();
    }

    // ИИ Защитника на Арене (без зелий)
    if (this.mode === 'arena') {
      this._runAutoAI('enemy');
    }

    // Связка «Пар»: «Клубы пара» сами каждые N секунд
    if (this.bondAutoTimer != null) {
      this.bondAutoTimer -= dt;
      if (this.bondAutoTimer <= 0) {
        this.bondAutoTimer = this.bondFx.everySec || 8;
        const tgt = this._pickHighestThreat(this._alive('enemy'));
        if (tgt) {
          tgt.blindNextAttack = true;
          this._viewEvent({ type: 'bond', bond: 'steam', side: 'enemy', slot: tgt.slotIdx });
        }
      }
    }

    // Тик всех бойцов
    for (const u of this.players) this._tickUnit(u, dt);
    for (const u of this.enemies) this._tickUnit(u, dt);

    if (this.decisions) {
      if (this.travelPotion) {
        if (this.players.some((u) => u.alive && u.hp < u.maxHp * 0.4)) this._autoPotion('ally_low');
        if (this.enemies.some((u) => u.alive && u.shield > 0)) this._autoPotion('enemy_shield');
      }
      this._processCardTriggers();
    }

    // Проверка исхода волны / боя
    const pAlive = this._alive('player');
    const eAlive = this._alive('enemy');

    if (!pAlive.length) {
      this.finished = true;
      this.victory = false;
      this.finishReason = 'squad_wiped';
      return;
    }

    if (!eAlive.length) {
      if (this.waveIndex + 1 < this.waves.length) {
        this._spawnWave(this.waveIndex + 1);
      } else {
        this.finished = true;
        this.victory = true;
        this.finishReason = 'all_waves_cleared';
      }
      return;
    }

    if (this.time >= this.maxTime) {
      this.finished = true;
      this.victory = false;
      this.finishReason = 'timeout';
    }
  }

  runToEnd() {
    while (!this.finished) this.step();
    return this.getResult();
  }

  getResult() {
    const enemyHpNow = this.enemies.reduce((s, e) => s + Math.max(0, e.hp), 0);
    const enemyHpMax = this.enemies.reduce((s, e) => s + e.maxHp, 0) || 1;
    const remainingEnemyHpPct = this.victory ? 0 : +(enemyHpNow / enemyHpMax).toFixed(4);

    const playerHpNow = this.players.reduce((s, u) => s + Math.max(0, u.hp), 0);
    const playerHpMax = this.players.reduce((s, u) => s + u.maxHp, 0) || 1;
    const finalPlayerHpPct = +(playerHpNow / playerHpMax).toFixed(4);

    const triggerRevengeOffer = !this.victory
      && this.waveIndex === this.waves.length - 1
      && remainingEnemyHpPct > 0
      && remainingEnemyHpPct < this.cfg.arenaAndShop.revengeHpThresholdPct;

    const summary = {
      version: this.cfg.version,
      mode: this.mode,
      seed: this.seed,
      victory: this.victory,
      reason: this.finishReason,
      elapsedSec: +this.time.toFixed(1),
      wavesCleared: this.victory ? this.waves.length : this.waveIndex,
      totalWaves: this.waves.length,
      remainingEnemyHpPct,
      finalPlayerHpPct,
      triggerRevengeOffer,
      stats: this.stats,
      actionsLog: this.controlMode === 'replay' ? this.replayActions : this.recordedActions,
    };
    if (this.decisions) {
      const best = Object.entries(this.stats.reactionCounts).sort((a, b) => b[1] - a[1])[0] || null;
      summary.whatWorked = { bestReaction: best, cards: this.stats.cards, charmsUsed: this.stats.charmsUsed, autoPotions: this.stats.autoPotions };
    }

    const digestSrc = JSON.stringify({
      s: summary.seed,
      v: summary.victory,
      t: summary.elapsedSec,
      w: summary.wavesCleared,
      eh: summary.remainingEnemyHpPct,
      ph: summary.finalPlayerHpPct,
      td: summary.stats.totalPlayerDamage,
      rx: summary.stats.reactionsTriggered,
      pu: summary.stats.potionsUsed,
    });
    summary.digest = fnv1aHex(digestSrc);
    return summary;
  }
}

export function simulateCombat(cfg, spec) {
  return new CombatEngine(cfg, spec).runToEnd();
}

export function verifyCombatReplay(cfg, spec, actionsLog) {
  return simulateCombat(cfg, { ...spec, controlMode: 'replay', actionsLog });
}
