/**
 * src/v2/state/systems/altars.js — Лунный и Звёздный алтари, лавка звёздной пыли.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */
import { HUB_REVEALS } from '../../config/hub.js';

export class AltarsSystem {
  // --- Спринт 3: Лунный и Звёздный Алтари (×1 / ×10, гаранты 10 / 50, лавка Звёздной пыли) ---

  summonAltar(altarType = 'lunar', count = 1) {
    if (!['lunar', 'star'].includes(altarType) || ![1, 10].includes(count)) {
      return { ok: false, reason: 'invalid_args' };
    }
    if (!HUB_REVEALS.well.when(this)) return { ok: false, reason: 'well_hidden' };
    const isLunar = altarType === 'lunar';
    const cfgAltar = isLunar ? this.cfg.altars.lunar : this.cfg.altars.star;
    const tokenKey = isLunar ? 'lunar_token' : 'star_token';
    const hasFreeDaily = isLunar && count === 1 && (Date.now() - (this.data.altars.lastFreeLunarAt || 0) >= cfgAltar.freeCooldownHours * 3600_000) && this.data.altars.lunarPulls > 0;
    const hasTokens = this.itemQty(tokenKey) >= count;
    const gemPrice = count === 10 ? cfgAltar.tenSapphires : cfgAltar.singleSapphires;

    if (!hasFreeDaily && !hasTokens && this.data.sapphires < gemPrice) {
      return { ok: false, reason: 'sapphires' };
    }
    if (hasFreeDaily) this.data.altars.lastFreeLunarAt = Date.now();
    else if (hasTokens) this.addItem(tokenKey, -count);
    else this.data.sapphires -= gemPrice;

    const baseIds = (isLunar && cfgAltar.familiarPool) || ['fam_badger', 'fam_fox', 'fam_owl', 'fam_raven', 'fam_hedgehog'];
    const bannerUnit = this.cfg.altars.star.rotation[this.data.altars.starBannerIdx % this.cfg.altars.star.rotation.length];
    const drops = [];
    let totalDust = 0;

    for (let i = 0; i < count; i++) {
      this.data.altars.totalWeekSummons += 1;

      if (isLunar) {
        this.data.altars.lunarPulls += 1;
        this.data.altars.lunarPity += 1;

        if (this.data.altars.lunarPulls === 1) {
          // Новая версия, этап 6: первый отклик колодца — всегда новый друг (Ёж мог прийти раньше — от стража леса)
          const owned = (id) => !!this.data.units[id]?.unlocked;
          const fid = !owned(cfgAltar.firstSummonUnit) ? cfgAltar.firstSummonUnit : (baseIds.find((id) => !owned(id)) || cfgAltar.firstSummonUnit);
          const isNew = !owned(fid);
          if (isNew) this.unlockFamiliar(fid);
          else totalDust += this.addFamiliarShards(fid, 20).dustGained;
          // Первый призыв открывает второе место в отряде (этап 2)
          if (this.data.squadFamiliarCap < 2) this.data.squadFamiliarCap = 2;
          if (!this.data.squadSlots.includes(fid) && this.data.squadSlots.length < this.data.squadFamiliarCap) this.data.squadSlots.push(fid);
          this.data.habitChecklist.firstSummon = true;
          this.data.altars.lunarPity = 0;
          this.activateTriggerOffer('boost');
          drops.push({ kind: 'familiar', unitId: fid, shards: 20, isNew });
        } else if (this.data.altars.lunarPity >= cfgAltar.pityInterval) {
          this.data.altars.lunarPity = 0;
          // этап 6: верный отклик — целый зверь, по возможности тот, кого ещё нет
          const fresh = baseIds.filter((id) => !this.data.units[id]?.unlocked);
          const pool = fresh.length ? fresh : baseIds;
          const fid = pool[this.data.altars.lunarPulls % pool.length];
          const wasUnlocked = this.data.units[fid].unlocked;
          if (!wasUnlocked) {
            this.unlockFamiliar(fid);
            this.activateTriggerOffer('boost');
          } else {
            totalDust += this.addFamiliarShards(fid, 20).dustGained;
          }
          drops.push({ kind: 'familiar', unitId: fid, shards: 20, isNew: !wasUnlocked });
        } else {
          // Этап 6: шансы Колодца — из конфига (их же видно на экране призыва, 16.9)
          const kind = this._wellRollKind(Math.random());
          if (kind === 'base_familiar_full') {
            const fid = baseIds[Math.floor(Math.random() * baseIds.length)];
            const wasUnlocked = this.data.units[fid].unlocked;
            if (!wasUnlocked) { this.unlockFamiliar(fid); this.activateTriggerOffer('boost'); }
            else totalDust += this.addFamiliarShards(fid, 20).dustGained;
            drops.push({ kind: 'familiar', unitId: fid, shards: 20, isNew: !wasUnlocked });
          } else if (kind === 'base_familiar_shards') {
            const fid = baseIds[Math.floor(Math.random() * baseIds.length)];
            totalDust += this.addFamiliarShards(fid, 5).dustGained;
            drops.push({ kind: 'shards', unitId: fid, shards: 5 });
          } else if (kind === 'treat') {
            this.addItem('treat_honey_cake', 1);
            drops.push({ kind: 'resource', itemId: 'treat_honey_cake', qty: 1 });
          } else if (kind === 'resource_bundle') {
            this.addItem('rune_dust', 5);
            drops.push({ kind: 'resource', itemId: 'rune_dust', qty: 5 });
          } else {
            this.addItem('pot_smoke', 1);
            drops.push({ kind: 'potion', itemId: 'pot_smoke', qty: 1 });
          }
        }
      } else {
        // Звёздный Алтарь (Мифический: 1.5% база, +5%/бросок с 36-го, 100% на 50-м)
        this.data.altars.starPulls += 1;
        this.data.altars.starPity += 1;
        const p = this.data.altars.starPity;
        const mythicRate = p >= cfgAltar.hardPity
          ? 1.0
          : p >= cfgAltar.softPityStart
            ? Math.min(1.0, cfgAltar.baseMythicRate + (p - (cfgAltar.softPityStart - 1)) * cfgAltar.softPityStep)
            : cfgAltar.baseMythicRate;

        if (Math.random() < mythicRate) {
          this.data.altars.starPity = 0;
          const wasUnlocked = this.data.units[bannerUnit].unlocked;
          if (!wasUnlocked) {
            this.unlockFamiliar(bannerUnit);
            this.activateTriggerOffer('boost');
          } else {
            totalDust += this.addFamiliarShards(bannerUnit, 50).dustGained;
          }
          drops.push({ kind: 'mythic_full', unitId: bannerUnit, shards: 50, isNew: !wasUnlocked });
        } else {
          const r = Math.random() * 98.5;
          if (r < 18) {
            const sh = 5 + Math.floor(Math.random() * 6);
            totalDust += this.addFamiliarShards(bannerUnit, sh).dustGained;
            drops.push({ kind: 'mythic_shards', unitId: bannerUnit, shards: sh });
          } else if (r < 53) {
            const fid = baseIds[Math.floor(Math.random() * baseIds.length)];
            const sh = 10 + Math.floor(Math.random() * 6);
            totalDust += this.addFamiliarShards(fid, sh).dustGained;
            drops.push({ kind: 'shards', unitId: fid, shards: sh });
          } else if (r < 68.5) {
            // новая версия: амулетов нет (этап 3) — вместо них знаки для Лавки знаков
            this.data.signs = (this.data.signs || 0) + 5;
            drops.push({ kind: 'resource', itemId: 'signs', qty: 5 });
          } else if (r < 88.5) {
            this.addItem('mill_pollen', 8);
            drops.push({ kind: 'resource', itemId: 'mill_pollen', qty: 8 });
          } else {
            this.addItem('pot_second_breath', 1);
            drops.push({ kind: 'potion', itemId: 'pot_second_breath', qty: 1 });
          }
        }
      }
    }

    if (!isLunar) {
      const left = cfgAltar.hardPity - this.data.altars.starPity;
      if (left > 0 && left <= 5) this.activateTriggerOffer('pity');
    }

    this._emit('summon', { altarType, count, drops, totalDust });
    return { ok: true, drops, drop: drops[0], totalDust };
  }

