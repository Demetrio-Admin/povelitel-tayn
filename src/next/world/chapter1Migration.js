import { CH1_ARRIVAL, legacyForestPoint } from '../config/chapter1.plan.js';

/**
 * Новая версия, этап 7: разово (метка ch1_layout) — героиня, стоявшая в исчезнувшем лесу Мирры, переходит во двор Хижины;
 * записи боёв с врагами, которых больше нет, снимаются. Прогресс, предметы и кошелёк не трогаются; повтор ничего не меняет.
 */
export function migrateChapter1Save(state, liveEnemyIds) {
  if (state.getObject('ch1_layout')?.version >= 1) return false;
  for (const key of ['player', 'safePoint']) if (state.data[key] && legacyForestPoint(state.data[key])) state.data[key] = { ...CH1_ARRIVAL };
  for (const id of Object.keys(state.data.worldObjects || {})) {
    if (id.startsWith('enc:') && !liveEnemyIds.has(id.slice(4))) delete state.data.worldObjects[id];
  }
  state.setObject('ch1_layout', { version: 1 });
  return true;
}
