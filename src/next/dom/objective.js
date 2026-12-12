/** Одно действие от текущего шага. Сценарий сам решает, нужен путь, Котёл или страница Книги. */
export function followObjective(ui, action = 'Путь') {
  if (!ui.worldCtx?.followObjective) return;
  if (ui.modal) ui.closeModal();
  ui.playClick();
  const result = ui.worldCtx.followObjective(action);
  if (result?.ok === false && result.text) ui.showToast(result.text);
}

const stamp = goal => [goal.personal, goal.stepId, goal.id, goal.target, goal.tab, goal.recipe, goal.title, goal.why, goal.action].join('|');

/**
 * Цель занимает то же место, что и реплика кота, не перекрывает её и возвращается сама.
 * Нативная кнопка не пропускает касание на холст, умеет переносить длинную строку.
 * Модель читаем четыре раза в секунду, а в DOM записываем только изменения.
 */
export function tickObjective(ui, visible, now) {
  const panel = ui?.objectivePanel;
  if (!visible || !ui?.worldCtx?.objective || ui.mode !== 'overlay' || ui.modal) {
    if (panel?.isConnected && !panel.hidden) panel.hidden = true;
    return false;
  }
  if (panel?.isConnected && !panel.hidden && now < ui.nextObjectiveCheck) return true;
  ui.nextObjectiveCheck = now + 250;
  const goal = ui.worldCtx.objective();
  if (!goal?.title) {
    if (panel?.isConnected) panel.hidden = true;
    return false;
  }
  if (!panel?.isConnected) {
    const el = document.createElement('section');
    el.className = 'nx-objective v2-interactive';
    el.setAttribute('aria-label', 'Текущая цель');
    el.innerHTML = '<button class="nx-objective-text"><b></b><span></span></button><button class="nx-objective-act"></button>';
    el.firstElementChild.onclick = () => ui.openBook('journal');
    // За время жеста герой может дойти до цели: нажатие «Путь» не должно вдруг потратить предмет.
    const action = el.lastElementChild;
    let pressed = null;
    action.onpointerdown = () => { pressed = el.dataset.step; };
    action.onpointercancel = () => { pressed = null; };
    action.onclick = () => {
      const expected = pressed ?? el.dataset.step;
      pressed = null;
      const current = ui.worldCtx.objective?.();
      if (el.hidden || ui.modal || !current?.action || expected !== stamp(current)) return;
      followObjective(ui, current.action);
    };
    ui.root.appendChild(el);
    ui.objectivePanel = el;
  }
  const el = ui.objectivePanel;
  el.hidden = false;
  ui.displayedObjective = goal;
  const key = stamp(goal);
  if (key !== el.dataset.step) {
    el.dataset.step = key;
    el.classList.toggle('is-personal', !!goal.personal);
    el.querySelector('b').textContent = goal.title;
    el.querySelector('span').textContent = goal.why || '';
    el.firstElementChild.setAttribute('aria-label', 'Открыть журнал: ' + goal.title);
    el.lastElementChild.textContent = goal.action || '';
    el.lastElementChild.hidden = !goal.action;
  }
  return true;
}

// Убираем только дубль того же действия у того же предмета. У другого куста,
// во время реплики кота или при иной цене действия контекст снова нужен.
export function duplicatesFocus(shown, focusId, label) {
  return !!shown?.action && !!focusId && shown.id === focusId && shown.action === label;
}
