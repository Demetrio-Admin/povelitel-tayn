// AbilitySystem — силы героини в мире (новая версия, этап 3).
// Уровень силы живёт в хранилище отряда (src/next/game/systems/powers.js); мост game/powersBridge.js пишет его в
// данные мира (`${id}Level`, unlockedAbilities), поэтому здесь он читается как раньше. Изучения по таймеру нет.
import { ABILITIES, WEIGHT_CLASSES } from '../config/balance.abilities.js';
import { MSG } from '../state/EventBus.js';
import { statsFor } from './abilityStats.js';

export const ABILITY_ORDER = ['fire', 'telekinesis', 'ice', 'whirlwind', 'seal'];

export class AbilitySystem {
  constructor(state, quests, bus) {
    this.state = state;
    this.quests = quests;
    this.bus = bus;
    this.mirror = null;
  }

  def(id) { return ABILITIES[id]; }
  level(id) { return this.state.abilityLevel(id); }
  isUnlocked(id) { return this.state.isUnlocked(id); }

  /** Что сила умеет в мире на текущем уровне (или null). */
  stats(id) { return statsFor(id, this.level(id)); }

  label(id) {
    const lvl = this.level(id);
    return lvl ? `${ABILITIES[id].name} ${lvl}` : ABILITIES[id].name;
  }

  /** Может ли текущий Телекинез сдвинуть weight_class. */
  canMoveWeight(weightClass) {
    const s = this.stats('telekinesis');
    if (!s) return false;
    return WEIGHT_CLASSES.indexOf(weightClass) <= WEIGHT_CLASSES.indexOf(s.maxWeight);
  }

  /** С какого уровня Телекинез двигает weight_class (для надписи «Нужен Телекинез 5»). */
  requiredTelekinesisLevel(weightClass) {
    for (const [lvl, s] of Object.entries(ABILITIES.telekinesis.levels)) {
      if (WEIGHT_CLASSES.indexOf(weightClass) <= WEIGHT_CLASSES.indexOf(s.maxWeight)) return Number(lvl);
    }
    return Infinity;
  }

  unlock(id, level = 1) {
    this.state.unlockAbility(id, level);
    this.state.save();
    this.bus.emit(MSG.HUD_REFRESH);
  }

  /** Опыта школы дара больше нет (сила растёт уровнями в Книге). */
  grantUseXP() {}

  /** Изучения по таймеру больше нет; метод остаётся для кадра UIScene. */
  update() {}
}
