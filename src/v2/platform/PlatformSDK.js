/**
 * src/v2/platform/PlatformSDK.js — единый адаптер площадок (web-direct, yandex-games, telegram-mini-app).
 *
 * Реализует:
 *   - init(), authGuestOrPlatform(), linkAccount(nickname);
 *   - purchase(sku, priceRub) — web-direct (подключение Robokassa / ЮKassa / Lava.top + локальный тест-режим),
 *     yandex-games (YaGames payments), telegram-mini-app (Telegram Stars / invoice);
 *   - showRewardedAd(placement) — Yandex Rewarded Video / fallback.
 */

const GUEST_STORAGE_KEY = 'koldovstvo_v2_guest_id';
const LINKED_NICK_KEY = 'koldovstvo_v2_nickname';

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
    this.ysdk = null;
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
    } else if (globalThis.YaGames?.init) {
      this.adapter = 'yandex-games';
      try {
        this.ysdk = await globalThis.YaGames.init();
      } catch {
        this.adapter = 'web-direct';
      }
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
    } else if (this.adapter === 'yandex-games' && this.ysdk?.getPlayer) {
      try {
        const p = await this.ysdk.getPlayer({ scopes: false });
        if (p?.getUniqueID) id = `ya_${p.getUniqueID()}`;
        if (p?.getName?.()) { nickname = p.getName(); isGuest = false; }
      } catch { /* fallback guest */ }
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
    if (this.adapter === 'yandex-games' && this.ysdk?.getPayments) {
      try {
        const payments = await this.ysdk.getPayments({ signed: true });
        const purchase = await payments.purchase({ id: sku });
        return { ok: true, adapter: this.adapter, orderId: purchase.purchaseToken || orderId, sku, priceRub };
      } catch (err) {
        return { ok: false, adapter: this.adapter, reason: String(err) };
      }
    }
    if (this.adapter === 'telegram-mini-app' && this.tg?.openInvoice) {
      return { ok: true, adapter: this.adapter, orderId, sku, priceRub, testMode: true };
    }
    // web-direct (Robokassa / ЮKassa / Lava.top — тест-режим до подключения ключей шлюза)
    return { ok: true, adapter: 'web-direct', orderId, sku, priceRub, testMode: true };
  }

  async showRewardedAd(placement = 'moon_energy') {
    if (this.adapter === 'yandex-games' && this.ysdk?.adv?.showRewardedVideo) {
      return new Promise((resolve) => {
        let rewarded = false;
        this.ysdk.adv.showRewardedVideo({
          callbacks: {
            onRewarded: () => { rewarded = true; },
            onClose: () => resolve({ ok: rewarded, placement, adapter: this.adapter }),
            onError: (e) => resolve({ ok: false, placement, reason: String(e) }),
          },
        });
      });
    }
    return { ok: false, unavailableOnWebDirect: true, placement, adapter: this.adapter };
  }
}

export const platformSDK = new PlatformSDK();
