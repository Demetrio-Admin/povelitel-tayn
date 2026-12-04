/**
 * src/v2/ui/story/storyUi.js — этап 5: окна сюжета. Лунный колодец пролога (выбор одного из трёх),
 * рецепт первой варки картинками, страница дела пекаря в Книге (улики картинками и выбор виновника).
 * Дизайн v3.3, разделы 8.0–8.1: история — картинкой и действием, без чтения.
 */

import balanceConfig from '../../../../config/balance.config.json';
import { gameState } from '../../state/GameState.js';
import { STORY } from '../../state/systems/story.js';
import { assetUrl, esc } from '../uiKit.js';
import { elementBadge } from '../book/familiarCard.js';

/** П7: три огонька в колодце — три редких фамильяра. */
export function wellChoiceHtml() {
  const cards = STORY.well.choices.map((fid) => `
    <button class="v2-well-pick" data-well-pick="${fid}" aria-label="${esc(balanceConfig.units[fid]?.name || fid)}">
      <img src="${assetUrl(`${fid}_idle`)}" alt="" />
      <b>${esc(balanceConfig.units[fid]?.name || fid)}</b>
      ${elementBadge(fid)}
    </button>`).join('');
  return `
    <div class="v2-modal-backdrop v2-interactive v2-well-choice" role="dialog" aria-label="${esc(STORY.well.title)}">
      <div class="v2-well-in">
        <div class="v2-hero-choice-line"><b>${esc(STORY.well.title)}</b>${esc(STORY.well.text)}</div>
        <div class="v2-well-picks">${cards}</div>
      </div>
    </div>`;
}

/** П8, шаг 1: Книга открыта на рецепте — только рисунки: 2 лунные травы + котёл = склянка. */
export function brewRecipeHtml() {
  const herb = `<img src="${assetUrl('icon_res_lunar_herb')}" alt="Лунная трава" />`;
  return `
    <div class="v2-modal-backdrop v2-interactive v2-recipe" role="dialog" aria-label="Рецепт: Отвар тепла" data-act="close-modal">
      <div class="v2-recipe-page">
        <div class="v2-recipe-row">${herb}${herb}<span>+</span><img src="${assetUrl('prop_cauldron')}" alt="Котёл" /><span>=</span><img src="${assetUrl(`icon_${STORY.brew.potion}`)}" alt="Склянка" /></div>
        <div class="v2-muted">Коснись, чтобы закрыть</div>
      </div>
    </div>`;
}

/** Страница дела пекаря в Книге: три улики картинками, затем три подозреваемых. */
export function caseStoryHtml(ui) {
  const s = gameState.data;
  const c = STORY.case;
  const done = s.casesCompleted.includes(c.id);
  const clues = gameState.caseClues;
  const all = clues.every((x) => x.found);
  const verdict = gameState.storyFlag('verdict_done');
  const clueCards = clues.map((x) => `
    <div class="v2-clue ${x.found ? 'is-found' : 'is-hidden'}" data-clue="${x.id}">
      <img src="${assetUrl(x.art)}" alt="" class="${x.found ? '' : 'is-silhouette'}" />
      <span>${x.found ? esc(x.label) : '?'}</span>
    </div>`).join('');
  const suspects = all && !verdict ? `
    <div class="v2-case-ask"><b>Кто украл огонь?</b></div>
    <div class="v2-suspects">${c.suspects.map((p) => `
      <button class="v2-suspect" data-suspect="${p.id}" aria-label="${esc(p.label)}">
        <img src="${assetUrl(p.art)}" alt="" /><span>${esc(p.label)}</span>
      </button>`).join('')}</div>` : '';
  const answer = ui.caseLine ? `<div class="v2-prep-cat"><img src="${assetUrl('portrait_cat_keeper')}" alt="" /><span>${esc(ui.caseLine)}</span></div>` : '';
  const ember = gameState.itemQty(c.ember) > 0;
  const next = done ? '✓ Печь горит. Каждое утро на крыльце — каравай.'
    : verdict ? (ember ? 'Уголёк у тебя. Верни его в печь Тихона.' : 'Огонь у Терновницы в чаще. Забери уголёк.')
      : all ? '' : `Улики: ${clues.filter((x) => x.found).length} из ${clues.length}`;
  return `
    <div class="v2-card v2-case-story" data-case-story="${c.id}">
      <div class="v2-row"><b>${done ? '✓ ' : ''}Погасший очаг пекаря</b><span class="v2-tag-chip">Дело №1</span></div>
      <div class="v2-clues">${clueCards}</div>
      ${suspects}
      ${answer}
      ${next ? `<div class="v2-muted">${esc(next)}</div>` : ''}
      ${!done && verdict && ember ? '<button class="v2-mini-btn accent" data-hearth-travel="village">В деревню, к печи</button>' : ''}
    </div>`;
}

export function bindStoryUi(ui) {
  ui.root.querySelectorAll('[data-well-pick]').forEach((el) => {
    el.addEventListener('click', () => {
      const fn = ui.modal?.opts?.onPick;
      const r = gameState.act('story_well_choose', { familiarId: el.dataset.wellPick });
      if (!r?.ok) return;
      ui.modal = { name: 'summon_reveal', opts: { unitId: el.dataset.wellPick, onClose: ui.modal?.opts?.onClose } };
      ui.render();
      fn?.(el.dataset.wellPick);
    });
  });
  ui.root.querySelectorAll('[data-suspect]').forEach((el) => {
    el.addEventListener('click', () => {
      const r = gameState.act('choose_suspect', { suspectId: el.dataset.suspect });
      if (!r?.ok) return;
      ui.caseLine = r.line;
      ui.playClick?.();
      ui.render();
    });
  });
}
