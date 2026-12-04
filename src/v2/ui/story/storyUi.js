/**
 * src/v2/ui/story/storyUi.js — этап 5: окна сюжета. Лунный колодец пролога (выбор одного из трёх),
 * рецепт первой варки картинками, страница дела пекаря в Книге (улики картинками и выбор виновника).
 * Дизайн v3.3, разделы 8.0–8.1: история — картинкой и действием, без чтения.
 */

import balanceConfig from '../../../../config/balance.config.json';
import { gameState } from '../../state/GameState.js';
import { STORY, caseById } from '../../state/systems/story.js';
import { ITEM_NAMES, assetUrl, esc } from '../uiKit.js';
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

/** Страница дела в Книге: три улики картинками, затем выбор (виновник или ложь). Дело №1 и дела 2–4 (этап 8). */
export function caseStoryHtml(ui, caseId = STORY.case.id) {
  const s = gameState.data;
  const c = caseById(caseId);
  const first = c.id === STORY.case.id;
  const done = s.casesCompleted.includes(c.id);
  const clues = gameState.caseCluesOf(c.id);
  const all = clues.every((x) => x.found);
  const verdict = gameState.caseVerdict(c.id);
  const clueCards = clues.map((x) => `
    <div class="v2-clue ${x.found ? 'is-found' : 'is-hidden'}" data-clue="${x.id}">
      <img src="${assetUrl(x.art)}" alt="" class="${x.found ? '' : 'is-silhouette'}" />
      <span>${x.found ? esc(x.label) : '?'}</span>
    </div>`).join('');
  const suspects = all && !verdict ? `
    <div class="v2-case-ask"><b>${esc(c.ask)}</b></div>
    <div class="v2-suspects">${c.suspects.map((p) => `
      <button class="v2-suspect" data-suspect="${c.id}:${p.id}" aria-label="${esc(p.label)}">
        <img src="${assetUrl(p.art)}" alt="" /><span>${esc(p.label)}</span>
      </button>`).join('')}</div>` : '';
  const answer = ui.caseLine && ui.caseLineFor === c.id ? `<div class="v2-prep-cat"><img src="${assetUrl('portrait_cat_keeper')}" alt="" /><span>${esc(ui.caseLine)}</span></div>` : '';
  let next = '';
  let travel = '';
  if (first) {
    const ember = gameState.itemQty(c.ember) > 0;
    next = done ? '✓ Печь горит. Каждое утро на крыльце — каравай.'
      : verdict ? (ember ? 'Уголёк у тебя. Верни его в печь Тихона.' : 'Огонь у Терновницы в чаще. Забери уголёк.')
        : all ? '' : `Улики: ${clues.filter((x) => x.found).length} из ${clues.length}`;
    travel = !done && verdict && ember ? '<button class="v2-mini-btn accent" data-hearth-travel="village">В деревню, к печи</button>' : '';
  } else {
    const pot = ITEM_NAMES[c.potion] || c.potion;
    const hasPot = gameState.itemQty(c.potion) > 0;
    const who = STORY.speakers[c.closeAt]?.name || 'деревня';
    next = done ? `✓ ${c.closeLine.replace(/\{([^|{}]*)\|([^|{}]*)\}/g, (_, w, m) => (s.heroGender === 'warlock' ? m : w))}`
      : verdict ? (hasPot ? `${pot} готов — отнеси: ${who}.` : `Нужен ${pot}: свари в Котле.`)
        : all ? '' : `Улики: ${clues.filter((x) => x.found).length} из ${clues.length}`;
    travel = !done && verdict ? (hasPot ? '<button class="v2-mini-btn accent" data-hearth-travel="village">В деревню</button>' : '<button class="v2-mini-btn" data-act="go-brew-potions">Сварить в Котле →</button>') : '';
  }
  return `
    <div class="v2-card v2-case-story" data-case-story="${c.id}">
      <div class="v2-row"><b>${done ? '✓ ' : ''}${esc(c.title)}</b><span class="v2-tag-chip">Дело №${c.no}</span></div>
      <div class="v2-clues">${clueCards}</div>
      ${suspects}
      ${answer}
      ${next ? `<div class="v2-muted">${esc(next)}</div>` : ''}
      ${travel}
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
      const [caseId, suspectId] = el.dataset.suspect.includes(':') ? el.dataset.suspect.split(':') : [STORY.case.id, el.dataset.suspect];
      const r = gameState.act('choose_suspect', { suspectId, caseId });
      if (!r?.ok) return;
      ui.caseLine = r.line;
      ui.caseLineFor = caseId;
      ui.playClick?.();
      ui.render();
    });
  });
}
