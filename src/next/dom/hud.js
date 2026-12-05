/**
 * src/v2/ui/hud.js — HUD мира как в основной игре (grimuar.mobi, v0.8.2), в её размерах: экран 720 точек в ширину.
 *   сверху слева — портрет героя в рамке, касание открывает профиль героя (красная точка — есть что улучшить);
 *   рядом — «Ур. N», полоса опыта и «До N ур.: X опыта», монеты и сапфиры столбиком, под ними — где герой;
 *   справа — колонка «Журнал» над «Меню» (меню — окно 3×N из круглых кнопок, как в основной игре);
 *   снизу слева — «Взгляд», по центру — строка «Что дальше», над ней справа — круглая кнопка действия
 *   с подписью, когда герой стоит рядом с тем, что можно взять, осмотреть или с кем поговорить;
 *   в углу — кот выглядывает с шуткой-подсказкой, если игрок стоит без дела 20 секунд.
 * Все размеры — в точках экрана 720 (CSS: var(--u) = 100cqw / 720), числа те же, что в src/config/ui.config.js.
 */

import { gameState } from '../game/GameState.js';
import { xpToNext } from '../game/systems/familiars.js';
import { assetUrl, esc, isStandIn } from './uiKit.js';

export const CAT_IDLE_MS = 20_000;

/** Рамка-медальон круглых кнопок основной игры (ui_craft_medallion). */
const ORB_BG = `<img class="v2-orb-bg" src="${assetUrl('ui_medallion_bronze')}" alt="" />`;

/**
 * Окна, на которые делится Книга Ясны: портрет открывает профиль героя, «Журнал» — сюжет и дела,
 * пункты меню — по одному разделу. Закладка показывается, только если она открыта (gameState.bookTabs).
 */
export const BOOK_GROUPS = {
  hero: { title: 'Героиня', tabs: ['powers', 'familiars'] },   // новая версия (этап 3): силы вместо ступеней героя
  journal: { title: 'Журнал', tabs: ['story', 'cases', 'tasks', 'dreams'] },
  familiars: { title: 'Фамильяры', tabs: ['familiars'] },
  herbal: { title: 'Травник', tabs: ['herbal'] },
  bestiary: { title: 'Бестиарий', tabs: ['bestiary'] },
  settings: { title: 'Настройки', tabs: ['settings'] },
};

/** Окно, в котором открывается закладка, если его не назвали: сюжет — в Журнале, герой и отряд — в профиле. */
export function groupOfTab(tab) {
  for (const id of ['journal', 'hero', 'herbal', 'bestiary', 'settings']) {   // 'powers' — в окне героини
    if (BOOK_GROUPS[id].tabs.includes(tab)) return id;
  }
  return 'journal';
}

/** Закладки окна, которые сейчас открыты. */
export function groupTabs(group) {
  const open = gameState.bookTabs;
  return (BOOK_GROUPS[group]?.tabs || open).filter((t) => open.includes(t));
}

/** Есть ли в окне что забрать или улучшить (красная точка). */
export function groupAlert(group) {
  const alerts = gameState.bookAlerts;
  return groupTabs(group).some((t) => alerts[t]);
}

/** Пункты меню (как 3×2 в основной игре): только открытые разделы. */
export function menuItems() {
  const f = gameState.features;
  const s = gameState.data;
  const tabs = gameState.bookTabs;
  const items = [];
  if (s.onboardingStep >= 4) items.push({ id: 'map', label: 'Карта', icon: 'ui_icon_map' });
  const book = f.book; // разделы Книги — после того, как Книга проступила на крыльце (П8)
  if (book && tabs.includes('familiars')) items.push({ id: 'familiars', label: 'Фамильяры', icon: 'ui_tab_familiars', alert: groupAlert('familiars') });
  if (book && tabs.includes('herbal')) items.push({ id: 'herbal', label: 'Травник', icon: 'ui_tab_herbal' });
  if (book && tabs.includes('bestiary')) items.push({ id: 'bestiary', label: 'Бестиарий', icon: 'ui_tab_bestiary' });
  if (f.arena) items.push({ id: 'arena', label: 'Круг ведьм', icon: 'ui_icon_arena' });
  items.push({ id: 'settings', label: 'Настройки', icon: 'ui_hud_settings' });
  return items;
}

/** Опыт героя для полосы под «Ур. N». */
export function heroXpInfo() {
  const s = gameState.data;
  const level = s.heroLevel || 1;
  const need = xpToNext(gameState.cfg, level);
  const xp = Math.max(0, s.heroXp || 0);
  return { level, frac: need > 0 ? Math.min(1, xp / need) : 1, caption: `До ${level + 1} ур.: ${Math.max(0, need - xp)} опыта` };
}

function orbHtml({ act, icon, label, alert = false, extra = '' }) {
  return `
    <button class="v2-orb v2-interactive" data-act="${act}" aria-label="${esc(label)}"${extra}>
      <span class="v2-orb-ring">${ORB_BG}<img src="${assetUrl(icon)}" alt="" /></span>
      <span class="v2-orb-label">${esc(label)}</span>
      ${alert ? '<span class="v2-dot" aria-hidden="true"></span>' : ''}
    </button>`;
}

