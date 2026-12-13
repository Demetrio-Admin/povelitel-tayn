/**
 * src/next/dom/story/storyUi.js — этап 5: окна сюжета. Лунный колодец пролога (выбор одного из трёх),
 * рецепт первой варки картинками, страница дела пекаря в Книге (улики картинками и выбор виновника).
 * Дизайн v3.3, разделы 8.0–8.1: история — картинкой и действием, без чтения.
 */

import { followObjective } from '../objective.js';
import { gameState } from '../../game/GameState.js';
import { EVIDENCE } from '../../config/chapter1.trail.js';
import { STORY, caseById, STORY_CASES } from '../../game/systems/story.js';
import { ITEM_NAMES, assetUrl, esc } from '../uiKit.js';
const WELL_FRIENDS = {
  fam_stone_turtle: { name: 'Валун', skill: 'Прикрывает отряд щитом', demo: 'Сбивает врага с ног. Твой Огонь снова может нанести Добивание.' },
  fam_ember_salamander: { name: 'Уголёк', skill: 'Ускоряет атаки отряда', demo: 'Оставляет метку жара и ненадолго ускоряет всех союзников.' },
  fam_snow_ermine: { name: 'Горностайка', skill: 'Бьёт по заднему ряду', demo: 'Перепрыгивает через защитников и оставляет на цели метку инея.' },
};

/** Первый отклик можно рассмотреть. Выбор записываем только по отдельному подтверждению. */
export function wellChoiceHtml({ preview } = {}) {
  const friend = WELL_FRIENDS[preview];
  const cards = STORY.well.choices.map((fid) => {
    const { name, skill } = WELL_FRIENDS[fid];
    return `
      <button class="nx-friend" data-well-pick="${fid}" aria-pressed="${fid === preview}">
        <img src="${assetUrl(fid + (fid === preview ? '_pass' : '_idle'))}" alt="" />
        <span><b>${name}</b>${skill}</span><i aria-hidden="true">${fid === preview ? '✓' : '◇'}</i>
      </button>`;
  }).join('');
  return `
    <div class="v2-modal-backdrop v2-interactive v2-well-choice" role="dialog" aria-label="${esc(STORY.well.title)}">
      <div class="v2-well-in nx-first-well">
        <small>${esc(STORY.well.title)}</small>
        <h2>Кто пойдёт с тобой?</h2>
        <div class="nx-friends">${cards}</div>
        <p aria-live="polite">${friend?.demo || 'В воде дрожат три огонька. Коснись любого, чтобы узнать его дар.'}</p>
        <button class="nx-join" data-well-confirm ${friend ? '' : 'disabled'}>Взять в отряд</button>
      </div>
    </div>`;
}

export function brewRecipeHtml() {
  const need = STORY.brew.recipe.lunar_herb;
  const have = gameState.itemQty('lunar_herb');
  const missing = Math.max(0, need - have);
  return `
    <div class="v2-modal-backdrop v2-interactive v2-recipe" role="dialog" aria-label="Рецепт Отвара тепла" data-act="close-modal">
      <div class="v2-recipe-page nx-first-recipe">
        <small>Из записей Ясны</small>
        <h2>Отвар тепла</h2>
        <div class="nx-frost-sketch">
          <img src="${assetUrl('fam_hedgehog_idle')}" alt="Замёрзший ёж у ручья" />
          <p>Рисунок на полях оживает. У ручья в ледяном коконе дрожит ёж. <strong>Капля отвара согреет его.</strong></p>
        </div>
        <div class="v2-recipe-row"><img src="${assetUrl('icon_res_lunar_herb')}" alt="Лунная трава" />×${need} <span>+</span><img src="${assetUrl('prop_cauldron')}" alt="Котёл" /><span>→</span><img src="${assetUrl('icon_' + STORY.brew.potion)}" alt="Отвар" /></div>
        <b>Лунная трава · есть ${have}, нужно ${need}</b>
        <div>${!missing ? 'Всё готово. Осталось подойти к котлу.' : 'Собери во дворе ещё ' + (missing === 1 ? 'один пучок.' : 'два пучка.')}</div>
        <button class="nx-join" data-recipe-path>${missing ? 'К травам' : 'К котлу'}</button>
      </div>
    </div>`;
}

