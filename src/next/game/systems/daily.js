/**
 * src/v2/state/systems/daily.js — этап 6 «Каждый день» (дизайн v3.3: 10.6, 12.4, 13.5, 16.3, 17.1).
 *
 * Лавка Фрола (полка дня), Охота за энергию вместо рейдов, задания дня с сундуком, просьбы жителей,
 * огород (семена — с первой собранной травы), каравай пекаря по утрам. Сутки — по МСК. Данные — config/daily.json.
 * Новая версия, этап 9: занятия открываются по лестнице открытий (systems/ladder.js) — Охота, огород, Лавка Фрола,
 * просьбы и задания дня по одному; первая охота и первая покупка у Фрола — даром. Методы подмешиваются в GameStateStore.
 */

import dailyConfig from '../../../../config/daily.json' with { type: 'json' };
import { mskDateInfo } from '../time.js';
import { calcTowerTargetPower } from '../../../../engine/combatSim.js';
import { STARTER_REQUEST } from '../../config/ladder.js';

export const DAILY = dailyConfig;
const H = 3600 * 1000;

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** Детерминированный выбор из списка по строке-семени. */
function pickBy(list, seed) {
  return list[hash(seed) % list.length];
}

export class DailySystem {
  get dailyOpen() {
    return this.data.worldState.masteredGlades.includes(dailyConfig.unlockGlade);
  }

  /** Состояние суток: сбрасывается в полночь МСК. */
  get daily() {
    const d = this.data;
    const today = mskDateInfo().dateStr;
    d.daily ||= {};
    if (d.daily.date !== today) {
      d.daily = {
        date: today,
        counters: {},
        tasksClaimed: {},
        chestClaimed: false,
        requestsDone: {},
        frolBought: {},
        frolRefresh: 0,
        karavai: d.daily.karavai === today ? today : null,
      };
    }
    return d.daily;
  }

  /** Счётчик заданий дня (травы, кошмары, варка…). */
  bumpDaily(counter, n = 1) {
    if (!n) return;
    const c = this.daily.counters;
    c[counter] = (c[counter] || 0) + n;
  }

  /** Подписка на события хранилища: задания дня считаются сами, семена огорода — с первой травы. */
  _dailyOnEvent(evt, p) {
    if (evt === 'zone_harvest') {
      this.bumpDaily('herbs', p?.qty || 1);
      const herb = p?.herb;
      if (herb && dailyConfig.garden.seeds[herb]) this._learnSeed(herb);
    } else if (evt === 'combat_victory' && p?.meta?.mode !== 'tutorial') this.bumpDaily('kills', Math.max(1, p?.result?.enemiesDefeated || p?.meta?.enemies?.length || 1));
    else if (evt === 'potion_brewed' || evt === 'potion_claimed') this.bumpDaily('brews', 1);
    else if (evt === 'summon') this.bumpDaily('summons', p?.count || 1);
    else if (evt === 'treat_feed') this.bumpDaily('treats', 1);
    else if (evt === 'zone_chest') this.bumpDaily('chests', 1);
  }

  _grantDaily(reward) {
    for (const [k, v] of Object.entries(reward || {})) {
      if (k === 'coins') this.data.coins += v;
      else if (k === 'sapphires') this.data.sapphires += v;
      else if (k === 'moonEnergy') this.data.moonEnergy += v;
      else if (k.endsWith('_shards') && this.data.units[k.slice(0, -7)]) this.addFamiliarShards(k.slice(0, -7), v);
      else this.addItem(k, v);
    }
  }

  _dailySeed(tag) {
    return `${this.daily.date}:${this.data.userId || ''}:${tag}`;
  }

  // --- Задания дня ---

  get dailyTasks() {
    const pool = dailyConfig.tasks.pool;
    const n = Math.min(dailyConfig.tasks.perDay, pool.length);
    // Без повторов: порядок пула сдвигается по дню
    const start = hash(this._dailySeed('tasks')) % pool.length;
    const list = [];
    for (let i = 0; i < n; i++) list.push(pool[(start + i) % pool.length]);
    const dd = this.daily;
    return list.map((t) => {
      const have = Math.min(t.need, dd.counters[t.counter] || 0);
      return { ...t, have, done: have >= t.need, claimed: !!dd.tasksClaimed[t.id] };
    });
  }

