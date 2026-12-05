/**
 * src/v2/dev/devLinks.js — ссылки для быстрой проверки любой сцены v2.
 *
 *   v2.html?preset=after_prologue&go=glade_1
 *   v2.html?preset=chapter_end&go=combat:tower:15
 *
 * preset — готовое состояние прогресса (собирается теми же действиями, что и в игре; сохранение
 * при этом перезаписывается). go — сцена, в которую BootScene уходит сразу после загрузки.
 * Список ссылок для ревью — docs/v2-dev-links.md.
 */

import { STORY_CASES } from '../state/systems/story.js';

const ALL_FAMILIARS = ['fam_badger', 'fam_hedgehog', 'fam_fox', 'fam_owl', 'fam_raven'];

function unlock(store, ids) {
  for (const id of ids) {
    const u = store.data.units[id];
    if (!u) continue;
    store.unlockFamiliar(id);
    if (!store.data.squadSlots.includes(id) && store.data.squadSlots.length < store.data.squadFamiliarCap) {
      store.data.squadSlots.push(id);
    }
  }
}

/** Пролог П1–П9 теми же действиями, что в игре (этап 5). Первым из Колодца — Черепах. */
function finishPrologue(store, { well = 'fam_stone_turtle' } = {}) {
  store.act('rescue_badger');
  store.completeTutorialCombat();
  store.act('inspect_seal');
  store.act('story_pick_hero', { gender: store.data.heroGender || 'witch' });
  store.act('story_reveal_well');
  store.act('story_well_choose', { familiarId: well });
  for (const step of ['book_opened', 'brew_herb_1', 'brew_herb_2', 'brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done']) {
    store.act('story_brew_step', { step });
  }
  store.act('story_answer_gate');
}

/** Сюжет Поляны 1 целиком: улики, Спорик, страж, ритуал, виновник, печь. */
function finishGlade1Story(store) {
  store.act('collect_clue', { clueId: 'clue_frost_in_oven' });
  store.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_hedgehog' });
  store.act('collect_clue', { clueId: 'clue_seal_stone' });
  store.act('collect_clue', { clueId: 'clue_thorns_soot' });
  masterGlade(store, 'glade_1', 'guard_1');
  store.act('awaken_glade', { gladeId: 'glade_1' });
  store.act('choose_suspect', { suspectId: 'shadow' });
  store.act('light_baker_oven');
}

/** Сюжет Полян 2–4 теми же действиями (этап 8): улики, фамильяр, страж, выбор Мельника, ритуал, дело. */
function finishGladeStory(store, n) {
  const gid = `glade_${n}`;
  const c = STORY_CASES.find((x) => x.glade === gid);
  if (!store.data.worldState.gladesUnlocked.includes(gid)) store.unlockGlade(gid);
  if (n === 4 && !store.data.unlockedSpells.includes('spell_ice')) store.unlockSpell('spell_ice');
  for (const clueId of c.clues) store.act('collect_clue', { clueId });
  store.act('free_zone_familiar', { zoneId: `${gid}_b` });
  masterGlade(store, gid, `guard_${n}`);
  if (n === 4) store.chooseMillOutcome('pact');
  store.act('awaken_glade', { gladeId: gid });
  store.act('choose_suspect', { caseId: c.id, suspectId: c.suspects.find((x) => x.correct).id });
  store.addItem(c.potion, 1);
  store.act('close_story_case', { caseId: c.id });
}

function masterGlade(store, gladeId, guardId) {
  store.applyCombatOutcome({ mode: 'glade', gladeId, guardId }, { victory: true });
}

