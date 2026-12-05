/**
 * src/next/game/config.js — числа новой версии: config/balance.config.json прототипа и правки объединённой игры поверх.
 *
 * Прототип (src/v2) и сервер combat-v2 читают общий JSON как есть; новая версия — только этот модуль, чтобы её правки
 * не меняли прототип до его удаления (этап 11). Правки:
 *   - этап 3: пять сил в бою без слотов — Телекинез стал заклинанием, Вихрь сбивает с ног, камень по инею — «Треск брони».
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
  return cfg;
}

export const nextBalance = build();
export default nextBalance;
