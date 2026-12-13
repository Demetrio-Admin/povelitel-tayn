import { xpToNext } from '../game/systems/familiars.js';

/** Берём живой таймер, а не время волны: оглушение может сдвинуть лечение. */
export function gladeCue(engine, selected) {
  const active = engine.enemies.filter((u) => u.alive);
  const target = active.find((u) => u.slotIdx === selected) || active[0];
  if (!target || !engine.playerSpells.includes('spell_fire') || !engine.players[0].alive) return null;
  const hasSpark = engine.playerSparks >= engine.cfg.spells.spell_fire.sparkCost;
  const bud = engine.openBud;
  if (bud) {
    const sec = Math.max(1, Math.ceil(bud.traitTimers.healing - 1e-6));
    const action = hasSpark ? 'Нажми на бутон · 1 искра' : 'Жди искру для бутона';
    return { signal: 'heal', text: `Лечение через ${sec} с · ${action}` };
  }
  if (engine.time - engine.lastBudHit < 1.6) {
    return { signal: 'scorched', text: 'Бутон сгорел. Лечение сорвано!' };
  }
  if (engine.charms >= engine.cfg.charms.max) return { text: '«Чары» готовы! Оглуши всех врагов.' };
  if (engine.stats.reactionsTriggered || engine.time > 12) return null;
  if (hasSpark && engine._findReaction('spell_fire', target)) {
    return { spell: 'spell_fire', text: 'Метка на цели! Жми «Огонь»' };
  }
  if (engine.time < 4 && engine.players.some((u) => !u.isHero && u.alive)) {
    return { text: 'Барсук атакует сам. Жди метку для Огня.' };
  }
  return null;
}

/** Поражение объясняет конкретную ошибку, затем показывает доступный шаг без повторного боя. */
export function firstGladeDefeat(g, result, meta) {
  const stats = result.stats;
  const action = stats.budsHealed ? 'Лечение прошло. Сохрани искру и нажми прямо на зелёный бутон.'
    : !stats.sparksSpent ? 'Барсук лишь прикрывает. Бей Огнём по метке.'
      : !stats.charmsUsed ? 'Выпусти «Чары», когда шкала заполнится.'
        : meta.guardId ? 'Во второй волне сначала выбери моль в заднем ряду.' : 'Бей Огнём по метке Барсука.';
  const fire = g.powerUpgradeInfo('fire');
  const hp = g.rankSlotInfo('fam_badger', 0);
  if (fire.ok) return `${action} Уже можно усилить Огонь до ур. ${fire.next}: Книга → Силы.`;
  if (hp?.itemId === 'moss_pillow_t1' && !hp.done && g.data.squadSlots.includes('fam_badger')) {
    const need = hp.missing.map(m => `${m.id === 'lunar_herb' ? 'трава' : 'пыль'} ×${m.need - m.have}`);
    if (hp.coinsShort) need.push(`монеты ×${hp.coinsShort}`);
    const cost = need.length ? ` Не хватает: ${need.join(', ')}.` : ' Всё уже есть.';
    return `${action} Книга → Отряд → портрет Барсука: «${hp.item.name}» (+${hp.slot.bonus.hp} здоровья).${cost}`;
  }
  if (fire.reason === 'hero_level') {
    const left = xpToNext(g.cfg, g.heroLevel) - g.data.heroXp;
    return `${action} До уровня мага ${fire.next} ещё ${left} опыта. Бои на опушке откроют усиление Огня.`;
  }
  if (fire.reason === 'coins' || fire.reason === 'rune_dust') {
    const label = fire.reason === 'coins' ? 'монеты' : 'пыль';
    return `${action} Для усиления Огня собери на опушке: ${label} ×${fire.cost[fire.reason] - fire.have[fire.reason]}.`;
  }
  return action;
}
