/**
 * src/v2/ui/hud.js — HUD мира по дизайну v3.3 (раздел 18):
 *   сверху слева — круглый портрет героя, открывает Книгу Ясны (красная точка — есть что забрать);
 *   сверху справа — монеты и сапфиры;
 *   снизу по центру — строка «Что дальше», касание ведёт к цели;
 *   снизу справа — глаз «Взгляд» (рисует UIController, когда рядом скрытое);
 *   в углу — кот выглядывает с шуткой-подсказкой, если игрок стоит без дела 20 секунд.
 */

import { gameState } from '../state/GameState.js';
import { assetUrl, esc, isStandIn } from './uiKit.js';

export const CAT_IDLE_MS = 20_000;

export function topBarHtml(ui) {
  const s = gameState.data;
  const f = gameState.features;
  const portraitKey = s.heroGender === 'warlock' ? 'hero_warlock_portrait' : 'hero_witch_portrait';
  const alert = f.book && gameState.hasBookAlert;
  return `
    <div class="v2-hud-top">
      ${f.book ? `
        <button class="v2-hud-portrait v2-interactive" data-act="open-book" aria-label="Книга Ясны">
          <img src="${assetUrl(portraitKey)}" alt="" />
          ${alert ? '<span class="v2-dot" aria-label="В Книге есть что забрать"></span>' : ''}
        </button>` : '<span></span>'}
      <div class="v2-hud-right">
        <div class="v2-currencies v2-interactive">
          <span class="v2-pill"><img src="${assetUrl('icon_cur_coins')}" alt="" />${s.coins}</span>
          <span class="v2-pill"><img src="${assetUrl('icon_cur_sapphires')}" alt="" />${s.sapphires}</span>
          ${f.moonEnergyPill ? `<span class="v2-pill"><img src="${assetUrl('icon_cur_moon_energy')}" alt="" />${s.moonEnergy}/${gameState.maxMoonEnergy}</span>` : ''}
        </div>
        <span class="v2-loc-pill">${esc(ui.worldCtx?.locationTitle || 'Лунный край')}</span>
      </div>
    </div>`;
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
