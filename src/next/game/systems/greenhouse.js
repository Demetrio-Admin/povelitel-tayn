/**
 * src/next/game/systems/greenhouse.js — Оранжерея Ясны (новая версия, этап 10; дизайн, раздел 6.1; числа — config/greenhouse.js).
 *
 * data.greenhouse: { slots: [{ plant, level, growUntil }], seeds: { [plantId]: qty }, harvestDate, gifted }.
 * Колпак — одно редкое растение надолго: постоянная прибавка к силе отряда по стихии фамильяров и каждый день редкая
 * трава для высоких рангов. Уровень растёт за пыль, монеты и редкую траву растения и за время; ускорить — сапфиры или
 * лишнее семя того же растения. Открывается после всей лестницы открытий — по Поляне 2 или «Лучшей победе» 15;
 * первое семя приносит Агафья (markLadderSeen('greenhouse')). Семена — вещи seed_<растение> (addItem кладёт их сюда).
 * Методы подмешиваются в GameStateStore; `this` — хранилище.
 */

import {
  GREENHOUSE_UNLOCK, GREENHOUSE_MAX_LEVEL, GREENHOUSE_SLOTS, FIRST_SEED, SPEEDUP_PER_HOUR, PLANTS,
  plantUpgradeCost, plantGrowHours, plantDailyYield, plantBonus,
} from '../../config/greenhouse.js';
import { mskDateInfo } from '../time.js';

const H = 3600_000;
const STATS = ['hpPct', 'atkPct', 'defPct'];

export class GreenhouseSystem {
  get greenhouse() {
    const d = this.data;
    d.greenhouse ||= { slots: [], seeds: {}, harvestDate: null, gifted: false };
    d.greenhouse.slots ||= [];
    d.greenhouse.seeds ||= {};
    return d.greenhouse;
  }

  /** Открыта: Поляна 2 пробуждена или «Лучшая победа» не ниже 15 (объявляет режиссёр после ступеней лестницы). */
  get greenhouseOpen() {
    const ws = this.data.worldState;
    const g2 = (ws.awakenedGlades || []).includes(GREENHOUSE_UNLOCK.glade) || (ws.masteredGlades || []).includes(GREENHOUSE_UNLOCK.glade);
    return this.ladderOpen('powers') && (g2 || this.bestVictoryLevel >= GREENHOUSE_UNLOCK.bestVictory);
  }

  /** Мест: 2, и по одному за пробуждённые Поляны 3 и 4. */
  get greenhouseSlotCount() {
    const awake = this.data.worldState.awakenedGlades || [];
    const extra = GREENHOUSE_SLOTS.glades.filter((g) => awake.includes(g)).length;
    return Math.min(GREENHOUSE_SLOTS.max, GREENHOUSE_SLOTS.base + extra);
  }

  seedQty(plantId) { return this.greenhouse.seeds[plantId] || 0; }

  /** Рост, который уже кончился, поднимает уровень (лениво: при каждом взгляде на колпаки). */
  _settleGreenhouse(now = Date.now()) {
    for (const s of this.greenhouse.slots) {
      if (s?.plant && s.growUntil && now >= s.growUntil) { s.level = Math.min(GREENHOUSE_MAX_LEVEL, s.level + 1); s.growUntil = 0; }
    }
  }

  /** Колпаки для окна и мира. */
  greenhouseSlots(now = Date.now()) {
    this._settleGreenhouse(now);
    const out = [];
    for (let i = 0; i < this.greenhouseSlotCount; i++) {
      const s = this.greenhouse.slots[i];
      if (!s?.plant) { out.push({ idx: i, empty: true }); continue; }
      const p = PLANTS[s.plant];
      const growing = !!s.growUntil;
      out.push({
        idx: i, plant: s.plant, name: p.name, level: s.level, max: s.level >= GREENHOUSE_MAX_LEVEL,
        growing, readyAt: s.growUntil || 0, bonus: plantBonus(s.plant, s.level), yield: p.yield, daily: plantDailyYield(s.level),
        cost: s.level < GREENHOUSE_MAX_LEVEL ? plantUpgradeCost(s.plant, s.level) : null,
        speedup: growing ? Math.max(1, Math.ceil((s.growUntil - now) / H)) * SPEEDUP_PER_HOUR : 0,
      });
    }
    return out;
  }

  /** Посадить семя в пустой колпак: растение сразу 1-го уровня. Одно растение — в одном колпаке. */
  plantGreenhouse(slotIdx, plantId) {
    if (!this.greenhouseOpen) return { ok: false, reason: 'locked' };
    if (!PLANTS[plantId]) return { ok: false, reason: 'unknown' };
    if (!(slotIdx >= 0 && slotIdx < this.greenhouseSlotCount)) return { ok: false, reason: 'slot' };
    const gh = this.greenhouse;
    if (gh.slots[slotIdx]?.plant) return { ok: false, reason: 'busy' };
    if (gh.slots.some((s) => s?.plant === plantId)) return { ok: false, reason: 'planted' };
    if (this.seedQty(plantId) < 1) return { ok: false, reason: 'no_seed' };
    gh.seeds[plantId] -= 1;
    gh.slots[slotIdx] = { plant: plantId, level: 1, growUntil: 0 };
    if (!gh.harvestDate) gh.harvestDate = mskDateInfo().dateStr;   // первый сбор — завтра: растению нужна ночь под стеклом
    const first = this._ladderFirst('greenhouse');
    this._emit('greenhouse_plant', { slotIdx, plantId });
    return { ok: true, first };
  }

