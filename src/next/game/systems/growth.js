/**
 * src/v2/state/systems/growth.js — этап 7 «Рост без сюжета» (дизайн v3.3: 10.5, 10.6, 15.1, 15.2).
 *
 * Башня снов на 100 этажей: вехи каждые 5 этажей (сапфиры, знаки Башни, жетон), особые награды
 * (Астрал, осколки Рыси и Белки, звание), страницы дневника Ткача и Лавка знаков. Глубина сна I–V
 * у пробуждённой поляны: кошмары +8 уровней за ступень, вожак открывает следующую. Разломы сна:
 * уровень на выбор, свойства недели, награда растёт с уровнем, рекорд даёт мифические осколки.
 * «Лучшая победа» — уровень самого сильного убитого босса: открывает режимы раньше сюжета.
 * Профиль и рейтинг «Сильнейшие ведьмы края». Данные — config/growth.json; методы подмешиваются
 * в GameStateStore; `this` — хранилище состояния.
 */

import growthConfig from '../../../../config/growth.json' with { type: 'json' };
import chapter1 from '../../../../config/chapter1/chapter.json' with { type: 'json' };
import { mskDateInfo } from '../time.js';
import { SEED_OFFERS, SEED_DROPS, seedItem } from '../../config/greenhouse.js';

export const GROWTH = growthConfig;

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
  return h;
}

const chapterGlade = (id) => chapter1.glades.find((g) => g.id === id);

export class GrowthSystem {
  /** Состояние роста в сохранении (поле добавляется лениво: старые сохранения читаются). */
  get growth() {
    const d = this.data;
    d.growth ||= {};
    const g = d.growth;
    g.bestVictory ||= null;
    g.diaryRead ||= [];
    g.depth ||= {};
    g.signs ||= [];
    g.towerShop ||= { date: null, bought: {} };
    g.rift ||= { best: 0, weekKey: null, weekBest: 0 };
    return g;
  }

  // --- «Лучшая победа» ---

  get bestVictoryLevel() {
    return this.growth.bestVictory?.level || 0;
  }

  /** Победа над боссом: записываем, если она сильнее прежней. */
  recordVictory(level, label, enemyId = null) {
    const g = this.growth;
    if (g.bestVictory && g.bestVictory.level >= level) return false;
    const prev = g.bestVictory?.level || 0;
    g.bestVictory = { level, label, enemyId };
    this._emit('best_victory', { level, label, prev });   // этап 10: мир показывает новую «Лучшую победу»
    return true;
  }

  // --- Башня снов: 100 этажей ---

  get towerMaxFloor() {
    return this.cfg.tower.maxFloor || this.cfg.tower.mvpMaxFloor;
  }

  /** Награда вехи (каждые 5 этажей) — вместо старых амулетов и звёздных жетонов. */
  towerMilestone(floor) {
    if (floor % (this.cfg.tower.bossEvery || 5) !== 0) return null;
    const M = growthConfig.tower.milestone;
    const reward = {
      sapphires: M.sapphiresBase + M.sapphiresPerFloor * floor,
      tower_sign: M.signsBase + M.signsPer10 * Math.floor(floor / 10),
    };
    if (floor % M.tokenEvery === 0) reward.lunar_token = 1;
    if (floor % SEED_DROPS.towerEvery === 0) reward[seedItem(SEED_DROPS.towerSeed)] = 1;   // этап 10: семя Оранжереи
    const sp = growthConfig.tower.specials[String(floor)];
    for (const [k, v] of Object.entries(sp?.reward || {})) reward[k] = (reward[k] || 0) + v;
    return { reward, special: sp || null };
  }

