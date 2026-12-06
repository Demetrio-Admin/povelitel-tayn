/**
 * src/v2/state/systems/circle.js — этап 9 «Круг ведьм» (дизайн v3.3, 15.3).
 *
 * Бывшая Арена: тот же бой и те же поля сохранения (data.arena), один рейтинг. Открывается главой 1
 * или «Лучшей победой» 30. Сверху Арены: знаки Круга за победы и выплату 20:00, лавка знаков
 * (осколки Лося), звание и рамка по лучшему месту, письма Матрёны о Ясне по числу побед.
 * Данные — config/circle.json; методы подмешиваются в GameStateStore; `this` — хранилище.
 */

import circleConfig from '../../../../config/circle.json' with { type: 'json' };
import growthConfig from '../../../../config/growth.json' with { type: 'json' };
import { mskDateInfo } from '../time.js';

export const CIRCLE = circleConfig;

export class CircleSystem {
  /** Поля Круга поверх data.arena (лениво: старые сохранения читаются). */
  get circle() {
    const a = this.data.arena;
    a.circle ||= {};
    const c = a.circle;
    c.wins ||= 0;
    c.bestRank ||= a.rankPos;
    c.lettersRead ||= [];
    c.shop ||= { weekKey: null, bought: {} };
    const wk = mskDateInfo().weekKey;
    if (c.shop.weekKey !== wk) c.shop = { weekKey: wk, bought: {} };
    return c;
  }

  get circleOpen() {
    return this.data.worldState.masteredGlades.includes('glade_4')
      || this.bestVictoryLevel >= (growthConfig.unlockByVictory?.circle ?? 30);
  }

  /** Звание по лучшему месту (рамка у портрета в профиле). */
  get circleTitle() {
    const best = this.circle.bestRank;
    let t = circleConfig.titles[0];
    for (const x of circleConfig.titles) if (best <= x.maxRank) t = x;
    return t;
  }

  circlePayoutTier(rank = this.data.arena.rankPos) {
    return circleConfig.payouts.find((t) => rank <= t.maxRank) || circleConfig.payouts.at(-1);
  }

  _grantCircle(reward) {
    for (const [k, v] of Object.entries(reward || {})) {
      if (k === 'coins') this.data.coins += v;
      else if (k === 'sapphires') this.data.sapphires += v;
      else if (k.endsWith('_shards') && this.data.units[k.slice(0, -7)]) this.addFamiliarShards(k.slice(0, -7), v);
      else this.addItem(k, v);
    }
  }

  /** После боя Круга: знаки за победу, лучшее место, письма Матрёны. */
  _afterCircleBattle(victory) {
    const c = this.circle;
    if (!victory) return null;
    c.wins += 1;
    this.addItem('circle_sign', circleConfig.winSigns);
    c.bestRank = Math.min(c.bestRank || 999999, this.data.arena.rankPos);
    const letter = circleConfig.letters.find((l) => l.wins === c.wins);
    if (letter) this._emit('circle_letter', { letterId: letter.id });
    return { circle_sign: circleConfig.winSigns, letter: letter?.id || null };
  }

  /** Выплата 20:00 по месту в Круге: сапфиры, знаки, осколки Лося на вершине. */
  claimCirclePayout() {
    const msk = this.mskInfo;
    if (this.data.arena.lastPayoutDate === msk.dateStr) return { ok: false, reason: 'already_claimed' };
    const rank = this.data.arena.rankPos;
    const tier = this.circlePayoutTier(rank);
    this.data.arena.lastPayoutDate = msk.dateStr;
    const { maxRank, ...reward } = tier;
    this._grantCircle(reward);
    this._emit('arena_payout', { rank, tier });
    return { ok: true, rank, tier };
  }

  /** Письма Матрёны: открытые по числу побед. */
  get circleLetters() {
    const c = this.circle;
    return circleConfig.letters.map((l) => ({ ...l, open: c.wins >= l.wins, read: c.lettersRead.includes(l.id) }));
  }

  readCircleLetter(letterId) {
    const l = this.circleLetters.find((x) => x.id === letterId);
    if (!l?.open) return { ok: false, reason: 'locked' };
    if (!l.read) this.circle.lettersRead.push(letterId);
    this._emit('circle_letter_read', { letterId });
    return { ok: true, letter: l };
  }

  get circleShop() {
    const c = this.circle;
    return circleConfig.shop.map((o) => ({ ...o, left: o.weekLimit - (c.shop.bought[o.id] || 0) }));
  }

  buyCircleShop(offerId) {
    const o = this.circleShop.find((x) => x.id === offerId);
    if (!o) return { ok: false, reason: 'unknown' };
    if (o.left <= 0) return { ok: false, reason: 'limit' };
    if (this.itemQty('circle_sign') < o.price) return { ok: false, reason: 'signs' };
    this.addItem('circle_sign', -o.price);
    this.circle.shop.bought[o.id] = (this.circle.shop.bought[o.id] || 0) + 1;
    this._grantCircle(o.reward);
    this._emit('circle_shop', { offerId });
    return { ok: true, reward: o.reward };
  }
}
