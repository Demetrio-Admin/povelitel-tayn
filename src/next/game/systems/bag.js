/**
 * src/next/game/systems/bag.js — сумка, сундук, трофеи и кошелёк новой версии (этап 5; дизайн, разделы 12 и 13).
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 *
 *  • Сумка: 100 мест, +10 каждые 5 уровней героини, +50 за сапфиры. Место занимают травы, пыль, зелья, лакомства, добыча.
 *  • Сумка полна: подобрать нельзя (мир не даёт собрать траву), награды за бои сверх места пропадают — «Сумка полна».
 *    Сюжет и поручения своё отдают всегда, даже сверх места.
 *  • Сундук: только дома, 200 мест, растёт только от трофеев. «Разложить всё в сундук» — кроме зелий, взятых в бой.
 *  • Трофей — за первую победу над каждым боссом, на полку дома; места не занимает.
 */
import {
  BAG_RULES, bagCapacityFor, nextBagLevel, chestCapacityFor, takesSpace, TROPHIES, CURRENCIES, itemInfo,
} from '../../config/items.js';

const used = (box) => Object.entries(box || {}).reduce((n, [id, q]) => n + (takesSpace(id) ? Math.max(0, q || 0) : 0), 0);

export class BagSystem {
  // ------------------------------------------------------------------ сумка
  bagCapacity() { return bagCapacityFor(this.data.heroLevel || 1, this.data.bag?.bought || 0); }
  bagUsed() { return used(this.data.inventory); }
  bagFree() { return Math.max(0, this.bagCapacity() - this.bagUsed()); }
  /** Сколько вещи в сумке (без сундука): в бой и в дорогу — только это. */
  bagQty(id) { return this.data.inventory?.[id] || 0; }

  /** Для окна Сумки: место, рост от уровня, цена расширения. */
  bagView() {
    const cap = this.bagCapacity(), u = this.bagUsed();
    const lvl = this.data.heroLevel || 1;
    return {
      capacity: cap, used: u, free: Math.max(0, cap - u), over: u > cap, full: u >= cap,
      nextLevel: nextBagLevel(lvl), nextLevelGain: BAG_RULES.perLevelStep,
      buyStep: BAG_RULES.buyStep, buyPrice: BAG_RULES.buyPrice, canBuy: (this.data.bag?.bought || 0) < BAG_RULES.maxBuys,
    };
  }

  /** Вещи в сумке (что занимает место), по id. */
  bagItems() {
    return Object.entries(this.data.inventory || {}).filter(([id, q]) => q > 0 && takesSpace(id)).map(([id, qty]) => ({ ...itemInfo(id), qty }));
  }

  /** Сюжетные вещи отряда (места не занимают): улики, угольки и т. п. */
  storyItems() {
    return Object.entries(this.data.inventory || {}).filter(([id, q]) => q > 0 && !takesSpace(id) && itemInfo(id).kind === 'story').map(([id, qty]) => ({ ...itemInfo(id), qty }));
  }

  /** +50 мест за 300 сапфиров — навсегда. */
  expandBag() {
    const b = (this.data.bag ||= { bought: 0 });
    if (b.bought >= BAG_RULES.maxBuys) return { ok: false, reason: 'max' };
    if ((this.data.sapphires || 0) < BAG_RULES.buyPrice) return { ok: false, reason: 'sapphires', need: BAG_RULES.buyPrice, have: this.data.sapphires || 0 };
    this.data.sapphires -= BAG_RULES.buyPrice;
    b.bought += 1;
    this._emit('bag_expand', { capacity: this.bagCapacity() });
    return { ok: true, capacity: this.bagCapacity() };
  }

  /** Выбросить из сумки (не из сундука). */
  discardItem(id, qty) {
    const have = this.data.inventory?.[id] || 0;
    if (!takesSpace(id) || !Number.isInteger(qty) || qty < 1) return { ok: false, reason: 'bad' };
    if (have < qty) return { ok: false, reason: 'missing' };
    this.data.inventory[id] = have - qty;
    this._emit('bag_discard', { itemId: id, qty });
    return { ok: true, itemId: id, qty };
  }

  /** Сколько вещей сверх места легло бы в сумку сейчас: для «подобрать нельзя». */
  canCarry(id, qty = 1) { return !takesSpace(id) || this.bagFree() >= qty; }

  /** Снимок того, что занимает место, — до раздачи наград боя. */
  bagSnapshot() {
    const out = {};
    for (const [id, q] of Object.entries(this.data.inventory || {})) if (takesSpace(id) && q > 0) out[id] = q;
    return out;
  }

