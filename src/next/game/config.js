/**
 * src/next/game/config.js — числа новой версии: config/balance.config.json прототипа и правки объединённой игры поверх.
 *
 * Прототип (src/v2) и сервер combat-v2 читают общий JSON как есть; новая версия — только этот модуль, чтобы её правки
 * не меняли прототип до его удаления (этап 11). Правки:
 *   - этап 3: пять сил в бою без слотов — Телекинез стал заклинанием, Вихрь сбивает с ног, камень по инею — «Треск брони»;
 *   - этап 5: зелья мира первой версии (Настой жизни, зелья здоровья, Смоляная склянка) — в бой отряда.
 */
import base from '../../../config/balance.config.json' with { type: 'json' };
import { SPELL_TELEKINESIS } from '../config/powers.js';

const clone = (v) => JSON.parse(JSON.stringify(v));

function build() {
  const cfg = clone(base);
  cfg.combat.maxHeroSpells = 5;   // слотов нет: в бою все открытые силы
  cfg.spells = {
    spell_fire: cfg.spells.spell_fire,
    spell_telekinesis: { ...SPELL_TELEKINESIS },
    spell_ice: cfg.spells.spell_ice,
    spell_whirlwind: { ...cfg.spells.spell_whirlwind, stunSec: 0.8 },
    spell_astral: cfg.spells.spell_astral,
  };
  const shatter = cfg.reactions.find((r) => r.id === 'armor_shatter');
  if (shatter && !shatter.spell.includes('spell_telekinesis')) shatter.spell.push('spell_telekinesis');
  // этап 5: зелья мира первой версии годятся в бой отряда — найденные, в Котле не варятся (found)
  const found = (name, effect, autoTrigger) => ({ name, type: 'combat', found: true, limitPerBattle: 2, craftSec: 0, coins: 0, ingredients: {}, effect, autoTrigger });
  Object.assign(cfg.potions, {
    elixir_life: found('Настой жизни', { healTeamPct: 0.35 }, 'ally_low'),
    potion_life_small: found('Малое зелье здоровья', { healTeamPct: 0.2 }, 'ally_low'),
    potion_life_medium: found('Густое зелье здоровья', { healTeamPct: 0.3 }, 'ally_low'),
    potion_life_large: found('Большое зелье здоровья', { healTeamPct: 0.45 }, 'ally_low'),
    potion_life_regen: found('Восстанавливающее зелье здоровья', { healTeamPct: 0.25 }, 'ally_low'),
    resin_flask: found('Смоляная склянка', { applyTagAll: 'heat', durationSec: 3 }, 'wave_start'),
  });
  return cfg;
}

export const nextBalance = build();
export default nextBalance;
