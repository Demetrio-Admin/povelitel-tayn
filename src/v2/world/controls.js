/**
 * src/v2/world/controls.js — управление героем как в основной игре (src/config/game.config.js CONTROLS,
 * src/scenes/UIScene.js setupPointer, src/systems/InputController.js):
 *   - палец ведёт по экрану — под ним появляется джойстик (радиус 90 точек, мёртвая зона 14, мягкая кривая 1.35);
 *   - короткое касание (до 400 мс и 20 точек) — идти туда или к предмету и взаимодействовать;
 *   - рядом с тем, что можно взять или осмотреть, — круглая кнопка действия с подписью (радиус 95 + запас);
 *   - клавиатура: WASD и стрелки — ходьба, E / Пробел / Enter — действие, Esc — меню.
 * Модуль без Phaser; WorldStage (WorldRenderer.js) двигает героя по сетке проходимости.
 */

export const CONTROLS = {
  joystickRadius: 90,
  joystickDeadzone: 14,
  joystickCurve: 1.35,
  tapMaxMs: 400,
  tapMaxMove: 20,
  /** Насколько дальше «досягаемости» предмета появляется кнопка действия (INTERACTION.defaultRadius 95). */
  focusSlack: 24,
};

// ------------------------------------------------------------------ клавиатура
const held = new Set();
let keysInstalled = false;
const MOVE_CODES = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

function typing(e) {
  const t = e.target;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

export function installKeys() {
  if (keysInstalled || typeof window === 'undefined') return;
  keysInstalled = true;
  window.addEventListener('keydown', (e) => {
    if (typing(e) || !MOVE_CODES[e.code]) return;
    held.add(e.code);
    e.preventDefault();
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
}

/** Направление с клавиатуры: { x, y } длиной 0 или 1. */
export function keyVector() {
  let x = 0;
  let y = 0;
  for (const code of held) {
    x += MOVE_CODES[code][0];
    y += MOVE_CODES[code][1];
  }
  const len = Math.hypot(x, y);
  return len ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

export function clearKeys() {
  held.clear();
}

// ------------------------------------------------------------------ джойстик
/** Вектор джойстика (длина 0…1) по смещению пальца от точки касания, как в основной игре. */
export function joyVector(dx, dy) {
  const r = CONTROLS.joystickRadius;
  const d = Math.hypot(dx, dy);
  if (d < CONTROLS.joystickDeadzone) return { x: 0, y: 0, kx: dx, ky: dy };
  const k = d > r ? r / d : 1;
  const m = Math.min(1, d / r);
  const f = Math.pow(m, CONTROLS.joystickCurve) / m;
  return { x: (dx * k) / r * f, y: (dy * k) / r * f, kx: dx * k, ky: dy * k };
}

/** Кольцо и ручка джойстика поверх холста (HTML в #v2-frame: перерисовка HUD их не трогает). */
export function joystickView() {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById('v2-joy');
  if (!el) {
    const frame = document.getElementById('v2-frame');
    if (!frame) return null;
    el = document.createElement('div');
    el.id = 'v2-joy';
    el.className = 'v2-joy';
    el.innerHTML = '<div class="v2-joy-base"></div><div class="v2-joy-knob"></div>';
    frame.appendChild(el);
  }
  const base = el.firstElementChild;
  const knob = el.lastElementChild;
  return {
    /** sx, sy, kx, ky — доли ширины и высоты экрана (0…1). */
    show(sx, sy, kx, ky) {
      el.classList.add('on');
      base.style.left = `${sx * 100}%`;
      base.style.top = `${sy * 100}%`;
      knob.style.left = `${kx * 100}%`;
      knob.style.top = `${ky * 100}%`;
    },
    hide() {
      el.classList.remove('on');
    },
  };
}

// ------------------------------------------------------------------ кнопка действия
const TALK = /^(npc_|fam_)/;
const GATHER = /^(node_|res_|herb_)/;

/** Что написать на кнопке действия и какой значок взять для предмета. */
export function actionFor(prop) {
  if (prop.actLabel) return { label: prop.actLabel, icon: prop.actIcon || 'ui_act_hand' };
  const tex = prop.texture || '';
  const name = String(prop.badgeText || '').replace(/[↑↓←→]/g, '').trim();
  if (TALK.test(tex)) return { label: 'Поговорить', icon: 'ui_act_talk' };
  if (GATHER.test(tex) || /трав|гриб|смол|рос[аы]/i.test(name)) return { label: 'Собрать', icon: 'ui_act_gather' };
  if (prop.id === 'station_cauldron' || prop.id === 'yard_cauldron') return { label: 'Котёл', icon: 'ui_act_brew' };
  if (prop.hiddenUntilSight) return { label: name || 'Осмотреть', icon: 'ui_act_inspect' };
  return { label: name || 'Осмотреть', icon: name ? 'ui_act_hand' : 'ui_act_inspect' };
}
