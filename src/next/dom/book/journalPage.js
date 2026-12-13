/**
 * src/next/dom/book/journalPage.js — закладка «Журнал» Книги Ясны (этап 4; дизайн объединённой игры, раздел 11).
 *
 * Сверху — строка кота Варфоломея (главный голос игры). Дальше карточки целей: у каждой одна строка «что делаем и зачем»,
 * «Подробнее» раскрывает полный текст (что нужно и где взять, советы), «Показать путь» закрывает Книгу и включает в мире
 * стрелку к цели. Данные — game/journal.js через ui.worldCtx.journal() (их даёт сцена мира).
 */
import { assetUrl, esc } from '../uiKit.js';
import { gameState } from '../../game/GameState.js';
import { personalGoal, savePersonalGoal } from '../../game/personalGoal.js';
import { brookCache } from '../../config/chapter1.trail.js';
import { personalCard } from './personalGoalUi.js';
import { levelProgress } from './progress.js';
import { followObjective } from '../objective.js';
import { catJournalLine } from '../../game/journal.js';
import { growthJournalHtml } from '../growth/growthWindows.js';   // этап 10: свободное плавание — рост и дела дня

const bar = (p) => (p && p.need > 0
  ? `<div class="nx-goal-bar" aria-hidden="true"><i style="width:${Math.round(Math.min(1, p.have / p.need) * 100)}%"></i></div>` : '');

function needsHtml(g) {
  if (!g.needs?.length) return '';
  return `
    <div class="nx-goal-sec">
      <b>Что нужно${g.craftResult ? ` для «${esc(g.craftResult)}»` : ''}</b>
      ${g.craftedIn ? `<span class="v2-muted">Варят: ${esc(g.craftedIn)}</span>` : ''}
      <ul class="nx-needs">
        ${g.needs.map((n) => {
          const ok = n.have >= n.need;
          return `<li class="${ok ? 'is-ok' : ''}">
            <img src="${assetUrl(n.icon)}" alt="" />
            <span><b>${esc(n.name)}</b>${ok ? '' : `<small>Где взять: ${esc(n.where)}</small>`}</span>
            <em>${Math.min(n.have, n.need)}/${n.need}</em>
          </li>`;
        }).join('')}
      </ul>
    </div>`;
}

