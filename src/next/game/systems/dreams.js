/**
 * src/v2/state/systems/dreams.js — этап 9 «Утренние сны» (дизайн v3.3, 7.2).
 *
 * Одна лента снов, не связанная с сюжетом: один сон в МСК-сутки. Первые 7 снов главы 1 — воспоминания
 * Ясны (решение плана 5), после них — «вещие сны»: анимация поляны, где сегодня тайник. Сон кончается
 * лунной каплей (маленький подарок), каждый 7-й — большим подарком. Каждый сон ставит тайник дня
 * на пробуждённой поляне до полуночи МСК. Пропуск дня не наказывается: следующий сон просто ждёт.
 * Данные — config/dreams.json; методы подмешиваются в GameStateStore; `this` — хранилище.
 */

import dreamsConfig from '../../../../config/dreams.json' with { type: 'json' };
import zonesConfig from '../../../../config/chapter1/zones.json' with { type: 'json' };
import chapter1 from '../../../../config/chapter1/chapter.json' with { type: 'json' };
import { mskDateInfo } from '../time.js';

export const DREAMS = dreamsConfig;

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
  return h;
}

export const gladeTitle = (id) => chapter1.glades.find((g) => g.id === id)?.title || id;

export class DreamSystem {
  /** Состояние снов (лениво: старые сохранения читаются). */
  get dreams() {
    const d = this.data;
    d.dreams ||= {};
    const s = d.dreams;
    s.seen ||= [];
    s.lastDate ||= null;
    s.prophetic ||= 0;
    s.cache ||= null;
    return s;
  }

  /** Новая версия, этап 8: первый сон приходит в конце первой сессии («Ложись…» кота), а не после Сердца Поляны 1. */
  get dreamsOpen() {
    return !!this.data.story?.flags?.session_end_line || (this.data.worldState.awakenedGlades || []).includes(dreamsConfig.unlockAwake);
  }

  /** Сегодняшний сон ещё не смотрели. */
  get dreamDue() {
    return this.dreamsOpen && this.dreams.lastDate !== mskDateInfo().dateStr;
  }

  /** Номер сна в ленте (1…): сны главы, затем вещие. */
  get dreamCount() {
    return this.dreams.seen.length + this.dreams.prophetic;
  }

  /** Какой сон придёт сегодня: воспоминание из ленты или вещий сон о тайнике. */
  get nextDream() {
    if (!this.dreamsOpen) return null;
    const s = this.dreams;
    const plan = this._cachePlan(mskDateInfo().dateStr, this.dreamCount + 1);
    const chapter = dreamsConfig.dreams[s.seen.length];
    if (chapter) return { ...chapter, prophetic: false, cache: plan };
    const P = dreamsConfig.prophetic;
    return {
      id: `prophetic_${s.prophetic + 1}`, no: this.dreamCount + 1, prophetic: true,
      art: zonesConfig.zones[plan.zoneId]?.bg?.awake || 'bg_glade_1a',
      title: P.title, caption: P.caption.replace('{glade}', gladeTitle(plan.glade)),
      focus: [plan.x / (zonesConfig.world?.w || 1536), plan.y / (zonesConfig.world?.h || 2304)],
      fx: P.fx, tint: P.tint, big: (this.dreamCount + 1) % 7 === 0, cache: plan,
    };
  }

  /** Место и содержимое тайника: детерминированно от даты и номера сна. */
  _cachePlan(dateStr, no) {
    const awake = (this.data.worldState.awakenedGlades || []).filter((g) => g.startsWith('glade_'));
    const glades = awake.length ? awake : ['glade_1'];
    const seed = hash(`${this.data.userId || 'guest'}:${dateStr}:${no}`);
    const glade = glades[seed % glades.length];
    const zoneIds = chapter1.glades.find((g) => g.id === glade)?.zones || [`${glade}_a`];
    const zoneId = zoneIds[(seed >>> 4) % zoneIds.length];
    const pts = zonesConfig.zones[zoneId]?.path?.points || [[768, 1152]];
    const mid = pts.slice(2, -2).length ? pts.slice(2, -2) : pts;
    const [px, py] = mid[(seed >>> 8) % mid.length];
    const x = Math.max(120, Math.min(1416, px + (((seed >>> 12) & 1) ? 90 : -90)));
    const big = no % 7 === 0;
    const pool = big ? dreamsConfig.cache.bigPool : dreamsConfig.cache.pool;
    const pick = pool[(seed >>> 16) % pool.length];
    return { date: dateStr, no, glade, zoneId, x, y: py, poolId: pick.id, label: pick.label, reward: pick.reward, seed: pick.seed || null, big };
  }

  _grantDream(reward) {
    for (const [k, v] of Object.entries(reward || {})) {
      if (k === 'coins') this.data.coins += v;
      else if (k === 'sapphires') this.data.sapphires += v;
      else if (k === 'moonEnergy') this.data.moonEnergy += v;
      else if (k.endsWith('_shards') && this.data.units[k.slice(0, -7)]) this.addFamiliarShards(k.slice(0, -7), v);
      else this.addItem(k, v);
    }
  }

  /** Сон досмотрен (или пропущен касанием): лунная капля, большой подарок каждый 7-й, тайник дня. */
  watchDream() {
    if (!this.dreamDue) return { ok: false, reason: this.dreamsOpen ? 'already_today' : 'locked' };
    const dream = this.nextDream;
    const s = this.dreams;
    s.lastDate = mskDateInfo().dateStr;
    if (dream.prophetic) s.prophetic += 1;
    else s.seen.push(dream.id);
    const gift = { ...dreamsConfig.drop };
    if (dream.big) for (const [k, v] of Object.entries(dreamsConfig.bigGift)) gift[k] = (gift[k] || 0) + v;
    this._grantDream(gift);
    s.cache = { ...dream.cache, taken: false };
    this._emit('dream_watched', { dreamId: dream.id, gift });
    return { ok: true, dream, gift, cache: s.cache };
  }

  /** Тайник дня, если он ещё стоит (до полуночи МСК). */
  get dreamCache() {
    const c = this.dreams.cache;
    if (!c || c.taken || c.date !== mskDateInfo().dateStr) return null;
    return c;
  }

  takeDreamCache() {
    const c = this.dreamCache;
    if (!c) return { ok: false, reason: 'none' };
    c.taken = true;
    this._grantDream(c.reward);
    if (c.seed && this._learnSeed) this._learnSeed(c.seed);
    this._emit('dream_cache', { poolId: c.poolId });
    return { ok: true, reward: c.reward, label: c.label };
  }

  /** Сны в Книге: просмотренные можно пересмотреть. */
  get dreamArchive() {
    const seen = new Set(this.dreams.seen);
    return dreamsConfig.dreams.map((d) => ({ ...d, seen: seen.has(d.id) }));
  }

  dreamById(id) {
    return dreamsConfig.dreams.find((d) => d.id === id) || null;
  }
}
