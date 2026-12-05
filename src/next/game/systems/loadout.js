/**
 * src/v2/state/systems/loadout.js — отряд, активные заклинания и боевой пояс.
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */


export class LoadoutSystem {
  // --- Отряд, заклинания, боевой пояс ---

  toggleSquadFamiliar(unitId) {
    const u = this.data.units[unitId];
    if (!u || !u.unlocked || unitId === 'hero') return false;
    const idx = this.data.squadSlots.indexOf(unitId);
    if (idx >= 0) {
      this.data.squadSlots.splice(idx, 1);
    } else {
      if (this.data.squadSlots.length >= this.data.squadFamiliarCap) this.data.squadSlots.shift();
      this.data.squadSlots.push(unitId);
    }
    this._emit('squad_change');
    return true;
  }

  /** Новая версия (этап 3): слотов заклинаний нет — в бою все открытые силы. */
  toggleActiveSpell() {
    return false;
  }

  toggleCombatPotion(potionId) {
    if (this.cfg.potions[potionId]?.type !== 'combat') return false;
    const idx = this.data.combatPotions.indexOf(potionId);
    if (idx >= 0) {
      this.data.combatPotions.splice(idx, 1);
    } else {
      if (this.data.combatPotions.length >= 2) this.data.combatPotions.shift();
      this.data.combatPotions.push(potionId);
    }
    this._emit('potions_belt_change');
    return true;
  }
}