/** Страница дела в Книге: три улики картинками, затем выбор (виновник или ложь). Дело №1 и дела 2–4 (этап 8). */
export function caseStoryHtml(ui, caseId = STORY.case.id) {
  const s = gameState.data;
  const c = caseById(caseId);
  if (!gameState.caseOpened(c.id)) return '';
  const first = c.id === STORY.case.id;
  const done = s.casesCompleted.includes(c.id);
  const clues = gameState.caseCluesOf(c.id);
  const found = clues.filter(x => x.found);
  const all = found.length === clues.length;
  const prev = STORY_CASES.find(x => x.no === c.no - 1);
  const waiting = prev && !s.casesCompleted.includes(prev.id);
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
    const warm = gameState.storyFlag('ritual_done');
    next = done ? '✓ Печь горит. Каждое утро на крыльце — каравай.'
      : !all ? `Улики: ${found.length} из ${clues.length}. ${!clues[0].found ? 'Загляни в печь Тихона.' : !clues[1].found ? 'Проверь Взглядом камень у ручья.' : 'Осмотри Взглядом сажу в Терновой чаще.'}`
        : !verdict ? ''
          : !ember ? 'В Терновой чаще у Терновницы тлеет уголёк Тихона.'
            : !warm ? 'Уголёк стынет! Согрей светлячков у старого дуба, чтобы донести огонь до пекарни.'
              : 'Теперь уголёк не погаснет. Верни его в печь Тихона.';
    // Уголёк возвращают у настоящей печи. Не телепортируем героя в обход
    // открытого им прохода и не выполняем действие у печи из страницы дела.
    const goal = ui.worldCtx?.objective?.();
    if (!done && verdict && goal?.stepId?.startsWith('g1_') && !goal.personal) {
      travel = `<button class="v2-mini-btn accent" data-baker-route>${goal.action === 'Путь' ? 'Показать путь' : 'Закрыть Книгу'}</button>`;
    }
  } else {
    const pot = ITEM_NAMES[c.potion] || c.potion;
    const hasPot = gameState.itemQty(c.potion) > 0;
    const who = c.closeAt === 'village_well' ? 'колодец Светлого Брода' : STORY.speakers[c.closeAt]?.name || 'деревня';
    next = done ? `✓ ${c.closeLine.replace(/\{([^|{}]*)\|([^|{}]*)\}/g, (_, w, m) => (s.heroGender === 'warlock' ? m : w))}`
      : waiting ? `Сначала нужно закончить дело «${prev.title}». Улики уже в Книге.`
      : verdict ? (hasPot ? `Зелье в сумке. Цель: ${who}.` : `В котле можно сварить: ${pot}.`)
        : all ? '' : `Улики: ${clues.filter((x) => x.found).length} из ${clues.length}`;
    travel = !done && verdict && !waiting ? (hasPot ? '<button class="v2-mini-btn accent" data-hearth-travel="village">В деревню</button>' : '<button class="v2-mini-btn" data-act="go-brew-potions">Сварить в Котле →</button>') : '';
  }
  return `
    <div class="v2-card v2-case-story" data-case-story="${c.id}">
      <div class="v2-row"><b>${done ? '✓ ' : ''}${esc(c.title)}</b><span class="v2-tag-chip">Дело №${c.no}</span></div>
      <div class="v2-clues">${clueCards}</div>
      ${found.length ? `<details data-evidence="${c.id}"${all && !verdict ? ' open' : ''}>
        <summary>Сопоставить улики · ${found.length}/${clues.length}</summary>
        <ul class="nx-tips">${found.map(x => `<li>${esc(EVIDENCE[x.id] || x.label)}</li>`).join('')}</ul>
      </details>` : ''}
      ${suspects}
      ${answer}
      ${next ? `<div class="v2-muted">${esc(next)}</div>` : ''}
      ${travel}
    </div>`;
}

export function bindStoryUi(ui) {
  ui.root.querySelector('[data-baker-route]')?.addEventListener('click', () => {
    const goal = ui.worldCtx?.objective?.();
    if (!goal?.personal && goal?.action === 'Путь') followObjective(ui);
    else ui.closeModal();
  });
  ui.root.querySelector('[data-recipe-path]')?.addEventListener('click', event => {
    event.stopPropagation();
    const goal = ui.worldCtx?.objective?.();
    if (goal?.action === 'Путь' && ['p8_herbs', 'p8_brew'].includes(goal.stepId)) followObjective(ui);
    else ui.closeModal();
  });
  ui.root.querySelectorAll('[data-well-pick]').forEach((el) => {
    el.addEventListener('click', () => {
      if (ui.modal?.name !== 'well_choice') return;
      const preview = el.dataset.wellPick;
      ui.modal.opts.preview = preview;
      ui.playClick();
      ui.render();
      ui.root.querySelector(`[data-well-pick="${preview}"]`)?.focus({ preventScroll: true });
    });
  });
  ui.root.querySelector('[data-well-confirm]')?.addEventListener('click', () => {
    if (ui.modal?.name !== 'well_choice') return;
    const { preview, onPick, onClose } = ui.modal.opts;
    if (!preview || !gameState.act('story_well_choose', { familiarId: preview })?.ok) return;
    ui.modal = { name: 'summon_reveal', opts: { unitId: preview, onClose } };
    ui.render();
    onPick?.(preview);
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
