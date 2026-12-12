/**
 * src/v2/state/GameState.js — реактивное состояние клиента «Колдовство v2».
 *
 * Хранилище собрано из модулей по системам (src/v2/state/systems/*.js): каждый модуль — класс,
 * чьи методы подмешиваются в GameStateStore. Действия игрока, которые потом станут RPC сервера,
 * описаны в src/v2/state/actions.js и вызываются через gameState.act(name, payload).
 * Версия сохранения и миграции — в src/v2/state/save.js.
 *
 * Все числа берутся из config/balance.config.json.
 */

import balanceConfig from './config.js';
import { finishPersonalGoal } from './personalGoal.js';
import { createInitialState } from './initialState.js';
import { SAVE_KEY, SAVE_VERSION, isFutureSave, migrateSave } from './save.js';
import { runAction } from './actions.js';
import { ClockSystem } from './systems/clock.js';
import { SquadStatsSystem } from './systems/squadStats.js';
import { OnboardingSystem } from './systems/onboarding.js';
import { ProgressionSystem } from './systems/progression.js';
import { AltarsSystem } from './systems/altars.js';
import { LoadoutSystem } from './systems/loadout.js';
import { ArenaSystem } from './systems/arena.js';
import { ShopSystem } from './systems/shop.js';
import { WorldSystem } from './systems/world.js';
import { CombatOutcomeSystem } from './systems/combatOutcome.js';
import { GuideSystem } from './systems/guide.js';
import { FamiliarSystem } from './systems/familiars.js';
import { CombatPrepSystem } from './systems/combatPrep.js';
import { ZoneSystem } from './systems/zones.js';
import { StorySystem } from './systems/story.js';
import { DailySystem } from './systems/daily.js';
import { GrowthSystem } from './systems/growth.js';
import { CircleSystem } from './systems/circle.js';
import { DreamSystem } from './systems/dreams.js';
import { PowersSystem } from './systems/powers.js';
import { BagSystem } from './systems/bag.js';
import { HubSystem } from './systems/hub.js';
import { LadderSystem } from './systems/ladder.js';
import { GreenhouseSystem } from './systems/greenhouse.js';

export { SAVE_KEY, SAVE_VERSION };

export class GameStateStore {
  constructor() {
    this.cfg = balanceConfig;
    this.listeners = new Set();
    this.data = createInitialState();
  }

  init(guestUser, { reset = false } = {}) {
    const base = createInitialState(guestUser);
    this.readOnlySave = false;
    if (!reset) {
      try {
        const raw = globalThis.localStorage?.getItem(SAVE_KEY);
        if (raw) {
          const migrated = migrateSave(JSON.parse(raw), base);
          if (migrated) {
            this.data = migrated;
            this.data.userId = guestUser?.id || this.data.userId;
            if (guestUser?.nickname && !guestUser.isGuest) {
              this.data.nickname = guestUser.nickname;
              this.data.isGuest = false;
            }
            this.finishFirstLesson();
            this.tickClock();
            this._emit();
            return this.data;
          }
          // Сохранение из более новой сборки: играем с чистого листа в памяти, чужое сохранение не трогаем.
          if (isFutureSave(raw)) this.readOnlySave = true;
        }
      } catch {
        // fallback к новому состоянию
      }
    }
    this.data = base;
    this.save();
    this._emit();
    return this.data;
  }

  reset(guestUser) {
    this.readOnlySave = false;
    try {
      globalThis.localStorage?.removeItem(SAVE_KEY);
    } catch { /* noop */ }
    return this.init(guestUser, { reset: true });
  }

  save() {
    if (this.readOnlySave) return;
    try {
      globalThis.localStorage?.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch { /* noop */ }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit(eventName = 'change', payload = null) {
    finishPersonalGoal(this.data, eventName, payload);
    this._dailyOnEvent?.(eventName, payload); // этап 6: задания дня и семена огорода считаются по событиям
    this.save();
    for (const fn of this.listeners) fn(this.data, eventName, payload);
  }

  /** Действие игрока по имени — тот же контракт, что у будущего RPC сервера (см. actions.js). */
  act(name, payload = {}) {
    return runAction(this, name, payload);
  }
}

/** Подмешивает методы и геттеры модулей систем в хранилище. Совпадение имён — ошибка сборки. */
export function mixinSystems(target, systems) {
  const seen = new Map();
  for (const Sys of systems) {
    for (const key of Object.getOwnPropertyNames(Sys.prototype)) {
      if (key === 'constructor') continue;
      if (seen.has(key)) throw new Error(`GameState: метод ${key} есть и в ${seen.get(key)}, и в ${Sys.name}`);
      seen.set(key, Sys.name);
      Object.defineProperty(target.prototype, key, Object.getOwnPropertyDescriptor(Sys.prototype, key));
    }
  }
}

export const SYSTEMS = [
  ClockSystem,
  SquadStatsSystem,
  OnboardingSystem,
  ProgressionSystem,
  AltarsSystem,
  LoadoutSystem,
  ArenaSystem,
  ShopSystem,
  WorldSystem,
  CombatOutcomeSystem,
  GuideSystem,
  FamiliarSystem,
  CombatPrepSystem,
  ZoneSystem,
  StorySystem,
  DailySystem,
  GrowthSystem,
  CircleSystem,
  DreamSystem,
  PowersSystem,
  BagSystem,
  HubSystem,
  LadderSystem,
  GreenhouseSystem,
];

mixinSystems(GameStateStore, SYSTEMS);

export const gameState = new GameStateStore();
