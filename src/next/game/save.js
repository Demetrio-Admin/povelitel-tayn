/**
 * src/next/game/save.js — версия сохранения новой версии и цепочка миграций (схема прототипа v2).
 *
 * Сохранение лежит в localStorage под постоянным ключом SAVE_KEY (ключ не меняем, чтобы старые
 * сохранения читались). Поле `saveVersion` растёт на каждом изменении формы данных; для каждой
 * версии есть шаг миграции MIGRATIONS[n]: (data) => data, который переводит сохранение из n-1 в n.
 * Поля, которые игра перестала использовать, не удаляем: их читает старая логика и сервер.
 */

import storyConfig from '../../../config/chapter1/story.json' with { type: 'json' };

export const SAVE_KEY = 'koldovstvo_next_save_v1';
export const SAVE_VERSION = 4;

/** Вложенные объекты, которые дополняются полями нового сохранения (новые ключи получают значения по умолчанию). */
const MERGED_OBJECTS = ['units', 'inventory', 'worldState', 'altars', 'arena', 'shop', 'habitChecklist', 'story', 'bag', 'chest', 'hub', 'ladder', 'greenhouse'];

/** Сохранение этапа 0 — данные мира основной игры без отряда (есть completedEvents, нет units). */
const isWorldOnlySave = (d) => !!d && Array.isArray(d.completedEvents) && !d.units;

export const MIGRATIONS = {
  // 0 → 1 (этап 1 новой версии): сохранение этапа 0 было сохранением мира основной игры. Оно становится полем world
  // нового сохранения, а отряд, фамильяры и бой начинаются с нового.
  1: (d, base) => (isWorldOnlySave(d) ? { ...base, world: d } : d),
  // 1 → 2 (этап 3): силы с уровнями. Открытые заклинания становятся силами 1-го уровня, ступень героя — уровнем
  // лучшей силы не выше уровня героини (ступени ушли, их место заняли уровни сил).
  2: (d) => {
    if (d.powers && typeof d.powers === 'object') return d;
    const bySpell = { spell_fire: 'fire', spell_telekinesis: 'telekinesis', spell_ice: 'ice', spell_whirlwind: 'whirlwind', spell_astral: 'astral' };
    const powers = {};
    for (const sid of Array.isArray(d.unlockedSpells) ? d.unlockedSpells : ['spell_fire']) if (bySpell[sid]) powers[bySpell[sid]] = 1;
    if (!Object.keys(powers).length) powers.fire = 1;
    const best = powers.fire ? 'fire' : Object.keys(powers)[0];
    powers[best] = Math.max(1, Math.min(Math.floor(Number(d.heroAtkStage) || 1), Math.floor(Number(d.heroLevel) || 1)));
    return { ...d, powers };
  },
  // 2 → 3 (этап 5): шесть валют и одна сумка. Жетоны призыва → песни колодца; знаки Башни и Круга и звёздная пыль →
  // знаки; шип Терновницы — трофей на полке; купленное место в сумке мира — покупки сумки. Мир и отряд сводит
  // в одну сумку и один кошелёк мост game/bagBridge.js при первом запуске (bagUnified: false).
  3: (d) => {
    const inv = { ...(d.inventory || {}) };
    const songs = (Number(inv.lunar_token) || 0) + (Number(inv.star_token) || 0);
    const signs = (Number(inv.tower_sign) || 0) + (Number(inv.circle_sign) || 0) + (Number(d.starDust) || 0);
    for (const k of ['lunar_token', 'star_token', 'tower_sign', 'circle_sign']) delete inv[k];
    const trophies = Array.isArray(d.trophies) ? [...d.trophies] : [];
    if (inv.trophy_thorn > 0 && !trophies.includes('trophy_thorn')) trophies.push('trophy_thorn');
    delete inv.trophy_thorn;
    const cap = Number(d.world?.worldObjects?.player_bag?.capacity) || 100;
    return {
      ...d, inventory: inv, trophies, starDust: 0,
      wellSongs: (Number(d.wellSongs) || 0) + songs, signs: (Number(d.signs) || 0) + signs,
      bag: { bought: Math.max(0, Math.round((cap - 100) / 50)) }, chest: d.chest || {}, bagUnified: false,
    };
  },
  // 3 → 4 (этап 8): пролог в мире. Новая игра начинается без Барсука — его спасают из терна у крыльца. У сохранения
  // этапов 1–7 Барсук уже в отряде: крыльцо (Барсук, Куст-воришка, печать) и выбор героя засчитываются, дальше —
  // колодец, Книга, первая варка и Тихон (их шаги откроются по порядку). Прогресс, сумка и кошелёк не трогаются.
  4: (d) => {
    const story = { flags: {}, clues: [], verdict: null, seenLines: {}, ...(d.story || {}) };
    story.flags = { ...(story.flags || {}), hero_picked: true };
    story.seenLines = { ...(story.seenLines || {}), night_intro: true };
    const units = { ...(d.units || {}) };
    const slots = Array.isArray(d.squadSlots) ? [...d.squadSlots] : [];
    if (!units.fam_badger?.unlocked) {
      units.fam_badger = { ...(units.fam_badger || {}), id: 'fam_badger', unlocked: true };
      if (!slots.includes('fam_badger')) slots.unshift('fam_badger');
    }
    return { ...d, story, units, squadSlots: slots, onboardingStep: Math.max(3, Number(d.onboardingStep) || 0), heroChosen: true };
  },
};