  claimDailyTask(taskId) {
    if (!this.ladderOpen('requests')) return { ok: false, reason: 'locked' };
    const t = this.dailyTasks.find((x) => x.id === taskId);
    if (!t) return { ok: false, reason: 'unknown' };
    if (t.claimed) return { ok: false, reason: 'claimed' };
    if (!t.done) return { ok: false, reason: 'not_done' };
    this.daily.tasksClaimed[taskId] = true;
    this._grantDaily(t.reward);
    this._emit('daily_task', { taskId });
    return { ok: true, reward: t.reward };
  }

  /** Сундук «все задания дня»: песня колодца, сапфиры и энергия. */
  claimDailyChest() {
    if (!this.ladderOpen('requests')) return { ok: false, reason: 'locked' };
    const dd = this.daily;
    if (dd.chestClaimed) return { ok: false, reason: 'claimed' };
    if (!this.dailyTasks.every((t) => t.claimed)) return { ok: false, reason: 'not_done' };
    dd.chestClaimed = true;
    this._grantDaily(dailyConfig.tasks.chest);
    this._emit('daily_chest');
    return { ok: true, reward: dailyConfig.tasks.chest };
  }

  // --- Просьбы жителей ---

  get dailyRequests() {
    const pool = dailyConfig.requests.pool;
    const n = Math.min(dailyConfig.requests.perDay, pool.length);
    const start = hash(this._dailySeed('req')) % pool.length;
    const list = [];
    for (let i = 0; i < n; i++) list.push(pool[(start + i * 2) % pool.length]);
    const uniq = [...new Map(list.map((r) => [r.id, r])).values()];
    // этап 9: пока ступень «Просьбы» не пройдена, первой на доске висит просьба, которая всем по силам
    if (!this.ladder.first.requests && !this.ladder.legacy) uniq.unshift(STARTER_REQUEST);
    return uniq.map((r) => ({
      ...r,
      done: !!this.daily.requestsDone[r.id],
      can: Object.entries(r.need).every(([k, q]) => this.itemQty(k) >= q),
    }));
  }

  fulfillRequest(requestId) {
    if (!this.ladderOpen('requests')) return { ok: false, reason: 'locked' };
    const r = this.dailyRequests.find((x) => x.id === requestId);
    if (!r) return { ok: false, reason: 'unknown' };
    if (r.done) return { ok: false, reason: 'done' };
    if (!r.can) return { ok: false, reason: 'items' };
    for (const [k, q] of Object.entries(r.need)) this.addItem(k, -q);
    this.daily.requestsDone[r.id] = true;
    this.bumpDaily('requests', 1);
    this._grantDaily(r.reward);
    this._ladderFirst('requests');
    this._emit('request_done', { requestId });
    return { ok: true, reward: r.reward };
  }

  // --- Лавка Фрола ---

  get frolShelf() {
    const F = dailyConfig.frol;
    const dd = this.daily;
    const plan = dd.frolRefresh % 2 === 0 ? F.shelfPlan : F.altPlan;
    const famOrder = this.cfg.familiars.order;
    return plan.slice(0, F.shelfSize).map((poolId, i) => {
      const p = F.pools[poolId];
      const seed = this._dailySeed(`frol:${dd.frolRefresh}:${i}`);
      const [lo, hi] = p.qty;
      const qty = lo + (hash(`${seed}:q`) % (hi - lo + 1));
      let itemId;
      let unitId = null;
      if (p.kind === 'shards') {
        const units = p.units || famOrder.filter((id) => p.rarities.includes(this.cfg.familiars.units[id].rarity));
        unitId = pickBy(units, seed);
        itemId = `${unitId}_shards`;
      } else {
        itemId = pickBy(p.items, seed);
      }
      const id = `${poolId}_${i}`;
      const bought = dd.frolBought[id] || 0;
      return { id, poolId, kind: p.kind, itemId, unitId, qty, price: p.price, limit: p.limit, bought, soldOut: bought >= p.limit, free: this.ladderFree('frol') };
    });
  }

  buyFrolOffer(offerId) {
    if (!this.ladderOpen('frol')) return { ok: false, reason: 'locked' };
    const o = this.frolShelf.find((x) => x.id === offerId);
    if (!o) return { ok: false, reason: 'unknown' };
    if (o.soldOut) return { ok: false, reason: 'sold_out' };
    // этап 9: первая покупка у Фрола — даром, «за знакомство»
    const price = o.free ? {} : o.price;
    if (price.coins && this.data.coins < price.coins) return { ok: false, reason: 'coins' };
    if (price.sapphires && this.data.sapphires < price.sapphires) return { ok: false, reason: 'sapphires' };
    this.data.coins -= price.coins || 0;
    this.data.sapphires -= price.sapphires || 0;
    this.daily.frolBought[o.id] = o.bought + 1;
    this._grantDaily({ [o.itemId]: o.qty });
    this._ladderFirst('frol');
    this._emit('frol_buy', { offerId, free: !!o.free });
    return { ok: true, itemId: o.itemId, qty: o.qty, free: !!o.free };
  }

