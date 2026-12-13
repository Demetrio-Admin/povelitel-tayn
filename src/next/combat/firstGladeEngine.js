/**
 * Бутон — особая цель Огня, не вторая сила. Вне базовой опушки используется
 * исходный движок. И повтор, и живой бой получают одни и те же часы и правила.
 */
import { CombatEngine } from '../../../engine/combatSim.js';

export const BUD_FIRE = 'spell_fire_bud';
export const BUD_WINDOW = 3;

class FirstGladeEngine extends CombatEngine {
  constructor(cfg, spec) {
    // Собственный id в actionsLog различает обычный выстрел и точное касание бутона.
    // Цена, сила и реакции те же. Это не новый слот и не автозаклинание.
    const healing = { ...cfg.monsters.traits.healing, everySec: 8, healPct: .10 };
    super({
      ...cfg,
      spells: { ...cfg.spells, [BUD_FIRE]: cfg.spells.spell_fire },
      reactions: cfg.reactions.map(r => r.spell.includes('spell_fire')
        ? { ...r, spell: [...r.spell, BUD_FIRE] } : r),
      monsters: { ...cfg.monsters, traits: { ...cfg.monsters.traits, healing } },
    }, spec);
    this.stats.budsBurned = 0;
    this.stats.budsHealed = 0;
    this.stats.mageDamage = 0;
    this.stats.magicDamage = 0;
  }

  get openBud() {
    if (this.finished || !this.players[0]?.alive) return null;
    return this.enemies.find(u => u.alive && u.traitTimers?.healing > 0 && u.traitTimers.healing <= BUD_WINDOW + 1e-6);
  }

  castHeroSpell(side, id, idx) {
    if (id !== BUD_FIRE) return super.castHeroSpell(side, id, idx);
    const bud = this.openBud;
    if (side !== 'player' || !bud || bud.slotIdx !== idx || !this.playerSpells.includes('spell_fire')) return false;
    if (!super.castHeroSpell(side, id, idx)) return false;
    // Пропускаем ровно один импульс, а не сдвигаем следующий от времени нажатия.
    bud.traitTimers.healing += this.cfg.monsters.traits.healing.everySec;
    this.stats.budsBurned++;
    this.lastBudHit = this.time;
    this._viewEvent({ type: 'bud_burned', slot: idx });
    return true;
  }

  _applyHeal(healer, target, amount) {
    const before = target.hp;
    super._applyHeal(healer, target, amount);
    if (healer?.side === 'enemy' && target.hp > before) {
      this.stats.budsHealed++;
      this._viewEvent({ type: 'bud_healed', slot: target.slotIdx, amount: target.hp - before });
    }
  }

  _applyDamage(from, to, raw, opts = {}) {
    const dealt = super._applyDamage(from, to, raw, opts);
    if (from?.side === 'player' && from.isHero && dealt > 0) {
      this.stats.mageDamage += dealt;
      if (opts.isSpell || opts.isSpecial) this.stats.magicDamage += dealt;
    }
    return dealt;
  }

  _buildCard(trigger) {
    const card = super._buildCard(trigger);
    // Вдвоём с магом безопаснее поднять щит, чем оставить мага без прикрытия.
    if (card.kind === 'low') card.options.sort((a, b) => Number(b.id === 'shield_all') - Number(a.id === 'shield_all'));
    return card;
  }

  _runFamiliarPass(unit, ...args) {
    const previous = unit.id === 'fam_badger' ? this.players.map(p => p.shield) : null;
    super._runFamiliarPass(unit, ...args);
    // Барсук защищает от ближайшего удара. Нельзя накопить щит на всю вторую волну.
    if (previous) this.players.forEach((p, i) => {
      p.shield = Math.min(p.shield, Math.max(previous[i], Math.round(p.maxHp * .25)));
    });
  }
}

export function startEncounter(cfg, spec) {
  return spec.firstGlade ? new FirstGladeEngine(cfg, spec) : new CombatEngine(cfg, spec);
}

export function replayEncounter(cfg, spec, actionsLog) {
  return startEncounter(cfg, { ...spec, controlMode: 'replay', actionsLog }).runToEnd();
}
