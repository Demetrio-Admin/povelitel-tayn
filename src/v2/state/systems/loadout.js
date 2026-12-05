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

  toggleActiveSpell(spellId) {
    if (!this.data.unlockedSpells.includes(spellId)) return false;
    const idx = this.data.activeSpells.indexOf(spellId);
    if (idx >= 0) {
      if (this.data.activeSpells.length <= 1) return false;
      this.data.activeSpells.splice(idx, 1);
    } else {
      if (this.data.activeSpells.length >= 2) this.data.activeSpells.shift();
      this.data.activeSpells.push(spellId);
    }
    this._emit('spells_change');
    return true;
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
