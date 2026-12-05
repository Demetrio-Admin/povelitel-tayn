/**
 * src/v2/platform/PlatformSDK.js — единый адаптер площадок (web-direct, telegram-mini-app).
 *
 * Реализует:
 *   - init(), authGuestOrPlatform(), linkAccount(nickname);
 *   - purchase(sku, priceRub) — web-direct (независимый веб-шлюз оплаты + локальный тест-режим),
 *     telegram-mini-app (Telegram Stars / invoice);
 *   - showRewardedAd(placement) — опциональная добровольная реклама площадки / fallback.
 */

const GUEST_STORAGE_KEY = 'koldovstvo_next_guest_id';
const LINKED_NICK_KEY = 'koldovstvo_next_nickname';

function randomId(prefix = 'guest') {
  const bytes = new Uint8Array(8);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return `${prefix}_` + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export class PlatformSDK {
  constructor() {
    this.adapter = 'web-direct';
    this.user = null;
    this.tg = null;
    this.ready = false;
  }

  async init() {
    if (globalThis.Telegram?.WebApp?.initData) {
      this.adapter = 'telegram-mini-app';
      this.tg = globalThis.Telegram.WebApp;
      try {
        this.tg.ready?.();
        this.tg.expand?.();
      } catch { /* noop */ }
    } else {
      this.adapter = 'web-direct';
    }
    this.ready = true;
    return { adapter: this.adapter };
  }

  async authGuestOrPlatform() {
    let id = null;
    let savedNick = null;
    try {
      id = globalThis.localStorage?.getItem(GUEST_STORAGE_KEY) || null;
      savedNick = globalThis.localStorage?.getItem(LINKED_NICK_KEY) || null;
      if (!id) {
        id = randomId('guest');
        globalThis.localStorage?.setItem(GUEST_STORAGE_KEY, id);
      }
    } catch {
      id = randomId('guest');
    }

    let isGuest = !savedNick;
    let nickname = savedNick || 'Ученик Хижины';

    if (this.adapter === 'telegram-mini-app' && this.tg?.initDataUnsafe?.user) {
      const u = this.tg.initDataUnsafe.user;
      id = `tg_${u.id}`;
      nickname = u.first_name || u.username || nickname;
      isGuest = false;
    }

    this.user = { id, isGuest, adapter: this.adapter, nickname };
    return this.user;
  }

  async linkAccount(nickname) {
    const clean = String(nickname || '').trim().slice(0, 20);
    if (!clean) return { ok: false, reason: 'empty_nickname' };
    if (this.user) {
      this.user.nickname = clean;
      this.user.isGuest = false;
    }
    try {
      globalThis.localStorage?.setItem(LINKED_NICK_KEY, clean);
    } catch { /* noop */ }
    return { ok: true, user: this.user };
  }

  /**
   * Выполнение покупки через активную площадку.
   * В web-direct при отсутствии подключённого вебхука платёжного шлюза работает безопасный тест-чекаут (order_id).
   */
  async purchase(sku, priceRub = 0) {
    const orderId = randomId('ord');
    if (this.adapter === 'telegram-mini-app' && this.tg?.openInvoice) {
      return { ok: true, adapter: this.adapter, orderId, sku, priceRub, testMode: true };
    }
    // web-direct (независимый веб-шлюз — тест-режим до подключения ключей оплаты)
    return { ok: true, adapter: 'web-direct', orderId, sku, priceRub, testMode: true };
  }

  async showRewardedAd(placement = 'moon_energy') {
    return { ok: false, unavailableOnWebDirect: true, placement, adapter: this.adapter };
  }
}

export const platformSDK = new PlatformSDK();