export function topBarHtml(ui) {
  const s = gameState.data;
  const f = gameState.features;
  const portraitKey = s.heroGender === 'warlock' ? 'hero_warlock_portrait' : 'hero_witch_portrait';
  const xp = heroXpInfo();
  const intro = s.onboardingStep < 4;
  return `
    <div class="v2-hud${intro ? ' is-intro' : ''}">
      <button class="v2-hud-portrait v2-interactive" ${f.book ? 'data-act="open-hero"' : 'disabled'} aria-label="Профиль героя">
        <img class="v2-hud-face" src="${assetUrl(portraitKey)}" alt="" />
        <img class="v2-hud-frame" src="${assetUrl('ui_portrait_frame')}" alt="" />
        ${f.book && groupAlert('hero') ? '<span class="v2-dot" aria-label="Есть что улучшить"></span>' : ''}
      </button>
      <div class="v2-hud-level"><b>Ур. ${xp.level}</b><span class="v2-hud-xp"><i style="width:${Math.round(xp.frac * 100)}%"></i></span></div>
      <div class="v2-hud-caption">${esc(xp.caption)}</div>
      <div class="v2-hud-res">
        <span><img src="${assetUrl('icon_cur_coins')}" alt="" /><b>${s.coins}</b></span>
        <span><img src="${assetUrl('icon_cur_sapphires')}" alt="" /><b>${s.sapphires}</b></span>
      </div>
      <div class="v2-hud-row">
        <span class="v2-loc-pill">${esc(ui.worldCtx?.locationTitle || 'Лунный край')}</span>
        ${f.moonEnergyPill ? `<span class="v2-hud-energy"><img src="${assetUrl('icon_cur_moon_energy')}" alt="" />${s.moonEnergy}/${gameState.maxMoonEnergy}</span>` : ''}
      </div>
    </div>
    <div class="v2-side${ui.modal?.name === 'menu' ? ' is-menu' : ''}">
      ${f.book ? orbHtml({ act: 'open-book', icon: 'ui_hud_journal', label: 'Журнал', alert: groupAlert('journal') }) : ''}
      ${orbHtml({ act: 'open-menu', icon: ui.modal?.name === 'menu' ? 'ui_hud_close' : 'ui_hud_menu', label: 'Меню', alert: f.book && ui.modal?.name !== 'menu' && groupAlert('familiars') })}
    </div>`;
}

/** Окно «Меню»: панель с серпом и круглые кнопки по три в ряд (UI.menu основной игры). */
export function menuHtml() {
  const items = menuItems();
  const rows = Math.ceil(items.length / 3);
  return `
    <div class="v2-menu-backdrop v2-interactive" data-menu-backdrop>
      <div class="v2-menu-panel" role="dialog" aria-label="Меню" style="--rows:${rows}">
        <img class="v2-menu-bg" src="${assetUrl('ui_menu_panel')}" alt="" />
        <b class="v2-menu-title">Меню</b>
        <button class="v2-menu-close" data-act="close-modal" aria-label="Закрыть меню">
          <img src="${assetUrl('ui_medallion_bronze')}" alt="" /><img src="${assetUrl('ui_hud_close')}" alt="" />
        </button>
        <div class="v2-menu-grid">
          ${items.map((it) => `
            <button class="v2-menu-item" data-menu="${it.id}" aria-label="${esc(it.label)}">
              <span class="v2-orb-ring">${ORB_BG}<img src="${assetUrl(it.icon)}" alt="" /></span>
              <span class="v2-orb-label">${esc(it.label)}</span>
              ${it.alert ? '<span class="v2-dot" aria-hidden="true"></span>' : ''}
            </button>`).join('')}
        </div>
      </div>
    </div>`;
}

/** Круглая кнопка действия (как «Погладить» в основной игре): что сделает касание рядом с предметом. */
export function contextBtnHtml(focus) {
  if (!focus) return '';
  return `
    <button class="v2-ctx-btn v2-interactive" data-act="world-action" aria-label="${esc(focus.label)}">
      <span class="v2-orb-ring">${ORB_BG}<img src="${assetUrl(focus.icon)}" alt="" /></span>
      <span class="v2-orb-label">${esc(focus.label)}</span>
    </button>`;
}

export function sightBtnHtml(pulse) {
  return `
    <button class="v2-sight-btn v2-interactive ${pulse ? 'pulse coach' : ''}" data-act="sight" aria-label="Взгляд сквозь морок">
      <span class="v2-orb-ring">${ORB_BG}<img src="${assetUrl('icon_sight_sense')}" alt="" /></span>
      <span class="v2-orb-label">Взгляд</span>
    </button>`;
}

export function nextGoalHtml() {
  const goal = gameState.features.nextGoal ? gameState.nextGoal : null;
  if (!goal) return '';
  const bar = isStandIn('ui_next_bar_9s') ? '' : ` style="background-image:url(${assetUrl('ui_next_bar_9s')})"`;
  return `
    <button class="v2-next-goal v2-interactive" data-act="next-goal" data-goal="${esc(goal.id)}"${bar}>
      <span class="v2-next-kicker">Что дальше${goal.progress ? ` <b class="v2-next-count">${goal.progress.done}/${goal.progress.total}</b>` : ''}</span>
      <span class="v2-next-text">${esc(goal.text)}</span>
    </button>`;
}

export function catPeekHtml(ui) {
  const line = ui.catPeek;
  if (!line) return '';
  const mood = line.mood ? `portrait_cat_keeper_${line.mood}` : 'portrait_cat_keeper';
  return `
    <button class="v2-cat-peek v2-interactive" data-act="cat-peek" aria-label="Кот подсказывает">
      <img src="${assetUrl(isStandIn('npc_cat_peek') ? mood : 'npc_cat_peek')}" alt="" />
      <span class="v2-cat-peek-line">${esc(line.text)}</span>
    </button>`;
}
