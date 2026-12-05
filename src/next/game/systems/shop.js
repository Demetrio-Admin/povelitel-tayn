/**
 * src/v2/state/systems/shop.js — покупки SKU, триггер-офферы, VIP-сундуки и подписка.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */


export class ShopSystem {
  // Триггер-офферы (таймер 2 ч, КД 24 ч)
  activateTriggerOffer(key, nowMs = Date.now()) {
    const existing = this.data.shop.activeOffers[key];
    if (existing && existing.cooldownUntil > nowMs) return false;
    this.data.shop.activeOffers[key] = {
      key,
      activatedAt: nowMs,
      expiresAt: nowMs + this.cfg.arenaAndShop.triggerOfferDurationSec * 1000,
      cooldownUntil: nowMs + this.cfg.arenaAndShop.triggerOfferCooldownSec * 1000,
      purchased: false,
    };
    this._emit('trigger_offer', { key });
    return true;
  }

  getActiveTriggerOffers(nowMs = Date.now()) {
    return Object.values(this.data.shop.activeOffers)
      .filter((o) => !o.purchased && o.expiresAt > nowMs);
  }

  // Покупки магазина SKU (идемпотентность, лимит 3/нед, ×2 первый пакет, VIP 1–12)
  purchaseSku(skuId, { orderId } = {}) {
    const sku = this.cfg.arenaAndShop.skus.find((s) => s.sku === skuId);
    if (!sku) return { ok: false, reason: 'unknown_sku' };
    const oid = orderId || `ord_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
    if (this.data.shop.orders[oid]) return { ok: true, idempotent: true, orderId: oid };

    const msk = this.mskInfo;
    if (sku.limit === 'once' && Object.values(this.data.shop.orders).some((o) => o.sku === skuId)) {
      return { ok: false, reason: 'once_limit' };
    }
    if (sku.limit === 'weekly_3') {
      const capKey = `${msk.weekKey}:${skuId}`;
      const cur = this.data.shop.weeklyCaps[capKey] || 0;
      if (cur >= this.cfg.arenaAndShop.weeklyChestLimit) return { ok: false, reason: 'weekly_limit' };
      this.data.shop.weeklyCaps[capKey] = cur + 1;
    }

    let gems = sku.sapphires || sku.sapphiresInstant || sku.sapphiresTotal || 0;
    if (sku.firstPurchaseDouble && !this.data.shop.firstGemBought[skuId]) {
      gems *= 2;
      this.data.shop.firstGemBought[skuId] = true;
    }
    this.data.sapphires += gems;
    if (sku.lunarTokens) this.addItem('lunar_token', sku.lunarTokens);
    if (sku.starTokens) this.addItem('star_token', sku.starTokens);
    if (sku.potions) {
      for (const [pid, qty] of Object.entries(sku.potions)) this.addItem(pid, qty);
    }
    if (sku.amuletRarity) {
      const rarity = sku.amuletRarity.includes('legendary') ? 'legendary' : sku.amuletRarity.includes('epic') ? 'epic' : 'rare';
      const amuIds = Object.keys(this.cfg.amulets.catalog);
      this.grantAmulet(amuIds[Math.floor(Math.random() * amuIds.length)], rarity);
    }
    if (sku.rareShards) this.addFamiliarShards('fam_owl', sku.rareShards);
    if (sku.baseShards) this.addFamiliarShards('fam_badger', sku.baseShards);
    if (sku.mythicShards) {
      const bannerUnit = this.cfg.altars.star.rotation[this.data.altars.starBannerIdx % this.cfg.altars.star.rotation.length];
      this.addFamiliarShards(bannerUnit, sku.mythicShards);
    }
    if (sku.cauldronChest) {
      this.data.coins += sku.cauldronChest.includes('gold') ? 25000 : sku.cauldronChest.includes('purple') ? 8000 : 2500;
      for (const r of ['lunar_herb', 'rune_dust', 'glow_mushroom', 'amber_resin', 'silver_dew', 'lunar_shard', 'mill_pollen']) {
        this.addItem(r, sku.cauldronChest.includes('gold') ? 50 : 18);
      }
    }
    if (skuId === 'sku_sub_cottage') {
      this.data.shop.subExpiresAt = Math.max(Date.now(), this.data.shop.subExpiresAt || 0) + 30 * 86400_000;
    }
    if (skuId === 'sku_moon_pass') this.data.shop.moonPassActive = true;
    if (skuId === 'sku_trig_revenge' && this.data.shop.activeOffers.revenge) this.data.shop.activeOffers.revenge.purchased = true;
    if (skuId === 'sku_trig_boost' && this.data.shop.activeOffers.boost) this.data.shop.activeOffers.boost.purchased = true;
    if (skuId === 'sku_trig_pity' && this.data.shop.activeOffers.pity) this.data.shop.activeOffers.pity.purchased = true;

    // Статус Архимага (1 ₽ = 1 очко, несгораемый)
    this.data.archmageXp += sku.priceRub;
    let newVip = 0;
    for (let i = 0; i < this.cfg.arenaAndShop.archmageThresholds.length; i++) {
      if (this.data.archmageXp >= this.cfg.arenaAndShop.archmageThresholds[i]) newVip = i + 1;
    }
    this.data.archmageLevel = newVip;
    this.data.shop.orders[oid] = { sku: skuId, priceRub: sku.priceRub, at: Date.now() };
    this._emit('purchase', { orderId: oid, skuId, gems, archmageLevel: newVip });
    return { ok: true, orderId: oid, gems, archmageLevel: newVip };
  }

  claimVipDailyChest() {
    if (!this.vipInfo.dailyChest) return { ok: false, reason: 'vip_too_low' };
    const today = this.mskInfo.dateStr;
    if (this.data.shop.vipDailyClaimedDate === today) return { ok: false, reason: 'already_claimed' };
    this.data.shop.vipDailyClaimedDate = today;
    this.data.coins += 400;
    this.addItem('rune_dust', 5);
    this.addItem('lunar_token', 1);
    this._emit('vip_daily_claim');
    return { ok: true, coins: 400, rune_dust: 5, lunar_token: 1 };
  }

  claimSubscriptionDaily() {
    if (!this.subscriptionActive) return { ok: false, reason: 'no_sub' };
    const today = this.mskInfo.dateStr;
    if (this.data.shop.subLastClaimDate === today) return { ok: false, reason: 'already_claimed' };
    this.data.shop.subLastClaimDate = today;
    this.data.sapphires += 100;
    this._emit('sub_daily_claim', { sapphires: 100 });
    return { ok: true, sapphires: 100 };
  }

  claimVipWeeklyMythicChest() {
    if (this.data.archmageLevel < 9) return { ok: false, reason: 'vip_too_low' };
    const wk = this.mskInfo.weekKey;
    if (this.data.shop.vipWeeklyMythicWeek === wk) return { ok: false, reason: 'already_claimed' };
    const shards = this.vipInfo.weeklyMythicChestShards || 30;
    this.data.shop.vipWeeklyMythicWeek = wk;
    this.addFamiliarShards('fam_ash_wolf', shards);
    this._emit('vip_weekly_claim', { shards });
    return { ok: true, shards };
  }

  claimMythicTrialReward() {
    if (this.data.mythicGiftClaimed) return { ok: false, reason: 'already_claimed' };
    this.data.mythicTrialDone = true;
    this.data.mythicGiftClaimed = true;
    const gift = this.cfg.altars.star.starterGiftShards;
    this.addFamiliarShards('fam_ash_wolf', gift);
    this._emit('mythic_trial_reward', { shards: gift });
    return { ok: true, shards: gift };
  }
}