function mainMoreHtml(g) {
  return `
    <div class="nx-goal-more">
      ${needsHtml(g)}
      ${g.tips.length ? `<div class="nx-goal-sec"><b>Советы</b><ul class="nx-tips">${g.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
      ${!g.needs.length && !g.tips.length ? '<div class="v2-muted">Больше записей нет — дальше сама.</div>' : ''}
    </div>`;
}

function sideMoreHtml(g) {
  return `
    <div class="nx-goal-more">
      ${g.summary ? `<p class="nx-goal-full">${esc(g.summary)}</p>` : ''}
      <ul class="nx-checks">
        ${g.objectives.map((o) => `<li class="${o.done ? 'is-ok' : ''}"><i aria-hidden="true">${o.done ? '✓' : '○'}</i>${esc(o.text)}</li>`).join('')}
      </ul>
      <div class="nx-goal-meta">
        <span>Заказчик: <b>${esc(g.giverName)}</b>${g.place ? ` · ${esc(g.place)}` : ''}</span>
        ${g.reward.length ? `<span>Награда: ${esc(g.reward.join(', '))}</span>` : ''}
      </div>
    </div>`;
}

function goalCard(g, open, objective = null) {
  const main = g.kind === 'main';
  return `
    <article class="v2-card nx-goal${main ? ' is-main' : ''}${g.ready ? ' is-ready' : ''}${open ? ' is-open' : ''}" data-goal="${esc(g.id)}">
      <div class="nx-goal-kicker">${main ? '✦ Главная цель' : g.ready ? '✓ Готово к сдаче' : esc(g.giverName || 'Поручение')}</div>
      <h3 class="nx-goal-title">${esc(g.title)}${g.progressText ? ` <span class="nx-goal-count">${esc(g.progressText)}</span>` : ''}</h3>
      ${bar(g.progress)}
      ${g.line ? `<p class="nx-goal-line">${esc(g.line)}</p>` : ''}
      ${open ? (main ? mainMoreHtml(g) : sideMoreHtml(g)) : ''}
      <div class="nx-goal-acts">
        <button class="v2-mini-btn" data-goal-more="${esc(g.id)}" aria-expanded="${open}">${open ? 'Свернуть' : 'Подробнее'}</button>
        ${g.caseLabel && objective?.tab !== 'cases' ? `<button class="v2-mini-btn" data-goal-case="${esc(g.caseId)}">${esc(g.caseLabel)}</button>` : ''}
        ${objective?.action ? `<button class="v2-mini-btn emerald" data-objective-action data-goal-path="${esc(g.pathId || g.id)}">${objective.tab ? esc(objective.action) : 'Показать путь'}</button>`
          : g.path ? `<button class="v2-mini-btn emerald" data-goal-path="${esc(g.pathId || g.id)}">${esc(g.pathLabel || 'Показать путь')}</button>` : ''}
      </div>
    </article>`;
}

// Не превращаем ответвления в ещё четыре обязательных шага. Закладка
// заменяет текущую подсказку на время и снимается после выбранного действия.
function brookOptions(view) {
  if (!view.main.stepId.startsWith('g1_')) return '';
  const rescue = view.detours.find(d => d.id === 'g1_cocoon');
  const cache = brookCache(gameState);
  const saved = gameState.data.personalGoal;
  const pin = (type, id, label) => {
    const on = type === saved?.type && id === saved.id;
    return `<button class="v2-mini-btn" data-pin-type="${type}" data-pin-id="${id}" aria-pressed="${on}">${on ? 'Снять цель' : esc(label)}</button>`;
  };
  const side = rescue && saved?.type !== 'rescue' ? `
    <div class="v2-card nx-goal" data-brook-rescue>
      <div class="nx-goal-kicker">По желанию · ${esc(rescue.title)}</div>
      <div class="nx-brook-row"><img src="${assetUrl('fam_hedgehog_idle')}" alt="" /><p class="nx-goal-line">${esc(rescue.hint)}</p></div>
      <div class="nx-goal-acts">${pin('rescue', 'fam_hedgehog', 'Помочь ежу')}</div>
    </div>` : '';
  const fight = ['g1_seal', 'g1_tracks', 'g1_guard'].includes(view.main.stepId) && !gameState.data.worldState.masteredGlades.includes('glade_1');
  const gear = fight && personalGoal(gameState, { type: 'gear', id: 'fam_badger' });
  const upgrade = fight && personalGoal(gameState, { type: 'power', id: 'fire' });
  const potion = fight && personalGoal(gameState, { type: 'recipe', id: 'pot_smoke' });
  if (!cache && !upgrade && !potion && !gear) return side;
  return side + `
    <details class="v2-card nx-brook-prep" data-fold="brook-prep">
      <summary><b>${fight ? 'Подготовиться к бою' : 'Тайник у ручья'}</b></summary>
      ${fight && gameState.storyFlag('budLesson') ? '<p class="nx-goal-line">Как у куста у ручья: прибереги искру и коснись зелёного бутона, чтобы Терновница не исцелилась.</p>' : ''}
      ${gear ? '<div class="nx-pin"><span>Моховая подушка: +' + gear.bonus + ' здоровья Барсуку. ' + esc(gear.item ? gear.title : gear.why) + '</span>' + pin('gear', 'fam_badger', 'К подушке') + '</div>' : ''}
      ${cache ? `<div class="nx-pin"><span>${esc(cache.hint)}</span><button class="v2-mini-btn" data-goal-path="grow:${esc(cache.target)}">К тайнику</button></div>` : ''}
      ${upgrade ? `<div class="nx-pin"><span>${esc(upgrade.title)}. ${esc(upgrade.where || upgrade.why)}</span>${pin('power', 'fire', upgrade.name)}</div>` : ''}
      ${potion ? `<div class="nx-pin"><span>Дымовая склянка прикроет отряд. ${esc(potion.item ? potion.title : potion.why)}</span>${pin('recipe', 'pot_smoke', 'К склянке')}</div>` : ''}
    </details>`;
}

/** Страница «Журнал». */
export function journalHtml(ui) {
  const view = ui.worldCtx?.journal?.();
  if (!view) return '<div class="v2-card"><div class="v2-muted">Журнал ведётся в пути: вернись в мир.</div></div>';
  ui.journalOpen ||= new Set();
  const objective = ui.worldCtx?.objective?.();
  const detours = (view.detours || []).filter(d => d.id !== 'g1_cocoon' || !view.main.stepId.startsWith('g1_'));
  const main = !objective?.personal && objective?.target && view.main.stepId.startsWith('g1_')
    ? { ...view.main, line: objective.why } : view.main;
  const cat = catJournalLine(view, ui.journalSeed || 0);
  const opened = (id) => ui.journalOpen.has(id);
  return `
    <div class="nx-journal">
      ${personalCard(objective)}
      ${goalCard(main, opened(main.id), objective?.personal ? null : objective)}
      ${brookOptions(view)}
      ${levelProgress(true)}
      <div class="v2-card nx-cat-line">
        <img src="${assetUrl(`portrait_cat_keeper_${cat.mood}`) || assetUrl('portrait_cat_keeper')}" alt="Кот Варфоломей" />
        <p><b>Варфоломей:</b> ${esc(cat.text)}</p>
      </div>
      ${view.notes?.length ? `<section class="v2-card" data-chapter-notes>
        ${view.notes.map(n => `<details class="nx-goal-sec" data-fold="${esc(n.title)}">
          <summary><b>${esc(n.title)}</b></summary>
          ${n.lines.map(line => `<p class="nx-goal-full">${esc(line)}</p>`).join('')}
        </details>`).join('')}
      </section>` : ''}
      ${detours.length ? `<details class="v2-card" data-fold="detours" data-chapter-detours>
        <summary><b>Необязательные тропы · ${detours.length}</b></summary>
        ${detours.map(d => `<section class="nx-goal-sec"><b>${esc(d.title)}</b>
          <p class="nx-goal-line">${esc(d.hint)}</p>
          ${d.id === 'g1_cocoon'
            ? '<button class="v2-mini-btn" data-pin-type="rescue" data-pin-id="fam_hedgehog">Помочь ежу</button>'
            : `<button class="v2-mini-btn" data-goal-path="grow:${esc(d.target)}">Показать путь</button>`}
        </section>`).join('')}
      </details>` : ''}
      ${growthJournalHtml()}
      ${view.side.length ? `<h3 class="nx-journal-head">Поручения жителей</h3>${view.side.map((g) => goalCard(g, opened(g.id))).join('')}` : ''}
      ${view.available.length ? `
        <details class="v2-card" data-fold="requests">
          <summary>Другие поручения · ${view.available.length}</summary>
          <div class="nx-avail">
          ${view.available.map((a) => `<div><b>${esc(a.title)}</b><span class="v2-muted">${esc([a.giverName, a.place].filter(Boolean).join(' · '))}</span></div>`).join('')}
          </div>
        </details>` : ''}
      ${view.done.length ? `<div class="v2-muted nx-journal-done">Выполнено поручений: ${view.done.length}</div>` : ''}
    </div>`;
}

/** Есть ли в журнале поручение, готовое к сдаче (точка на закладке). */
export function journalAlert(ui) {
  return !!ui.worldCtx?.journal?.().side.some((g) => g.ready);
}

export function bindJournal(ui) {
  ui.root.querySelector('[data-open-powers]')?.addEventListener('click', () => ui.openBook('powers'));
  ui.root.querySelectorAll('[data-goal-more]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.goalMore;
      ui.journalOpen ||= new Set();
      if (ui.journalOpen.has(id)) ui.journalOpen.delete(id); else ui.journalOpen.add(id);
      ui.playClick();
      ui.render();
    });
  });
  ui.root.querySelectorAll('[data-goal-case]').forEach((el) => {
    el.addEventListener('click', () => {
      ui.playClick();
      ui.openBook('cases');
      ui.root.querySelector(`[data-case-story="${el.dataset.goalCase}"]`)?.scrollIntoView({ block: 'start' });
    });
  });
  ui.root.querySelectorAll('[data-goal-path]').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.hasAttribute('data-objective-action')) return followObjective(ui);
      // Вернуться в сюжет одним касанием, не показывая путь от другой закладки.
      if (el.closest('.nx-goal.is-main') && ui.worldCtx?.objective?.()?.personal) {
        savePersonalGoal(gameState, null);
        return followObjective(ui);
      }
      const r = ui.worldCtx?.showPath?.(el.dataset.goalPath);
      ui.playClick();
      if (r?.ok) {
        ui.closeModal();
        ui.showToast('Иди за стрелкой — кот присмотрит.');
      } else {
        ui.showToast(r?.text || 'Отсюда путь не показать.');
      }
    });
  });
}
