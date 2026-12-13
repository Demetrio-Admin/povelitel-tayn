import { calcEnemyStats } from '../../../engine/combatSim.js';
import { BUD_LESSON, CHAPTER_BATTLES, CHAPTER_FOES } from '../config/chapterCombat.js';

/** Один расчёт для «Сборов», пошагового боя, быстрой победы и повтора. */
export function chapterBattle(cfg, meta, spec) {
  const route = CHAPTER_BATTLES[meta.gladeId];
  if (meta.mode !== 'glade' || !route || (!meta.guardId && !meta.groupId)) return null;
  const level = spec.enemyLevel;
  const offset = Math.max(0, level - route.level);
  const foe = (id, tier) => {
    const base = CHAPTER_FOES[id];
    const st = calcEnemyStats(cfg, id, { level, tier });
    const rank = cfg.monsters.tiers[tier];
    st.hp = st.maxHp = Math.round(base.hp * (1 + offset * 0.045) * rank.hpMult);
    st.atk = Math.round((base.atk + offset * 0.7) * rank.atkMult);
    st.def = base.def + offset;
    return st;
  };

  const firstGlade = meta.gladeId === 'glade_1';
  if (meta.guardId) {
    const glade = cfg.worldAndEnergy.glades.find((g) => g.id === meta.gladeId);
    const id = glade.guardEnemy || glade.waves.at(-1)[0];
    const guard = calcEnemyStats(cfg, id, {
      level: spec.guardLevel,
      ...(cfg.enemies[id].isBoss ? { traits: cfg.monsters.familyTraits[id] } : { tier: 'leader' }),
    });
    guard.hp = guard.maxHp = route.hp;
    guard.atk = route.atk;
    guard.def = route.def;
    return {
      waves: [
        route.scouts.map((eid, i) => foe(eid, i === 0 ? 'veteran' : 'common')),
        [guard, foe(route.helper, 'common')],
      ],
      firstGlade, recommended: route.guardPower,
      route,
    };
  }
  if (!meta.enemies?.every((id) => CHAPTER_FOES[id])) return null;
  const veteran = meta.tier === 'veteran';
  const group = meta.enemies.map((id, i) => foe(id, i === 0 && veteran ? 'veteran' : 'common'));
  if (firstGlade) {
    // Сначала кусты у ручья, затем необязательное повторение на матёрых.
    const bud = meta.groupId === BUD_LESSON || veteran;
    if (bud) {
      group[0].traits = ['healing'];
      group[0].name = veteran ? 'Куст-целитель' : 'Куст с живым бутоном';
      group[0].hp = group[0].maxHp = veteran ? 645 + 22 * offset : 575;
    }
    return { firstGlade, waves: [group], recommended: veteran ? 235 : route.power + offset * 6 + (group.length - 1) * 12 };
  }
  return {
    waves: [group],
    recommended: route.power + offset * 8 + (meta.enemies.length - 1) * 28 + (veteran ? 45 : 0),
  };
}