/** Готовые состояния. Каждое начинается с чистого сохранения. */
export const PRESETS = {
  fresh: { label: 'Новая игра', build: () => {} },
  after_prologue: {
    label: 'Пролог пройден, Поляна 1 открыта',
    build: (s) => {
      finishPrologue(s);
    },
  },
  in_village: {
    label: 'Пролог пройден, первая улика в деревне найдена',
    build: (s) => {
      finishPrologue(s);
      s.act('collect_clue', { clueId: 'clue_frost_in_oven' });
    },
  },
  after_glade_1: {
    label: 'Поляна 1 пробуждена, дело пекаря закрыто',
    build: (s) => {
      PRESETS.after_prologue.build(s);
      finishGlade1Story(s);
      // Первая сессия позади: строка кота «ложись спать» уже прозвучала (этап 9: дальше приходит сон)
      s.act('story_flag', { flag: 'session_end_line' });
    },
  },
  after_glade_3: {
    label: 'Поляны 1–3 пробуждены, есть Лёд',
    build: (s) => {
      PRESETS.after_glade_1.build(s);
      finishGladeStory(s, 2);
      finishGladeStory(s, 3);
      s.openGladeSecret('glade_1');
    },
  },
  chapter_end: {
    label: 'Глава 1 пройдена',
    build: (s) => {
      PRESETS.after_glade_3.build(s);
      finishGladeStory(s, 4);
      unlock(s, ALL_FAMILIARS);
    },
  },
  rich: {
    label: 'Глава 1 пройдена, много ресурсов',
    build: (s) => {
      PRESETS.chapter_end.build(s);
      s.data.coins += 200000;
      s.data.sapphires += 50000;
      // Этап 2: все 16 фамильяров и опытный герой — для проверки карточек и отряда из 4
      unlock(s, s.cfg.familiars.order);
      s.data.heroLevel = 20;
      for (const k of Object.keys(s.data.inventory)) s.data.inventory[k] += 300;
    },
  },
};

/** Разбирает строку адреса. Возвращает null, если ссылок проверки в ней нет. */
export function parseDevLink(search = '') {
  const p = new URLSearchParams(search);
  const preset = p.get('preset');
  const go = p.get('go');
  if (!preset && !go) return null;
  return { preset: preset && PRESETS[preset] ? preset : null, go: go || null };
}

/** Собирает состояние по пресету (сохранение перезаписывается). */
export function applyPreset(store, presetId, guestUser = null) {
  const preset = PRESETS[presetId];
  if (!preset) return false;
  store.reset(guestUser);
  preset.build(store);
  store._emit('dev_preset', { presetId });
  return true;
}

/**
 * Переводит go в { scene, data } для Phaser. Неизвестное значение → null (обычный старт).
 *   hub · village · dream (утренний сон на дворе) · glade_N · zone:glade_1_b · combat:tutorial · combat:glade_N[:guard_N] · combat:tower:N · combat:arena
 */
export function resolveGo(go) {
  if (!go) return null;
  if (go === 'hub') return { scene: 'HubScene', data: { at: 'hub' } };
  if (go === 'village') return { scene: 'MapScene', data: { at: 'village' } };
  if (go === 'dream') return { scene: 'HubScene', data: { at: 'hub' } };
  if (/^glade_\d+$/.test(go)) return { scene: 'MapScene', data: { at: `${go}_a` } };
  const parts = go.split(':');
  if (parts[0] === 'zone' && parts[1]) return { scene: 'MapScene', data: { at: parts[1] } };
  if (parts[0] !== 'combat') return null;
  const mode = parts[1] || 'glade';
  if (mode === 'tutorial') return { scene: 'CombatScene', data: { mode: 'tutorial', gladeId: 'glade_1', title: 'Учебный бой', returnScene: 'HubScene' } };
  if (mode === 'tower') {
    const floor = Math.max(1, parseInt(parts[2], 10) || 1);
    return { scene: 'CombatScene', data: { mode: 'tower', floor, title: `Башня, этаж ${floor}`, returnScene: 'HubScene' } };
  }
  if (/^glade_\d+$/.test(mode)) {
    return { scene: 'CombatScene', data: { mode: 'glade', gladeId: mode, guardId: parts[2] || null, title: 'Бой на поляне', returnScene: 'MapScene' } };
  }
  return null;
}