  /** Шансы Колодца по весам `altars.lunar.pool`: [{ kind, pct }] — для экрана призыва (16.9). */
  get wellOdds() {
    const pool = this.cfg.altars.lunar.pool;
    const total = pool.reduce((a, p) => a + p.weight, 0);
    return pool.map((p) => ({ kind: p.kind, pct: Math.round((p.weight / total) * 1000) / 10 }));
  }

  /** До гарантии Колодца: сколько призывов осталось до полного фамильяра. */
  get wellPityLeft() {
    return this.cfg.altars.lunar.pityInterval - (this.data.altars.lunarPity || 0);
  }

  _wellRollKind(u) {
    const pool = this.cfg.altars.lunar.pool;
    const total = pool.reduce((a, p) => a + p.weight, 0);
    let r = u * total;
    for (const p of pool) {
      if (r < p.weight) return p.kind;
      r -= p.weight;
    }
    return pool[pool.length - 1].kind;
  }

  // Сохраняем совместимость с Спринтом 2
  summonLunar() {
    return this.summonAltar('lunar', 1);
  }

  /** Лавка знаков (новая версия, этап 5: звёздная пыль стала знаками; амулетов больше нет — их ящики не продаются). */
  buyStarDustItem(key, mythicChoice = 'fam_ash_wolf') {
    const offer = this.cfg.stars.starDustShop[key];
    if (!offer || key.startsWith('amulet_')) return { ok: false, reason: 'unknown' };
    if ((this.data.signs || 0) < offer.price) return { ok: false, reason: 'signs' };
    this.data.signs -= offer.price;
    if (key === 'pot_second_breath') this.addItem('pot_second_breath', offer.qty);
    else if (key === 'mythic_shards_10') this.addFamiliarShards(mythicChoice, offer.qty);
    this._emit('star_dust_buy', { key });
    return { ok: true };
  }
}