  /**
   * Награды за бой сверх места пропадают (дизайн, раздел 12): если после раздачи сумка переполнена, лишнее из того,
   * что принёс бой, уходит — с конца списка наград. before — bagSnapshot() до раздачи. Возвращает { id: сколько пропало }.
   */
  trimBagOverflow(before, order = []) {
    const cap = this.bagCapacity();
    const usedBefore = used(before);
    const inv = this.data.inventory;
    const gained = {};
    for (const [id, q] of Object.entries(inv)) {
      if (!takesSpace(id)) continue;
      const d = (q || 0) - (before[id] || 0);
      if (d > 0) gained[id] = d;
    }
    let over = used(inv) - Math.max(cap, usedBefore);
    if (over <= 0) return {};
    const ids = [...order.filter((id) => gained[id]), ...Object.keys(gained).filter((id) => !order.includes(id))].reverse();
    const lost = {};
    for (const id of ids) {
      if (over <= 0) break;
      const take = Math.min(gained[id], over);
      inv[id] -= take;
      lost[id] = take;
      over -= take;
    }
    return lost;
  }

  // ------------------------------------------------------------------ сундук
  chestCapacity() { return chestCapacityFor(this.data.trophies || []); }
  chestUsed() { return used(this.data.chest); }
  chestItems() {
    return Object.entries(this.data.chest || {}).filter(([, q]) => q > 0).map(([id, qty]) => ({ ...itemInfo(id), qty }));
  }

  /** Переложить из сумки в сундук (сундук — дома). */
  chestPut(id, qty) {
    const have = this.data.inventory?.[id] || 0;
    if (!takesSpace(id) || !Number.isInteger(qty) || qty < 1) return { ok: false, reason: 'bad' };
    if (have < qty) return { ok: false, reason: 'missing' };
    const room = this.chestCapacity() - this.chestUsed();
    if (room < qty) return { ok: false, reason: 'chest_full', room };
    this.data.inventory[id] = have - qty;
    const chest = (this.data.chest ||= {});
    chest[id] = (chest[id] || 0) + qty;
    this._emit('chest_put', { itemId: id, qty });
    return { ok: true, itemId: id, qty };
  }

  /** Достать из сундука в сумку — сколько влезет. */
  chestTake(id, qty) {
    const have = this.data.chest?.[id] || 0;
    if (!Number.isInteger(qty) || qty < 1) return { ok: false, reason: 'bad' };
    if (have < qty) return { ok: false, reason: 'missing' };
    if (this.bagFree() < qty) return { ok: false, reason: 'bag_full', room: this.bagFree() };
    this.data.chest[id] = have - qty;
    if (!this.data.chest[id]) delete this.data.chest[id];
    this.data.inventory[id] = (this.data.inventory[id] || 0) + qty;
    this._emit('chest_take', { itemId: id, qty });
    return { ok: true, itemId: id, qty };
  }

  /**
   * «Разложить всё в сундук»: всё, что занимает место, кроме зелий, взятых в бой («Сборы»), — сколько влезет.
   * Возвращает { ok, moved: штук, left: сколько не влезло }.
   */
  chestPutAll() {
    const keep = new Set(this.data.combatPotions || []);
    let room = this.chestCapacity() - this.chestUsed();
    let moved = 0, left = 0;
    const chest = (this.data.chest ||= {});
    for (const [id, q] of Object.entries(this.data.inventory || {})) {
      if (!takesSpace(id) || !(q > 0) || keep.has(id)) continue;
      const n = Math.min(q, Math.max(0, room));
      if (n > 0) {
        this.data.inventory[id] = q - n;
        chest[id] = (chest[id] || 0) + n;
        room -= n;
        moved += n;
      }
      left += q - n;
    }
    if (moved) this._emit('chest_put_all', { moved });
    return moved ? { ok: true, moved, left } : { ok: false, reason: left ? 'chest_full' : 'empty', left };
  }

  // ------------------------------------------------------------------ трофеи
  hasTrophy(id) { return (this.data.trophies || []).includes(id); }

  /** Трофей за первую победу: на полку дома, сундук растёт. Повторно — ничего. */
  addTrophy(id) {
    if (!TROPHIES[id] || this.hasTrophy(id)) return false;
    (this.data.trophies ||= []).push(id);
    return true;
  }

  trophyList() {
    return (this.data.trophies || []).map((id) => ({ ...itemInfo(id) }));
  }

  // ------------------------------------------------------------------ кошелёк
  /** Шесть валют (дизайн, раздел 13): значение у каждой и откуда она. */
  wallet() {
    const d = this.data;
    const shards = Object.values(d.units || {}).reduce((n, u) => n + (u?.shards || 0), 0);
    const value = { coins: d.coins || 0, sapphires: d.sapphires || 0, rune_dust: this.itemQty('rune_dust'), wellSongs: d.wellSongs || 0, signs: d.signs || 0, shards };
    return CURRENCIES.map((c) => ({ ...c, value: value[c.id] || 0 }));
  }
}