  /** Первое прохождение этажа: монеты, пыль, сапфиры; веха; дневник; «Лучшая победа» за босса. */
  claimTowerFloor(floor) {
    const d = this.data;
    if (floor <= d.maxTowerFloor) return {};
    d.maxTowerFloor = floor;
    this._ladderFirst?.('tower');   // этап 10: шестая ступень — первый этаж
    const base = this.cfg.tower.floorRewardBase;
    const rewards = {
      coins: Math.round(base.coins * (1 + (Math.min(floor, 40) - 1) * 0.15) + Math.max(0, floor - 40) * 20),
      rune_dust: base.rune_dust + Math.floor(floor / 5),
      sapphires: base.sapphires,
    };
    const ms = this.towerMilestone(floor);
    if (ms) {
      for (const [k, v] of Object.entries(ms.reward)) rewards[k] = (rewards[k] || 0) + v;
      if (ms.special?.spell) this.unlockSpell(ms.special.spell);
      if (ms.special?.title && !this.growth.signs.includes('tower_title')) this.growth.signs.push('tower_title');
      this.recordVictory(floor, `Башня снов, этаж ${floor}`, null);
    }
    this._grantGrowth(rewards);
    return rewards;
  }

  _grantGrowth(reward) {
    for (const [k, v] of Object.entries(reward || {})) {
      if (k === 'coins') this.data.coins += v;
      else if (k === 'sapphires') this.data.sapphires += v;
      else if (k === 'moonEnergy') this.data.moonEnergy += v;
      else if (k.endsWith('_shards') && this.data.units[k.slice(0, -7)]) this.addFamiliarShards(k.slice(0, -7), v);
      else this.addItem(k, v);
    }
  }

  /** Страницы дневника Ткача: открытые по этажам и непрочитанные. */
  get weaverDiary() {
    const read = new Set(this.growth.diaryRead);
    return growthConfig.tower.diary.map((p) => ({ ...p, open: this.data.maxTowerFloor >= p.floor, read: read.has(p.floor) }));
  }

  readDiaryPage(floor) {
    const p = this.weaverDiary.find((x) => x.floor === floor);
    if (!p || !p.open) return { ok: false, reason: 'locked' };
    if (!p.read) this.growth.diaryRead.push(floor);
    this._emit('diary_read', { floor });
    return { ok: true, page: p };
  }

  /** Лавка знаков Башни: осколки Белки и Рыси, жетон, пыль; лимиты на день. */
  get towerShop() {
    const g = this.growth;
    const today = mskDateInfo().dateStr;
    if (g.towerShop.date !== today) g.towerShop = { date: today, bought: {} };
    // этап 10: с Оранжереей в Лавке знаков — семена
    return [...growthConfig.tower.shop, ...(this.greenhouseOpen ? SEED_OFFERS : [])].map((o) => {
      const bought = g.towerShop.bought[o.id] || 0;
      const locked = o.minFloor && this.data.maxTowerFloor < o.minFloor;
      return { ...o, bought, soldOut: bought >= o.limit, locked: !!locked };
    });
  }

  buyTowerShop(offerId) {
    const o = this.towerShop.find((x) => x.id === offerId);
    if (!o) return { ok: false, reason: 'unknown' };
    if (o.locked) return { ok: false, reason: 'locked' };
    if (o.soldOut) return { ok: false, reason: 'sold_out' };
    if (this.itemQty('tower_sign') < o.price) return { ok: false, reason: 'signs' };
    this.addItem('tower_sign', -o.price);
    this.growth.towerShop.bought[o.id] = o.bought + 1;
    this._grantGrowth({ [o.itemId]: o.qty });
    this._emit('tower_shop', { offerId });
    return { ok: true, itemId: o.itemId, qty: o.qty };
  }

  // --- Глубина сна I–V ---

  depthState(gladeId) {
    const g = this.growth;
    g.depth[gladeId] ||= { current: 1, unlocked: 1 };
    return g.depth[gladeId];
  }

  /** Глубина — у пробуждённой поляны, с седьмой ступени лестницы (этап 10). */
  depthOpen(gladeId) {
    const ws = this.data.worldState;
    return (ws.awakenedGlades?.includes(gladeId) || ws.masteredGlades.includes(gladeId)) && this.ladderOpen('depth');
  }

  /** Прибавка к уровню кошмаров поляны от выбранной глубины (I — 0, V — +32). */
  depthLevelBonus(gladeId) {
    if (!this.depthOpen(gladeId)) return 0;
    return (this.depthState(gladeId).current - 1) * growthConfig.depth.levelStep;
  }

