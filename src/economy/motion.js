const key = 'koldovstvo.economy.motion';
const modes = {on:'Всегда включены', auto:'Как на устройстве', off:'Выключены'};
let mode = 'on';
let system;

function syncMotion() {
  document.documentElement.dataset.motion =
    mode === 'off' || (mode === 'auto' && system.matches) ? 'off' : 'on';
}

export function initMotion() {
  system = window.matchMedia('(prefers-reduced-motion: reduce)');
  try {
    const saved = localStorage.getItem(key);
    if (Object.hasOwn(modes, saved)) mode = saved;
  } catch {}
  syncMotion();
  system.addEventListener?.('change', syncMotion);
}

export function setMotion(value) {
  if (!Object.hasOwn(modes, value)) return;
  mode = value;
  syncMotion();
  try { localStorage.setItem(key, mode); } catch {}
}

export function motionOff() {
  return document.documentElement.dataset.motion === 'off';
}

export function motionOptions() {
  return `<label class="motion-option">Анимации
    <select data-motion-mode>${Object.entries(modes).map(([id,title]) =>
      `<option value="${id}"${mode === id ? ' selected' : ''}>${title}</option>`).join('')}</select>
  </label>`;
}
