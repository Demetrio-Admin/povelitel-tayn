/**
 * Подсказка опушки ничего не меняет в движке. Смотрим именно на живые метки,
 * возможную реакцию и таймер лечения: замах и оглушение сдвигают их относительно начала волны.
 */
export function gladeCue(engine, selected) {
  const active = engine.enemies.filter((u) => u.alive);
  const target = active.find((u) => u.slotIdx === selected) || active[0];
  if (!target || !engine.playerSpells.includes('spell_fire')) return null;
  const hasSpark = engine.playerSparks >= engine.cfg.spells.spell_fire.sparkCost;
  const reaction = engine._findReaction('spell_fire', target)?.reaction;
  const cast = hasSpark && reaction ? 'spell_fire' : null;
  const guard = active.find((u) => u.id === 'guardian_thornmother');
  if (!guard) {
    if (engine.stats.reactionsTriggered || engine.time > 12) return null;
    if (cast) return { spell: cast, text: 'Метка на цели! Жми «Огонь»' };
    if (engine.time < 4 && engine.players.some((u) => !u.isHero && u.alive)) return { text: 'Спутники атакуют сами. Жди метку для Огня.' };
    return null;
  }

  // Как в _tickTraits: лечение достанется самому раненому, не обязательно самой Терновнице.
  const hurt = active.reduce((a, b) => a.hp / a.maxHp <= b.hp / b.maxHp ? a : b);
  const name = hurt === guard ? 'Терновница' : 'Моль';
  const debuff = hurt.debuffs;
  const blocked = debuff.healReduceSec > 0 && debuff.healReducePct >= 1;
  const heal = guard.traitTimers?.healing;
  const soon = heal > 0 && heal <= 3;
  const spores = engine._findReaction('spell_fire', hurt)?.reaction.id === 'spore_scorch';
  const hedgehog = engine.players.some((u) => u.id === 'fam_hedgehog' && u.alive);
  if (blocked && (soon || debuff.healReduceSec > 4)) {
    return { signal: 'scorched', text: `Выжигание! ${name} не лечится · ${Math.ceil(debuff.healReduceSec)} с` };
  }
  if (!blocked && spores && hasSpark) {
    if (target !== hurt) return { signal: 'heal', text: hurt === guard ? 'Споры! Выбери Терновницу и нажми «Огонь»' : 'Споры! Выбери моль и нажми «Огонь»' };
    return { signal: 'heal', spell: 'spell_fire', text: 'Споры! Сорви лечение Огнём' };
  }
  if (!soon || blocked) return null;
  const action = !hasSpark ? 'Копи искру' : cast ? 'Бей Огнём по метке!' : hedgehog ? 'Жди споры' : 'Жди метку';
  return { signal: 'heal', spell: cast, text: `Лечение через ${Math.ceil(heal)} с · ${action}` };
}