  depthLootMult(gladeId) {
    if (!this.depthOpen(gladeId)) return 1;
    return growthConfig.depth.lootMult[this.depthState(gladeId).current - 1] || 1;
  }

  setDepth(gladeId, depth) {
    if (!this.depthOpen(gladeId)) return { ok: false, reason: 'asleep' };
    const st = this.depthState(gladeId);
    if (depth < 1 || depth > st.unlocked) return { ok: false, reason: 'locked' };
    st.current = depth;
    if (depth >= 2) this._ladderFirst('depth');   // этап 10: седьмая ступень — «зайти на глубину II»
    this._emit('depth_set', { gladeId, depth });
    return { ok: true };
  }

  /** Вожак глубины d: страж поляны + 8 за ступень (на П1: 7, 15, 23, 31, 39). */
  leaderLevel(gladeId, depth = this.depthState(gladeId).current) {
    const cg = chapterGlade(gladeId);
    return (cg?.guard.level || 1) + (depth - 1) * growthConfig.depth.levelStep;
  }

  leaderMeta(gladeId) {
    if (!this.depthOpen(gladeId)) return null;
    const cg = chapterGlade(gladeId);
    const depth = this.depthState(gladeId).current;
    const bonus = (depth - 1) * growthConfig.depth.levelStep;
    return {
      mode: 'leader', gladeId, depth,
      enemyLevel: cg.levels[1] + bonus, guardLevel: this.leaderLevel(gladeId, depth),
      title: `Вожак глубины ${growthConfig.depth.names[depth - 1]}`, returnScene: 'HubScene',
    };
  }

  /** Победа над вожаком: следующая глубина, награда, «Лучшая победа», знак на V. */
  resolveLeader(meta) {
    const st = this.depthState(meta.gladeId);
    const D = growthConfig.depth;
    const depth = meta.depth || st.current;
    const rewards = {};
    for (const [k, v] of Object.entries(D.leaderReward)) rewards[k] = Math.round(v * depth);
    // этап 10: вожак глубины IV–V в первый раз роняет семя Плакун-травы
    if (depth >= SEED_DROPS.leaderDepth && depth >= st.unlocked) rewards[seedItem(SEED_DROPS.leaderSeed)] = 1;
    if (depth >= 2) this._ladderFirst('depth');
    if (depth >= st.unlocked && st.unlocked < D.steps) st.unlocked = depth + 1;
    const name = this.cfg.worldAndEnergy.glades.find((g) => g.id === meta.gladeId)?.name || meta.gladeId;
    this.recordVictory(this.leaderLevel(meta.gladeId, depth), `вожак: ${name}, глубина ${D.names[depth - 1]}`, chapterGlade(meta.gladeId)?.guard.template);
    if (depth === D.steps && !this.growth.signs.includes(`mistress_${meta.gladeId}`)) this.growth.signs.push(`mistress_${meta.gladeId}`);
    this._grantGrowth(rewards);
    return rewards;
  }

  // --- Разломы сна ---

  /** Разломы — по Поляне 2 или «Лучшей победе» 15 (после дела пекаря; объявляет режиссёр после ступеней лестницы). */
  get riftOpen() {
    const U = growthConfig.rift.unlock;
    return this.ladderOpen('powers') && (this.data.worldState.masteredGlades.includes(U.glade) || this.bestVictoryLevel >= U.bestVictory);
  }

  /** Свойства недели: меняются раз в неделю по МСК. */
  get riftWeek() {
    const weekKey = mskDateInfo().weekKey;
    const list = growthConfig.rift.weeklyTraits;
    const traits = list[hash(weekKey) % list.length];
    const r = this.growth.rift;
    if (r.weekKey !== weekKey) { r.weekKey = weekKey; r.weekBest = 0; }
    return { weekKey, traits };
  }

  riftEnemyLevel(level) {
    const R = this.cfg.rift;
    return R.baseLevel + R.levelStep * (Math.max(1, level) - 1);
  }

  riftBossLevel(level) {
    return this.riftEnemyLevel(level) + this.cfg.rift.bossBonus;
  }