/** Переводит разобранное сохранение любой известной версии в текущую. Возвращает null, если сохранение негодное. */
export function migrateSave(parsed, base) {
  if (!parsed || typeof parsed !== 'object' || !parsed.version) return null;
  if (isWorldOnlySave(parsed)) parsed = { saveVersion: 0, version: base?.version, ...MIGRATIONS[1](parsed, base), saveVersion: 0 };
  let d = { ...parsed };
  let v = Number.isInteger(d.saveVersion) ? d.saveVersion : 0;
  if (v > SAVE_VERSION) return null; // сохранение из будущей сборки: не портим, начинаем с нуля в памяти
  while (v < SAVE_VERSION) {
    v += 1;
    d = MIGRATIONS[v](d, base) || d;
  }
  const out = { ...base, ...d };
  for (const key of MERGED_OBJECTS) {
    out[key] = { ...(base[key] || {}), ...(d[key] || {}) };
  }
  settleChapterOne(out);
  out.saveVersion = SAVE_VERSION;
  return out;
}

/**
 * Этап 11 (без смены версии): шаги глав 2–4, которых не было раньше. У сохранения этапов 7–10 пробуждённая Грибная
 * тропа засчитывает камень у её Сердца, найденная улика или закрытое дело — открытое дело. Прогресс не трогается.
 */
function settleChapterOne(out) {
  const story = out.story;
  if (!story || typeof story !== 'object') return;
  const flags = { ...(story.flags || {}) };
  const ws = out.worldState || {};
  // Ранние сохранения помнят пробуждение в мире, но не всегда помнят флаг шага.
  // Такое Сердце нельзя пробудить повторно. Никаких наград и выбора за игрока.
  for (const id of ws.awakenedGlades || []) {
    if (!/^glade_[1-4]$/.test(id)) continue;
    flags[id === 'glade_1' ? 'ritual_done' : `ritual_${id}`] = true;
    if (id === 'glade_2') flags.g2_stone_lifted = true;
  }
  const clues = Array.isArray(story.clues) ? story.clues : [];
  const done = Array.isArray(out.casesCompleted) ? out.casesCompleted : [];
  // В ранних сборках победу над Терновницей могли помнить без отдельного
  // guard_1 или без уголька. Страж уже ушёл навсегда. Восстанавливаем только
  // недостающий сюжетный предмет, не выдавая опыт, валюту, улики или выбор.
  const glade = 'glade_1', { id: hearth, ember } = storyConfig.case;
  const mastered = ws.masteredGlades || [];
  if (!mastered.includes(glade) && (ws.defeatedGuards?.glade_1?.guard_1 || ws.awakenedGlades?.includes(glade))) {
    ws.masteredGlades = [...mastered, glade];
  }
  if (ws.masteredGlades?.includes(glade) && !done.includes(hearth) && !(out.inventory[ember] > 0)) {
    out.inventory[ember] = 1;
  }
  for (const c of storyConfig.moreCases || []) {
    if (done.includes(c.id) || c.clues.some((x) => clues.includes(x))) flags[`case_${c.no}_opened`] = true;
  }
  out.story = { ...story, flags };
}

/** Сохранение записано более новой сборкой игры (его нельзя перезаписывать старой). */
export function isFutureSave(raw) {
  try {
    const d = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Number.isInteger(d?.saveVersion) && d.saveVersion > SAVE_VERSION;
  } catch {
    return false;
  }
}