  /** Новая полка за сапфиры (цена растёт за день). */
  refreshFrolShelf() {
    if (!this.ladderOpen('frol')) return { ok: false, reason: 'locked' };
    const ladder = dailyConfig.frol.refreshSapphires;
    const dd = this.daily;
    const price = ladder[Math.min(ladder.length - 1, dd.frolRefresh)];
    if (this.data.sapphires < price) return { ok: false, reason: 'sapphires', price };
    this.data.sapphires -= price;
    dd.frolRefresh += 1;
    dd.frolBought = {};
    this._emit('frol_refresh', { price });
    return { ok: true, price };
  }

  // --- Охота за энергию ---

  /** Рекомендуемая сила для Охоты уровня level (та же кривая, что в «Сборах»). */
  huntRecommendedPower(level) {
    const off = this.cfg.monsters?.levelCurve?.towerFloorOffset || 0;
    return calcTowerTargetPower(this.cfg, Math.max(1, level - off));
  }

  huntInfo(gladeId) {
    const g = dailyConfig.hunt.glades[gladeId];
    if (!g) return null;
    const level = g.level + (this.depthLevelBonus?.(gladeId) || 0);
    const recommended = Math.round(this.huntRecommendedPower(level));
    const free = this.ladderFree('hunt');   // этап 9: первая охота — за счёт Горана
    return { gladeId, level, cost: free ? 0 : dailyConfig.hunt.energyCost, free, recommended, quick: this.squadPower >= recommended * dailyConfig.hunt.quickPowerRatio };
  }

  /** Добыча Охоты по выбранной цели. */
  huntLoot(gladeId, target) {
    const g = dailyConfig.hunt.glades[gladeId];
    if (target === 'shards') {
      const owned = g.shards.filter((id) => this.data.units[id]?.unlocked);
      const fid = pickBy(owned.length ? owned : g.shards, `${this._dailySeed('hunt')}:${this.daily.counters.hunts || 0}`);
      return { coins: g.coins, [`${fid}_shards`]: dailyConfig.hunt.shardQty };
    }
    const loot = { coins: g.coins, ...(target === 'items' ? g.items : g.herbs) };
    // Этап 8: уговор с духом мельницы — Ночной цвет за Охоту на травы у мельницы
    if (gladeId === 'glade_4' && target === 'herbs' && this.data.worldState.chapterChoice === 'pact') loot.night_bloom = 1;
    return loot;
  }

  /** Бой Охоты (meta для CombatScene). Энергия списывается при победе. */
  huntMeta(gladeId, target) {
    const g = dailyConfig.hunt.glades[gladeId];
    if (!g) return null;
    const glade = this.cfg.worldAndEnergy.glades.find((x) => x.id === gladeId);
    return {
      mode: 'hunt', gladeId, huntTarget: target, enemies: glade.waves[0], tier: 'common', enemyLevel: g.level + (this.depthLevelBonus?.(gladeId) || 0),
      title: `Охота: ${dailyConfig.hunt.targets[target]?.label || ''}`, returnScene: 'ExplorationScene', spawnId: 'daily_hunt',
    };
  }

  canHunt(gladeId, target) {
    this.tickClock();
    if (!this.ladderOpen('hunt')) return { ok: false, reason: 'locked' };
    if (!dailyConfig.hunt.glades[gladeId]) return { ok: false, reason: 'unknown_glade' };
    if (!this.data.worldState.masteredGlades.includes(gladeId)) return { ok: false, reason: 'not_mastered' };
    if (!dailyConfig.hunt.targets[target]) return { ok: false, reason: 'target' };
    if (this.ladderFree('hunt')) return { ok: true, free: true };
    if (this.data.moonEnergy < dailyConfig.hunt.energyCost) return { ok: false, reason: 'moon_energy', cost: dailyConfig.hunt.energyCost };
    return { ok: true };
  }