  riftMeta(level) {
    if (!this.riftOpen) return null;
    const L = Math.max(1, Math.min(level, this.growth.rift.best + 1));
    return {
      mode: 'rift', riftLevel: L, riftTraits: this.riftWeek.traits,
      enemyLevel: this.riftEnemyLevel(L), guardLevel: this.riftBossLevel(L),
      title: `Разлом сна, уровень ${L}`, returnScene: 'HubScene',
    };
  }

  riftReward(level) {
    const R = growthConfig.rift.reward;
    return { coins: R.coinsBase + R.coinsPerLevel * level, rune_dust: R.dustBase + Math.floor(level / 2) * R.dustPer2 };
  }

  resolveRift(meta) {
    const r = this.growth.rift;
    this.riftWeek;
    const L = meta.riftLevel || 1;
    const rewards = this.riftReward(L);
    if (L > r.best) {
      r.best = L;
      rewards.sapphires = growthConfig.rift.reward.sapphiresPerRecord;
      const RS = growthConfig.rift.recordShards;
      if (L % RS.every === 0) rewards[`${RS.unitId}_shards`] = RS.qty;
      if (L % SEED_DROPS.riftEvery === 0) rewards[seedItem(SEED_DROPS.riftSeed)] = 1;   // этап 10: семя Огнецвета
    }
    r.weekBest = Math.max(r.weekBest, L);
    this.recordVictory(this.riftBossLevel(L), `Разлом сна, уровень ${L}`, this.cfg.rift.bosses[(L - 1) % this.cfg.rift.bosses.length]);
    this._grantGrowth(rewards);
    return rewards;
  }

  // --- Профиль и рейтинг ---

  get heroProfile() {
    const g = this.growth;
    const warlock = this.data.heroGender === 'warlock';
    const titles = [];
    if (g.signs.includes('tower_title')) titles.push(growthConfig.tower.title[warlock ? 'warlock' : 'witch']);
    for (const s of g.signs) {
      if (!s.startsWith('mistress_')) continue;
      const name = this.cfg.worldAndEnergy.glades.find((x) => x.id === s.slice(9))?.name || s;
      titles.push(`${warlock ? growthConfig.depth.signLabelWarlock : growthConfig.depth.signLabel}: ${name}`);
    }
    // Этап 9: звание Круга ведьм (с победы в Круге)
    if (this.circleOpen && this.data.arena.circle?.wins) titles.push(this.circleTitle.name);
    return {
      nickname: this.data.nickname,
      heroLevel: this.heroLevel,
      power: this.squadPower,
      bestVictory: g.bestVictory,
      towerFloor: this.data.maxTowerFloor,
      riftBest: g.rift.best,
      titles,
    };
  }

  /** Очки рейтинга: «Лучшая победа» главнее, этаж Башни решает при равенстве. */
  ratingScore(best, tower) {
    return best * 1000 + tower;
  }

  /** «Сильнейшие ведьмы края»: соперники вокруг игрока (до сервера — детерминированные). */
  get strongestRating() {
    const R = growthConfig.rating;
    const me = this.heroProfile;
    const myBest = me.bestVictory?.level || 0;
    const seed = String(this.data.userId || 'guest');
    const rows = [];
    for (let i = 0; i < R.rivals; i++) {
      const h = hash(`${seed}:rival:${i}`);
      // Соперники стоят на лестнице от новичков до сильных (до сервера — постоянные для игрока)
      const best = Math.max(1, R.ladderFrom + Math.floor(i * R.ladderStep) + (h % 5));
      const tower = Math.max(1, Math.round(best * 0.9 + ((h >> 8) % 7) - 3));
      rows.push({ name: R.names[h % R.names.length], best, tower, me: false });
    }
    rows.push({ name: me.nickname || 'Ты', best: myBest, tower: me.towerFloor, me: true });
    rows.sort((a, b) => this.ratingScore(b.best, b.tower) - this.ratingScore(a.best, a.tower) || (a.me ? -1 : 1));
    rows.forEach((r, i) => { r.pos = i + 1; });
    return { title: R.title, top: rows.slice(0, 10), me: rows.find((r) => r.me), total: rows.length };
  }
}