  /** Следующий уровень: платим пыль, монеты и редкую траву — растение растёт часы (уровень — когда дорастёт). */
  upgradeGreenhouse(slotIdx, now = Date.now()) {
    const s = this.greenhouseSlots(now)[slotIdx];
    if (!s || s.empty) return { ok: false, reason: 'empty' };
    if (s.growing) return { ok: false, reason: 'growing' };
    if (s.max) return { ok: false, reason: 'max' };
    for (const [id, q] of Object.entries(s.cost)) if ((id === 'coins' ? this.data.coins : this.itemQty(id)) < q) return { ok: false, reason: 'cost', need: id };
    for (const [id, q] of Object.entries(s.cost)) { if (id === 'coins') this.data.coins -= q; else this.addItem(id, -q); }
    this.greenhouse.slots[slotIdx].growUntil = now + plantGrowHours(s.level) * H;
    this._emit('greenhouse_upgrade', { slotIdx, level: s.level + 1 });
    return { ok: true, hours: plantGrowHours(s.level) };
  }

  /** Дорастить сейчас: сапфиры за каждый начатый час или лишнее семя того же растения. */
  speedupGreenhouse(slotIdx, { seed = false } = {}, now = Date.now()) {
    const s = this.greenhouseSlots(now)[slotIdx];
    if (!s || s.empty || !s.growing) return { ok: false, reason: 'not_growing' };
    if (seed) {
      if (this.seedQty(s.plant) < 1) return { ok: false, reason: 'no_seed' };
      this.greenhouse.seeds[s.plant] -= 1;
    } else {
      if (this.data.sapphires < s.speedup) return { ok: false, reason: 'sapphires' };
      this.data.sapphires -= s.speedup;
    }
    const slot = this.greenhouse.slots[slotIdx];
    slot.level = Math.min(GREENHOUSE_MAX_LEVEL, slot.level + 1);
    slot.growUntil = 0;
    this._emit('greenhouse_speedup', { slotIdx, level: slot.level, seed });
    return { ok: true, level: slot.level, cost: seed ? 0 : s.speedup };
  }

  /** Сегодняшний сбор готов: есть растения, а сегодня ещё не собирали. */
  get greenhouseHarvestReady() {
    return this.greenhouseOpen && this.greenhouse.harvestDate !== mskDateInfo().dateStr && this.greenhouse.slots.some((s) => s?.plant);
  }

  /** Раз в день: каждое растение даёт свою редкую траву (больше — с уровнем). */
  harvestGreenhouse() {
    if (!this.greenhouseHarvestReady) return { ok: false, reason: 'not_ready' };
    this._settleGreenhouse();
    const reward = {};
    for (const s of this.greenhouse.slots) {
      if (!s?.plant) continue;
      const y = PLANTS[s.plant].yield;
      reward[y] = (reward[y] || 0) + plantDailyYield(s.level);
    }
    for (const [id, q] of Object.entries(reward)) this.addItem(id, q);
    this.greenhouse.harvestDate = mskDateInfo().dateStr;
    this._emit('greenhouse_harvest', { reward });
    return { ok: true, reward };
  }

  /** Прибавка Оранжереи бойцу: фамильяру — по его стихии, героине — от растений «для всего отряда». Доли или null. */
  greenhouseBonusFor(unitId) {
    const slots = this.data.greenhouse?.slots;
    if (!slots?.length) return null;
    this._settleGreenhouse();
    const hero = unitId === 'hero';
    const element = hero ? null : this.cfg.familiars?.units?.[unitId]?.element;
    const out = {};
    for (const s of slots) {
      const b = s?.plant && PLANTS[s.plant]?.bonus;
      if (!b || !(hero ? b.hero : b.elements?.includes(element))) continue;
      const add = plantBonus(s.plant, s.level);
      for (const k of STATS) if (add[k]) out[k] = +((out[k] || 0) + add[k]).toFixed(4);
    }
    return Object.keys(out).length ? out : null;
  }

  /** Первое семя от Агафьи (зовёт markLadderSeen('greenhouse')). */
  _giftGreenhouseSeed() {
    const gh = this.greenhouse;
    if (gh.gifted) return false;
    gh.gifted = true;
    gh.seeds[FIRST_SEED] = (gh.seeds[FIRST_SEED] || 0) + 1;
    return true;
  }
}