  /** Победа на Охоте (или быстрая охота): энергия (первая охота — даром), добыча, счётчик заданий. */
  resolveHunt(gladeId, target) {
    const c = this.canHunt(gladeId, target);
    if (!c.ok) return c;
    if (!c.free) this.data.moonEnergy -= dailyConfig.hunt.energyCost;
    this._ladderFirst('hunt');
    const loot = this.huntLoot(gladeId, target);
    // Этап 7: глубина сна множит добычу Охоты
    const mult = this.depthLootMult?.(gladeId) || 1;
    if (mult !== 1) for (const k of Object.keys(loot)) loot[k] = Math.round(loot[k] * mult);
    this._grantDaily(loot);
    this.bumpDaily('hunts', 1);
    for (const k of Object.keys(loot)) if (dailyConfig.garden.seeds[k]) this._learnSeed(k);
    this._emit('hunt', { gladeId, target, loot });
    return { ok: true, rewards: loot };
  }

  /** Быстрая охота: отряд в полтора раза сильнее — сразу добыча, без боя. */
  quickHunt(gladeId, target) {
    const recommended = this.huntRecommendedPower((dailyConfig.hunt.glades[gladeId]?.level || 1) + (this.depthLevelBonus?.(gladeId) || 0));
    if (this.squadPower < recommended * dailyConfig.hunt.quickPowerRatio) return { ok: false, reason: 'too_weak' };
    return this.resolveHunt(gladeId, target);
  }

  // --- Огород ---

  get garden() {
    const d = this.data;
    d.garden ||= { beds: {}, seeds: [] };
    d.garden.beds ||= {};
    d.garden.seeds ||= [];
    return d.garden;
  }

  _learnSeed(herb) {
    if (!this.garden.seeds.includes(herb)) this.garden.seeds.push(herb);
  }

  get gardenBedCount() {
    const G = dailyConfig.garden;
    const extra = Math.max(0, this.data.worldState.masteredGlades.length - 1) * G.bedsPerGlade;
    return Math.min(G.maxBeds, G.baseBeds + extra);
  }

  gardenBeds(now = Date.now()) {
    const out = [];
    for (let i = 0; i < this.gardenBedCount; i++) {
      const b = this.garden.beds[i] || null;
      if (!b) { out.push({ idx: i, empty: true }); continue; }
      const s = dailyConfig.garden.seeds[b.herb];
      const readyAt = b.plantedAt + s.hours * H;
      out.push({ idx: i, herb: b.herb, readyAt, ripe: now >= readyAt, yield: s.yield });
    }
    return out;
  }

  plantSeed(bedIdx, herb, now = Date.now()) {
    if (!this.ladderOpen('garden')) return { ok: false, reason: 'locked' };
    if (bedIdx < 0 || bedIdx >= this.gardenBedCount) return { ok: false, reason: 'bed' };
    if (this.garden.beds[bedIdx]) return { ok: false, reason: 'busy' };
    if (!dailyConfig.garden.seeds[herb] || !this.garden.seeds.includes(herb)) return { ok: false, reason: 'no_seed' };
    this.garden.beds[bedIdx] = { herb, plantedAt: now };
    this._ladderFirst('garden');
    this._emit('garden_plant', { bedIdx, herb });
    return { ok: true };
  }

  harvestBed(bedIdx, now = Date.now()) {
    const bed = this.gardenBeds(now)[bedIdx];
    if (!bed || bed.empty) return { ok: false, reason: 'empty' };
    if (!bed.ripe) return { ok: false, reason: 'growing', readyAt: bed.readyAt };
    delete this.garden.beds[bedIdx];
    this.addItem(bed.herb, bed.yield);
    this.bumpDaily('garden', 1);
    this._emit('garden_harvest', { bedIdx });
    return { ok: true, reward: { [bed.herb]: bed.yield } };
  }

  // --- Каравай пекаря ---

  /** Каравай на крыльце: дело пекаря закрыто, сегодня ещё не забран; новая версия — с первой ступени лестницы (одно новое за раз). */
  get karavaiReady() {
    if (!this.data.casesCompleted.includes(dailyConfig.karavai.case) || this.daily.karavai === this.daily.date) return false;
    return this.ladder.legacy || this.ladderDone('powers');
  }

  claimKaravai() {
    if (!this.karavaiReady) return { ok: false, reason: 'not_ready' };
    this.daily.karavai = this.daily.date;
    this._grantDaily(dailyConfig.karavai.reward);
    this._emit('karavai');
    return { ok: true, reward: dailyConfig.karavai.reward };
  }
}
