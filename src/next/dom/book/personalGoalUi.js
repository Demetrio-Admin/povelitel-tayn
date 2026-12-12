import { gameState as game } from '../../game/GameState.js';
import { personalGoal, savePersonalGoal } from '../../game/personalGoal.js';
import { esc } from '../uiKit.js';
import { followObjective } from '../objective.js';

/** Предлагаем конкретное место, а не только серую кнопку «Сварить» или «Усилить». */
export function pinControl(type, id) {
  const goal = personalGoal(game, { type, id });
  if (!goal?.item) return '';
  const saved = game.data.personalGoal;
  const pinned = saved?.type === type && saved.id === id;
  const place = type === 'recipe' ? goal.resource + '. ' + goal.where : goal.where;
  const hint = goal.enabled ? place : 'Сначала помоги Ясне. Закладка сохранится до открытия леса.';
  return `<div class="nx-pin">
    <span>${esc(hint)}</span>
    <button class="v2-mini-btn" data-pin-type="${type}" data-pin-id="${esc(id)}" aria-pressed="${pinned}">${pinned ? 'Снять цель' : 'Моя цель'}</button>
  </div>`;
}

export function personalCard(objective) {
  const pin = personalGoal(game);
  if (!pin) return '';
  const active = objective?.personal;
  const detail = active ? pin.where || pin.why
    : pin.enabled ? (pin.where || '') + ' Сейчас пути нет. Продолжи сюжет или загляни сюда позже.'
      : 'Пока иди по следу Ясны. Цель сохранится до открытия леса.';
  return `<article class="v2-card nx-goal nx-personal" data-personal>
    <div class="nx-goal-kicker">Моя цель${active ? '' : ' · на потом'}</div>
    <h3 class="nx-goal-title">${esc(pin.name)}</h3>
    <p class="nx-goal-line">${pin.item ? `<b>${esc(pin.title)}</b><br>` : ''}${esc(detail)}</p>
    <div class="nx-goal-acts">
      <button class="v2-mini-btn" data-unpin>Снять цель</button>
      ${active && objective.action ? `<button class="v2-mini-btn emerald" data-pin-path>${objective.tab ? esc(objective.action) : 'Показать путь'}</button>` : ''}
    </div>
  </article>`;
}

export function bindPersonalGoal(ui) {
  ui.root.querySelectorAll('[data-pin-type]').forEach(button => {
    button.addEventListener('click', () => {
      const choice = { type: button.dataset.pinType, id: button.dataset.pinId };
      const pin = savePersonalGoal(game, button.getAttribute('aria-pressed') === 'true' ? null : choice);
      if (pin) {
        const objective = ui.worldCtx?.objective?.();
        // Лишь показать тропу: ни заклинаний, ни покупки, ни варки по кнопке закладки.
        if (objective?.personal && objective.action === 'Путь') return followObjective(ui);
        ui.openBook('journal');
      } else {
        ui.playClick();
        ui.render();
      }
    });
  });
  ui.root.querySelector('[data-unpin]')?.addEventListener('click', () => {
    savePersonalGoal(game, null);
    ui.playClick();
    ui.render();
  });
  ui.root.querySelector('[data-pin-path]')?.addEventListener('click', () => {
    if (ui.worldCtx?.objective?.()?.personal) followObjective(ui);
  });
}
